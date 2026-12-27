//! The zones that route intents, lifted from Pocketdeck's `navigation/ui.rs`: the wheel first, then the panels,
//! then the screen. Precedence: **wheel > panels > screen**. What the app itself owns there (routes, focus, the
//! keys, armed confirmations) is TypeScript's here, so it is sent on as a [`PadIntent`].

use pd_input::{Ctx, Decision, Dir, Effect, Face, FocusCtx, Intent, Side, WheelCtx};

use super::arrange::{Arrangements, WheelSlot};
use super::form::LaunchForm;
use super::wheel::{Opens, QuickFace, Summon, SummonKind, Wheel, WheelItem, WheelKind};
use crate::context::{PadContext, SideName, SummonedWheel};
use crate::protocol::{PadDecision, PadDir, PadIntent, PanelSides};
use crate::settings::{PanelWidths, RESIZE_STEP_PX};

/// What the zones hand back.
#[derive(Debug, Clone, PartialEq)]
pub enum UiEffect {
    /// For TypeScript.
    Send(PadIntent),
    /// Haptics.
    Feedback(Effect),
}

/// How long a hidden entry is offered back (ms).
const UNDO_MS: u64 = 5_000;

/// The entry just hidden, offered back.
#[derive(Debug, Clone)]
pub struct Undo {
    slot: WheelSlot,
    id: String,
    /// What the hint strip names.
    pub label: String,
    /// When the offer ends, input time.
    pub until: u64,
}

/// What the pad layer knows and shows.
#[derive(Debug, Clone, Default)]
pub struct Ui {
    /// The app's last word.
    pub context: PadContext,
    /// The open wheel.
    pub wheel: Option<Wheel>,
    /// How the user arranged each wheel (DIAL-11).
    pub arranged: Arrangements,
    /// The offer on show.
    pub undo: Option<Undo>,
    /// The last intent was a hide that would have left too few entries.
    pub hide_refused: bool,
}

const fn dir(dir: Dir) -> PadDir {
    match dir {
        Dir::Up => PadDir::Up,
        Dir::Down => PadDir::Down,
        Dir::Left => PadDir::Left,
        Dir::Right => PadDir::Right,
    }
}

fn kind_of(side: Side) -> WheelKind {
    match side {
        Side::Left => WheelKind::Go,
        Side::Right => WheelKind::Do,
    }
}

fn send(intent: PadIntent) -> Vec<UiEffect> {
    vec![UiEffect::Send(intent)]
}

impl Ui {
    /// The snapshot the input core needs with every event (controller contract §7).
    #[must_use]
    pub fn ctx(&self) -> Ctx {
        let panels = self.context.panels;
        Ctx {
            wheel: self.wheel.as_ref().map(|w| {
                let (len, index, loops) = w.active();
                let side = if w.kind == WheelKind::Go { Side::Left } else { Side::Right };
                WheelCtx { side, len, index, loops, editing: w.editing }
            }),
            // The keys are the app's: the core never sees them.
            keys_open: false,
            has_text_target: self.context.has_text_target,
            recording: self.context.recording,
            undo_toast: self.undo.is_some(),
            in_tui: self.context.in_tui,
            strips_visible: false,
            no_right_panel: panels.right.is_none(),
            focus: FocusCtx {
                side_panel: panels
                    .focused
                    .filter(|side| *side == SideName::Left || panels.right.is_some())
                    .map(Side::from),
                on_request: self.context.request_focused,
                file_view: false,
                source_control: false,
                hold_confirm: false,
            },
        }
    }

    /// Route one intent through the zones (UXA-R71). `screen` is the window's width, dp; `now` the input time.
    pub fn apply(&mut self, intent: Intent, screen: Option<f32>, now: u64) -> Vec<UiEffect> {
        // A held stick keeps dragging the ring: that is not the user's next move.
        if !matches!(intent, Intent::WheelDrag { .. }) {
            self.hide_refused = false;
        }
        // The undo offer is above everything (PAD-14).
        if intent == Intent::Undo {
            return self.take_undo();
        }
        if let Some(out) = self.wheel_zone(intent, now) {
            return out;
        }
        if let Some(out) = self.pane_zone(intent, screen) {
            return out;
        }
        self.screen_zone(intent)
    }

