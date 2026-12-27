package expo.modules.pocketdeckpad;

import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

/** The wheel's look, one value per role, as TypeScript maps it from Orca's tokens (`dial-theme.ts`). Immutable. */
final class DialTheme {
    final int veilNear, veilFar, veilSummoned, band, bandEdge, tick, hub, hubEdge, hubInk;
    final int slot, slotEdge, slotInk, slotGlyph, selected, selectedInk, pointer, badge, badgeInk;
    final int card, cardEdge, title, inset, insetEdge, lead, toneBusy, toneAttention, toneError, toneOk;
    final int detail, empty, icon, brandInk, key, keyEdge, keyInk, keyYes, keyNo, bannerTitle, bannerNote;
    final int decisionEdge, decisionBanner, decisionBannerInk, decisionSelected, decisionSelectedInk, decisionPointer;
    final int dangerEdge, dangerBanner, dangerBannerInk, dangerPointer;
    final int tuiEdge, tuiBanner, tuiBannerInk, tuiPointer;
    final int formBand, formLine, formTick, ringTitle, pill, pillEdge, pillInk, pillNextInk, pillDetail, halo;
    final int crumbs, pulse;
    final float slotRadius, cardRadius, insetRadius, keyRadius, pillRadius, badgeRadius;
    final float slotSize, badgeSize, titleSize, leadSize, detailSize, codeSize, bannerLabelSize, bannerTitleSize,
            bannerNoteSize, hubSize, crumbsSize, ringTitleSize, keySize, keyMarkSize, pillSize, pillActiveSize,
            pillDetailSize;
    final Typeface regular, strong, mono, monoStrong;

    /** Null when any role is missing or unreadable: a half-applied theme could be unreadable. */
    static DialTheme parse(String json) {
        try {
            return new DialTheme(new JSONObject(json));
        } catch (JSONException error) {
            Log.w("PocketdeckPad", "wheel theme rejected: " + error.getMessage());
            return null;
        }
    }

