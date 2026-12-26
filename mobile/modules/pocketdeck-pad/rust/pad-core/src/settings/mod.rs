//! Kept settings the pad layer needs: the panel widths.

pub mod panels;

pub use panels::{PanelWidths, LEFT_WIDTH, RIGHT_WIDTH};

/// Y + ← / → panel resize step, dp: the default of Pocketdeck's `RESIZE_STEP_PX` stepper.
pub const RESIZE_STEP_PX: u32 = 24;
