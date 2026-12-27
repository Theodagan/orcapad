//! Intents and effects: the only output of the input core (controller-contract §6, §10).

use crate::types::{Dir, Face, Side};

/// What the user meant. The app core resolves it against the focus zones (overlay > wheel > keys > focused pane >
/// screen); the UI never interprets raw input.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Intent {
    /// D-pad: move focus inside the focused pane (NAV-11).
    NavMove(Dir),
    /// Y + B: last screen (PAD-11). B alone never navigates.
    NavBack,
    /// A: primary action of the focused element.
    ActPrimary,
    /// X: secondary action of the focused element.
    ActSecondary,
    /// B: dismiss an overlay or mode, or leave a sub-view.
    ActDismiss,
    /// L1: previous item of the focused area.
    ItemPrev,
    /// R1: next item of the focused area.
    ItemNext,
    /// L2 / R2: scroll the focused pane. Sent on every change of the pull while it registers; the app turns the
    /// pull into speed (PAD-15).
    Scroll {
        /// `Up` for L2, `Down` for R2.
        dir: Dir,
        /// The pull, `trigger_register`…1.
        pull: f64,
    },
    /// The trigger was released: let the scroll decay.
    ScrollStop(Dir),
    /// Y + L1 / R1 tap: focus that side's panel, opening it if closed (INV-2).
    PanelFocus(Side),
    /// Y + L1 / R1 hold: open or close that side's panel.
    PanelToggle(Side),
    /// Y + L1 + R1 hold: toggle both panels as a pair.
    PanelToggleBoth,
    /// Y + ← / →: resize the focused side panel one step that way.
    PanelResize(Dir),
    /// The stick left its dead zone: open that side's wheel. `from_strip` on the Deck, where rotation opens the
    /// wheel on the strip's item.
    WheelOpen {
        /// GO (left) or DO (right).
        side: Side,
        /// Opened by rotating from a Deck strip.
        from_strip: bool,
    },
    /// Turn the wheel by this many entries (negative is backwards).
    WheelTurn(i32),
    /// Where the ring sits between two entries (−0.5…0.5) and how long to animate there. Visual only.
    WheelDrag {
        /// Fraction of an entry.
        frac: f64,
        /// Animation duration, milliseconds.
        settle_ms: f64,
    },
    /// The opposite trigger: run the selected entry (INV-6).
    WheelValidate,
    /// The same-side trigger: dismiss the wheel, or step back one level in a nested one.
    WheelDismiss,
    /// A / B / X in a wheel: the selected entry's quick action (D-39).
    WheelQuick(Face),
    /// Y + X in a wheel: edit it, or stop editing it (DIAL-11).
    WheelEdit,
    /// ↑ / ↓ while editing a wheel: move the selected entry (−1 up, +1 down).
    WheelMove(i32),
    /// The stick that opened the wheel is back at its centre while the wheel is edited: it stays open.
    WheelRest,
    /// Close the wheel without running anything: the stick returned to centre, or Y + B.
    WheelClose,
    /// Deck: a straight ↑ / ↓ push moves that side's strip (−1 up, +1 down).
    StripMove(Side, i32),
    /// Deck: L3 / R3 runs the strip's selected item.
    StripRun(Side),
    /// Start tap where there is a text target: open or close the keys.
    KeysToggle,
    /// Start hold: toggle dictation.
    DictationToggle,
    /// Start tap while recording: stop the microphone.
    MicStop,
    /// Keys open: D-pad steps key by key.
    KeysMove(Dir),
    /// Keys open: a stick points at a key of its half (KEY-10). Centre returns to the anchor.
    KeysStick {
        /// Which half.
        side: Side,
        /// Horizontal axis.
        x: f64,
        /// Vertical axis.
        y: f64,
    },
    /// Keys open: A types the focused key.
    KeysType,
    /// Keys open: L2 / R2 types the selected key of that half.
    KeysTypeSide(Side),
    /// Keys open: B deletes the previous word.
    KeysDeleteWord,
    /// Keys open: X shifts.
    KeysShift,
    /// Keys open: L1 / R1 move the caret (−1, +1).
    KeysCaret(i32),
    /// Keys open: L3 / R3 type a space.
    KeysSpace,
    /// Y + L2 elsewhere (not in the TUI): jump to the start of the message above (a conversation).
    JumpPrev,
    /// Y + R2 elsewhere: jump to the start of the next message; past the last one, to the end.
    JumpNext,
    /// Y + ↓: the focused pane scrolls to its end (a conversation follows it again).
    JumpEnd,
    /// Y + ↑: fold or unfold the question the conversation waits on (SES-24).
    QuestionFold,
    /// Y + L2 in a file or diff view: previous hunk (or note).
    HunkPrev,
    /// Y + R2 in a file or diff view: next hunk (or note).
    HunkNext,
    /// Y + R2 in source control: stage the whole file (D-41).
    FileStage,
    /// Y + L2 in source control: unstage the whole file.
    FileUnstage,
    /// Y + L2 / R2 on a request: arm the review of that decision. A confirmation follows; nothing is decided by
    /// this alone (INV-9).
    RequestArm(Decision),
    /// Y + Select hold: arm "stop the agent". A confirmation follows.
    AgentStopArm,
    /// A pressed on a remote write (push, merge): the hold to confirm began; the UI draws its progress ring.
    HoldStart,
    /// A held for the whole confirm hold: carry out the focused remote write (D-54).
    HoldConfirm,
    /// A released before the hold completed: nothing happens.
    HoldCancel,
    /// Y + X while an undo toast shows.
    Undo,
    /// Select: focus mode.
    FocusModeToggle,
    /// TUI: L3 + R3 open the key wheel on the side clicked first (DIAL-6).
    TuiKeys(Side),
    /// TUI: Y + L2 writes Escape (SCR-11; bare L2 scrolls the TUI as everywhere).
    TuiEsc,
    /// TUI: Y + R2 writes Enter.
    TuiEnter,
}

/// The two decisions a trigger chord can arm.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    /// Y + L2.
    Deny,
    /// Y + R2.
    AllowOnce,
}

/// A request to the shell. The shell performs it, or skips it silently where the platform cannot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Effect {
    /// A light tick: a wheel detent.
    HapticTick,
    /// A firm pulse: a panel toggle, an armed decision, an armed stop.
    HapticPulse,
}

/// One output of a step.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Output {
    /// For the app core.
    Intent(Intent),
    /// For the shell.
    Effect(Effect),
}

impl From<Intent> for Output {
    fn from(intent: Intent) -> Self {
        Self::Intent(intent)
    }
}

impl From<Effect> for Output {
    fn from(effect: Effect) -> Self {
        Self::Effect(effect)
    }
}