    private DialTheme(JSONObject theme) throws JSONException {
        JSONObject c = theme.getJSONObject("colors");
        veilNear = color(c, "veilNear");
        veilFar = color(c, "veilFar");
        veilSummoned = color(c, "veilSummoned");
        band = color(c, "band");
        bandEdge = color(c, "bandEdge");
        tick = color(c, "tick");
        hub = color(c, "hub");
        hubEdge = color(c, "hubEdge");
        hubInk = color(c, "hubInk");
        slot = color(c, "slot");
        slotEdge = color(c, "slotEdge");
        slotInk = color(c, "slotInk");
        slotGlyph = color(c, "slotGlyph");
        selected = color(c, "selected");
        selectedInk = color(c, "selectedInk");
        pointer = color(c, "pointer");
        badge = color(c, "badge");
        badgeInk = color(c, "badgeInk");
        card = color(c, "card");
        cardEdge = color(c, "cardEdge");
        title = color(c, "title");
        inset = color(c, "inset");
        insetEdge = color(c, "insetEdge");
        lead = color(c, "lead");
        toneBusy = color(c, "toneBusy");
        toneAttention = color(c, "toneAttention");
        toneError = color(c, "toneError");
        toneOk = color(c, "toneOk");
        detail = color(c, "detail");
        empty = color(c, "empty");
        icon = color(c, "icon");
        brandInk = color(c, "brandInk");
        key = color(c, "key");
        keyEdge = color(c, "keyEdge");
        keyInk = color(c, "keyInk");
        keyYes = color(c, "keyYes");
        keyNo = color(c, "keyNo");
        bannerTitle = color(c, "bannerTitle");
        bannerNote = color(c, "bannerNote");
        decisionEdge = color(c, "decisionEdge");
        decisionBanner = color(c, "decisionBanner");
        decisionBannerInk = color(c, "decisionBannerInk");
        decisionSelected = color(c, "decisionSelected");
        decisionSelectedInk = color(c, "decisionSelectedInk");
        decisionPointer = color(c, "decisionPointer");
        dangerEdge = color(c, "dangerEdge");
        dangerBanner = color(c, "dangerBanner");
        dangerBannerInk = color(c, "dangerBannerInk");
        dangerPointer = color(c, "dangerPointer");
        tuiEdge = color(c, "tuiEdge");
        tuiBanner = color(c, "tuiBanner");
        tuiBannerInk = color(c, "tuiBannerInk");
        tuiPointer = color(c, "tuiPointer");
        formBand = color(c, "formBand");
        formLine = color(c, "formLine");
        formTick = color(c, "formTick");
        ringTitle = color(c, "ringTitle");
        pill = color(c, "pill");
        pillEdge = color(c, "pillEdge");
        pillInk = color(c, "pillInk");
        pillNextInk = color(c, "pillNextInk");
        pillDetail = color(c, "pillDetail");
        halo = color(c, "halo");
        crumbs = color(c, "crumbs");
        pulse = color(c, "pulse");

        JSONObject radii = theme.getJSONObject("radii");
        slotRadius = positive(radii, "slot");
        cardRadius = positive(radii, "card");
        insetRadius = positive(radii, "inset");
        keyRadius = positive(radii, "key");
        pillRadius = positive(radii, "pill");
        badgeRadius = positive(radii, "badge");

        JSONObject sizes = theme.getJSONObject("textSizes");
        slotSize = positive(sizes, "slot");
        badgeSize = positive(sizes, "badge");
        titleSize = positive(sizes, "title");
        leadSize = positive(sizes, "lead");
        detailSize = positive(sizes, "detail");
        codeSize = positive(sizes, "code");
        bannerLabelSize = positive(sizes, "bannerLabel");
        bannerTitleSize = positive(sizes, "bannerTitle");
        bannerNoteSize = positive(sizes, "bannerNote");
        hubSize = positive(sizes, "hub");
        crumbsSize = positive(sizes, "crumbs");
        ringTitleSize = positive(sizes, "ringTitle");
        keySize = positive(sizes, "key");
        keyMarkSize = positive(sizes, "keyMark");
        pillSize = positive(sizes, "pill");
        pillActiveSize = positive(sizes, "pillActive");
        pillDetailSize = positive(sizes, "pillDetail");

        JSONObject weights = theme.getJSONObject("weights");
        int regularWeight = weight(weights, "regular"), strongWeight = weight(weights, "strong");
        Object family = theme.get("monoFamily");
        if (!(family instanceof String) || ((String) family).isEmpty()) throw new JSONException("monoFamily");
        Typeface monoBase = Typeface.create((String) family, Typeface.NORMAL);
        regular = face(Typeface.DEFAULT, regularWeight);
        strong = face(Typeface.DEFAULT, strongWeight);
        mono = face(monoBase, regularWeight);
        monoStrong = face(monoBase, strongWeight);
    }

    private static Typeface face(Typeface family, int weight) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return Typeface.create(family, weight, false);
        return Typeface.create(family, weight >= 600 ? Typeface.BOLD : Typeface.NORMAL);
    }

    private static int color(JSONObject from, String role) throws JSONException {
        Object value = from.get(role);
        if (!(value instanceof String) || !((String) value).matches("#[0-9a-fA-F]{8}")) throw new JSONException(role);
        return Color.parseColor((String) value);
    }

    private static float positive(JSONObject from, String role) throws JSONException {
        Object value = from.get(role);
        float number = value instanceof Number ? ((Number) value).floatValue() : 0;
        if (!(number > 0) || Float.isInfinite(number)) throw new JSONException(role);
        return number;
    }

    private static int weight(JSONObject from, String role) throws JSONException {
        float number = positive(from, role);
        if (number > 1000) throw new JSONException(role);
        return Math.round(number);
    }
}
