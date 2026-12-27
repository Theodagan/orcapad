//! The open wheel's geometry, from Pocketdeck's `view/frame.rs`: only the dial and a form's rings. The JSON field
//! names are what `Dial.java` reads.

use serde::Serialize;

use super::wheel::Preview;
use crate::navigation::ItemKind;

/// The open wheel as the maquette draws it (`app.css` `.dial*`, IH-19): an edge dial whose ring turns under a fixed
/// selector, and a readout card beside it. Geometry is in window coordinates; the ring's angle is a target the client
/// eases to over `settle_ms`, and each slot sits at `angle + ring` on the slot circle (degrees, clockwise from 3
/// o'clock, y down), so the ring and its slots move together while the stick drags it (DIAL-27).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Dial {
    /// `left` (GO, on the left edge) or `right` (DO, on the right edge).
    pub side: &'static str,
    /// Centre, on the screen edge.
    pub cx: f32,
    /// Centre y.
    pub cy: f32,
    /// Outer radius.
    pub radius: f32,
    /// Width of the ring band, inward from the outer radius.
    pub band: f32,
    /// The hub's radius.
    pub hub_radius: f32,
    /// The hub's label: the stick that turns this wheel.
    pub hub_label: &'static str,
    /// Radius of the circle the slots' centres sit on.
    pub slot_radius: f32,
    /// Slot width.
    pub slot_w: f32,
    /// Slot height.
    pub slot_h: f32,
    /// The ring's angle to ease to, degrees.
    pub ring: f32,
    /// Easing time to `ring`, milliseconds (the click wheel's drag timing; 280 for a whole-entry step).
    pub settle_ms: u16,
    /// Degrees between two entries.
    pub step: f32,
    /// The fixed selector's pointer: its tip and which way it points (+1 right, −1 left).
    pub pointer_x: f32,
    /// Pointer y.
    pub pointer_y: f32,
    /// Pointer direction.
    pub pointer_dir: f32,
    /// The entries shown: the selected one and up to three on each side.
    pub slots: Vec<DialSlot>,
    /// The readout card.
    pub card: DialCard,
    /// How much the dial and its rings are scaled down as a form's rings stack up (1, 1, .94, .86, .78 at four
    /// levels, DIAL-34). The geometry here is already scaled; a client may scale its text by it.
    pub stack: f32,
    /// A wheel form's levels as rings outside the dial, in drawing order: the preview of the next step first (it lies
    /// beneath), then the parents innermost first, then the active one (DIAL-32, DIAL-34).
    pub rims: Vec<DialRim>,
    /// Counts validations that left the wheel open; a change plays the confirm pulse (`slotConfirm`, .42 s) on the
    /// entry just chosen, at `pulse_x`, `pulse_y` (its centre) and `pulse_w` × `pulse_h`.
    pub pulse: u32,
    /// The pulse's centre x.
    pub pulse_x: f32,
    /// Its centre y.
    pub pulse_y: f32,
    /// Its width.
    pub pulse_w: f32,
    /// Its height.
    pub pulse_h: f32,
    /// A summoned wheel's purpose and banner (DIAL-20): drawn apart, over an even veil, with an accent edge on
    /// ring and card, and the banner at the top of the card.
    pub summoned: Option<DialBanner>,
}

/// The banner of a summoned wheel, at the top of its card (`.special-banner`).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DialBanner {
    /// `decision`, `danger`, `edit` or `tui`.
    pub kind: &'static str,
    /// `DECISION`.
    pub label: String,
    /// The vector icon drawn before it.
    pub icon: &'static str,
    /// The request's title.
    pub title: String,
    /// Who asks.
    pub note: String,
    /// The banner's height; the card's title and preview sit below it.
    pub h: f32,
}

/// The banner's height on a summoned wheel's card (three lines: label, title, note).
const BANNER_H: f32 = 62.0;

/// A wheel form's level drawn as a ring outside the dial (the maquette's `.dial-rim`): its entries are pills on the
/// circle; each sits at `angle + ring` degrees (clockwise from 3 o'clock, y down), like the dial's slots.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DialRim {
    /// `parent` (a step already taken: compact, dimmed, its choice lit on the horizontal), `active` (the step the
    /// stick turns) or `next` (what the lit entry leads to: dashed, a dry run).
    pub role: &'static str,
    /// The ring's radius, from the dial's centre.
    pub radius: f32,
    /// The ring's angle to ease to, degrees.
    pub ring: f32,
    /// Easing time to `ring`, milliseconds.
    pub settle_ms: u16,
    /// The next ring's title ("Project ▸"), drawn before its first entry; empty on the other rings.
    pub title: String,
    /// Where the title sits, degrees (before `ring`).
    pub title_angle: f32,
    /// The entries shown.
    pub pills: Vec<RimPill>,
}