    fn wheel_zone(&mut self, intent: Intent, now: u64) -> Option<Vec<UiEffect>> {
        if self.wheel.as_ref()?.editing {
            if let Some(out) = self.edit_zone(intent, now) {
                return Some(out);
            }
        }
        let wheel = self.wheel.as_mut()?;
        let in_form = wheel.form.is_some();
        let summoned = wheel.summoned.is_some();
        Some(match intent {
            Intent::WheelTurn(n) => {
                let before = wheel.active().1;
                // A stick turn: the drag that follows sets where the ring rests and how fast it eases.
                wheel.turn_active(n);
                if wheel.active().1 == before {
                    vec![]
                } else {
                    vec![UiEffect::Feedback(Effect::HapticTick)]
                }
            }
            Intent::NavMove(Dir::Up) => {
                wheel.step_active(-1);
                vec![UiEffect::Feedback(Effect::HapticTick)]
            }
            Intent::NavMove(Dir::Down) => {
                wheel.step_active(1);
                vec![UiEffect::Feedback(Effect::HapticTick)]
            }
            Intent::WheelDrag { frac, settle_ms } => {
                wheel.drag_active(frac, settle_ms);
                vec![]
            }
            Intent::NavMove(_) => vec![],
            Intent::WheelValidate if in_form => self.form_pick(),
            Intent::WheelValidate => self.validate(),
            // The same-side trigger, and B (leaving a sub-view), step a form back one level; at its first level the
            // form closes onto the wheel (the maquette's `backWheelMenu`).
            Intent::WheelDismiss | Intent::WheelQuick(Face::B) if in_form => {
                if let Some(form) = wheel.form.as_mut() {
                    if !form.back() {
                        wheel.form = None;
                    }
                }
                vec![UiEffect::Feedback(Effect::HapticTick)]
            }
            // A summoned wheel may arrive under a pushed stick: that stick resting must not close it. While it is
            // edited the stick rests as `WheelRest`, so a close is then asked for.
            Intent::WheelClose if summoned && !wheel.editing => vec![],
            Intent::WheelDismiss | Intent::WheelClose | Intent::NavBack => {
                self.wheel = None;
                vec![]
            }
            // A form's entries, and a summoned wheel's, have no quick actions (DIAL-20).
            Intent::WheelQuick(_) if in_form || summoned => vec![],
            Intent::WheelQuick(face) => self.quick(QuickFace::from(face)),
            Intent::WheelEdit if !in_form && wheel.slot().is_some() => self.start_edit(),
            // A scroll that was running when the wheel opened must still end.
            Intent::ScrollStop(d) => send(PadIntent::ScrollStop { dir: dir(d) }),
            // Everything else is swallowed while a wheel is open: the wheel owns the sticks and triggers, and
            // stick clicks never select (INV-7).
            _ => vec![],
        })
    }

    /// Y + X on a wheel the user may arrange. One with nothing but passing entries has nothing to edit.
    fn start_edit(&mut self) -> Vec<UiEffect> {
        let fixed = self.wheel.as_ref().is_some_and(|w| w.items.iter().any(|i| !i.transient));
        if !fixed {
            return vec![];
        }
        if let Some(wheel) = self.wheel.as_mut() {
            wheel.editing = true;
        }
        self.rearrange();
        vec![UiEffect::Feedback(Effect::HapticTick)]
    }

    /// A wheel being edited (DIAL-11): ↑ / ↓ move the selected entry, A pins it at the top or lets it go, X hides it;
    /// B, the same-side trigger or Y + X end the edit. Nothing runs. `None` for what a wheel does anyway: turning,
    /// closing with Y + B.
    fn edit_zone(&mut self, intent: Intent, now: u64) -> Option<Vec<UiEffect>> {
        let wheel = self.wheel.as_mut()?;
        let slot = wheel.slot()?;
        let tick = UiEffect::Feedback(Effect::HapticTick);
        match intent {
            Intent::WheelRest => {
                // A summoned wheel is not held by a stick: resting one never closes it.
                wheel.rested |= wheel.summoned.is_none();
                return Some(vec![]);
            }
            Intent::WheelValidate => return Some(vec![]),
            Intent::WheelEdit | Intent::WheelDismiss | Intent::WheelQuick(Face::B) => {
                if wheel.rested {
                    self.wheel = None;
                } else {
                    wheel.editing = false;
                    self.rearrange();
                }
                return Some(vec![tick]);
            }
            Intent::WheelMove(_) | Intent::WheelQuick(_) => {}
            _ => return None,
        }
        let Some((id, label)) = wheel.selected().map(|i| (i.id.clone(), i.label.clone())) else {
            return Some(vec![]);
        };
        let arrangement = self.arranged.of_mut(slot);
        match intent {
            Intent::WheelMove(delta) => {
                let step = if delta < 0 { -1 } else { 1 };
                if arrangement.shift(&wheel.items, wheel.index, step as isize).is_none() {
                    return Some(vec![]);
                }
                // `rearrange` keeps the entry selected at its new place.
                wheel.slide(step);
            }
            Intent::WheelQuick(Face::A) => arrangement.toggle_pin(&id),
            _ => {
                if !arrangement.hide(&id, wheel.items.len()) {
                    self.hide_refused = true;
                    return Some(vec![]);
                }
                self.undo = Some(Undo { slot, id, label, until: now.saturating_add(UNDO_MS) });
            }
        }
        self.rearrange();
        Some(vec![self.arranged_intent(), tick])
    }

