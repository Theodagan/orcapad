package expo.modules.pocketdeckpad;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Android input → the input core's raw events (pd_ffi::json "input" requests). Pure translation: chords, holds,
 * wheels and every binding are decided in the core (D-19). B is a pad button here, never the system back (D-08).
 */
final class Input {
    /** One raw event and the uptime ms it happened at; the core takes the two side by side. */
    static final class Raw {
        final JSONObject event;
        final long t;

        Raw(JSONObject event, long t) {
            this.event = event;
            this.t = t;
        }
    }

    private float lx, ly, rx, ry, lt, rt;
    private int hatX, hatY;
    /** Buttons down, and those down when {@link #clear} forgot them: their release is not a press. */
    private final Set<String> held = new HashSet<>(), forgotten = new HashSet<>();

    /** The pad button a key code is, or null. */
    static String button(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_BUTTON_A: return "A";
            case KeyEvent.KEYCODE_BUTTON_B: return "B";
            case KeyEvent.KEYCODE_BUTTON_X: return "X";
            case KeyEvent.KEYCODE_BUTTON_Y: return "Y";
            case KeyEvent.KEYCODE_BUTTON_L1: return "L1";
            case KeyEvent.KEYCODE_BUTTON_R1: return "R1";
            case KeyEvent.KEYCODE_BUTTON_THUMBL: return "L3";
            case KeyEvent.KEYCODE_BUTTON_THUMBR: return "R3";
            case KeyEvent.KEYCODE_BUTTON_START: return "Start";
            case KeyEvent.KEYCODE_BUTTON_SELECT: return "Select";
            case KeyEvent.KEYCODE_DPAD_UP: return "Up";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "Down";
            case KeyEvent.KEYCODE_DPAD_LEFT: return "Left";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "Right";
            default: return null;
        }
    }

    /** Whether a BACK key comes from a gamepad (then it is B, consumed before the system back, D-08). */
    static boolean isGamepadBack(KeyEvent e) {
        return e.getKeyCode() == KeyEvent.KEYCODE_BACK && ControllerVocabularyKt.isControllerEvent(e);
    }

    /** Whether a key is one the core takes, so it is consumed and never reaches the view tree. */
    static boolean isPadKey(KeyEvent e) {
        int code = e.getKeyCode();
        return isGamepadBack(e) || code == KeyEvent.KEYCODE_BUTTON_L2 || code == KeyEvent.KEYCODE_BUTTON_R2
                || button(code) != null;
    }

    /** A key event as raw events; empty when it is not a pad key. Triggers as buttons are full pulls. */
    List<Raw> key(KeyEvent e, DeviceAxes axes) {
        List<Raw> out = new ArrayList<>();
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        int code = isGamepadBack(e) ? KeyEvent.KEYCODE_BUTTON_B : e.getKeyCode();
        long t = e.getEventTime();
        try {
            // With a trigger axis the axis is authoritative and this key is the same press counted twice.
            if (code == KeyEvent.KEYCODE_BUTTON_L2) {
                if (e.getRepeatCount() == 0 && axes.idOf("l2") < 0) out.add(new Raw(trigger("left", down ? 1 : 0), t));
            } else if (code == KeyEvent.KEYCODE_BUTTON_R2) {
                if (e.getRepeatCount() == 0 && axes.idOf("r2") < 0) out.add(new Raw(trigger("right", down ? 1 : 0), t));
            } else {
                String b = button(code);
                if (b != null) press(out, b, down, t);
            }
        } catch (JSONException ignored) {
        }
        return out;
    }

    /**
     * Where each stick is now, as two raw events stamped with this frame's time: the click wheel is polled, not
     * evented (DIAL-36). {@link PadSession} calls this once per display frame while a stick is off centre, so the
     * core sees the stick's position on a real frame clock and times each step by the real interval — the maquette's
     * model. The values are the latest Android has reported; between frames nothing is inferred.
     */
    List<Raw> sticks(long t) {
        List<Raw> out = new ArrayList<>();
        try {
            out.add(new Raw(stick("left", lx, ly), t));
            out.add(new Raw(stick("right", rx, ry), t));
        } catch (JSONException ignored) {
        }
        return out;
    }

    /** Whether either stick is off centre, so the frame pump is needed. Hardware noise floor, not the gesture's dead zone. */
    boolean sticksEngaged() {
        return Math.abs(lx) > 0.02f || Math.abs(ly) > 0.02f || Math.abs(rx) > 0.02f || Math.abs(ry) > 0.02f;
    }

    /**
     * Analog triggers and the hat (D-pad as axes) from a joystick motion; only what changed. The sticks are *not*
     * sent from here: a motion event only says the stick moved, and the wheel needs where it is every frame, so
     * the stored values are updated and {@link #sticks} reports them on the frame pump.
     */
    List<Raw> motion(MotionEvent e, DeviceAxes axes) {
        List<Raw> out = new ArrayList<>();
        if (!e.isFromSource(InputDevice.SOURCE_JOYSTICK)) return out;
        try {
            for (int h = 0; h < e.getHistorySize(); h++) {
                sample(out, e, axes, h, e.getHistoricalEventTime(h));
            }
            sample(out, e, axes, -1, e.getEventTime());
            long t = e.getEventTime();
            int hx = Math.round(e.getAxisValue(MotionEvent.AXIS_HAT_X)), hy = Math.round(e.getAxisValue(MotionEvent.AXIS_HAT_Y));
            if (hx != hatX) {
                if (hatX != 0) out.add(new Raw(btn(hatX < 0 ? "Left" : "Right", false), t));
                if (hx != 0) out.add(new Raw(btn(hx < 0 ? "Left" : "Right", true), t));
                hatX = hx;
            }
            if (hy != hatY) {
                if (hatY != 0) out.add(new Raw(btn(hatY < 0 ? "Up" : "Down", false), t));
                if (hy != 0) out.add(new Raw(btn(hy < 0 ? "Up" : "Down", true), t));
                hatY = hy;
            }
        } catch (JSONException ignored) {
        }
        return out;
    }

    /**
     * Android keeps the first arrow press after a touch for itself (it leaves touch mode), so a repeat or a release
     * of a button never seen going down stands for the press too.
     */
    private void press(List<Raw> out, String button, boolean down, long t) throws JSONException {
        if (forgotten.contains(button)) {
            if (!down) forgotten.remove(button);
            return;
        }
        if (held.add(button)) out.add(new Raw(btn(button, true), t));
        if (!down) {
            held.remove(button);
            out.add(new Raw(btn(button, false), t));
        }
    }

    /** Back to neutral, for when releases can no longer reach the tap. */
    void clear() {
        lx = ly = rx = ry = lt = rt = 0;
        hatX = hatY = 0;
        forgotten.addAll(held);
        held.clear();
    }

    /** Sample {@code h} of the event's history, or the current values when negative. */
    private void sample(List<Raw> out, MotionEvent e, DeviceAxes axes, int h, long t) throws JSONException {
        // Sticks: remember where they are, at full precision, and let the frame pump report it. Nothing is sent from
        // here — a motion event says the stick moved, the wheel needs to know where it is on every frame.
        lx = axis(e, axes, "left-x", h);
        ly = axis(e, axes, "left-y", h);
        rx = axis(e, axes, "right-x", h);
        ry = axis(e, axes, "right-y", h);
        float nlt = axis(e, axes, "l2", h), nrt = axis(e, axes, "r2", h);
        if (moved(nlt, lt)) { lt = nlt; out.add(new Raw(trigger("left", lt), t)); }
        if (moved(nrt, rt)) { rt = nrt; out.add(new Raw(trigger("right", rt), t)); }
    }

    /** The device's own axis for a controller axis (ControllerVocabulary), 0 when it declares none. */
    private static float axis(MotionEvent e, DeviceAxes axes, String name, int h) {
        int id = axes.idOf(name);
        if (id < 0) return 0;
        return h < 0 ? e.getAxisValue(id) : e.getHistoricalAxisValue(id, h);
    }

    private static boolean moved(float now, float before) {
        return Math.abs(now - before) > 0.01f;
    }

    private static JSONObject stick(String side, float x, float y) throws JSONException {
        return new JSONObject().put("stick", side).put("x", x).put("y", y);
    }

    private static JSONObject trigger(String side, float value) throws JSONException {
        return new JSONObject().put("trigger", side).put("value", value);
    }

    private static JSONObject btn(String name, boolean down) throws JSONException {
        return new JSONObject().put("button", name).put("pressed", down);
    }
}
