//! Logical controls (controller-contract §3.1).

/// Left or right: a stick, its wheel, a trigger, a side panel.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Side {
    /// Left stick, GO wheel, L2, left panel.
    Left,
    /// Right stick, DO wheel, R2, right panel.
    Right,
}

impl Side {
    /// The other side.
    #[must_use]
    pub fn opposite(self) -> Self {
        match self {
            Self::Left => Self::Right,
            Self::Right => Self::Left,
        }
    }

    pub(crate) fn index(self) -> usize {
        match self {
            Self::Left => 0,
            Self::Right => 1,
        }
    }
}

/// A D-pad direction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Dir {
    /// ↑
    Up,
    /// ↓
    Down,
    /// ←
    Left,
    /// →
    Right,
}

/// A face button that can carry a wheel quick action. Y is never one (INV-1).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Face {
    /// A
    A,
    /// B
    B,
    /// X
    X,
}

/// Every digital control.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Button {
    /// Primary action.
    A,
    /// Dismiss. Never navigates (INV-4).
    B,
    /// Secondary action.
    X,
    /// The modifier, and nothing else (INV-1).
    Y,
    /// D-pad ↑
    Up,
    /// D-pad ↓
    Down,
    /// D-pad ←
    Left,
    /// D-pad →
    Right,
    /// Left shoulder.
    L1,
    /// Right shoulder.
    R1,
    /// Left stick click. Never selects (INV-7).
    L3,
    /// Right stick click. Never selects (INV-7).
    R3,
    /// Start.
    Start,
    /// Select / View.
    Select,
}

impl Button {
    pub(crate) fn bit(self) -> u16 {
        1 << (self as u16)
    }

    pub(crate) fn dir(self) -> Option<Dir> {
        match self {
            Self::Up => Some(Dir::Up),
            Self::Down => Some(Dir::Down),
            Self::Left => Some(Dir::Left),
            Self::Right => Some(Dir::Right),
            _ => None,
        }
    }

    pub(crate) fn face(self) -> Option<Face> {
        match self {
            Self::A => Some(Face::A),
            Self::B => Some(Face::B),
            Self::X => Some(Face::X),
            _ => None,
        }
    }
}

/// One raw input, as the shell reports it. Time travels with the call to `step`, never from a clock.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum RawEvent {
    /// A button went down or up.
    Button {
        /// Which button.
        button: Button,
        /// Down (`true`) or up.
        pressed: bool,
    },
    /// A trigger's pull, 0…1. A digital trigger reports 0 or 1.
    Trigger {
        /// L2 (`Left`) or R2 (`Right`).
        side: Side,
        /// The pull.
        value: f64,
    },
    /// A stick's position, each axis −1…1 (y grows downward, as gamepads report it).
    Stick {
        /// Which stick.
        side: Side,
        /// Horizontal axis.
        x: f64,
        /// Vertical axis.
        y: f64,
    },
    /// Time passed. The shell sends one at `next_deadline()` so holds can fire.
    Tick,
}
