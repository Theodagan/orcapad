//! The slice of app state the recognisers and bindings need (controller-contract §7: conditions are evaluated
//! against state passed in, never by calling into the app).

use crate::types::Side;

/// What the app tells the input core with every event. A plain snapshot: the input core never calls back.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Ctx {
    /// The open wheel, if any.
    pub wheel: Option<WheelCtx>,
    /// The on-screen keys are open (split keys on a single-screen handheld, own keys on the Deck).
    pub keys_open: bool,
    /// A text target exists: a draft, a dialog field or a focused field (PAD-7).
    pub has_text_target: bool,
    /// Dictation is recording.
    pub recording: bool,
    /// An undo toast is showing (PAD-14).
    pub undo_toast: bool,
    /// The focused view is a terminal's screen that takes input (TUI): L3 + R3 open the key wheels, Y + L2 / R2
    /// write Escape / Enter.
    pub in_tui: bool,
    /// The Deck's edge strips are on screen (UXA-R33).
    pub strips_visible: bool,
    /// The right panel has no tab on this screen: a Y + R1 hold toggles nothing, so it is not felt.
    pub no_right_panel: bool,
    /// What holds pad focus.
    pub focus: FocusCtx,
}

/// What holds pad focus, as far as bindings care.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct FocusCtx {
    /// A side panel is the focused pane, and which one. `None` is the main pane.
    pub side_panel: Option<Side>,
    /// The focused element is a permission request that offers Deny and Allow once.
    pub on_request: bool,
    /// A file or diff view is focused.
    pub file_view: bool,
    /// The source-control list is focused, and its host can stage whole files (D-41).
    pub source_control: bool,
    /// The focused action is a remote write (push, merge): A confirms it by a hold, never a press (D-54).
    pub hold_confirm: bool,
}

/// The open wheel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WheelCtx {
    /// Which side it belongs to: its stick turns it, the opposite trigger validates, the same-side one dismisses.
    pub side: Side,
    /// Entries on the ring (or on the open sub-wheel level).
    pub len: usize,
    /// The selected entry.
    pub index: usize,
    /// Whether the ring wraps (more than 6 entries, DIAL-30).
    pub loops: bool,
    /// It is being edited (DIAL-11): ↑ / ↓ move the selected entry, and the stick may rest without closing it.
    pub editing: bool,
}