    fn arranged_intent(&self) -> UiEffect {
        UiEffect::Send(PadIntent::WheelArranged { arrangements: Box::new(self.arranged.clone()) })
    }

    /// Show the hidden entry again, selected when its wheel is open.
    fn take_undo(&mut self) -> Vec<UiEffect> {
        let Some(undo) = self.undo.take() else {
            return vec![];
        };
        self.arranged.of_mut(undo.slot).show(&undo.id);
        self.rearrange();
        if let Some(wheel) = self.wheel.as_mut().filter(|w| w.slot() == Some(undo.slot)) {
            if let Some(at) = wheel.items.iter().position(|i| i.id == undo.id) {
                wheel.index = at;
            }
        }
        vec![self.arranged_intent()]
    }

    /// Drop an offer that has run its time.
    pub fn expire_undo(&mut self, now: u64) {
        if self.undo.as_ref().is_some_and(|u| now >= u.until) {
            self.undo = None;
        }
    }

    /// The stored arrangement: the open wheel follows it.
    pub fn arrange(&mut self, arrangements: Arrangements) {
        self.arranged = arrangements;
        self.undo = None;
        self.rearrange();
    }

    /// The open wheel's entries as they are arranged now, the selection kept on the same id, else where it was
    /// (clamped). A wheel left without entries closes; a decision wheel is left as it is.
    fn rearrange(&mut self) {
        let Some(wheel) = self.wheel.as_ref() else {
            return;
        };
        let Some(slot) = wheel.slot() else {
            return;
        };
        let source = wheel.summoned.as_ref().map_or_else(|| self.items(wheel.kind), |s| s.items.as_slice());
        let items = self.arranged.of(slot).ring(source, wheel.editing);
        if items.is_empty() {
            self.wheel = None;
            return;
        }
        if let Some(wheel) = self.wheel.as_mut() {
            let id = wheel.selected().map(|i| i.id.as_str());
            let kept = items.iter().position(|i| Some(i.id.as_str()) == id);
            wheel.index = kept.unwrap_or_else(|| wheel.index.min(items.len() - 1));
            wheel.items = items;
        }
    }

    /// A quick action of the selected entry closes the wheel, then runs (DIAL-18). A face without one does nothing.
    fn quick(&mut self, face: QuickFace) -> Vec<UiEffect> {
        let item = self.wheel.as_ref().and_then(Wheel::selected);
        let Some(id) = item.filter(|i| i.quick.iter().any(|q| q.face == face)).map(|i| i.id.clone()) else {
            return vec![];
        };
        self.wheel = None;
        send(PadIntent::WheelQuick { id, face })
    }

    /// The opposite trigger on a wheel entry. A wheel its stick still holds stays open after the entry runs,
    /// refreshed for the new context, with a pulse on the entry (DIAL-33); it closes when the entry needs the screen
    /// to itself (`exclusive`). Launch agent opens its form and keeps the wheel.
    fn validate(&mut self) -> Vec<UiEffect> {
        let Some(wheel) = self.wheel.take() else {
            return vec![];
        };
        let Some((id, opens, exclusive)) = wheel.selected().map(|i| (i.id.clone(), i.opens, i.exclusive)) else {
            return vec![];
        };
        let summoned = wheel.summoned.is_some();
        if opens == Some(Opens::Launch) && !summoned {
            // With nothing to launch in, the app gets the entry itself and says so.
            return match self.context.launch.clone().and_then(LaunchForm::new) {
                Some(form) => {
                    self.wheel = Some(wheel);
                    self.open_form(form);
                    vec![UiEffect::Feedback(Effect::HapticTick)]
                }
                None => send(PadIntent::WheelRun { id }),
            };
        }
        if wheel.held && !summoned && !exclusive {
            self.wheel = Some(Wheel { pulse: wheel.pulse.wrapping_add(1), ..wheel });
        }
        send(PadIntent::WheelRun { id })
    }

