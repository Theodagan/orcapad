package expo.modules.pocketdeckpad;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

import java.util.HashMap;
import java.util.Map;

/**
 * The maquette's icon set (its inline SVGs, a 24 × 24 grid drawn with a rounded 1.6 stroke), parsed once from the same
 * path data so the glyphs are the maquette's own. The core names an icon on a cell; this only draws it.
 */
final class Icons {
    private static final Map<String, String> DATA = new HashMap<>();
    private static final Map<String, Path> PATHS = new HashMap<>();

    static {
        DATA.put("gauge", "M4 15a8 8 0 1 1 16 0M12 15l4-5M4 19h16");
        DATA.put("chat", "M3 4h18v13H8l-5 4ZM7 8h10M7 12h7");
        DATA.put("folder", "M3 6h7l2 3h9v11H3ZM3 6V4h6l2 2");
        DATA.put("message", "M3 4h18v13H8l-5 4ZM7 8h10M7 12h7");
        DATA.put("files", "M7 3h9l4 4v14H7ZM3 7v13M15 3v6h5M10 12h7m-7 4h7");
        DATA.put("plus", "M12 4v16M4 12h16");
        DATA.put("expand", "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5");
        DATA.put("shield", "M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7ZM12 8v5m0 3v.1");
        DATA.put("sliders", "M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4");
        DATA.put("bell", "M6 16V11a6 6 0 0 1 12 0v5l2 2H4ZM10 20a2 2 0 0 0 4 0");
        DATA.put("fork", "M4 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 7v1a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V7M12 12v5");
        DATA.put("board", "M3 4h5v16H3ZM10 4h5v11h-5ZM17 4h4v8h-4Z");
        DATA.put("home", "M3 10 12 3l9 7v10h-6v-7H9v7H3Z");
        DATA.put("close", "m5 5 14 14M19 5 5 19");
        DATA.put("keyboard", "M2 5h20v14H2ZM6 9h1m4 0h1m4 0h1M6 13h1m4 0h1m4 0h1M7 16h10");
        DATA.put("link", "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1");
        DATA.put("desktop", "M3 4h18v12H3ZM8 20h8M12 16v4");
        DATA.put("mic", "M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8");
        DATA.put("dot", "M12 11v2");
        // Fold marks, drawn bare at the left of a row.
        DATA.put("chevron-right", "m9 5 7 7-7 7");
        DATA.put("chevron-down", "m5 9 7 7 7-7");
        // The decision banner's flag and the legend's hold mark, drawn as vectors (font glyphs came out as boxes).
        DATA.put("flag", "M5 21V3M5 4h13l-3 5 3 5H5");
        // A destructive command's banner.
        DATA.put("warning", "M12 3 2 20h20ZM12 10v4m0 3v.1");
        DATA.put("play", "M7 5l12 7-12 7Z");
        // A pull request (D-55): two branches joined by an arrow.
        DATA.put("pr", "M6 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM6 9v12M18 15a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM18 15V8a3 3 0 0 0-3-3h-4m2-2-2 2 2 2");
        DATA.put("branch", "M6 3v12a4 4 0 0 0 4 4h6M16 5v6a4 4 0 0 1-4 4H6M3 3a3 3 0 1 0 6 0m4 2a3 3 0 1 0 6 0m-6 14a3 3 0 1 0 6 0");
    }

    private Icons() {}

    /** Draws {@code name} in a {@code size} square at (x, y), stroked with {@code paint}'s colour. */
    static void draw(Canvas c, Paint paint, String name, float x, float y, float size, int color) {
        Path path = path(name);
        if (path == null) return;
        float s = size / 24f;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        paint.setColor(color);
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        paint.setStrokeWidth(2f); // the maquette's 1.6, a touch heavier for a handheld screen
        c.drawPath(path, paint);
        c.restore();
    }

    private static Path path(String name) {
        Path p = PATHS.get(name);
        if (p == null && DATA.containsKey(name)) {
            p = parse(DATA.get(name));
            PATHS.put(name, p);
        }
        return p;
    }

    // ---- a small SVG path parser: M L H V C A Z, absolute and relative ----

