//! The state machine behind one `PadCore`: a request in, a reply out. Drives input as Pocketdeck's
//! `App::input_event`, ticks and wheel touches do.

use pd_input::{Dir, Effect, InputCore, Intent, Output, RawEvent, Side};

use crate::navigation::ui::{Ui, UiEffect};
use crate::protocol::{CoreReply, CoreRequest, EditState, PadDir, PadEffect, PadIntent, TouchAction, WheelEditStatus};
use crate::view::frame::{dial, Dial};
use crate::view::wheel::{wheel, EditNews};

/// The most entries one touch drag turns: a bound on the work of one request.
const MAX_TOUCH_STEPS: u32 = 64;

/// What one request produced.
#[derive(Debug, Default)]
struct Outbox {
    effects: Vec<PadEffect>,
    intents: Vec<PadIntent>,
}

/// One pad layer.
#[derive(Debug, Default)]
pub struct PadCore {
    input: InputCore,
    ui: Ui,
    /// The window, dp.
    viewport: Option<(f32, f32)>,
    /// The last input time, so input time never goes back.
    last_t: u64,
    last_dial: Option<Dial>,
    /// The scroll directions not yet stopped: up, down.
    scrolling: [bool; 2],
    /// The edit status TypeScript last heard.
    sent_status: WheelEditStatus,
}

impl PadCore {
    /// Handle one request (JSON) and answer (JSON). A malformed request answers with `error` and changes nothing.
    pub fn request(&mut self, request: &str) -> String {
        let reply = match serde_json::from_str::<CoreRequest>(request) {
            Ok(request) => {
                let mut out = Outbox::default();
                self.apply(request, &mut out);
                self.reply(out, None)
            }
            Err(error) => self.reply(Outbox::default(), Some(format!("bad request: {error}"))),
        };
        encode(&reply)
    }

    /// After a panic the state may be half changed: start again, keeping what only the app can send back.
    pub(crate) fn restart(&mut self) {
        let ui = Ui {
            context: std::mem::take(&mut self.ui.context),
            arranged: std::mem::take(&mut self.ui.arranged),
            ..Ui::default()
        };
        let sent_status = std::mem::take(&mut self.sent_status);
        *self = Self { ui, viewport: self.viewport, sent_status, ..Self::default() };
    }

    fn apply(&mut self, request: CoreRequest, out: &mut Outbox) {
        match request {
            CoreRequest::Input { event, t } => self.step(event.into(), t, out),
            CoreRequest::Tick { t } => self.step(RawEvent::Tick, t, out),
            CoreRequest::Touch { action, side, steps } => self.touch(action, side.into(), steps, out),
            CoreRequest::Viewport { width, height } => self.viewport = Some((width, height)),
            CoreRequest::Context { context } => {
                self.ui.context = *context;
                self.ui.refresh_wheel();
            }
            CoreRequest::Summon { wheel } => {
                let effects = self.ui.summon(wheel);
                self.carry_out(effects, out);
            }
            CoreRequest::Arrange { arrangements } => self.ui.arrange(arrangements),
            CoreRequest::Reset => self.reset(out),
        }
    }

    fn step(&mut self, event: RawEvent, t: f64, out: &mut Outbox) {
        // A float to int cast saturates; `t` is uptime ms.
        self.last_t = self.last_t.max(t as u64);
        self.ui.expire_undo(self.last_t);
        let ctx = self.ui.ctx();
        for output in self.input.step(event, self.last_t, &ctx) {
            match output {
                Output::Intent(intent @ Intent::WheelOpen { .. }) => {
                    self.intent(intent, out);
                    // Opened by a stick, which holds it until it returns to centre (DIAL-33).
                    if let Some(wheel) = self.ui.wheel.as_mut() {
                        wheel.held = true;
                    }
                }
                Output::Intent(intent) => self.intent(intent, out),
                Output::Effect(effect) => self.carry_out(vec![UiEffect::Feedback(effect)], out),
            }
        }
    }

    /// A touch on a wheel (DIAL-13): an edge swipe opens one that stays until B, a choice or a swipe back; a drag
    /// along the ring steps it (whole entries); the card's ✓ and ✕ validate and dismiss (DIAL-18).
    fn touch(&mut self, action: TouchAction, side: Side, steps: i32, out: &mut Outbox) {
        if matches!(action, TouchAction::Open) {
            return self.intent(Intent::WheelOpen { side, from_strip: false }, out);
        }
        // Everything else is about the open wheel; without one it must not reach the screen behind.
        if self.ui.wheel.is_none() {
            return;
        }
        match action {
            TouchAction::Open => {}
            TouchAction::Close => self.intent(Intent::WheelClose, out),
            TouchAction::Turn => {
                let dir = if steps < 0 { Dir::Up } else { Dir::Down };
                for _ in 0..steps.unsigned_abs().min(MAX_TOUCH_STEPS) {
                    self.intent(Intent::NavMove(dir), out);
                }
            }
            TouchAction::Validate => self.intent(Intent::WheelValidate, out),
            TouchAction::Dismiss => self.intent(Intent::WheelDismiss, out),
        }
    }

