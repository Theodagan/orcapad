//! What TypeScript tells the core (the contract's `PadContext` and `SummonedWheel`).

use pd_input::Side;
use serde::{Deserialize, Deserializer};

use crate::locale::Locale;
use crate::navigation::{LaunchData, SummonKind, WheelItem};

/// A side, as JSON spells it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SideName {
    /// Left.
    Left,
    /// Right.
    Right,
}

impl From<SideName> for Side {
    fn from(side: SideName) -> Self {
        match side {
            SideName::Left => Self::Left,
            SideName::Right => Self::Right,
        }
    }
}

impl From<Side> for SideName {
    fn from(side: Side) -> Self {
        match side {
            Side::Left => Self::Left,
            Side::Right => Self::Right,
        }
    }
}

/// One side panel.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct PanelState {
    /// Shown.
    pub open: bool,
    /// Its width, dp.
    #[serde(deserialize_with = "whole_dp")]
    pub width: u32,
}

// JavaScript layout widths can be fractional.
fn whole_dp<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u32, D::Error> {
    let width = f64::deserialize(deserializer)?;
    // A float to int cast saturates, so a negative or huge width stays in range.
    Ok(width.round() as u32)
}

/// Both panels and the focused one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct Panels {
    /// The left panel.
    pub left: PanelState,
    /// The right panel; `None` where there is none.
    pub right: Option<PanelState>,
    /// The side panel holding pad focus; `None` is the main pane.
    pub focused: Option<SideName>,
}

impl Default for Panels {
    fn default() -> Self {
        Self { left: PanelState { open: false, width: 0 }, right: None, focused: None }
    }
}

/// The app's state as the pad layer needs it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PadContext {
    /// The GO wheel's entries (left).
    pub go: Vec<WheelItem>,
    /// The DO wheel's entries (right).
    #[serde(rename = "do")]
    pub actions: Vec<WheelItem>,
    /// What the Launch agent form can offer.
    pub launch: Option<LaunchData>,
    /// A terminal that takes input is on screen.
    pub in_tui: bool,
    /// Start opens the keys only then.
    pub has_text_target: bool,
    /// The focused element is a permission request.
    pub request_focused: bool,
    /// The side panels.
    pub panels: Panels,
    /// Rings jump instead of easing.
    pub reduce_motion: bool,
    /// Dictation is recording: a Start tap stops it.
    #[serde(default)]
    pub recording: bool,
    /// The language of the core's own labels.
    #[serde(default)]
    pub locale: Locale,
}

/// A wheel TypeScript opens for one purpose (DIAL-20).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct SummonedWheel {
    /// Decision or TUI keys.
    pub kind: SummonKind,
    /// Which side.
    pub side: SideName,
    /// Banner title.
    pub title: String,
    /// Banner note.
    pub note: String,
    /// Its entries.
    pub items: Vec<WheelItem>,
    /// A decision on a destructive command: the warning that replaces the banner's label.
    #[serde(default)]
    pub danger: Option<String>,
}
