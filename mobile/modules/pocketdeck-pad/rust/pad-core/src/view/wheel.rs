//! The open wheel as data: its entries around the ring, the selected one, where the ring sits, the readout card
//! (title and one preview row, IH-19), and which triggers decide (D-39).

use serde::{Deserialize, Serialize};

use super::Tone;
use crate::locale::Locale;
use crate::navigation::{
    Agent, Arrangements, FormEntry, FormLevel, ItemKind, LaunchForm, Step, Summon, SummonKind, Wheel, WheelKind,
    WheelSlot,
};

/// The readout card's preview of the selected entry: the maquette's first preview row (`.pv-rows li`, as the
/// handheld card shows it): a mark, a bold lead in the accent colour (or its tone's), then a muted detail. A lead
/// alone is a note (`.pv-note`, regular weight); a detail alone is an empty state (`.pv-empty`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Preview {
    /// `""` (none), `"dot"`, `"brand"` or `"icon"`.
    pub mark: String,
    /// The brand or icon name.
    pub glyph: String,
    /// The dot's and the lead's colour; neutral is the accent.
    pub tone: Tone,
    /// The bold lead.
    pub lead: String,
    /// The muted rest of the line.
    pub detail: String,
    /// The lead is verbatim text drawn in monospace (a request's exact command, DIAL-9).
    pub mono: bool,
}

impl Preview {
    /// A note: one accent line.
    #[must_use]
    pub fn note(text: String) -> Self {
        Self { lead: text, ..Self::default() }
    }

    /// An empty state: one muted line.
    #[must_use]
    pub fn empty(text: String) -> Self {
        Self { detail: text, ..Self::default() }
    }

    /// A row: a mark, a lead and a detail.
    #[must_use]
    pub fn row(mark: &str, glyph: &str, tone: Tone, lead: String, detail: String) -> Self {
        Self { mark: mark.to_owned(), glyph: glyph.to_owned(), tone, lead, detail, mono: false }
    }
}

/// One wheel entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WheelEntry {
    /// Stable id.
    pub key: String,
    /// Label.
    pub label: String,
    /// Kind: color + shape + word (UXA-R60).
    pub kind: ItemKind,
    /// Under the fixed selector.
    pub selected: bool,
    /// A count to show on the entry (requests waiting…), when there is one.
    pub badge: Option<u32>,
}

/// The open wheel.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WheelView {
    /// `left` (GO) or `right` (DO).
    pub side: &'static str,
    /// Entries in ring order.
    pub entries: Vec<WheelEntry>,
    /// The ring wraps (DIAL-30).
    pub loops: bool,
    /// The trigger that validates: the opposite one (INV-6); empty while the wheel is edited.
    pub validate: &'static str,
    /// The trigger that dismisses: the same-side one.
    pub dismiss: &'static str,
    /// The selected entry's position in the ring.
    pub index: usize,
    /// Whole entries the ring has turned since it opened (its angle, not the selection).
    pub turned: i32,
    /// Fraction of an entry the ring sits at while the stick drags it, in thousandths (−500…500).
    pub frac_milli: i16,
    /// How long the ring eases to where it now sits, milliseconds.
    pub settle_ms: u16,
    /// The readout card's preview of the selected entry.
    pub preview: Preview,
    /// The wheel form opened from an entry, its levels as outer rings (DIAL-32 … DIAL-35).
    pub form: Option<FormView>,
    /// Counts validations that left the wheel open: a change pulses the chosen entry (`slotConfirm`).
    pub pulse: u32,
    /// A wheel summoned for one purpose, or being edited: its banner, and the look that sets it apart (DIAL-20).
    pub summoned: Option<SummonView>,
    /// The selected entry is pinned at the top (DIAL-11).
    pub pinned: bool,
}

/// The banner of a summoned wheel (`.special-banner`): what it is for (a flag and `DECISION`), the request's title, and a
/// note (`Claude asks · only this request's decisions`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SummonView {
    /// `decision` (amber), `danger` (a destructive command), `edit` (a wheel being edited, DIAL-11) or `tui`
    /// (monospace slots: the TUI keys, D-65).
    pub kind: &'static str,
    /// `DECISION`.
    pub label: String,
    /// The icon drawn before the label (`flag`, `keyboard`, `sliders`, `warning`): vector, never a font glyph that may draw as a box.
    pub icon: &'static str,
    /// The request's title.
    pub title: String,
    /// Who asks, and that only this request's decisions are on the ring.
    pub note: String,
}