    private static Path parse(String d) {
        Path path = new Path();
        int[] at = {0};
        char cmd = 0;
        float x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0; // px, py: the last cubic control point, for S
        boolean cubic;
        while (true) {
            skip(d, at);
            if (at[0] >= d.length()) break;
            char ch = d.charAt(at[0]);
            if (Character.isLetter(ch)) {
                cmd = ch;
                at[0]++;
                if (cmd == 'Z' || cmd == 'z') {
                    path.close();
                    x = sx;
                    y = sy;
                    continue;
                }
            }
            boolean rel = Character.isLowerCase(cmd);
            cubic = false;
            switch (Character.toUpperCase(cmd)) {
                case 'M': {
                    float nx = num(d, at) + (rel ? x : 0), ny = num(d, at) + (rel ? y : 0);
                    path.moveTo(nx, ny);
                    x = sx = nx;
                    y = sy = ny;
                    cmd = rel ? 'l' : 'L'; // further pairs are line-tos
                    break;
                }
                case 'L': {
                    float nx = num(d, at) + (rel ? x : 0), ny = num(d, at) + (rel ? y : 0);
                    path.lineTo(nx, ny);
                    x = nx;
                    y = ny;
                    break;
                }
                case 'H': {
                    float nx = num(d, at) + (rel ? x : 0);
                    path.lineTo(nx, y);
                    x = nx;
                    break;
                }
                case 'V': {
                    float ny = num(d, at) + (rel ? y : 0);
                    path.lineTo(x, ny);
                    y = ny;
                    break;
                }
                case 'C': {
                    float ox = rel ? x : 0, oy = rel ? y : 0;
                    float x1 = num(d, at) + ox, y1 = num(d, at) + oy, x2 = num(d, at) + ox, y2 = num(d, at) + oy;
                    float nx = num(d, at) + ox, ny = num(d, at) + oy;
                    path.cubicTo(x1, y1, x2, y2, nx, ny);
                    px = x2;
                    py = y2;
                    cubic = true;
                    x = nx;
                    y = ny;
                    break;
                }
                case 'S': {
                    float ox = rel ? x : 0, oy = rel ? y : 0;
                    float x2 = num(d, at) + ox, y2 = num(d, at) + oy, nx = num(d, at) + ox, ny = num(d, at) + oy;
                    path.cubicTo(2 * x - px, 2 * y - py, x2, y2, nx, ny);
                    px = x2;
                    py = y2;
                    cubic = true;
                    x = nx;
                    y = ny;
                    break;
                }
                case 'A': {
                    float rx = num(d, at), ry = num(d, at), rot = num(d, at);
                    boolean large = flag(d, at), sweep = flag(d, at);
                    float nx = num(d, at) + (rel ? x : 0), ny = num(d, at) + (rel ? y : 0);
                    arc(path, x, y, rx, ry, rot, large, sweep, nx, ny);
                    x = nx;
                    y = ny;
                    break;
                }
                default:
                    return path;
            }
            if (!cubic) {
                px = x;
                py = y;
            }
        }
        return path;
    }

    private static void skip(String d, int[] at) {
        while (at[0] < d.length() && (d.charAt(at[0]) == ' ' || d.charAt(at[0]) == ',')) at[0]++;
    }

    private static float num(String d, int[] at) {
        skip(d, at);
        int s = at[0], i = s;
        if (i < d.length() && (d.charAt(i) == '-' || d.charAt(i) == '+')) i++;
        boolean dot = false;
        while (i < d.length()) {
            char ch = d.charAt(i);
            if (ch >= '0' && ch <= '9') i++;
            else if (ch == '.' && !dot) { dot = true; i++; }
            else break;
        }
        at[0] = i;
        return Float.parseFloat(d.substring(s, i));
    }

    /** An arc flag is a single 0 or 1, possibly written without a separator ("a8 8 0 1 1 16 0"). */
    private static boolean flag(String d, int[] at) {
        skip(d, at);
        return d.charAt(at[0]++) == '1';
    }

