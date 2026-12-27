//! The JSON protocol: one request, one reply (`mobile/src/pad/ARCHITECTURE.md`).

use pd_input::{Button, RawEvent, Side};
use serde::{Deserialize, Serialize};

use crate::context::{PadContext, SideName, SummonedWheel};
use crate::navigation::{Arrangements, QuickFace};
use crate::view::frame::Dial;

/// A button, as JSON spells it.
#[derive(Debug, Clone, Copy, Deserialize)]
pub enum ButtonName {
    A,
    B,
    X,
    Y,
    Up,
    Down,
    Left,
    Right,
    L1,
    R1,
    L3,
    R3,
    Start,
    Select,
}

impl From<ButtonName> for Button {
    fn from(name: ButtonName) -> Self {
        match name {
            ButtonName::A => Self::A,
            ButtonName::B => Self::B,
            ButtonName::X => Self::X,
            ButtonName::Y => Self::Y,
            ButtonName::Up => Self::Up,
            ButtonName::Down => Self::Down,
            ButtonName::Left => Self::Left,
            ButtonName::Right => Self::Right,
            ButtonName::L1 => Self::L1,
            ButtonName::R1 => Self::R1,
            ButtonName::L3 => Self::L3,
            ButtonName::R3 => Self::R3,
            ButtonName::Start => Self::Start,
            ButtonName::Select => Self::Select,
        }
    }
}

/// A raw input event; values are clamped as Pocketdeck's bridge clamps them.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(untagged)]
pub enum InputEvent {
    Button { button: ButtonName, pressed: bool },
    Trigger { trigger: SideName, value: f64 },
    Stick { stick: SideName, x: f64, y: f64 },
}

impl From<InputEvent> for RawEvent {
    fn from(event: InputEvent) -> Self {
        match event {
            InputEvent::Button { button, pressed } => Self::Button { button: button.into(), pressed },
            InputEvent::Trigger { trigger, value } => {
                Self::Trigger { side: trigger.into(), value: value.clamp(0.0, 1.0) }
            }
            InputEvent::Stick { stick, x, y } => {
                Self::Stick { side: Side::from(stick), x: x.clamp(-1.0, 1.0), y: y.clamp(-1.0, 1.0) }
            }
        }
    }
}

/// A touch on the wheel.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TouchAction {
    Open,
    Close,
    Turn,
    Validate,
    Dismiss,
}

/// What the native module or TypeScript asks.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum CoreRequest {
    Input {
        event: InputEvent,
        /// Uptime, ms.
        t: f64,
    },
    Tick {
        t: f64,
    },
    /// Holds no timer, so its `t` is not read.
    Touch {
        action: TouchAction,
        side: SideName,
        #[serde(default)]
        steps: i32,
    },
    Viewport {
        width: f32,
        height: f32,
    },
    Context {
        context: Box<PadContext>,
    },
    Summon {
        wheel: Option<SummonedWheel>,
    },
    /// The stored arrangement, once TypeScript has read it.
    Arrange {
        arrangements: Arrangements,
    },
    Reset,
}

/// Haptics to play.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PadEffect {
    Tick,
    Pulse,
}

/// A D-pad or scroll direction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PadDir {
    Up,
    Down,
    Left,
    Right,
}

/// Which panels a toggle moves.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PanelSides {
    Left,
    Right,
    Both,
}

/// A decision a trigger chord arms.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum PadDecision {
    Deny,
    AllowOnce,
}

/// Whether the open wheel can be or is being edited.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EditState {
    Editable,
    Editing,
}

/// What the hint strip says about an edit.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WheelEditStatus {
    pub wheel: Option<EditState>,
    /// The selected entry is pinned.
    pub pinned: bool,
    /// The entry just hidden, while Y + X brings it back.
    pub undo: Option<String>,
    /// Hiding was refused: too few entries would stay.
    pub hide_refused: bool,
}

/// What TypeScript carries out.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type")]
pub enum PadIntent {
    #[serde(rename = "wheel.run")]
    WheelRun { id: String },
    #[serde(rename = "wheel.quick")]
    WheelQuick { id: String, face: QuickFace },
    #[serde(rename = "wheel.launch")]
    WheelLaunch { host: String, workspace: String, agent: Option<String> },
    #[serde(rename = "nav.move")]
    NavMove { dir: PadDir },
    #[serde(rename = "nav.back")]
    NavBack,
    #[serde(rename = "act.primary")]
    ActPrimary,
    #[serde(rename = "act.secondary")]
    ActSecondary,
    #[serde(rename = "act.dismiss")]
    ActDismiss,
    #[serde(rename = "item.prev")]
    ItemPrev,
    #[serde(rename = "item.next")]
    ItemNext,
    #[serde(rename = "scroll")]
    Scroll { dir: PadDir, pull: f64 },
    #[serde(rename = "scroll.stop")]
    ScrollStop { dir: PadDir },
    #[serde(rename = "panel.focus")]
    PanelFocus { side: SideName },
    #[serde(rename = "panel.toggle")]
    PanelToggle { side: PanelSides },
    #[serde(rename = "panel.width")]
    PanelWidth { side: SideName, width: u32 },
    #[serde(rename = "keys.toggle")]
    KeysToggle,
    #[serde(rename = "dictation.toggle")]
    DictationToggle,
    #[serde(rename = "mic.stop")]
    MicStop,
    #[serde(rename = "jump.prev")]
    JumpPrev,
    #[serde(rename = "jump.next")]
    JumpNext,
    #[serde(rename = "jump.end")]
    JumpEnd,
    #[serde(rename = "request.arm")]
    RequestArm { decision: PadDecision },
    #[serde(rename = "agent.stop.arm")]
    AgentStopArm,
    #[serde(rename = "focusMode.toggle")]
    FocusModeToggle,
    #[serde(rename = "tui.keys")]
    TuiKeys { side: SideName },
    #[serde(rename = "tui.esc")]
    TuiEsc,
    #[serde(rename = "tui.enter")]
    TuiEnter,
    #[serde(rename = "wheel.arranged")]
    WheelArranged { arrangements: Box<Arrangements> },
    #[serde(rename = "wheel.edit")]
    WheelEdit { status: WheelEditStatus },
}

/// The answer to one request.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoreReply {
    /// The dial differs from the last reply's.
    pub redraw: bool,
    /// The open wheel, drawn; `None` when closed or before the viewport is known.
    pub dial: Option<Dial>,
    pub wheel_open: bool,
    /// Send a tick at this uptime, ms.
    pub next_deadline: Option<u64>,
    pub effects: Vec<PadEffect>,
    pub intents: Vec<PadIntent>,
    /// A rejected request; nothing changed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}