/// One entry on a form's ring.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RimPill {
    /// Stable while the ring turns: the ring position this pill occupies.
    pub slot: i32,
    /// Label.
    pub label: String,
    /// The second line (the active ring only).
    pub detail: String,
    /// Angle on the ring, degrees; drawn at `angle + ring`.
    pub angle: f32,
    /// Width.
    pub w: f32,
    /// Height.
    pub h: f32,
    /// Lit (the active ring) or chosen (a parent).
    pub selected: bool,
    /// Fades with the distance from the lit entry.
    pub opacity: f32,
}

/// One entry on the dial's ring.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DialSlot {
    /// Stable while the ring turns: the ring position this slot occupies (a client may key animations on it).
    pub slot: i32,
    /// Label.
    pub label: String,
    /// Menu, shortcut or panel (UXA-R60).
    pub kind: ItemKind,
    /// Under the selector (drawn filled).
    pub selected: bool,
    /// A count on the entry.
    pub badge: Option<u32>,
    /// Angle on the ring, degrees; drawn at `angle + ring`.
    pub angle: f32,
    /// Fades with the distance from the selector.
    pub opacity: f32,
}

/// The readout card beside the dial: the selected entry's title and one preview line (IH-19), with the validating
/// trigger on the edge away from the dial and the dismissing one on the edge next to it (D-39).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DialCard {
    /// Left.
    pub x: f32,
    /// Top.
    pub y: f32,
    /// Width.
    pub w: f32,
    /// Height.
    pub h: f32,
    /// The selected entry's label.
    pub title: String,
    /// Where a wheel form is ("Launch agent › Project"), drawn small above the title; empty outside a form.
    pub crumbs: String,
    /// Its kind, for the title's colour.
    pub kind: ItemKind,
    /// The preview row.
    pub preview: Preview,
    /// The trigger that validates (✓), drawn on the card's outer edge; empty while the wheel is edited.
    pub validate: &'static str,
    /// The trigger that dismisses (✕), drawn on the card's inner edge.
    pub dismiss: &'static str,
    /// The selected entry is pinned: a flag before its title.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub pinned: bool,
}

fn s(text: impl AsRef<str>) -> String {
    text.as_ref().to_owned()
}

/// Degrees between two entries on the dial (the maquette's `wheelStep`).
pub const DIAL_STEP: f32 = 24.0;

/// Degrees between two entries on a form's ring (the maquette's `rimStep`).
pub const RIM_STEP: f32 = 21.0;

/// How far apart a form's rings are (`rimGap`), and how far the first one is outside the dial.
pub const RIM_GAP: f32 = 70.0;
const RIM_FIRST: f32 = 78.0;

/// The dial's scale as a form's rings stack up (`--stack`), by the number of levels open.
fn stack_scale(levels: usize) -> f32 {
    [1.0, 1.0, 0.94, 0.86, 0.78][levels.min(4)]
}