    fn intent(&mut self, intent: Intent, out: &mut Outbox) {
        let effects = self.ui.apply(intent, self.viewport.map(|(width, _)| width), self.last_t);
        self.carry_out(effects, out);
    }

    fn carry_out(&mut self, effects: Vec<UiEffect>, out: &mut Outbox) {
        for effect in effects {
            match effect {
                UiEffect::Feedback(Effect::HapticTick) => out.effects.push(PadEffect::Tick),
                UiEffect::Feedback(Effect::HapticPulse) => out.effects.push(PadEffect::Pulse),
                UiEffect::Send(intent) => {
                    match intent {
                        PadIntent::Scroll { dir, .. } => self.scrolling[usize::from(dir == PadDir::Down)] = true,
                        PadIntent::ScrollStop { dir } => self.scrolling[usize::from(dir == PadDir::Down)] = false,
                        _ => {}
                    }
                    out.intents.push(intent);
                }
            }
        }
    }

    /// Pad lost or app backgrounded: neutral inputs, no wheel, no scroll left running.
    fn reset(&mut self, out: &mut Outbox) {
        for (dir, active) in [PadDir::Up, PadDir::Down].into_iter().zip(self.scrolling) {
            if active {
                out.intents.push(PadIntent::ScrollStop { dir });
            }
        }
        self.scrolling = [false; 2];
        self.input = InputCore::default();
        self.ui.wheel = None;
        self.ui.undo = None;
        self.ui.hide_refused = false;
        self.last_t = 0;
    }

    fn draw(&self) -> Option<Dial> {
        let (width, height) = self.viewport.filter(|(w, h)| *w > 0.0 && *h > 0.0)?;
        let edited =
            EditNews { undo: self.ui.undo.as_ref().map(|u| u.label.clone()), hide_refused: self.ui.hide_refused };
        let view = wheel(self.ui.wheel.as_ref()?, self.ui.context.locale, &self.ui.arranged, &edited);
        let mut drawn = dial(&view, width, height / 2.0, height);
        if self.ui.context.reduce_motion {
            drawn.settle_ms = 0;
            drawn.rims.iter_mut().for_each(|rim| rim.settle_ms = 0);
        }
        Some(drawn)
    }

    fn edit_status(&self) -> WheelEditStatus {
        let wheel = self.ui.wheel.as_ref().filter(|w| w.form.is_none());
        let slot = wheel.and_then(|w| Some((w, w.slot()?)));
        WheelEditStatus {
            wheel: slot.map(|(w, _)| if w.editing { EditState::Editing } else { EditState::Editable }),
            pinned: slot
                .is_some_and(|(w, slot)| w.selected().is_some_and(|i| self.ui.arranged.of(slot).is_pinned(&i.id))),
            undo: self.ui.undo.as_ref().map(|u| u.label.clone()),
            hide_refused: self.ui.hide_refused && slot.is_some_and(|(w, _)| w.editing),
        }
    }

    fn reply(&mut self, mut out: Outbox, error: Option<String>) -> CoreReply {
        let status = self.edit_status();
        if status != self.sent_status {
            self.sent_status.clone_from(&status);
            out.intents.push(PadIntent::WheelEdit { status });
        }
        let dial = self.draw();
        let redraw = dial != self.last_dial;
        self.last_dial.clone_from(&dial);
        CoreReply {
            redraw,
            dial,
            wheel_open: self.ui.wheel.is_some(),
            next_deadline: [self.input.next_deadline(), self.ui.undo.as_ref().map(|u| u.until)]
                .into_iter()
                .flatten()
                .min(),
            effects: out.effects,
            intents: out.intents,
            error,
        }
    }
}

/// A reply as JSON.
pub(crate) fn encode(reply: &CoreReply) -> String {
    // Strings, numbers and lists only: serialising cannot fail, but a panic is never worth it.
    serde_json::to_string(reply).unwrap_or_else(|_| r#"{"error":"unserialisable reply"}"#.to_owned())
}
