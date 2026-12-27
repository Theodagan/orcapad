//! The open wheel: its entries, the selection, the ring and its turning (UXA-R18, UXA-R60, DIAL-30). The entries are
//! TypeScript's (the context); Pocketdeck's GO / DO registries are not lifted.

use pd_input::{Face, Side};
use serde::{Deserialize, Serialize};

use super::arrange::WheelSlot;
use super::form::LaunchForm;
use crate::view::wheel::Preview;

/// Item kinds, shown as color + shape + word (UXA-R60).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ItemKind {
    /// ◆ A destination.
    #[default]
    Menu,
    /// ● An action.
    Shortcut,
    /// ▣ A side panel.
    Panel,
    /// ● A session to jump to (the GO wheel on a session screen).
    Session,
}

/// The face button of a quick action (D-39).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum QuickFace {
    /// A
    A,
    /// B
    B,
    /// X
    X,
}

impl From<Face> for QuickFace {
    fn from(face: Face) -> Self {
        match face {
            Face::A => Self::A,
            Face::B => Self::B,
            Face::X => Self::X,
        }
    }
}

/// A wheel entry's quick action (DIAL-18).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Quick {
    /// A, B or X.
    pub face: QuickFace,
    /// Its legend.
    pub label: String,
}

/// What validating an entry opens instead of running it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Opens {
    /// The Launch agent wheel form (DIAL-32 … DIAL-35).
    Launch,
}

/// One wheel entry, as TypeScript sends it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct WheelItem {
    /// Stable id.
    pub id: String,
    /// Its label.
    pub label: String,
    /// Kind.
    pub kind: ItemKind,
    /// A count on the entry.
    #[serde(default)]
    pub badge: Option<u32>,
    /// The readout card's preview.
    #[serde(default)]
    pub preview: Option<Preview>,
    /// Quick actions.
    #[serde(default)]
    pub quick: Vec<Quick>,
    /// Validating opens a form.
    #[serde(default)]
    pub opens: Option<Opens>,
    /// Needs the screen: closes a held wheel (DIAL-33).
    #[serde(default)]
    pub exclusive: bool,
    /// Comes and goes (a session): follows the entry before it, and is left out of an edit.
    #[serde(default)]
    pub transient: bool,
}

/// Which wheel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WheelKind {
    /// Left: destinations and panels.
    Go,
    /// Right: actions for the current screen.
    Do,
}

/// What a summoned wheel is for (DIAL-20).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SummonKind {
    /// A pending request's decisions.
    Decision,
    /// The TUI's literal keys.
    Tui,
}

/// What a summoned wheel is for (DIAL-20): it was opened for one purpose by something other than a stick, shows only
/// that purpose's entries, and is drawn apart from the GO / DO wheels.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Summon {
    /// The purpose.
    pub kind: SummonKind,
    /// The banner's title.
    pub title: String,
    /// The banner's note.
    pub note: String,
    /// A destructive command's warning, shown in place of the banner's label.
    pub danger: Option<String>,
    /// The entries as they were sent, to arrange them again.
    pub items: Vec<WheelItem>,
}

/// Wheels with more than this many entries loop (DIAL-30).
pub const LOOP_MIN: usize = 6;

/// Where the ring sits and how it moves there: the ring follows the stick (DIAL-27), so between two whole entries it
/// rests at a fraction, and each move eases over its own duration (the click wheel's drag timing).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Ring {
    /// Whole entries turned since the wheel opened (signed, unbounded): the ring's angle, not the selection.
    pub turned: i32,
    /// Fraction of an entry the ring sits at, in thousandths (−500…500).
    pub frac_milli: i16,
    /// How long the ring eases to this position, milliseconds.
    pub settle_ms: u16,
}

/// The ease of a whole-entry turn without a stick drag (D-pad, tap): the maquette's settle.
pub const SETTLE_MS: u16 = 280;

/// An open wheel.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Wheel {
    /// Which one.
    pub kind: WheelKind,
    /// Its entries.
    pub items: Vec<WheelItem>,
    /// The selected entry.
    pub index: usize,
    /// The ring's position and motion.
    pub ring: Ring,
    /// A wheel form opened from an entry: its levels stack as outer rings (DIAL-34).
    pub form: Option<LaunchForm>,
    /// Opened by its stick, which is still pushed: validating leaves it open (DIAL-33).
    pub held: bool,
    /// Counts validations that left the wheel open: each one pulses the chosen entry (`slotConfirm`, DIAL-39).
    pub pulse: u32,
    /// Summoned for one purpose (DIAL-20): no quick actions, never refreshed from the screen.
    pub summoned: Option<Summon>,
    /// Being edited (DIAL-11): ↑ / ↓ move the selected entry, A pins it, X hides it.
    pub editing: bool,
    /// The stick that opened it came back to its centre during the edit: it closes when the edit ends.
    pub rested: bool,
}

