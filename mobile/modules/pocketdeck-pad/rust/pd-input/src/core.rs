//! The input core: `step(event, now, ctx) -> outputs` (controller-contract §2).
//!
//! Buttons, the Y chord layer, Start, triggers and the two sticks. Pure: time arrives with each call, and holds
//! fire when the shell sends a `Tick` at `next_deadline()`.

use crate::config::Timings;
use crate::ctx::Ctx;
use crate::intent::{Decision, Effect, Intent, Output};
use crate::stick::Stick;
use crate::types::{Button, Dir, RawEvent, Side};

/// A control held under a hold timer.
#[derive(Debug, Clone, Copy)]
struct Held {
    down_ms: u64,
    /// Its hold already fired, so its release is not a tap.
    fired: bool,
}

#[derive(Debug, Clone, Copy, Default)]
struct Trigger {
    /// Released since its last discrete action (or never pulled): it may fire one.
    ready: bool,
    scrolling: bool,
}

/// The input core. One per app.
#[derive(Debug, Clone)]
pub struct InputCore {
    timings: Timings,
    /// Bitmask of the buttons that are down.
    down: u16,
    /// L1 / R1 pressed while Y was held: a panel chord in progress.
    shoulders: [Option<Held>; 2],
    /// Start pressed (tap: keys, hold: dictation).
    start: Option<Held>,
    /// Select pressed while Y was held (hold: stop the agent).
    select: Option<Held>,
    /// A pressed on a remote write: the hold to confirm (D-54).
    confirm: Option<Held>,
    triggers: [Trigger; 2],
    sticks: [Stick; 2],
    /// What each stick last reported while the keys were open. Clients poll the sticks every frame (DIAL-36), but
    /// the split keys are a directional selector: re-reporting the same push would re-select the same key sixty
    /// times a second and redraw for each. The wheel needs the heartbeat; the keys only need the changes.
    keys_stick: [(f64, f64); 2],
}

impl Default for InputCore {
    fn default() -> Self {
        Self::new(Timings::default())
    }
}

impl InputCore {
    /// An input core with these timings.
    #[must_use]
    pub fn new(timings: Timings) -> Self {
        Self {
            timings,
            down: 0,
            shoulders: [None; 2],
            start: None,
            select: None,
            confirm: None,
            triggers: [Trigger { ready: true, scrolling: false }; 2],
            sticks: [Stick::default(), Stick::default()],
            keys_stick: [(0.0, 0.0); 2],
        }
    }

    /// The timings in use.
    #[must_use]
    pub fn timings(&self) -> &Timings {
        &self.timings
    }

    /// Replace the timings (Settings › Controls).
    pub fn set_timings(&mut self, timings: Timings) {
        self.timings = timings;
    }

    /// Whether a button is down.
    #[must_use]
    pub fn is_down(&self, button: Button) -> bool {
        self.down & button.bit() != 0
    }

    /// When the next hold can fire. The shell sends a `Tick` then.
    #[must_use]
    pub fn next_deadline(&self) -> Option<u64> {
        let chord = self.timings.chord_hold_ms;
        let pending = |held: &Option<Held>, after: u64| held.filter(|h| !h.fired).map(|h| h.down_ms + after);
        let y = self.is_down(Button::Y);
        [
            pending(&self.shoulders[0], chord).filter(|_| y),
            pending(&self.shoulders[1], chord).filter(|_| y),
            pending(&self.select, chord).filter(|_| y),
            pending(&self.start, self.timings.start_hold_ms),
            pending(&self.confirm, self.timings.confirm_hold_ms),
        ]
        .into_iter()
        .flatten()
        .min()
    }