/// One entry on a form's ring.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RimEntry {
    /// Stable key.
    pub key: String,
    /// Label.
    pub label: String,
    /// A second, smaller line (the active ring only draws it).
    pub detail: String,
}

/// One level of a form, as a ring.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RimView {
    /// The step's name ("Project").
    pub title: String,
    /// Its entries in ring order.
    pub entries: Vec<RimEntry>,
    /// The lit (or chosen) entry.
    pub index: usize,
    /// The ring wraps (DIAL-30).
    pub loops: bool,
    /// Whole entries the ring has turned since the level opened.
    pub turned: i32,
    /// Fraction of an entry the ring sits at while the stick drags it, in thousandths.
    pub frac_milli: i16,
    /// How long the ring eases to where it sits, milliseconds.
    pub settle_ms: u16,
}

/// An open wheel form.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FormView {
    /// Where the form is: "Launch agent › Project".
    pub crumbs: String,
    /// The levels opened so far, innermost first: the parents, then the active one (DIAL-34).
    pub levels: Vec<RimView>,
    /// What the lit entry leads to, one ring further out: a dry run (DIAL-32).
    pub next: Option<RimView>,
    /// The lit entry's label, the readout's title.
    pub title: String,
    /// The lit entry's preview line.
    pub preview: Preview,
}

/// A known agent's display name and brand mark; others show as they are named.
pub(crate) fn agent_name(id: &str) -> (String, &'static str) {
    match id {
        "claude" => ("Claude".to_owned(), "claude"),
        "codex" => ("Codex".to_owned(), "codex"),
        "opencode" => ("OpenCode".to_owned(), "opencode"),
        "build" => ("Build".to_owned(), "opencode"),
        "plan" => ("Plan".to_owned(), "opencode"),
        other => (other.to_owned(), ""),
    }
}

fn agent_label(agent: &Agent, text: Locale) -> String {
    match agent {
        Agent::Named(a) => agent_name(a).0,
        Agent::HostDefault => text.form_agent_default().to_owned(),
    }
}

fn step_title(step: Step, text: Locale) -> String {
    match step {
        Step::Agent => text.wheel_launch_agent(),
        Step::Project => text.form_step_project(),
        Step::Workspace => text.form_step_workspace(),
        Step::Options => text.form_step_options(),
    }
    .to_owned()
}

fn entry(e: &FormEntry, text: Locale) -> RimEntry {
    let (label, detail) = match e {
        FormEntry::Agent(a) => (agent_label(a, text), String::new()),
        FormEntry::Project { name, workspaces } => (name.clone(), text.form_workspaces(*workspaces)),
        FormEntry::Workspace { name, branch, .. } => (name.clone(), branch.clone().unwrap_or_default()),
        FormEntry::Start => (text.form_start().to_owned(), text.form_start_detail().to_owned()),
    };
    RimEntry { key: e.key(), label, detail }
}

fn rim(level: &FormLevel, text: Locale) -> RimView {
    RimView {
        title: step_title(level.step, text),
        entries: level.entries.iter().map(|e| entry(e, text)).collect(),
        index: level.index,
        loops: level.loops(),
        turned: level.ring.turned,
        frac_milli: level.ring.frac_milli,
        settle_ms: level.ring.settle_ms,
    }
}

/// The readout's preview of a form's lit entry: what it is, and what comes next.
fn form_preview(form: &LaunchForm, text: Locale) -> Preview {
    let Some(lit) = form.active().and_then(FormLevel::selected) else {
        return Preview::default();
    };
    match lit {
        FormEntry::Agent(Agent::Named(a)) => {
            let (name, brand) = agent_name(a);
            let mark = if brand.is_empty() { "" } else { "brand" };
            Preview::row(mark, brand, Tone::Neutral, name, text.form_pv_agent().to_owned())
        }
        FormEntry::Agent(Agent::HostDefault) => Preview::note(text.form_pv_agent_default().to_owned()),
        FormEntry::Project { name, workspaces } => {
            Preview::row("icon", "folder", Tone::Neutral, name.clone(), text.form_workspaces(*workspaces))
        }
        FormEntry::Workspace { name, branch, .. } => {
            Preview::row("icon", "folder", Tone::Neutral, name.clone(), branch.clone().unwrap_or_default())
        }
        FormEntry::Start => {
            let chosen: Vec<&FormEntry> = form.levels.iter().filter_map(FormLevel::selected).collect();
            let agent = chosen.iter().find_map(|e| match e {
                FormEntry::Agent(a) => Some(agent_label(a, text)),
                FormEntry::Project { .. } | FormEntry::Workspace { .. } | FormEntry::Start => None,
            });
            let place: Vec<String> = chosen
                .iter()
                .filter_map(|e| match e {
                    FormEntry::Project { name, .. } | FormEntry::Workspace { name, .. } => Some(name.clone()),
                    FormEntry::Agent(_) | FormEntry::Start => None,
                })
                .collect();
            Preview::note(text.form_pv_start(&agent.unwrap_or_default(), &place.join(" / ")))
        }
    }
}

