package expo.modules.pocketdeckpad;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.text.TextPaint;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The open wheel as the maquette draws it (app.css `.dial*`, IH-19): an edge dial whose ring turns under a fixed
 * selector, with a readout card beside it. The core sends the geometry and the ring's target angle; this class only
 * eases the ring to that angle over the time the core gives (the click wheel's drag timing), and draws.
 */
final class Dial {
    // app.css colours.
    private static final int BACKDROP = 0x070C16, BAND = 0xF20E1726, RIM = 0xFF56719A, TICK = 0x6687A6D2,
            HUB_IN = 0xFF1B2A40, HUB_OUT = 0xFF0D1522, HUB_RIM = 0xFF33465F, ACCENT = 0xFF8FA6C8, POINTER = 0xFFEEF5FF,
            CARD = 0xF2171B22, CARD_RIM = 0x1AFFFFFF, PREVIEW = 0xFF0B1220, PREVIEW_RIM = 0xFF2A3A55,
            TITLE = 0xFFE8EAED, MUTED = 0xFF9AA1AB, YES = 0xFF5FD38D, NO = 0xFFE05A5A, KBD_RIM = 0xFF5A7194,
            BADGE = 0xFFC9922B, PV_ACCENT = 0xFF8FB4F5, PV_TEXT2 = 0xFFAAB3C2, PV_TEXT3 = 0xFF7D8696,
            PV_BUSY = 0xFF8FB4F5, PV_ATTENTION = 0xFFE8B96C, PV_ERROR = 0xFFE69B96, PV_OK = 0xFF87C7A4;

    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final DashPathEffect dash = new DashPathEffect(new float[]{4, 3}, 0);
    private JSONObject dial;
    // A wheel form's rings (DIAL-34): each eases to its angle like the dial's ring, by its place in the list.
    private float[] rimFrom = new float[0], rimTarget = new float[0];
    private long[] rimT0 = new long[0];
    private int[] rimMs = new int[0];
    // The confirm pulse (`slotConfirm`, .42 s): the count it last played for, and when it began.
    private long pulse = -1, pulseAt = -PULSE_MS;
    private static final long PULSE_MS = 420;
    // A summoned wheel's accent (DIAL-20): a decision's amber (`.overlay.special-decision`), the TUI keys' green
    // with monospace slots (`.overlay.special-tui`, D-65). Set per frame from the banner's kind.
    private static final int[] AMBER = {0xFFE0A43A, 0xFFE8B96C, 0xFF2A2112, 0xFF7A5A22, 0xFFF0C46A, 0xFF2A1C05, 0xF22A1E0A,
            0xFF3A2A10, 0xFF1A1206, 0xFF3A2A0E, 0x66E0A43A};
    private static final int[] GREEN = {0xFF4CC27A, 0xFF8FE0AD, 0xFF122419, 0xFF2F6A45, 0xFF8FE0AD, 0xFF0C2416, 0xF20D2418,
            0xFF123020, 0xFF08140D, 0xFF123020, 0x664CC27A};
    private int SP_ACCENT, SP_NEED, SP_SLOT, SP_SLOT_RIM, SP_LIT, SP_LIT_INK, SP_BAND, SP_HUB_IN, SP_HUB_OUT, SP_BANNER, SP_TICK;
    private boolean spMono;
    private static final int SP_STRIPE_A = 0xE60B0D12, SP_STRIPE_B = 0xE611141B;
    private final DashPathEffect ringDash = new DashPathEffect(new float[]{7, 5}, 0);
    // Wheel forms are drawn in the maquette's form colours (`.dial-rim.experimental`).
    private static final int FORM = 0xFFFF6AD5, FORM_DASH = 0xFFA53E8D, FORM_LIT = 0xFFFFC4EE, FORM_LIT_INK = 0xFF3A0F31,
            FORM_INK = 0xFFFFD9F4, FORM_DETAIL = 0xFFD79AC6;
    // The ring's easing: from → target over ms, started at t0.
    private float ringFrom, ringTarget;
    private long t0;
    private int ms;

    Dial() {
        stroke.setStyle(Paint.Style.STROKE);
    }

    /** A new frame: ease the ring to its new angle, or place it at once when the wheel just opened. */
    /** When the wheel last opened (its emerge, the maquette's `dialEmerge`), and whether motion is reduced. */
    private long emergeAt = -EMERGE_MS;
    private boolean reduceMotion;
    private static final long EMERGE_MS = 640;

    void update(JSONObject next, boolean reduceMotion) {
        this.reduceMotion = reduceMotion;
        if (next == null) {
            dial = null;
            return;
        }
        float target = (float) next.optDouble("ring");
        boolean opened = dial == null || !dial.optString("side").equals(next.optString("side"));
        if (opened) {
            ringFrom = ringTarget = target;
            ms = 0;
            emergeAt = reduceMotion ? -EMERGE_MS : SystemClock.uptimeMillis();
        } else if (target != ringTarget) {
            ringFrom = ring();
            ringTarget = target;
            // Reduced motion: the ring turns at once, as every other transition is cut.
            ms = reduceMotion ? 0 : next.optInt("settleMs");
            t0 = SystemClock.uptimeMillis();
        }
        rims(next, opened);
        long count = next.optLong("pulse");
        if (opened) pulse = count;
        else if (count != pulse) {
            pulse = count;
            pulseAt = reduceMotion ? -PULSE_MS : SystemClock.uptimeMillis();
        }
        dial = next;
    }

    /** Ease each ring of a form to its new angle; a ring that just appeared, or a new stack, is placed at once. */
    private void rims(JSONObject next, boolean opened) {
        JSONArray rims = next.optJSONArray("rims");
        int n = rims == null ? 0 : rims.length();
        boolean restack = opened || n != rimTarget.length;
        float[] from = new float[n], target = new float[n];
        long[] t0 = new long[n];
        int[] ms = new int[n];
        long now = SystemClock.uptimeMillis();
        for (int i = 0; i < n; i++) {
            JSONObject r = rims.optJSONObject(i);
            float t = (float) r.optDouble("ring");
            if (restack || i >= rimTarget.length) {
                from[i] = target[i] = t;
            } else if (t != rimTarget[i]) {
                from[i] = rimAngle(i);
                target[i] = t;
                ms[i] = reduceMotion ? 0 : r.optInt("settleMs");
                t0[i] = now;
            } else {
                from[i] = rimFrom[i];
                target[i] = rimTarget[i];
                ms[i] = rimMs[i];
                t0[i] = rimT0[i];
            }
        }
        rimFrom = from;
        rimTarget = target;
        rimT0 = t0;
        rimMs = ms;
    }

    private float rimAngle(int i) {
        if (i >= rimTarget.length) return 0;
        if (rimMs[i] <= 0) return rimTarget[i];
        float t = Math.min(1f, (SystemClock.uptimeMillis() - rimT0[i]) / (float) rimMs[i]);
        float e = 1f - (1f - t) * (1f - t) * (1f - t);
        return rimFrom[i] + (rimTarget[i] - rimFrom[i]) * e;
    }

    boolean open() { return dial != null; }

    /** Still easing: the view asks for another frame. */
    boolean animating() {
        long now = SystemClock.uptimeMillis();
        if (dial == null) return false;
        for (int i = 0; i < rimMs.length; i++) if (rimMs[i] > 0 && now - rimT0[i] < rimMs[i]) return true;
        return (ms > 0 && now - t0 < ms) || now - emergeAt < EMERGE_MS || now - pulseAt < PULSE_MS;
    }

    /**
     * The emerge at progress p (0…1), as the maquette's `dialEmerge` (.64 s, cubic-bezier(.25,1,.4,1)): hidden for
     * the first 30 %, then growing from .55 to 1.025 by 65 %, settling at 1. Returns {opacity, scale}.
     */
    private static float[] emerge(float p) {
        float e = 1f - (1f - p) * (1f - p) * (1f - p);
        if (e <= 0.30f) return new float[]{0f, 0.55f};
        if (e <= 0.65f) {
            float k = (e - 0.30f) / 0.35f;
            return new float[]{k, 0.55f + k * (1.025f - 0.55f)};
        }
        float k = (e - 0.65f) / 0.35f;
        return new float[]{1f, 1.025f + k * (1f - 1.025f)};
    }

    /** The ring's angle now: an ease-out toward the target (the maquette's cubic-bezier(.3,.7,.4,1)). */
    private float ring() {
        if (ms <= 0) return ringTarget;
        float t = Math.min(1f, (SystemClock.uptimeMillis() - t0) / (float) ms);
        float e = 1f - (1f - t) * (1f - t) * (1f - t);
        return ringFrom + (ringTarget - ringFrom) * e;
    }

    void draw(Canvas c, float W, float H) {
        if (dial == null) return;
        boolean left = "left".equals(dial.optString("side"));
        float cx = (float) dial.optDouble("cx"), cy = (float) dial.optDouble("cy");
        float R = (float) dial.optDouble("radius"), band = (float) dial.optDouble("band");
        float hub = (float) dial.optDouble("hubRadius"), sr = (float) dial.optDouble("slotRadius");
        float sw = (float) dial.optDouble("slotW"), sh = (float) dial.optDouble("slotH");
        float ring = ring();
        float p = Math.min(1f, (SystemClock.uptimeMillis() - emergeAt) / (float) EMERGE_MS);
        float[] em = emerge(p);
        boolean special = dial.optJSONObject("summoned") != null;
        accent(special ? dial.optJSONObject("summoned").optString("kind") : "");

        // Backdrop: darkest on the dial's side (`.overlay.dial-overlay`), fading in as the wheel emerges. A summoned
        // wheel stripes it instead (`repeating-linear-gradient(135deg, … 14px, … 28px)`).
        if (special) {
            fill.setShader(new LinearGradient(0, 0, 19.8f, 19.8f, new int[]{SP_STRIPE_A, SP_STRIPE_A, SP_STRIPE_B, SP_STRIPE_B},
                    new float[]{0, .5f, .5f, 1}, Shader.TileMode.REPEAT));
        } else {
            int[] colors = {0xF2000000 | BACKDROP, 0xB0000000 | BACKDROP, 0x40000000 | BACKDROP};
            fill.setShader(new LinearGradient(left ? 0 : W, 0, left ? W : 0, 0, colors, new float[]{0, .48f, 1}, Shader.TileMode.CLAMP));
        }
        fill.setAlpha(Math.round(255 * (0.2f + 0.8f * (1f - (1f - p) * (1f - p)))));
        c.drawRect(0, 0, W, H, fill);
        fill.setShader(null);
        fill.setAlpha(255);
        if (em[0] <= 0f) return;
        // The wheel and its card grow out of the edge they open from (`transform-origin: 0 50%`).
        int layer = c.saveLayerAlpha(0, 0, W, H, Math.round(255 * em[0]));
        c.scale(em[1], em[1], left ? 0 : W, cy);

        // A summoned wheel glows in its accent (`filter: drop-shadow(0 0 18px #e0a43a55)`).
        if (special) {
            fill.setShader(new RadialGradient(cx, cy, R + 20, new int[]{0x00E0A43A, 0x55E0A43A, 0x00E0A43A},
                    new float[]{(R - 6) / (R + 20), R / (R + 20), 1}, Shader.TileMode.CLAMP));
            c.drawCircle(cx, cy, R + 20, fill);
            fill.setShader(null);
        }
        // The ring band, its rim and its ticks (every 12°, turning with the ring); a summoned wheel's rim is dashed.
        stroke.setColor(special ? SP_BAND : BAND);
        stroke.setStrokeWidth(band - 2);
        c.drawCircle(cx, cy, R - band / 2 - 1, stroke);
        stroke.setColor(special ? SP_ACCENT : RIM);
        stroke.setStrokeWidth(2);
        stroke.setPathEffect(special ? ringDash : null);
        c.drawCircle(cx, cy, R - 1, stroke);
        stroke.setPathEffect(null);
        stroke.setColor(special ? SP_TICK : TICK);
        stroke.setStrokeWidth(3);
        for (int i = 0; i < 30; i++) {
            double a = Math.toRadians(i * 12 + ring);
            float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
            c.drawLine(cx + (R - 13) * ca, cy + (R - 13) * sa, cx + (R - 5) * ca, cy + (R - 5) * sa, stroke);
        }

        // Hub, with the stick that turns it.
        fill.setShader(new RadialGradient(cx, cy, hub, special ? SP_HUB_IN : HUB_IN, special ? SP_HUB_OUT : HUB_OUT, Shader.TileMode.CLAMP));
        c.drawCircle(cx, cy, hub, fill);
        fill.setShader(null);
        stroke.setColor(special ? SP_SLOT_RIM : HUB_RIM);
        stroke.setStrokeWidth(1);
        c.drawCircle(cx, cy, hub, stroke);
        text.setTypeface(Typeface.MONOSPACE);
        text.setTextSize(11);
        text.setColor(special ? SP_NEED : ACCENT);
        String hl = dial.optString("hubLabel");
        float hw = text.measureText(hl);
        c.drawText(hl, left ? cx + hub * 0.72f - hw : cx - hub * 0.72f, cy + 4, text);

        // Slots: the farthest first, so the selection draws on top.
        JSONArray slots = dial.optJSONArray("slots");
        if (slots != null) for (int pass = 3; pass >= 0; pass--) for (int i = 0; i < slots.length(); i++) {
            JSONObject s = slots.optJSONObject(i);
            float opacity = (float) s.optDouble("opacity", 1);
            int k = Math.round((1 - opacity) / 0.24f);
            if (k != pass) continue;
            double a = Math.toRadians(s.optDouble("angle") + ring);
            slot(c, s, cx + sr * (float) Math.cos(a), cy + sr * (float) Math.sin(a), sw, sh, opacity, left, special);
        }

        // The fixed selector's pointer.
        float px = (float) dial.optDouble("pointerX"), py = (float) dial.optDouble("pointerY");
        float dir = (float) dial.optDouble("pointerDir", 1);
        path.reset();
        path.moveTo(px + dir * 6, py);
        path.lineTo(px - dir * 2, py - 6);
        path.lineTo(px - dir * 2, py + 6);
        path.close();
        fill.setColor(special ? SP_ACCENT : POINTER);
        c.drawPath(path, fill);

        JSONArray rims = dial.optJSONArray("rims");
        if (rims != null) for (int i = 0; i < rims.length(); i++) rim(c, rims.optJSONObject(i), i, cx, cy);
        pulse(c);

        card(c, dial.optJSONObject("card"), left, dial.optJSONObject("summoned"));
        c.restoreToCount(layer);
    }

    /**
     * A form's level as a ring outside the dial (`.dial-rim`): a parent is compact and dimmed with its choice lit, the
     * active one carries the entries the stick turns, the next one is the dashed preview of the step that follows.
     */
    private void rim(Canvas c, JSONObject r, int i, float cx, float cy) {
        String role = r.optString("role");
        boolean next = "next".equals(role), parent = "parent".equals(role);
        float R = (float) r.optDouble("radius"), ring = rimAngle(i);
        float k = (float) dial.optDouble("stack", 1);
        int ringAlpha = next ? 204 : parent ? 217 : 255;
        if (!next) {
            // The band just inside the rim (`radial-gradient(… #0e172699)`), 46 px.
            stroke.setColor(0x990E1726);
            stroke.setStrokeWidth(45 * k);
            c.drawCircle(cx, cy, R - 23 * k, stroke);
        }
        stroke.setColor((FORM & 0x00FFFFFF) | 0x88000000);
        stroke.setAlpha(ringAlpha * 0x88 / 255);
        stroke.setStrokeWidth(next ? 1 : 1.5f);
        stroke.setPathEffect(next ? dash : null);
        c.drawCircle(cx, cy, R, stroke);
        stroke.setPathEffect(null);
        // Ticks every 7°, turning with the ring (`repeating-conic-gradient`).
        stroke.setColor(FORM);
        stroke.setAlpha(next ? 76 : 153);
        stroke.setStrokeWidth(1.5f);
        for (int t = 0; t < 360; t += 7) {
            double a = Math.toRadians(t + ring);
            float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
            c.drawLine(cx + (R - 12 * k) * ca, cy + (R - 12 * k) * sa, cx + (R - 4 * k) * ca, cy + (R - 4 * k) * sa, stroke);
        }
        stroke.setAlpha(255);
        if (next && !r.optString("title").isEmpty()) {
            double a = Math.toRadians(r.optDouble("titleAngle") + ring);
            text.setTypeface(Typeface.MONOSPACE);
            text.setTextSize(9 * Math.max(k, 0.9f));
            text.setColor(FORM);
            String title = r.optString("title");
            c.drawText(title, cx + R * (float) Math.cos(a) - text.measureText(title) / 2, cy + R * (float) Math.sin(a) + 3, text);
        }
        JSONArray pills = r.optJSONArray("pills");
        if (pills == null) return;
        // The farthest first, so the lit entry draws on top.
        for (int pass = 1; pass >= 0; pass--) for (int j = 0; j < pills.length(); j++) {
            JSONObject p = pills.optJSONObject(j);
            if ((p.optBoolean("selected") ? 0 : 1) != pass) continue;
            double a = Math.toRadians(p.optDouble("angle") + ring);
            pill(c, p, cx + R * (float) Math.cos(a), cy + R * (float) Math.sin(a), role, k);
        }
    }

    private void pill(Canvas c, JSONObject p, float x, float y, String role, float k) {
        boolean sel = p.optBoolean("selected"), active = "active".equals(role);
        float w = (float) p.optDouble("w"), h = (float) p.optDouble("h");
        int alpha = Math.round(255 * (float) p.optDouble("opacity", 1));
        RectF box = new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
        float radius = (active ? 12 : 9) * k;
        if (active && sel) {
            stroke.setColor(0x66FF6AD5);
            stroke.setStrokeWidth(4);
            c.drawRoundRect(box, radius, radius, stroke);
        }
        fill.setColor(sel ? FORM_LIT : active ? 0xF22A1425 : "next".equals(role) ? 0xCC22101F : 0xE622101F);
        fill.setAlpha(Math.min(alpha, Color.alpha(fill.getColor())));
        c.drawRoundRect(box, radius, radius, fill);
        if (!sel) {
            stroke.setColor(FORM_DASH);
            stroke.setAlpha(alpha);
            stroke.setStrokeWidth(1);
            stroke.setPathEffect(dash);
            c.drawRoundRect(box, radius, radius, stroke);
            stroke.setPathEffect(null);
            stroke.setAlpha(255);
        }
        String label = p.optString("label"), detail = p.optString("detail");
        int ink = sel ? FORM_LIT_INK : active ? FORM_INK : "next".equals(role) ? 0xFFF3BFE5 : FORM_DETAIL;
        text.setTypeface(active && sel ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        text.setTextSize((active ? 14 : 13) * k);
        text.setColor(ink);
        text.setAlpha(alpha);
        float pad = (active ? 11 : 8) * k, room = w - 2 * pad;
        CharSequence l = TextUtils.ellipsize(label, text, room, TextUtils.TruncateAt.END);
        boolean two = active && !detail.isEmpty();
        float base = two ? y - 2 * k : y + 5 * k;
        c.drawText(l, 0, l.length(), x - w / 2 + pad, base, text);
        if (two) {
            text.setTypeface(Typeface.DEFAULT);
            text.setTextSize(11 * k);
            text.setColor(sel ? 0xFF6A2A5C : FORM_DETAIL);
            text.setAlpha(alpha);
            CharSequence d = TextUtils.ellipsize(detail, text, room, TextUtils.TruncateAt.END);
            c.drawText(d, 0, d.length(), x - w / 2 + pad, y + 13 * k, text);
        }
        text.setAlpha(255);
        fill.setAlpha(255);
    }

    /** The confirm pulse on the entry just chosen (`slotConfirm`): a white halo spreading 14 px as it fades. */
    private void pulse(Canvas c) {
        float p = (SystemClock.uptimeMillis() - pulseAt) / (float) PULSE_MS;
        if (p < 0 || p >= 1) return;
        float e = 1f - (1f - p) * (1f - p);
        float x = (float) dial.optDouble("pulseX"), y = (float) dial.optDouble("pulseY");
        float w = (float) dial.optDouble("pulseW"), h = (float) dial.optDouble("pulseH"), spread = 14 * e;
        RectF r = new RectF(x - w / 2 - spread / 2, y - h / 2 - spread / 2, x + w / 2 + spread / 2, y + h / 2 + spread / 2);
        stroke.setColor(0xFFFFFFFF);
        stroke.setAlpha(Math.round(204 * (1 - e)));
        stroke.setStrokeWidth(Math.max(1, spread));
        c.drawRoundRect(r, 7 + spread / 2, 7 + spread / 2, stroke);
        stroke.setAlpha(255);
    }

    /**
     * What a tap at (x, y) touches: {@code "validate"} or {@code "dismiss"} (the card's ✓ and ✕, DIAL-18),
     * {@code "slot:<k>"} (an entry k steps from the selection), {@code "inside"} (the dial or the card), or null.
     */
    String hit(float x, float y) {
        if (dial == null) return null;
        boolean left = "left".equals(dial.optString("side"));
        JSONObject card = dial.optJSONObject("card");
        if (card != null) {
            float cx = (float) card.optDouble("x"), cy = (float) card.optDouble("y");
            float cw = (float) card.optDouble("w"), ch = (float) card.optDouble("h");
            float mid = cy + ch / 2, inner = left ? cx : cx + cw, outer = left ? cx + cw : cx;
            if (Math.abs(x - outer) <= 22 && Math.abs(y - mid) <= 30) return "validate";
            if (Math.abs(x - inner) <= 22 && Math.abs(y - mid) <= 30) return "dismiss";
            if (x >= cx && x <= cx + cw && y >= cy && y <= cy + ch) return "inside";
        }
        float dcx = (float) dial.optDouble("cx"), dcy = (float) dial.optDouble("cy");
        // A form: a tap on the active ring's entries brings one under the selector or takes the lit one; the dial
        // underneath is a parent then, so its slots do not answer.
        JSONArray rims = dial.optJSONArray("rims");
        if (rims != null && rims.length() > 0) {
            for (int i = 0; i < rims.length(); i++) {
                JSONObject r = rims.optJSONObject(i);
                if (!"active".equals(r.optString("role"))) continue;
                JSONArray pills = r.optJSONArray("pills");
                float R = (float) r.optDouble("radius"), ring = rimAngle(i);
                int lit = 0;
                for (int j = 0; pills != null && j < pills.length(); j++) {
                    if (pills.optJSONObject(j).optBoolean("selected")) lit = pills.optJSONObject(j).optInt("slot");
                }
                for (int j = 0; pills != null && j < pills.length(); j++) {
                    JSONObject p = pills.optJSONObject(j);
                    double a = Math.toRadians(p.optDouble("angle") + ring);
                    float px = dcx + R * (float) Math.cos(a), py = dcy + R * (float) Math.sin(a);
                    if (Math.abs(x - px) <= p.optDouble("w") / 2 && Math.abs(y - py) <= p.optDouble("h") / 2) {
                        return "slot:" + (p.optInt("slot") - lit);
                    }
                }
            }
            double outer = 0;
            for (int i = 0; i < rims.length(); i++) outer = Math.max(outer, rims.optJSONObject(i).optDouble("radius"));
            if (Math.hypot(x - dcx, y - dcy) <= outer + 30) return "inside";
            return null;
        }
        float sr = (float) dial.optDouble("slotRadius"), sw = (float) dial.optDouble("slotW"), sh = (float) dial.optDouble("slotH");
        JSONArray slots = dial.optJSONArray("slots");
        int selected = 0;
        if (slots != null) for (int i = 0; i < slots.length(); i++) {
            if (slots.optJSONObject(i).optBoolean("selected")) selected = slots.optJSONObject(i).optInt("slot");
        }
        float ring = ring();
        if (slots != null) for (int i = 0; i < slots.length(); i++) {
            JSONObject s = slots.optJSONObject(i);
            double a = Math.toRadians(s.optDouble("angle") + ring);
            float sx = dcx + sr * (float) Math.cos(a), sy = dcy + sr * (float) Math.sin(a);
            if (Math.abs(x - sx) <= sw / 2 && Math.abs(y - sy) <= sh / 2) return "slot:" + (s.optInt("slot") - selected);
        }
        if (Math.hypot(x - dcx, y - dcy) <= dial.optDouble("radius")) return "inside";
        return null;
    }

    /** Which side the open wheel is on. */
    String side() { return dial == null ? null : dial.optString("side"); }

    private static int[] kindColors(String kind, boolean selected) {
        // {background, border, text} — `.wheel-item` and `.dial-slot.selected` by kind.
        switch (kind) {
            case "panel": return selected ? new int[]{0xFFDDD0F7, 0, 0xFF2B1D45} : new int[]{0xFF2B233D, 0xFF665086, 0xFFB79CF0};
            case "shortcut": return selected ? new int[]{0xFFF2DFAE, 0, 0xFF3A2C0E} : new int[]{0xFF342C1D, 0xFF776439, 0xFFE3C36A};
            case "session": return selected ? new int[]{0xFFBFF1E4, 0, 0xFF0F3A31} : new int[]{0xFF16302B, 0xFF2F6B5E, 0xFF5FD4B8};
            default: return selected ? new int[]{0xFFD0DEF4, 0, 0xFF162741} : new int[]{0xFF1C2C44, 0xFF3D536F, 0xFF9DB8E6};
        }
    }

    private static String glyph(String kind) {
        switch (kind) {
            case "panel": return "▣";
            case "shortcut": case "session": return "●";
            default: return "◆";
        }
    }

    private void accent(String kind) {
        int[] p = "tui".equals(kind) ? GREEN : AMBER;
        SP_ACCENT = p[0]; SP_NEED = p[1]; SP_SLOT = p[2]; SP_SLOT_RIM = p[3]; SP_LIT = p[4]; SP_LIT_INK = p[5];
        SP_BAND = p[6]; SP_HUB_IN = p[7]; SP_HUB_OUT = p[8]; SP_BANNER = p[9]; SP_TICK = p[10];
        spMono = "tui".equals(kind);
    }

    private void slot(Canvas c, JSONObject s, float x, float y, float w, float h, float opacity, boolean left, boolean special) {
        boolean sel = s.optBoolean("selected");
        String kind = s.optString("kind");
        int[] col = special ? (sel ? new int[]{SP_LIT, 0, SP_LIT_INK} : new int[]{SP_SLOT, SP_SLOT_RIM, SP_NEED}) : kindColors(kind, sel);
        int alpha = Math.round(opacity * 255);
        RectF r = new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
        fill.setColor(col[0]);
        fill.setAlpha(alpha);
        c.drawRoundRect(r, 7, 7, fill);
        if (!sel) {
            stroke.setColor(col[1]);
            stroke.setAlpha(alpha);
            stroke.setStrokeWidth(1);
            c.drawRoundRect(r, 7, 7, stroke);
        }
        text.setTypeface(special && spMono ? Typeface.MONOSPACE : sel ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        text.setTextSize(14);
        text.setColor(col[2]);
        text.setAlpha(alpha);
        String g = glyph(kind);
        Object badge = s.opt("badge");
        String b = badge instanceof Number ? String.valueOf(badge) : null;
        // `.wheel-badge.attention`: min 15 × 15, 600 9px, 4px side padding.
        float bw = 0;
        if (b != null) {
            text.setTextSize(9);
            bw = Math.max(15, text.measureText(b) + 8);
            text.setTextSize(14);
        }
        float gw = text.measureText(g) + 6;
        float room = w - 18 - gw - (b == null ? 0 : bw + 4);
        CharSequence label = TextUtils.ellipsize(s.optString("label"), text, room, TextUtils.TruncateAt.END);
        float base = y + 5;
        // The right dial reads from the edge inward (`.dial-right .dial-slot{flex-direction:row-reverse}`).
        if (left) {
            c.drawText(g, r.left + 9, base, text);
            c.drawText(label, 0, label.length(), r.left + 9 + gw, base, text);
            if (b != null) badge(c, b, r.right - 9 - bw, y, bw, alpha);
        } else {
            c.drawText(g, r.right - 9 - text.measureText(g), base, text);
            float lw = text.measureText(label, 0, label.length());
            c.drawText(label, 0, label.length(), r.right - 9 - gw - lw, base, text);
            if (b != null) badge(c, b, r.left + 9, y, bw, alpha);
        }
        text.setAlpha(255);
        fill.setAlpha(255);
        stroke.setAlpha(255);
    }

    private void badge(Canvas c, String b, float x, float y, float w, int alpha) {
        fill.setColor(BADGE);
        fill.setAlpha(alpha);
        c.drawRoundRect(new RectF(x, y - 7.5f, x + w, y + 7.5f), 8, 8, fill);
        text.setTextSize(9);
        text.setTypeface(Typeface.DEFAULT_BOLD);
        text.setColor(0xFF1B1305);
        text.setAlpha(alpha);
        c.drawText(b, x + (w - text.measureText(b)) / 2, y + 3.2f, text);
    }

    private void card(Canvas c, JSONObject card, boolean left, JSONObject banner) {
        if (card == null) return;
        float x = (float) card.optDouble("x"), y = (float) card.optDouble("y");
        float w = (float) card.optDouble("w"), h = (float) card.optDouble("h");
        RectF r = new RectF(x, y, x + w, y + h);
        fill.setColor(CARD);
        c.drawRoundRect(r, 12, 12, fill);
        // A summoned wheel's card has a 2 px accent border (`.overlay.special-decision .dial-readout`).
        stroke.setColor(banner != null ? SP_ACCENT : CARD_RIM);
        stroke.setStrokeWidth(banner != null ? 2 : 1);
        c.drawRoundRect(r, 12, 12, stroke);
        stroke.setStrokeWidth(1);

        // The triggers on the card's edges: validate away from the dial, dismiss next to it (D-39, Tinder-style).
        float inner = left ? x : x + w, outer = left ? x + w : x;
        trigger(c, card.optString("dismiss"), "×", NO, inner, y + h / 2, false);
        trigger(c, card.optString("validate"), "✓", YES, outer, y + h / 2, true);

        float pad = 34, tx = x + pad, tw = w - 2 * pad;
        float top = 0;
        // A summoned wheel's banner (`.special-banner`): a flag icon, DECISION, the request, who asks.
        if (banner != null) {
            float bh = (float) banner.optDouble("h", 62);
            RectF b = new RectF(tx - 4, y + 12, tx + tw + 4, y + 12 + bh);
            fill.setColor(SP_BANNER);
            c.drawRoundRect(b, 7, 7, fill);
            float bx = b.left + 9, bw = b.width() - 18;
            text.setTypeface(Typeface.DEFAULT_BOLD);
            text.setTextSize(12);
            text.setLetterSpacing(0.12f);
            text.setColor(SP_NEED);
            String icon = banner.optString("icon");
            float lx = bx;
            if (!icon.isEmpty()) {
                Icons.draw(c, stroke, icon, bx, b.top + 4, 15, SP_NEED);
                lx += 20;
            }
            CharSequence l = TextUtils.ellipsize(banner.optString("label"), text, bw - (lx - bx), TextUtils.TruncateAt.END);
            c.drawText(l, 0, l.length(), lx, b.top + 17, text);
            text.setLetterSpacing(0);
            text.setTextSize(14);
            text.setColor(TITLE);
            CharSequence t = TextUtils.ellipsize(banner.optString("title"), text, bw, TextUtils.TruncateAt.END);
            c.drawText(t, 0, t.length(), bx, b.top + 35, text);
            text.setTypeface(Typeface.DEFAULT);
            text.setTextSize(12);
            text.setColor(PV_TEXT3);
            CharSequence n = TextUtils.ellipsize(banner.optString("note"), text, bw, TextUtils.TruncateAt.END);
            c.drawText(n, 0, n.length(), bx, b.top + 52, text);
            top = bh + 8;
        }
        // In a form, where it is ("Launch agent › Project"), small and in the form colour, above the title.
        String crumbs = card.optString("crumbs");
        if (!crumbs.isEmpty()) {
            text.setTypeface(Typeface.MONOSPACE);
            text.setTextSize(10);
            text.setColor(FORM);
            CharSequence cr = TextUtils.ellipsize("● " + crumbs, text, tw, TextUtils.TruncateAt.START);
            c.drawText(cr, 0, cr.length(), tx, y + 20, text);
            top += 12;
        }
        text.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        text.setTextSize(16);
        text.setColor(TITLE);
        CharSequence title = TextUtils.ellipsize(card.optString("title"), text, tw, TextUtils.TruncateAt.END);
        c.drawText(title, 0, title.length(), tx, y + 32 + top, text);

        RectF pv = new RectF(tx, y + 50 + top, tx + tw, y + h - 16);
        fill.setColor(PREVIEW);
        c.drawRoundRect(pv, 7, 7, fill);
        stroke.setColor(PREVIEW_RIM);
        c.drawRoundRect(pv, 7, 7, stroke);
        preview(c, card.optJSONObject("preview"), pv.left + 10, pv.centerY(), pv.width() - 20);
    }

    private static int toneColor(String t, int neutral) {
        switch (t) {
            case "busy": return PV_BUSY;
            case "attention": return PV_ATTENTION;
            case "error": return PV_ERROR;
            case "ok": return PV_OK;
            default: return neutral;
        }
    }

    /**
     * The preview row (`.pv-rows li`): a mark (dot, brand or icon), a bold lead in the accent or the tone's colour,
     * then a muted detail. A lead alone is a note (regular weight); a detail alone is an empty state.
     */
    private void preview(Canvas c, JSONObject pv, float x, float cy, float w) {
        if (pv == null) return;
        String mark = pv.optString("mark"), glyph = pv.optString("glyph"), tone = pv.optString("tone", "neutral");
        String lead = pv.optString("lead"), detail = pv.optString("detail");
        float end = x + w;
        switch (mark) {
            case "dot":
                fill.setColor(toneColor(tone, PV_TEXT2));
                c.drawCircle(x + 3, cy, 3, fill);
                x += 13;
                break;
            case "brand":
                fill.setColor(0xFF16181D);
                c.drawRoundRect(new RectF(x, cy - 9, x + 18, cy + 9), 5, 5, fill);
                Icons.brand(c, fill, glyph, x + 3, cy - 6, 12);
                x += 25;
                break;
            case "icon":
                Icons.draw(c, stroke, glyph, x, cy - 7, 14, PV_ACCENT);
                stroke.setStyle(Paint.Style.STROKE);
                x += 21;
                break;
            default:
                break;
        }
        boolean note = !lead.isEmpty() && detail.isEmpty() && mark.isEmpty();
        boolean mono = pv.optBoolean("mono");
        if (!lead.isEmpty()) {
            // A request's exact command is verbatim, in monospace (`.dial-preview pre`).
            text.setTypeface(mono ? Typeface.MONOSPACE : note ? Typeface.DEFAULT : Typeface.DEFAULT_BOLD);
            text.setTextSize(mono ? 13 : 14);
            text.setColor(mono ? TITLE : toneColor(tone, PV_ACCENT));
            float room = detail.isEmpty() ? end - x : Math.min(end - x, w * 0.62f);
            CharSequence l = TextUtils.ellipsize(lead, text, room, TextUtils.TruncateAt.END);
            c.drawText(l, 0, l.length(), x, cy + 5, text);
            x += text.measureText(l, 0, l.length()) + 7;
        }
        if (!detail.isEmpty() && x < end) {
            text.setTypeface(Typeface.DEFAULT);
            text.setTextSize(12);
            text.setColor(lead.isEmpty() ? PV_TEXT3 : PV_TEXT2);
            CharSequence d = TextUtils.ellipsize(detail, text, end - x, TextUtils.TruncateAt.END);
            c.drawText(d, 0, d.length(), x, cy + 4, text);
        }
    }

    /** A trigger glyph straddling the card's edge: the key, and ✓ or ✕ under it. */
    private void trigger(Canvas c, String key, String mark, int color, float edgeX, float cy, boolean primary) {
        float w = 30, h = 46;
        RectF r = new RectF(edgeX - w / 2, cy - h / 2, edgeX + w / 2, cy + h / 2);
        fill.setColor(primary ? 0xFF22324B : 0xFF141B26);
        c.drawRoundRect(r, 8, 8, fill);
        stroke.setColor(primary ? 0xFF7F9CC4 : KBD_RIM);
        stroke.setStrokeWidth(primary ? 1.5f : 1);
        c.drawRoundRect(r, 8, 8, stroke);
        text.setTypeface(Typeface.MONOSPACE);
        text.setTextSize(10);
        text.setColor(0xFFC8D4E8);
        c.drawText(key, edgeX - text.measureText(key) / 2, cy - 5, text);
        text.setTypeface(Typeface.DEFAULT_BOLD);
        text.setTextSize(15);
        text.setColor(color);
        c.drawText(mark, edgeX - text.measureText(mark) / 2, cy + 15, text);
    }
}