    /** SVG endpoint arc → centre arc (SVG 1.1 implementation notes F.6.5), appended with {@link Path#arcTo}. */
    private static void arc(Path path, float x1, float y1, float rx, float ry, float rotDeg, boolean large, boolean sweep, float x2, float y2) {
        if (rx == 0 || ry == 0 || (x1 == x2 && y1 == y2)) {
            path.lineTo(x2, y2);
            return;
        }
        rx = Math.abs(rx);
        ry = Math.abs(ry);
        double phi = Math.toRadians(rotDeg), cos = Math.cos(phi), sin = Math.sin(phi);
        double dx = (x1 - x2) / 2.0, dy = (y1 - y2) / 2.0;
        double x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
        double lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
        if (lambda > 1) {
            double k = Math.sqrt(lambda);
            rx *= k;
            ry *= k;
        }
        double num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
        double den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
        double coef = (large == sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
        double cxp = coef * (rx * y1p / ry), cyp = coef * -(ry * x1p / rx);
        double cx = cos * cxp - sin * cyp + (x1 + x2) / 2.0, cy = sin * cxp + cos * cyp + (y1 + y2) / 2.0;
        double th1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx);
        double th2 = Math.atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx);
        double delta = th2 - th1;
        if (sweep && delta < 0) delta += 2 * Math.PI;
        else if (!sweep && delta > 0) delta -= 2 * Math.PI;
        // arcTo works on an axis-aligned oval; every arc here has no rotation.
        path.arcTo(new RectF((float) (cx - rx), (float) (cy - ry), (float) (cx + rx), (float) (cy + ry)),
                (float) Math.toDegrees(th1), (float) Math.toDegrees(delta));
    }

    // ---- agent brand marks: the maquette's AGENT_BRANDS (data.js), filled, in their own colours ----
    // A brand colour of 0 is a one-colour mark: it takes the theme's ink, so it reads in light and dark.

    /** One filled path of a brand mark; colour 0 means the brand's colour. */
    private static final class Mark {
        final String d;
        final int color;
        final boolean evenOdd;
        Path path;
        Mark(String d, int color, boolean evenOdd) { this.d = d; this.color = color; this.evenOdd = evenOdd; }
    }

    private static final class Brand {
        final int color;
        final float vx, vy, vw, vh;
        final Mark[] marks;
        Brand(int color, float vx, float vy, float vw, float vh, Mark[] marks) {
            this.color = color; this.vx = vx; this.vy = vy; this.vw = vw; this.vh = vh; this.marks = marks;
        }
    }

    private static final Map<String, Brand> BRANDS = new HashMap<>();

    static {
        BRANDS.put("claude", new Brand(0xFFD97757, 0.0f, 0.0f, 24.0f, 24.0f, new Mark[]{new Mark("m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z", 0, false)}));
        BRANDS.put("codex", new Brand(0, 0.0f, 0.0f, 24.0f, 24.0f, new Mark[]{new Mark("M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z", 0, false)}));
        BRANDS.put("opencode", new Brand(0, 96.0f, 64.0f, 320.0f, 384.0f, new Mark[]{new Mark("M320 224V352H192V224H320Z", 0xFF5A5858, false), new Mark("M384 416H128V96H384V416ZM320 160H192V352H320V160Z", 0, true)}));
    }

    /** Whether {@code name} is a brand mark. */
    static boolean isBrand(String name) { return BRANDS.containsKey(name); }

    /** Draws brand {@code name} filled, fitted in a {@code size} square at (x, y). */
    static void brand(Canvas c, Paint paint, String name, float x, float y, float size, int ink) {
        Brand b = BRANDS.get(name);
        if (b == null) return;
        float s = size / Math.max(b.vw, b.vh);
        paint.setStyle(Paint.Style.FILL);
        c.save();
        c.translate(x + (size - b.vw * s) / 2, y + (size - b.vh * s) / 2);
        c.scale(s, s);
        c.translate(-b.vx, -b.vy);
        for (Mark m : b.marks) {
            if (m.path == null) {
                m.path = parse(m.d);
                m.path.setFillType(m.evenOdd ? Path.FillType.EVEN_ODD : Path.FillType.WINDING);
            }
            paint.setColor(m.color != 0 ? m.color : b.color != 0 ? b.color : ink);
            c.drawPath(m.path, paint);
        }
        c.restore();
    }
}