/// An open form as rings and a readout.
fn form_view(form: &LaunchForm, text: Locale) -> FormView {
    let levels: Vec<RimView> = form.levels.iter().map(|l| rim(l, text)).collect();
    let crumbs = levels.iter().map(|l| l.title.clone()).collect::<Vec<_>>().join(" › ");
    let lit = form.active().and_then(FormLevel::selected);
    FormView {
        crumbs,
        levels,
        next: form.preview().map(|l| rim(&l, text)),
        title: lit.map(|e| entry(e, text).label).unwrap_or_default(),
        preview: form_preview(form, text),
    }
}

/// Build the wheel view.
#[must_use]
pub fn wheel(w: &Wheel, text: Locale, arranged: &Arrangements, edited: &EditNews) -> WheelView {
    let left = w.kind == WheelKind::Go;
    let slot = w.slot();
    let pinned = slot.zip(w.selected()).is_some_and(|(slot, item)| arranged.of(slot).is_pinned(&item.id));
    let summoned = match slot.filter(|_| w.editing) {
        Some(slot) => Some(edit_banner(slot, pinned, arranged.of(slot).hidden.len(), edited, text)),
        None => w.summoned.as_ref().map(|s| banner(s, text)),
    };
    WheelView {
        side: if left { "left" } else { "right" },
        entries: w
            .items
            .iter()
            .enumerate()
            .map(|(i, item)| WheelEntry {
                key: item.id.clone(),
                label: item.label.clone(),
                kind: item.kind,
                selected: i == w.index,
                badge: item.badge,
            })
            .collect(),
        loops: w.loops(),
        // Nothing runs from a wheel being edited.
        validate: match (w.editing, left) {
            (true, _) => "",
            (false, true) => "R2",
            (false, false) => "L2",
        },
        dismiss: if left { "L2" } else { "R2" },
        index: w.index,
        turned: w.ring.turned,
        frac_milli: w.ring.frac_milli,
        settle_ms: w.ring.settle_ms,
        preview: w.selected().and_then(|item| item.preview.clone()).unwrap_or_default(),
        form: w.form.as_ref().map(|f| form_view(f, text)),
        pulse: w.pulse,
        summoned,
        pinned,
    }
}

/// A summoned wheel's banner (DIAL-20): a flag and `DECISION` (a warning for a destructive command), or a keyboard and
/// `TUI KEYS`.
fn banner(summon: &Summon, text: Locale) -> SummonView {
    let (kind, label, icon) = match (summon.kind, &summon.danger) {
        (SummonKind::Decision, Some(danger)) => ("danger", danger.as_str(), "warning"),
        (SummonKind::Decision, None) => ("decision", text.wheel_decision(), "flag"),
        (SummonKind::Tui, _) => ("tui", text.wheel_tui_keys(), "keyboard"),
    };
    SummonView { kind, label: label.to_owned(), icon, title: summon.title.clone(), note: summon.note.clone() }
}

/// What the last edit of the open wheel led to.
#[derive(Debug, Clone, Default)]
pub struct EditNews {
    /// The entry just hidden, while it is offered back.
    pub undo: Option<String>,
    /// Too few entries would have stayed.
    pub hide_refused: bool,
}

/// The banner of a wheel being edited (DIAL-11): what the pad does now. The wheel covers the hint strip, so it says so
/// here. The terminal keys keep their own look.
fn edit_banner(slot: WheelSlot, pinned: bool, hidden: usize, edited: &EditNews, text: Locale) -> SummonView {
    let note = match &edited.undo {
        _ if edited.hide_refused => text.wheel_hide_last().to_owned(),
        Some(entry) => text.wheel_edit_undo(entry),
        None => text.wheel_edit_done(hidden),
    };
    SummonView {
        kind: if matches!(slot, WheelSlot::Keys(_)) { "tui" } else { "edit" },
        label: text.wheel_edit().to_owned(),
        icon: "sliders",
        title: text.wheel_edit_keys(pinned).to_owned(),
        note,
    }
}