    /// Feed one raw event. `now_ms` is a monotonic time from the shell; `ctx` is the app state at this instant.
    pub fn step(&mut self, event: RawEvent, now_ms: u64, ctx: &Ctx) -> Vec<Output> {
        let mut out = Vec::new();
        self.fire_holds(now_ms, ctx, &mut out);
        match event {
            RawEvent::Tick => {}
            RawEvent::Button { button, pressed: true } => {
                if !self.is_down(button) {
                    self.down |= button.bit();
                    self.press(button, now_ms, ctx, &mut out);
                }
            }
            RawEvent::Button { button, pressed: false } => {
                if self.is_down(button) {
                    self.down &= !button.bit();
                    self.release(button, ctx, &mut out);
                }
            }
            RawEvent::Trigger { side, value } => self.trigger(side, value, ctx, &mut out),
            RawEvent::Stick { side, x, y } => {
                if ctx.keys_open {
                    if self.keys_stick[side.index()] != (x, y) {
                        self.keys_stick[side.index()] = (x, y);
                        out.push(Intent::KeysStick { side, x, y }.into());
                    }
                } else {
                    self.keys_stick[side.index()] = (x, y);
                    self.sticks[side.index()].step(side, (x, y), now_ms, ctx, &self.timings, &mut out);
                }
            }
        }
        out
    }

    /// Holds whose time has come (UXA-R29: the hold fires at the threshold, the tap on release).
    fn fire_holds(&mut self, now: u64, ctx: &Ctx, out: &mut Vec<Output>) {
        let chord = self.timings.chord_hold_ms;
        let due = |held: &Option<Held>, after: u64| held.is_some_and(|h| !h.fired && now >= h.down_ms + after);

        if self.is_down(Button::Y) {
            let (left, right) = (self.shoulders[0], self.shoulders[1]);
            match (left, right) {
                // Both shoulders held: they toggle the panels as a pair, once the later one has been held long enough.
                (Some(l), Some(r)) if !l.fired && !r.fired => {
                    if now >= l.down_ms.max(r.down_ms) + chord {
                        out.push(Intent::PanelToggleBoth.into());
                        out.push(Effect::HapticPulse.into());
                        self.shoulders.iter_mut().flatten().for_each(|h| h.fired = true);
                    }
                }
                _ => {
                    for side in [Side::Left, Side::Right] {
                        let other_pending = self.shoulders[side.opposite().index()].is_some_and(|h| !h.fired);
                        if due(&self.shoulders[side.index()], chord) && !other_pending {
                            out.push(Intent::PanelToggle(side).into());
                            // A panel the screen does not have is not felt: the app says so with a notice.
                            if !(side == Side::Right && ctx.no_right_panel) {
                                out.push(Effect::HapticPulse.into());
                            }
                            self.shoulders[side.index()].iter_mut().for_each(|h| h.fired = true);
                        }
                    }
                }
            }
            if due(&self.select, chord) {
                out.push(Intent::AgentStopArm.into());
                out.push(Effect::HapticPulse.into());
                self.select.iter_mut().for_each(|h| h.fired = true);
            }
        }
        if due(&self.confirm, self.timings.confirm_hold_ms) {
            out.push(Intent::HoldConfirm.into());
            out.push(Effect::HapticPulse.into());
            self.confirm.iter_mut().for_each(|h| h.fired = true);
        }
        if due(&self.start, self.timings.start_hold_ms) {
            out.push(Intent::DictationToggle.into());
            self.start.iter_mut().for_each(|h| h.fired = true);
        }
    }

    fn press(&mut self, button: Button, now: u64, ctx: &Ctx, out: &mut Vec<Output>) {
        let held = Some(Held { down_ms: now, fired: false });
        match button {
            // INV-1: Y alone does nothing, on press or on release.
            Button::Y => {}
            // Start works with or without Y: tap on release, hold at the threshold.
            Button::Start => self.start = held,
            _ if self.is_down(Button::Y) => self.press_chord(button, held, ctx, out),
            _ => self.press_plain(button, now, ctx, out),
        }
    }