    /// The lit entry of a form's active level: its next step opens as a further ring, or the complete form starts
    /// the session and closes the wheel, even one its stick holds (DIAL-35).
    fn form_pick(&mut self) -> Vec<UiEffect> {
        let Some(wheel) = self.wheel.as_mut() else {
            return vec![];
        };
        let Some(form) = wheel.form.as_mut() else {
            return vec![];
        };
        match form.pick() {
            Some(request) => {
                self.wheel = None;
                let launch =
                    PadIntent::WheelLaunch { host: request.host, workspace: request.workspace, agent: request.agent };
                vec![UiEffect::Send(launch), UiEffect::Feedback(Effect::HapticPulse)]
            }
            None => {
                wheel.pulse = wheel.pulse.wrapping_add(1);
                vec![UiEffect::Feedback(Effect::HapticTick)]
            }
        }
    }

    /// Attach the Launch agent form to the open wheel (its first step is the outermost ring).
    pub fn open_form(&mut self, form: LaunchForm) {
        if let Some(wheel) = self.wheel.as_mut() {
            wheel.form = Some(form);
            wheel.pulse = wheel.pulse.wrapping_add(1);
        }
    }

    /// The context's entries for a side.
    fn items(&self, kind: WheelKind) -> &[WheelItem] {
        match kind {
            WheelKind::Go => &self.context.go,
            WheelKind::Do => &self.context.actions,
        }
    }

    /// The open wheel follows a new context. A summoned wheel keeps its own entries.
    pub fn refresh_wheel(&mut self) {
        if self.wheel.as_ref().is_some_and(|w| w.summoned.is_none()) {
            self.rearrange();
        }
    }

    /// Open a wheel summoned for one purpose (DIAL-20), or with `None` close the summoned one.
    pub fn summon(&mut self, summoned: Option<SummonedWheel>) -> Vec<UiEffect> {
        let opened = summoned.and_then(|s| {
            let kind = kind_of(s.side.into());
            let items = match s.kind {
                SummonKind::Decision => s.items.clone(),
                SummonKind::Tui => {
                    let slot = WheelSlot::Keys(s.side.into());
                    self.arranged.of(slot).ring(&s.items, false)
                }
            };
            let summon = Summon { kind: s.kind, title: s.title, note: s.note, danger: s.danger, items: s.items };
            (!items.is_empty()).then(|| Wheel { summoned: Some(summon), ..Wheel::new(kind, items, 0) })
        });
        let Some(wheel) = opened else {
            if self.wheel.as_ref().is_some_and(|w| w.summoned.is_some()) {
                self.wheel = None;
            }
            return vec![];
        };
        self.wheel = Some(wheel);
        vec![UiEffect::Feedback(Effect::HapticTick)]
    }

    /// The side panels' part of Pocketdeck's pane zone.
    fn pane_zone(&mut self, intent: Intent, screen: Option<f32>) -> Option<Vec<UiEffect>> {
        let panels = self.context.panels;
        let has_right = panels.right.is_some();
        match intent {
            // Y + L1 / R1 tap steps focus one pane along left ⇄ main ⇄ right and stops at the ends; a closed panel
            // it steps onto opens (PAD-6), which is felt like the hold that toggles one.
            Intent::PanelFocus(side) => {
                let at: u8 = match self.ctx().focus.side_panel {
                    Some(Side::Left) => 0,
                    None => 1,
                    Some(Side::Right) => 2,
                };
                let next = if side == Side::Left { at.saturating_sub(1) } else { (at + 1).min(2) };
                if next == at || (next == 2 && !has_right) {
                    return Some(vec![]);
                }
                let closed = match next {
                    0 => !panels.left.open,
                    2 => panels.right.is_some_and(|p| !p.open),
                    _ => false,
                };
                let mut out = send(PadIntent::PanelFocus { side: side.into() });
                if closed {
                    out.push(UiEffect::Feedback(Effect::HapticPulse));
                }
                Some(out)
            }
            Intent::PanelToggle(Side::Right) if !has_right => Some(vec![]),
            Intent::PanelToggle(side) => Some(send(PadIntent::PanelToggle {
                side: if side == Side::Left { PanelSides::Left } else { PanelSides::Right },
            })),
            Intent::PanelToggleBoth => Some(send(PadIntent::PanelToggle { side: PanelSides::Both })),
            Intent::PanelResize(d) => Some(self.resize_panel(d, screen)),
            _ => None,
        }
    }