/// The open wheel as the maquette's dial, for a window `w` wide whose body is centred at `cy` and `body_h` tall.
pub fn dial(wv: &super::wheel::WheelView, w: f32, cy: f32, body_h: f32) -> Dial {
    let left = wv.side == "left";
    let sgn = if left { 1.0 } else { -1.0 };
    let base = if left { 0.0 } else { 180.0 };
    let depth = wv.form.as_ref().map_or(0, |f| f.levels.len());
    let k = stack_scale(depth);
    // --d: min(96cqh, 440px, 118cqw), centred on the screen edge.
    let d = (0.96 * body_h).min(440.0).min(1.18 * w);
    let full = d / 2.0;
    let radius = full * k;
    let cx = if left { 0.0 } else { w };
    let slot_radius = radius - 70.0 * k;
    let (slot_w, slot_h) = (124.0 * k, 34.0 * k);
    #[allow(clippy::cast_possible_wrap, clippy::cast_possible_truncation)]
    let (n, index) = (wv.entries.len() as i32, wv.index as i32);
    let mut slots = vec![];
    for k in [0, 1, -1, 2, -2, 3, -3] {
        let j = index + k;
        // A looping ring has more than six entries (DIAL-30), so three on each side never repeat one.
        if n == 0 || (!wv.loops && !(0..n).contains(&j)) {
            continue;
        }
        #[allow(clippy::cast_sign_loss)]
        let Some(e) = wv.entries.get(j.rem_euclid(n) as usize) else {
            continue;
        };
        let slot = wv.turned.wrapping_add(k);
        #[allow(clippy::cast_precision_loss)]
        let angle = base + sgn * slot as f32 * DIAL_STEP;
        #[allow(clippy::cast_precision_loss)]
        let opacity = (1.0 - 0.24 * k.unsigned_abs() as f32).max(0.0);
        slots.push(DialSlot {
            slot,
            label: s(&e.label),
            kind: e.kind,
            selected: k == 0,
            badge: e.badge,
            angle,
            opacity,
        });
    }
    #[allow(clippy::cast_precision_loss)]
    let ring = -sgn * (wv.turned as f32 + f32::from(wv.frac_milli) / 1000.0) * DIAL_STEP;
    let selected = wv.entries.get(wv.index);
    let rims = wv.form.as_ref().map(|f| form_rims(f, full, k, base, sgn)).unwrap_or_default();
    // The confirm pulse lands on what was just chosen: the newest parent ring's choice, else the dial's selection.
    // Both rest on the horizontal.
    let (pulse_r, pulse_w, pulse_h) = match rims.iter().rev().find(|r| r.role == "parent") {
        Some(r) => r.pills.iter().find(|p| p.selected).map_or((r.radius, 0.0, 0.0), |p| (r.radius, p.w, p.h)),
        None => (slot_radius, slot_w, slot_h),
    };
    // The readout: beside the dial, vertically centred (`.dial-readout.with-preview`); with a form open it moves
    // out past the rings (`.overlay.menu-open .dial-readout`, `--card-shift`).
    let (card_w, card_h, card_x) = if depth > 0 {
        #[allow(clippy::cast_precision_loss)]
        let shift = (19.0 * depth.saturating_sub(1) as f32).min(56.0);
        let inner = (full + 200.0 + shift).min(w - 176.0);
        let card_w = (w - inner - 16.0).clamp(160.0, 340.0);
        (card_w, 118.0, if left { inner } else { w - inner - card_w })
    } else {
        let card_w = (w - radius - 36.0).clamp(160.0, 340.0);
        // A summoned wheel's banner sits above the title (`.special-banner`, 8 px under it).
        let card_h = if wv.summoned.is_some() { 104.0 + BANNER_H + 8.0 } else { 104.0 };
        (card_w, card_h, if left { radius + 22.0 } else { w - radius - 22.0 - card_w })
    };
    let (title, crumbs, preview) = match &wv.form {
        Some(f) => (s(&f.title), s(&f.crumbs), f.preview.clone()),
        None => (selected.map(|e| s(&e.label)).unwrap_or_default(), String::new(), wv.preview.clone()),
    };
    Dial {
        side: wv.side,
        cx,
        cy,
        radius,
        band: 84.0 * k,
        hub_radius: ((d - 180.0) / 2.0).min(0.22 * d).max(24.0) * k,
        hub_label: if left { "LS" } else { "RS" },
        slot_radius,
        slot_w,
        slot_h,
        ring,
        settle_ms: wv.settle_ms,
        step: DIAL_STEP,
        // `.dial-selector::after`: a small arrow just past the selector's outer end.
        pointer_x: cx + sgn * (slot_radius + 72.0 * k),
        pointer_y: cy,
        pointer_dir: sgn,
        slots,
        card: DialCard {
            x: card_x,
            y: cy - card_h / 2.0,
            w: card_w,
            h: card_h,
            title,
            crumbs,
            kind: selected.map(|e| e.kind).unwrap_or_default(),
            preview: Preview { lead: s(&preview.lead), detail: s(&preview.detail), ..preview },
            validate: wv.validate,
            dismiss: wv.dismiss,
            pinned: wv.pinned && depth == 0,
        },
        stack: k,
        rims,
        pulse: wv.pulse,
        pulse_x: cx + sgn * pulse_r,
        pulse_y: cy,
        pulse_w,
        pulse_h,
        summoned: wv.summoned.as_ref().map(|b| DialBanner {
            kind: b.kind,
            label: s(&b.label),
            icon: b.icon,
            title: s(&b.title),
            note: s(&b.note),
            h: BANNER_H,
        }),
    }
}