    /// The Y layer (controller-contract §5.2). Y + a control with no chord does nothing (PAD-9).
    fn press_chord(&mut self, button: Button, held: Option<Held>, ctx: &Ctx, out: &mut Vec<Output>) {
        match button {
            Button::L1 => self.shoulders[0] = held,
            Button::R1 => self.shoulders[1] = held,
            Button::Select => self.select = held,
            Button::Left | Button::Right if ctx.wheel.is_none() && ctx.focus.side_panel.is_some() => {
                let dir = if button == Button::Left { Dir::Left } else { Dir::Right };
                out.push(Intent::PanelResize(dir).into());
            }
            Button::Down if ctx.wheel.is_none() && !ctx.keys_open => out.push(Intent::JumpEnd.into()),
            Button::Up if ctx.wheel.is_none() && !ctx.keys_open => out.push(Intent::QuestionFold.into()),
            Button::B => out.push(if ctx.wheel.is_some() { Intent::WheelClose } else { Intent::NavBack }.into()),
            // Hiding an entry offers Undo while the wheel is still edited; B leaves the edit (PAD-14).
            Button::X if ctx.undo_toast && ctx.wheel.is_none_or(|w| w.editing) => out.push(Intent::Undo.into()),
            Button::X if ctx.wheel.is_some() => out.push(Intent::WheelEdit.into()),
            _ => {}
        }
    }

    /// Single buttons, by zone: wheel, then keys, then the focused pane and screen (the app resolves the rest).
    fn press_plain(&mut self, button: Button, now: u64, ctx: &Ctx, out: &mut Vec<Output>) {
        if let Some(wheel) = ctx.wheel {
            if let Some(face) = button.face() {
                out.push(Intent::WheelQuick(face).into());
            } else if wheel.editing && matches!(button, Button::Up | Button::Down) {
                self.sticks.iter_mut().for_each(Stick::snap);
                out.push(Intent::WheelMove(if button == Button::Up { -1 } else { 1 }).into());
            } else if let Some(dir) = button.dir() {
                // D-pad turns land exactly on an entry (DIAL-27).
                self.sticks.iter_mut().for_each(Stick::snap);
                out.push(Intent::WheelTurn(if matches!(dir, Dir::Up | Dir::Left) { -1 } else { 1 }).into());
                out.push(Effect::HapticTick.into());
            }
            // INV-7: stick clicks never select. Shoulders and Select do nothing in a wheel.
            return;
        }
        if ctx.keys_open {
            let intent = match button {
                Button::A => Some(Intent::KeysType),
                Button::B => Some(Intent::KeysDeleteWord),
                Button::X => Some(Intent::KeysShift),
                Button::L1 => Some(Intent::KeysCaret(-1)),
                Button::R1 => Some(Intent::KeysCaret(1)),
                Button::L3 | Button::R3 => Some(Intent::KeysSpace),
                _ => button.dir().map(Intent::KeysMove),
            };
            out.extend(intent.map(Output::from));
            return;
        }
        // A on a remote write is a hold to confirm, never a press (D-54).
        if button == Button::A && ctx.focus.hold_confirm {
            self.confirm = Some(Held { down_ms: now, fired: false });
            out.push(Intent::HoldStart.into());
            return;
        }
        let intent = match button {
            Button::A => Some(Intent::ActPrimary),
            Button::X => Some(Intent::ActSecondary),
            Button::B => Some(Intent::ActDismiss),
            Button::L1 => Some(Intent::ItemPrev),
            Button::R1 => Some(Intent::ItemNext),
            Button::Select => Some(Intent::FocusModeToggle),
            Button::L3 | Button::R3 => {
                let side = if button == Button::L3 { Side::Left } else { Side::Right };
                let other = if button == Button::L3 { Button::R3 } else { Button::L3 };
                if ctx.in_tui {
                    // Both clicked: the one clicked first picks the side (DIAL-6).
                    self.is_down(other).then_some(Intent::TuiKeys(side.opposite()))
                } else {
                    ctx.strips_visible.then_some(Intent::StripRun(side))
                }
            }
            _ => button.dir().map(Intent::NavMove),
        };
        out.extend(intent.map(Output::from));
    }