    /// Y + ← / → on the focused panel: the new width, within the limits.
    fn resize_panel(&mut self, dir: Dir, screen: Option<f32>) -> Vec<UiEffect> {
        let (Some(side), Some(screen)) = (self.ctx().focus.side_panel, screen.filter(|w| *w > 0.0)) else {
            return vec![];
        };
        let panels = &mut self.context.panels;
        let right = panels.right.map_or((0, false), |p| (p.width, p.open));
        let widths = PanelWidths { left: panels.left.width, right: right.0 };
        let shown = (panels.left.open, right.1);
        let Some(next) = widths.resized(side, dir, RESIZE_STEP_PX, screen, shown) else {
            return vec![];
        };
        let width = match side {
            Side::Left => next.left,
            Side::Right => next.right,
        };
        // Kept until the context says otherwise, so a repeated press steps from here.
        match side {
            Side::Left => panels.left.width = width,
            Side::Right => panels.right.iter_mut().for_each(|p| p.width = width),
        }
        vec![
            UiEffect::Send(PadIntent::PanelWidth { side: side.into(), width }),
            UiEffect::Feedback(Effect::HapticPulse),
        ]
    }

    fn screen_zone(&mut self, intent: Intent) -> Vec<UiEffect> {
        match intent {
            Intent::WheelOpen { side, .. } => {
                let kind = kind_of(side);
                let slot = match kind {
                    WheelKind::Go => WheelSlot::Go,
                    WheelKind::Do => WheelSlot::Do,
                };
                let items = self.arranged.of(slot).ring(self.items(kind), false);
                // Nothing to show before the app has sent this side's entries.
                if items.is_empty() {
                    return vec![];
                }
                self.wheel = Some(Wheel::new(kind, items, 0));
                vec![UiEffect::Feedback(Effect::HapticTick)]
            }
            Intent::NavMove(d) => send(PadIntent::NavMove { dir: dir(d) }),
            Intent::NavBack => send(PadIntent::NavBack),
            Intent::ActPrimary => send(PadIntent::ActPrimary),
            Intent::ActSecondary => send(PadIntent::ActSecondary),
            Intent::ActDismiss => send(PadIntent::ActDismiss),
            Intent::ItemPrev => send(PadIntent::ItemPrev),
            Intent::ItemNext => send(PadIntent::ItemNext),
            Intent::Scroll { dir: d, pull } => send(PadIntent::Scroll { dir: dir(d), pull }),
            Intent::ScrollStop(d) => send(PadIntent::ScrollStop { dir: dir(d) }),
            Intent::KeysToggle if self.context.has_text_target => send(PadIntent::KeysToggle),
            Intent::DictationToggle if self.context.has_text_target => send(PadIntent::DictationToggle),
            Intent::MicStop => send(PadIntent::MicStop),
            Intent::JumpPrev => send(PadIntent::JumpPrev),
            Intent::JumpNext => send(PadIntent::JumpNext),
            Intent::JumpEnd => send(PadIntent::JumpEnd),
            // The input core already pulsed for the two arms.
            Intent::RequestArm(decision) if self.context.request_focused => {
                let decision = match decision {
                    Decision::Deny => PadDecision::Deny,
                    Decision::AllowOnce => PadDecision::AllowOnce,
                };
                send(PadIntent::RequestArm { decision })
            }
            Intent::AgentStopArm => send(PadIntent::AgentStopArm),
            Intent::FocusModeToggle => send(PadIntent::FocusModeToggle),
            Intent::TuiKeys(side) if self.context.in_tui => send(PadIntent::TuiKeys { side: side.into() }),
            Intent::TuiEsc if self.context.in_tui => send(PadIntent::TuiEsc),
            Intent::TuiEnter if self.context.in_tui => send(PadIntent::TuiEnter),
            // No meaning here: strips, hunks, staging, split keys, holds, questions.
            _ => vec![],
        }
    }
}
