//! The side panels' widths, a kept setting, and the limits Y + ← / → resizes them within (the maquette's
//! `resizePane`).

use pd_input::{Dir, Side};
use serde::{Deserialize, Serialize};

/// The share of the screen the open panels may take together.
const MAX_SHARE: f32 = 0.6;

/// The left panel's width where the user never resized it, and the narrowest it gets (dp).
pub const LEFT_WIDTH: u32 = 184;
/// The right panel's width where the user never resized it, and the narrowest it gets (dp): its tabs need it.
pub const RIGHT_WIDTH: u32 = 228;

/// The widths of the left and the right panel (dp), as the user keeps them. A screen too narrow for them shows
/// them [`PanelWidths::fitted`], without changing what is kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct PanelWidths {
    /// The left panel.
    pub left: u32,
    /// The right panel.
    pub right: u32,
}

impl Default for PanelWidths {
    fn default() -> Self {
        Self { left: LEFT_WIDTH, right: RIGHT_WIDTH }
    }
}

/// The widest one panel gets on this screen beside `other`, the other panel's width (0 when it is closed), never
/// under its own `least`.
fn max_width(screen: f32, other: u32, least: u32) -> u32 {
    // Truncation is the maquette's `floor`; a screen width is small and positive.
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let share = (screen * MAX_SHARE).floor().max(0.0) as u32;
    share.saturating_sub(other).max(least)
}

impl PanelWidths {
    /// The same widths, neither under its base width ([`LEFT_WIDTH`], [`RIGHT_WIDTH`]).
    #[must_use]
    pub fn at_least_min(self) -> Self {
        Self { left: self.left.max(LEFT_WIDTH), right: self.right.max(RIGHT_WIDTH) }
    }

    /// The widths a screen of this width draws, with the panels `shown` (left, right): each at least
    /// its base width, the open ones together at most 60 % of the screen. The right panel gives way first only
    /// down to what leaves the left one its minimum.
    #[must_use]
    pub fn fitted(self, screen: f32, shown: (bool, bool)) -> Self {
        let kept = self.at_least_min();
        let right = kept.right.min(max_width(screen, if shown.0 { LEFT_WIDTH } else { 0 }, RIGHT_WIDTH));
        let left = kept.left.min(max_width(screen, if shown.1 { right } else { 0 }, LEFT_WIDTH));
        Self { left, right }
    }

    /// The widths after Y + an arrow on the focused panel: the arrow moves the panel's inner edge by `step`, so
    /// → widens the left panel and ← the right one. `None` when nothing moves: at a limit, or for ↑ / ↓.
    #[must_use]
    pub fn resized(self, side: Side, dir: Dir, step: u32, screen: f32, shown: (bool, bool)) -> Option<Self> {
        let grow = match (side, dir) {
            (Side::Left, Dir::Right) | (Side::Right, Dir::Left) => true,
            (Side::Left, Dir::Left) | (Side::Right, Dir::Right) => false,
            (Side::Left | Side::Right, Dir::Up | Dir::Down) => return None,
        };
        // The step starts from what is on screen, not from a kept width the screen cuts.
        let drawn = self.fitted(screen, shown);
        let (width, other, least) = match side {
            Side::Left => (drawn.left, if shown.1 { drawn.right } else { 0 }, LEFT_WIDTH),
            Side::Right => (drawn.right, if shown.0 { drawn.left } else { 0 }, RIGHT_WIDTH),
        };
        let next = if grow {
            (width + step).min(max_width(screen, other, least))
        } else {
            width.saturating_sub(step).max(least)
        };
        let moved = if grow { next > width } else { next < width };
        moved.then_some(match side {
            Side::Left => Self { left: next, ..self },
            Side::Right => Self { right: next, ..self },
        })
    }
}