    fn release(&mut self, button: Button, ctx: &Ctx, out: &mut Vec<Output>) {
        match button {
            Button::L1 | Button::R1 => {
                let side = if button == Button::L1 { Side::Left } else { Side::Right };
                // A chord that began under Y ends as a chord: the tap fires on release unless its hold already did.
                if let Some(held) = self.shoulders[side.index()].take() {
                    if !held.fired {
                        out.push(Intent::PanelFocus(side).into());
                    }
                }
            }
            Button::Select => self.select = None,
            Button::A => {
                if self.confirm.take().is_some_and(|h| !h.fired) {
                    out.push(Intent::HoldCancel.into());
                }
            }
            Button::Start => {
                if let Some(held) = self.start.take() {
                    if !held.fired {
                        if ctx.recording {
                            out.push(Intent::MicStop.into());
                        } else if ctx.has_text_target || ctx.keys_open {
                            out.push(Intent::KeysToggle.into());
                        }
                    }
                }
            }
            _ => {}
        }
    }

    /// L2 / R2. They scroll, always (INV-8), the TUI too (SCR-11); other meanings only in a wheel, with the keys
    /// open, or with Y (in the TUI, Y + L2 / R2 write Escape / Enter).
    fn trigger(&mut self, side: Side, value: f64, ctx: &Ctx, out: &mut Vec<Output>) {
        let t = &self.timings;
        let dir = if side == Side::Left { Dir::Up } else { Dir::Down };
        let y = self.down & Button::Y.bit() != 0;
        let discrete = y || ctx.wheel.is_some() || ctx.keys_open;
        let state = &mut self.triggers[side.index()];

        if value < t.trigger_release {
            state.ready = true;
        }
        if discrete {
            if state.scrolling {
                state.scrolling = false;
                out.push(Intent::ScrollStop(dir).into());
            }
            let threshold = if ctx.wheel.is_some() && !y { t.trigger_validate } else { t.trigger_press };
            if !state.ready || value < threshold {
                return;
            }
            state.ready = false;
            let left = side == Side::Left;
            if y {
                if ctx.wheel.is_some() {
                    // No Y + trigger chord inside a wheel.
                } else if ctx.focus.on_request {
                    out.push(Intent::RequestArm(if left { Decision::Deny } else { Decision::AllowOnce }).into());
                    out.push(Effect::HapticPulse.into());
                } else if ctx.focus.file_view {
                    out.push(if left { Intent::HunkPrev } else { Intent::HunkNext }.into());
                } else if ctx.focus.source_control {
                    out.push(if left { Intent::FileUnstage } else { Intent::FileStage }.into());
                } else if ctx.in_tui {
                    out.push(if left { Intent::TuiEsc } else { Intent::TuiEnter }.into());
                } else {
                    out.push(if left { Intent::JumpPrev } else { Intent::JumpNext }.into());
                }
            } else if let Some(wheel) = ctx.wheel {
                // INV-6: the opposite trigger validates, the same-side trigger dismisses.
                out.push(if side == wheel.side { Intent::WheelDismiss } else { Intent::WheelValidate }.into());
            } else if ctx.keys_open {
                out.push(Intent::KeysTypeSide(side).into());
            }
            return;
        }

        if value >= t.trigger_register {
            state.scrolling = true;
            // A trigger pulled to scroll must be released before it can validate a wheel that opens under it.
            if value >= t.trigger_release {
                state.ready = false;
            }
            out.push(Intent::Scroll { dir, pull: value.min(1.0) }.into());
        } else if state.scrolling {
            state.scrolling = false;
            out.push(Intent::ScrollStop(dir).into());
        }
    }
}
