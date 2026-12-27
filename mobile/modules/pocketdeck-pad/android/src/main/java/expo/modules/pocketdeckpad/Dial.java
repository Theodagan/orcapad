package expo.modules.pocketdeckpad;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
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
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final DashPathEffect dash = new DashPathEffect(new float[]{4, 3}, 0);
    private JSONObject dial;
    private DialTheme theme;
    // A wheel form's rings (DIAL-34): each eases to its angle like the dial's ring, by its place in the list.
    private float[] rimFrom = new float[0], rimTarget = new float[0];
    private long[] rimT0 = new long[0];
    private int[] rimMs = new int[0];
    // The confirm pulse (`slotConfirm`, .42 s): the count it last played for, and when it began.
    private long pulse = -1, pulseAt = -PULSE_MS;
    private static final long PULSE_MS = 420;
    // The ring's easing: from → target over ms, started at t0.
    private float ringFrom, ringTarget;
    private long t0;
    private int ms;

    Dial() {
        stroke.setStyle(Paint.Style.STROKE);
    }

    void theme(DialTheme next) { theme = next; }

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

    /** {@code color} with its own alpha scaled by {@code opacity}. */
    private static int faded(int color, float opacity) {
        return (color & 0x00FFFFFF) | Math.round(Color.alpha(color) * opacity) << 24;
    }

    /** A theme's text size, kept inside the box the core sized. */
    private static float fit(float size, float box, float share) {
        return Math.min(size, box * share);
    }

    void draw(Canvas c, float W, float H) {
        if (dial == null || theme == null) return;
        boolean left = "left".equals(dial.optString("side"));
        float cx = (float) dial.optDouble("cx"), cy = (float) dial.optDouble("cy");
        float R = (float) dial.optDouble("radius"), band = (float) dial.optDouble("band");
        float hub = (float) dial.optDouble("hubRadius"), sr = (float) dial.optDouble("slotRadius");
        float sw = (float) dial.optDouble("slotW"), sh = (float) dial.optDouble("slotH");
        float ring = ring();
        float p = Math.min(1f, (SystemClock.uptimeMillis() - emergeAt) / (float) EMERGE_MS);
        float[] em = emerge(p);
        JSONObject summoned = dial.optJSONObject("summoned");
        Accent accent = accent(summoned);
        boolean tui = summoned != null && "tui".equals(summoned.optString("kind"));
        boolean decision = summoned != null && ("decision".equals(summoned.optString("kind"))
                || "danger".equals(summoned.optString("kind")));

        // The veil: heaviest on the dial's side, even all over for a summoned wheel; it fades in as the wheel emerges.
        float shown = 0.2f + 0.8f * (1f - (1f - p) * (1f - p));
        if (summoned != null) {
            fill.setColor(faded(theme.veilSummoned, shown));
        } else {
            fill.setShader(new LinearGradient(left ? 0 : W, 0, left ? W : 0, 0, theme.veilNear, theme.veilFar,
                    Shader.TileMode.CLAMP));
            fill.setAlpha(Math.round(255 * shown));
        }
        c.drawRect(0, 0, W, H, fill);
        fill.setShader(null);
        fill.setAlpha(255);
        if (em[0] <= 0f) return;
        // The wheel and its card grow out of the edge they open from (`transform-origin: 0 50%`).
        int layer = c.saveLayerAlpha(0, 0, W, H, Math.round(255 * em[0]));
        c.scale(em[1], em[1], left ? 0 : W, cy);

        // The ring band, its hairline edge and its ticks (every 12°, turning with the ring).
        stroke.setColor(theme.band);
        stroke.setStrokeWidth(band - 2);
        c.drawCircle(cx, cy, R - band / 2 - 1, stroke);
        stroke.setColor(accent == null ? theme.bandEdge : accent.edge);
        stroke.setStrokeWidth(summoned != null ? 1.5f : 1);
        c.drawCircle(cx, cy, R - 1, stroke);
        stroke.setColor(theme.tick);
        stroke.setStrokeWidth(1.5f);
        for (int i = 0; i < 30; i++) {
            double a = Math.toRadians(i * 12 + ring);
            float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
            c.drawLine(cx + (R - 13) * ca, cy + (R - 13) * sa, cx + (R - 5) * ca, cy + (R - 5) * sa, stroke);
        }

        // Hub, with the stick that turns it.
        fill.setColor(theme.hub);
        c.drawCircle(cx, cy, hub, fill);
        stroke.setColor(theme.hubEdge);
        stroke.setStrokeWidth(1);
        c.drawCircle(cx, cy, hub, stroke);
        text.setTypeface(theme.mono);
        text.setTextSize(fit(theme.hubSize, hub, 0.5f));
        text.setColor(theme.hubInk);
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
            slot(c, s, cx + sr * (float) Math.cos(a), cy + sr * (float) Math.sin(a), sw, sh, opacity, left, decision, tui);
        }

        // The fixed selector's pointer.
        float px = (float) dial.optDouble("pointerX"), py = (float) dial.optDouble("pointerY");
        float dir = (float) dial.optDouble("pointerDir", 1);
        path.reset();
        path.moveTo(px + dir * 6, py);
        path.lineTo(px - dir * 2, py - 6);
        path.lineTo(px - dir * 2, py + 6);
        path.close();
        fill.setColor(accent == null ? theme.pointer : accent.pointer);
        c.drawPath(path, fill);

        JSONArray rims = dial.optJSONArray("rims");
        if (rims != null) for (int i = 0; i < rims.length(); i++) rim(c, rims.optJSONObject(i), i, cx, cy);
        pulse(c);

        card(c, dial.optJSONObject("card"), left, summoned);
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
            // The band just inside the rim, 46 px.
            stroke.setColor(theme.formBand);
            stroke.setStrokeWidth(45 * k);
            c.drawCircle(cx, cy, R - 23 * k, stroke);
        }
        stroke.setColor(faded(theme.formLine, ringAlpha / 255f));
        stroke.setStrokeWidth(next ? 1 : 1.5f);
        stroke.setPathEffect(next ? dash : null);
        c.drawCircle(cx, cy, R, stroke);
        stroke.setPathEffect(null);
        // Ticks every 7°, turning with the ring (`repeating-conic-gradient`).
        stroke.setColor(faded(theme.formTick, (next ? 76 : 153) / 255f));
        stroke.setStrokeWidth(1.5f);
        for (int t = 0; t < 360; t += 7) {
            double a = Math.toRadians(t + ring);
            float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
            c.drawLine(cx + (R - 12 * k) * ca, cy + (R - 12 * k) * sa, cx + (R - 4 * k) * ca, cy + (R - 4 * k) * sa, stroke);
        }
        if (next && !r.optString("title").isEmpty()) {
            double a = Math.toRadians(r.optDouble("titleAngle") + ring);
            text.setTypeface(theme.mono);
            text.setTextSize(fit(theme.ringTitleSize, 14, 0.8f) * Math.max(k, 0.9f));
            text.setColor(theme.ringTitle);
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
        boolean sel = p.optBoolean("selected"), active = "active".equals(role), next = "next".equals(role);
        float w = (float) p.optDouble("w"), h = (float) p.optDouble("h");
        float opacity = (float) p.optDouble("opacity", 1);
        RectF box = new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
        float radius = theme.pillRadius * k;
        if (active && sel) {
            stroke.setColor(theme.halo);
            stroke.setStrokeWidth(4);
            c.drawRoundRect(box, radius, radius, stroke);
        }
        // Only the ring being turned has a filled selection; the choice made on a ring behind it is outlined.
        boolean filled = sel && active;
        fill.setColor(faded(filled ? theme.selected : theme.pill, opacity));
        c.drawRoundRect(box, radius, radius, fill);
        if (!filled) {
            stroke.setColor(faded(sel ? theme.selected : theme.pillEdge, opacity));
            stroke.setStrokeWidth(sel ? 1.5f : 1);
            stroke.setPathEffect(next ? dash : null);
            c.drawRoundRect(box, radius, radius, stroke);
            stroke.setPathEffect(null);
        }
        String label = p.optString("label"), detail = p.optString("detail");
        boolean two = active && !detail.isEmpty();
        text.setTypeface(sel ? theme.strong : theme.regular);
        text.setTextSize(fit((active ? theme.pillActiveSize : theme.pillSize) * k, h, two ? 0.34f : 0.6f));
        text.setColor(faded(filled ? theme.selectedInk : next ? theme.pillNextInk : theme.pillInk, opacity));
        float pad = (active ? 11 : 8) * k, room = w - 2 * pad;
        CharSequence l = TextUtils.ellipsize(label, text, room, TextUtils.TruncateAt.END);
        float base = two ? y - 2 * k : y + 5 * k;
        c.drawText(l, 0, l.length(), x - w / 2 + pad, base, text);
        if (two) {
            text.setTypeface(theme.regular);
            text.setTextSize(fit(theme.pillDetailSize * k, h, 0.26f));
            text.setColor(faded(filled ? theme.selectedInk : theme.pillDetail, opacity));
            CharSequence d = TextUtils.ellipsize(detail, text, room, TextUtils.TruncateAt.END);
            c.drawText(d, 0, d.length(), x - w / 2 + pad, y + 13 * k, text);
        }
    }

    /** The confirm pulse on the entry just chosen (`slotConfirm`): a halo spreading 14 px as it fades. */
    private void pulse(Canvas c) {
        float p = (SystemClock.uptimeMillis() - pulseAt) / (float) PULSE_MS;
        if (p < 0 || p >= 1) return;
        float e = 1f - (1f - p) * (1f - p);
        float x = (float) dial.optDouble("pulseX"), y = (float) dial.optDouble("pulseY");
        float w = (float) dial.optDouble("pulseW"), h = (float) dial.optDouble("pulseH"), spread = 14 * e;
        RectF r = new RectF(x - w / 2 - spread / 2, y - h / 2 - spread / 2, x + w / 2 + spread / 2, y + h / 2 + spread / 2);
        stroke.setColor(faded(theme.pulse, 0.8f * (1 - e)));
        stroke.setStrokeWidth(Math.max(1, spread));
        c.drawRoundRect(r, theme.slotRadius + spread / 2, theme.slotRadius + spread / 2, stroke);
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

    private static String glyph(String kind) {
        switch (kind) {
            case "panel": return "▣";
            case "shortcut": case "session": return "●";
            default: return "◆";
        }
    }

    private void slot(Canvas c, JSONObject s, float x, float y, float w, float h, float opacity, boolean left,
            boolean decision, boolean tui) {
        boolean sel = s.optBoolean("selected");
        RectF r = new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
        fill.setColor(faded(sel ? decision ? theme.decisionSelected : theme.selected : theme.slot, opacity));
        c.drawRoundRect(r, theme.slotRadius, theme.slotRadius, fill);
        if (!sel) {
            stroke.setColor(faded(theme.slotEdge, opacity));
            stroke.setStrokeWidth(1);
            c.drawRoundRect(r, theme.slotRadius, theme.slotRadius, stroke);
        }
        int ink = sel ? decision ? theme.decisionSelectedInk : theme.selectedInk : theme.slotInk;
        text.setTypeface(tui ? sel ? theme.monoStrong : theme.mono : sel ? theme.strong : theme.regular);
        float size = fit(theme.slotSize, h, 0.55f);
        text.setTextSize(size);
        String g = glyph(s.optString("kind"));
        Object badge = s.opt("badge");
        String b = badge instanceof Number ? String.valueOf(badge) : null;
        // `.wheel-badge.attention`: min 15 × 15, 4px side padding.
        float bw = 0;
        if (b != null) {
            text.setTextSize(fit(theme.badgeSize, 15, 0.75f));
            bw = Math.max(15, text.measureText(b) + 8);
            text.setTextSize(size);
        }
        float gw = text.measureText(g) + 6;
        float room = w - 18 - gw - (b == null ? 0 : bw + 4);
        CharSequence label = TextUtils.ellipsize(s.optString("label"), text, room, TextUtils.TruncateAt.END);
        float lw = text.measureText(label, 0, label.length());
        float base = y + 5;
        // The right dial reads from the edge inward (`.dial-right .dial-slot{flex-direction:row-reverse}`).
        float gx = left ? r.left + 9 : r.right - 9 - text.measureText(g);
        float lx = left ? r.left + 9 + gw : r.right - 9 - gw - lw;
        text.setColor(faded(sel ? ink : theme.slotGlyph, opacity));
        c.drawText(g, gx, base, text);
        text.setColor(faded(ink, opacity));
        c.drawText(label, 0, label.length(), lx, base, text);
        if (b != null) badge(c, b, left ? r.right - 9 - bw : r.left + 9, y, bw, opacity);
    }

    private void badge(Canvas c, String b, float x, float y, float w, float opacity) {
        fill.setColor(faded(theme.badge, opacity));
        c.drawRoundRect(new RectF(x, y - 7.5f, x + w, y + 7.5f), theme.badgeRadius, theme.badgeRadius, fill);
        text.setTextSize(fit(theme.badgeSize, 15, 0.75f));
        text.setTypeface(theme.strong);
        text.setColor(faded(theme.badgeInk, opacity));
        c.drawText(b, x + (w - text.measureText(b)) / 2, y + text.getTextSize() * 0.36f, text);
    }

    private void card(Canvas c, JSONObject card, boolean left, JSONObject banner) {
        if (card == null) return;
        float x = (float) card.optDouble("x"), y = (float) card.optDouble("y");
        float w = (float) card.optDouble("w"), h = (float) card.optDouble("h");
        Accent look = accent(banner);
        RectF r = new RectF(x, y, x + w, y + h);
        fill.setColor(theme.card);
        c.drawRoundRect(r, theme.cardRadius, theme.cardRadius, fill);
        stroke.setColor(look == null ? theme.cardEdge : look.edge);
        stroke.setStrokeWidth(banner != null ? 1.5f : 1);
        c.drawRoundRect(r, theme.cardRadius, theme.cardRadius, stroke);
        stroke.setStrokeWidth(1);

        // The triggers on the card's edges: validate away from the dial, dismiss next to it (D-39, Tinder-style).
        float inner = left ? x : x + w, outer = left ? x + w : x;
        trigger(c, card.optString("dismiss"), "×", theme.keyNo, inner, y + h / 2);
        trigger(c, card.optString("validate"), "✓", theme.keyYes, outer, y + h / 2);

        float pad = 34, tx = x + pad, tw = w - 2 * pad;
        float top = 0;
        // A summoned or edited wheel's banner (`.special-banner`): an icon, its purpose, the request, who asks.
        if (look != null) {
            float bh = (float) banner.optDouble("h", 62);
            RectF b = new RectF(tx - 4, y + 12, tx + tw + 4, y + 12 + bh);
            fill.setColor(look.banner);
            c.drawRoundRect(b, theme.insetRadius, theme.insetRadius, fill);
            int accent = look.ink;
            float bx = b.left + 9, bw = b.width() - 18;
            text.setTypeface(theme.strong);
            text.setTextSize(fit(theme.bannerLabelSize, 18, 0.85f));
            text.setColor(accent);
            String icon = banner.optString("icon");
            float lx = bx;
            if (!icon.isEmpty()) {
                Icons.draw(c, stroke, icon, bx, b.top + 4, 15, accent);
                lx += 20;
            }
            CharSequence l = TextUtils.ellipsize(banner.optString("label"), text, bw - (lx - bx), TextUtils.TruncateAt.END);
            c.drawText(l, 0, l.length(), lx, b.top + 17, text);
            text.setTextSize(fit(theme.bannerTitleSize, 18, 0.85f));
            text.setColor(theme.bannerTitle);
            CharSequence t = TextUtils.ellipsize(banner.optString("title"), text, bw, TextUtils.TruncateAt.END);
            c.drawText(t, 0, t.length(), bx, b.top + 35, text);
            text.setTypeface(theme.regular);
            text.setTextSize(fit(theme.bannerNoteSize, 17, 0.85f));
            text.setColor(theme.bannerNote);
            CharSequence n = TextUtils.ellipsize(banner.optString("note"), text, bw, TextUtils.TruncateAt.END);
            c.drawText(n, 0, n.length(), bx, b.top + 52, text);
            top = bh + 8;
        }
        // In a form, where it is ("Launch agent › Project"), small and muted, above the title.
        String crumbs = card.optString("crumbs");
        if (!crumbs.isEmpty()) {
            text.setTypeface(theme.mono);
            text.setTextSize(fit(theme.crumbsSize, 14, 0.8f));
            text.setColor(theme.crumbs);
            CharSequence cr = TextUtils.ellipsize("● " + crumbs, text, tw, TextUtils.TruncateAt.START);
            c.drawText(cr, 0, cr.length(), tx, y + 20, text);
            top += 12;
        }
        text.setTypeface(theme.strong);
        text.setTextSize(fit(theme.titleSize, 24, 0.75f));
        text.setColor(theme.title);
        float lead = 0;
        if (card.optBoolean("pinned")) {
            Icons.draw(c, stroke, "flag", tx, y + 20 + top, 13, theme.title);
            stroke.setStrokeWidth(1);
            lead = 18;
        }
        CharSequence title = TextUtils.ellipsize(card.optString("title"), text, tw - lead, TextUtils.TruncateAt.END);
        c.drawText(title, 0, title.length(), tx + lead, y + 32 + top, text);

        RectF pv = new RectF(tx, y + 50 + top, tx + tw, y + h - 16);
        fill.setColor(theme.inset);
        c.drawRoundRect(pv, theme.insetRadius, theme.insetRadius, fill);
        stroke.setColor(theme.insetEdge);
        c.drawRoundRect(pv, theme.insetRadius, theme.insetRadius, stroke);
        preview(c, card.optJSONObject("preview"), pv.left + 10, pv.centerY(), pv.width() - 20, pv.height());
    }

    /** What sets a summoned or edited wheel apart: its edge, pointer, banner and the banner's ink. */
    private static final class Accent {
        final int edge, pointer, banner, ink;

        Accent(int edge, int pointer, int banner, int ink) {
            this.edge = edge;
            this.pointer = pointer;
            this.banner = banner;
            this.ink = ink;
        }
    }

    /** Null for a plain wheel. An edited wheel borrows the terminal keys' accent. */
    private Accent accent(JSONObject banner) {
        if (banner == null) return null;
        switch (banner.optString("kind")) {
            case "tui":
            case "edit":
                return new Accent(theme.tuiEdge, theme.tuiPointer, theme.tuiBanner, theme.tuiBannerInk);
            case "danger":
                return new Accent(theme.dangerEdge, theme.dangerPointer, theme.dangerBanner, theme.dangerBannerInk);
            default:
                return new Accent(theme.decisionEdge, theme.decisionPointer, theme.decisionBanner,
                        theme.decisionBannerInk);
        }
    }

    private int toneColor(String t, int neutral) {
        switch (t) {
            case "busy": return theme.toneBusy;
            case "attention": return theme.toneAttention;
            case "error": return theme.toneError;
            case "ok": return theme.toneOk;
            default: return neutral;
        }
    }

    /**
     * The preview row (`.pv-rows li`): a mark (dot, brand or icon), a bold lead, in the tone's colour if it has one,
     * then a quieter detail. A lead alone is a note (regular weight); a detail alone is an empty state.
     */
    private void preview(Canvas c, JSONObject pv, float x, float cy, float w, float h) {
        if (pv == null) return;
        String mark = pv.optString("mark"), glyph = pv.optString("glyph"), tone = pv.optString("tone", "neutral");
        String lead = pv.optString("lead"), detail = pv.optString("detail");
        float end = x + w;
        switch (mark) {
            case "dot":
                fill.setColor(toneColor(tone, theme.detail));
                c.drawCircle(x + 3, cy, 3, fill);
                x += 13;
                break;
            case "brand":
                Icons.brand(c, fill, glyph, x + 3, cy - 6, 12, theme.brandInk);
                x += 25;
                break;
            case "icon":
                Icons.draw(c, stroke, glyph, x, cy - 7, 14, theme.icon);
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
            text.setTypeface(mono ? theme.mono : note ? theme.regular : theme.strong);
            text.setTextSize(fit(mono ? theme.codeSize : theme.leadSize, h, 0.45f));
            text.setColor(mono ? theme.lead : toneColor(tone, theme.lead));
            float room = detail.isEmpty() ? end - x : Math.min(end - x, w * 0.62f);
            CharSequence l = TextUtils.ellipsize(lead, text, room, TextUtils.TruncateAt.END);
            c.drawText(l, 0, l.length(), x, cy + 5, text);
            x += text.measureText(l, 0, l.length()) + 7;
        }
        if (!detail.isEmpty() && x < end) {
            text.setTypeface(theme.regular);
            text.setTextSize(fit(theme.detailSize, h, 0.4f));
            text.setColor(lead.isEmpty() ? theme.empty : theme.detail);
            CharSequence d = TextUtils.ellipsize(detail, text, end - x, TextUtils.TruncateAt.END);
            c.drawText(d, 0, d.length(), x, cy + 4, text);
        }
    }

    /** A trigger glyph straddling the card's edge: the key, and ✓ or ✕ under it. */
    private void trigger(Canvas c, String key, String mark, int color, float edgeX, float cy) {
        // No key, no trigger: nothing validates from a wheel being edited.
        if (key.isEmpty()) return;
        float w = 30, h = 46;
        RectF r = new RectF(edgeX - w / 2, cy - h / 2, edgeX + w / 2, cy + h / 2);
        fill.setColor(theme.key);
        c.drawRoundRect(r, theme.keyRadius, theme.keyRadius, fill);
        stroke.setColor(theme.keyEdge);
        stroke.setStrokeWidth(1);
        c.drawRoundRect(r, theme.keyRadius, theme.keyRadius, stroke);
        text.setTypeface(theme.mono);
        text.setTextSize(fit(theme.keySize, h, 0.25f));
        text.setColor(theme.keyInk);
        c.drawText(key, edgeX - text.measureText(key) / 2, cy - 5, text);
        text.setTypeface(theme.strong);
        text.setTextSize(fit(theme.keyMarkSize, h, 0.36f));
        text.setColor(color);
        c.drawText(mark, edgeX - text.measureText(mark) / 2, cy + 15, text);
    }
}