/// A form's levels as rings (the maquette's `renderWheelMenu`): level `i` lies `RIM_GAP` further out than level
/// `i − 1`, the first `RIM_FIRST` outside the dial; the preview of the next step is one ring beyond the active one.
/// `full` is the dial's radius before the stack scale `k`.
fn form_rims(f: &super::wheel::FormView, full: f32, k: f32, base: f32, sgn: f32) -> Vec<DialRim> {
    #[allow(clippy::cast_precision_loss)]
    let radius = |i: usize| (full + RIM_FIRST + i as f32 * RIM_GAP) * k;
    let active = f.levels.len().saturating_sub(1);
    let mut rims: Vec<DialRim> = f
        .levels
        .iter()
        .enumerate()
        .map(|(i, level)| {
            let parent = i < active;
            #[allow(clippy::cast_possible_wrap, clippy::cast_possible_truncation)]
            let (n, index) = (level.entries.len() as i32, level.index as i32);
            let mut pills = vec![];
            for j in [0, 1, -1, 2, -2, 3, -3] {
                let at = index + j;
                if n == 0 || (!level.loops && !(0..n).contains(&at)) {
                    continue;
                }
                #[allow(clippy::cast_sign_loss)]
                let Some(e) = level.entries.get(at.rem_euclid(n) as usize) else {
                    continue;
                };
                let slot = level.turned.wrapping_add(j);
                let label = s(&e.label);
                // `.dial-menu-item` (label over detail, min 150 wide) on the active ring; compact pills on a parent.
                let (w, h, detail) = if parent {
                    ((est_w(&label, 7.4) + 16.0).min(92.0), 24.0, String::new())
                } else {
                    let wide = est_w(&label, 8.2).max(est_w(&e.detail, 6.4)) + 24.0;
                    // Capped so the ring keeps clear of the card beside it; a longer label is cut short.
                    (wide.clamp(150.0, 170.0), if e.detail.is_empty() { 30.0 } else { 44.0 }, s(&e.detail))
                };
                #[allow(clippy::cast_precision_loss)]
                let opacity = match (parent, j) {
                    (true, 0) => 1.0,
                    (true, _) => 0.6,
                    (false, _) => (1.0 - 0.22 * j.unsigned_abs() as f32).max(0.0),
                };
                #[allow(clippy::cast_precision_loss)]
                pills.push(RimPill {
                    slot,
                    label,
                    detail,
                    angle: base + sgn * slot as f32 * RIM_STEP,
                    w: w * k,
                    h: h * k,
                    selected: j == 0,
                    opacity,
                });
            }
            let frac = if parent { 0.0 } else { f32::from(level.frac_milli) / 1000.0 };
            #[allow(clippy::cast_precision_loss)]
            let ring = -sgn * (level.turned as f32 + frac) * RIM_STEP;
            DialRim {
                role: if parent { "parent" } else { "active" },
                radius: radius(i),
                ring,
                settle_ms: if parent { 0 } else { level.settle_ms },
                title: String::new(),
                title_angle: 0.0,
                pills,
            }
        })
        .collect();
    // The next step's ring does not move while the active one turns (DIAL-35): its entries are centred on the
    // horizontal (an odd count shifted half a step, so none hides behind the card) and only swap in place.
    if let Some(next) = &f.next {
        let n = next.entries.len().min(7);
        #[allow(clippy::cast_precision_loss)]
        let centre = if n % 2 == 1 { (n - 1) as f32 / 2.0 + 0.5 } else { (n.max(1) - 1) as f32 / 2.0 };
        #[allow(clippy::cast_precision_loss)]
        let pills = next
            .entries
            .iter()
            .take(n)
            .enumerate()
            .map(|(i, e)| {
                let label = s(&e.label);
                RimPill {
                    slot: i as i32,
                    w: (est_w(&label, 7.4) + 18.0).min(150.0) * k,
                    h: 24.0 * k,
                    label,
                    detail: String::new(),
                    angle: base + sgn * (i as f32 - centre) * RIM_STEP,
                    selected: false,
                    opacity: 0.78,
                }
            })
            .collect();
        // First in the list, so it draws beneath the active ring's entries (the maquette's `z-index: 2`).
        rims.insert(
            0,
            DialRim {
                role: "next",
                radius: radius(f.levels.len()),
                ring: 0.0,
                settle_ms: 0,
                title: format!("{} ›", next.title.to_uppercase()),
                title_angle: base + sgn * (-centre - 1.4) * RIM_STEP,
                pills,
            },
        );
    }
    rims
}

/// Width of `text` at the Overview's 12 px type, estimated (the client measures; links and chips need a box).
fn est_w(text: &str, px_per_char: f32) -> f32 {
    #[allow(clippy::cast_precision_loss)]
    let n = text.chars().count() as f32;
    n * px_per_char
}