/// Turn `index` by `n` entries of `len`: wrap when the ring loops, stop at the ends otherwise (DIAL-30). The ring
/// turns by what was applied: all of it on a loop, up to the end otherwise.
pub(super) fn turn_index(index: &mut usize, ring: &mut Ring, len: usize, loops: bool, n: i32) {
    let len = len as i64;
    if len == 0 {
        return;
    }
    let before = *index as i64;
    let next = before + i64::from(n);
    let after = if loops { next.rem_euclid(len) } else { next.clamp(0, len - 1) };
    #[allow(clippy::cast_sign_loss, clippy::cast_possible_truncation)]
    {
        *index = after as usize;
    }
    let applied = if loops { i64::from(n) } else { after - before };
    #[allow(clippy::cast_possible_truncation)]
    let applied = applied as i32;
    ring.turned = ring.turned.wrapping_add(applied);
}

impl Wheel {
    /// A wheel at rest on `index`.
    #[must_use]
    pub fn new(kind: WheelKind, items: Vec<WheelItem>, index: usize) -> Self {
        Self {
            kind,
            index: index.min(items.len().saturating_sub(1)),
            items,
            ring: Ring::default(),
            form: None,
            held: false,
            pulse: 0,
            summoned: None,
            editing: false,
            rested: false,
        }
    }

    /// Whose arrangement its entries follow; `None` for a request's decisions, which are not the user's to arrange.
    #[must_use]
    pub fn slot(&self) -> Option<WheelSlot> {
        match (self.summoned.as_ref().map(|s| s.kind), self.kind) {
            (Some(SummonKind::Decision), _) => None,
            (Some(SummonKind::Tui), WheelKind::Go) => Some(WheelSlot::Keys(Side::Left)),
            (Some(SummonKind::Tui), WheelKind::Do) => Some(WheelSlot::Keys(Side::Right)),
            (None, WheelKind::Go) => Some(WheelSlot::Go),
            (None, WheelKind::Do) => Some(WheelSlot::Do),
        }
    }

    /// The ring turns by `delta` whole entries under an entry that keeps the selector while it moves (DIAL-11).
    pub fn slide(&mut self, delta: i32) {
        self.ring = Ring { turned: self.ring.turned.wrapping_add(delta), frac_milli: 0, settle_ms: SETTLE_MS };
    }

    /// The ring sits between entries while the stick drags it (frac −0.5…0.5), easing over `settle_ms`.
    pub fn drag(&mut self, frac: f64, settle_ms: f64) {
        let form = self.form.take();
        self.drag_active(frac, settle_ms);
        self.form = form;
    }

    /// Whether the ring wraps.
    #[must_use]
    pub fn loops(&self) -> bool {
        self.items.len() > LOOP_MIN
    }

    /// Turn by `n` entries: wrap when it loops, stop at the ends otherwise (DIAL-30).
    pub fn turn(&mut self, n: i32) {
        let loops = self.loops();
        turn_index(&mut self.index, &mut self.ring, self.items.len(), loops, n);
    }

    /// A whole-entry turn that lands exactly on an entry (D-pad, tap; DIAL-27).
    pub fn step(&mut self, n: i32) {
        self.turn(n);
        self.ring.frac_milli = 0;
        self.ring.settle_ms = SETTLE_MS;
    }

    /// The selected entry.
    #[must_use]
    pub fn selected(&self) -> Option<&WheelItem> {
        self.items.get(self.index)
    }

    /// What the stick and the D-pad turn: the form's active level when a form is open, else the ring
    /// (entries, selected, loops).
    #[must_use]
    pub fn active(&self) -> (usize, usize, bool) {
        match self.form.as_ref().and_then(LaunchForm::active) {
            Some(level) => (level.entries.len(), level.index, level.loops()),
            None => (self.items.len(), self.index, self.loops()),
        }
    }

    /// Turn what is active by `n` entries (the stick).
    pub fn turn_active(&mut self, n: i32) {
        match self.form.as_mut().and_then(LaunchForm::active_mut) {
            Some(level) => level.turn(n),
            None => self.turn(n),
        }
    }

    /// A whole-entry step of what is active (D-pad, tap).
    pub fn step_active(&mut self, n: i32) {
        match self.form.as_mut().and_then(LaunchForm::active_mut) {
            Some(level) => level.step(n),
            None => self.step(n),
        }
    }

    /// Where the active ring sits while the stick drags it.
    pub fn drag_active(&mut self, frac: f64, settle_ms: f64) {
        #[allow(clippy::cast_possible_truncation)]
        let milli = (frac.clamp(-0.5, 0.5) * 1000.0).round() as i16;
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let ms = settle_ms.clamp(0.0, 2000.0).round() as u16;
        let ring = match self.form.as_mut().and_then(LaunchForm::active_mut) {
            Some(level) => &mut level.ring,
            None => &mut self.ring,
        };
        ring.frac_milli = milli;
        ring.settle_ms = ms;
    }
}
