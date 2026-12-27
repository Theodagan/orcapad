//! The stick-hold wheel gesture (INV-5; DIAL-0, DIAL-21, DIAL-24, DIAL-26, DIAL-27, DIAL-30, DIAL-31) and the
//! Deck's strip push (UXA-R33). Ported from the maquette's `stickAxis`, which was tuned in lab trials.

use std::f64::consts::PI;

use crate::config::Timings;
use crate::ctx::Ctx;
use crate::intent::{Effect, Intent, Output};
use crate::types::Side;

/// After a wheel was closed under a pushed stick, that push must not reopen it (DIAL-31).
#[derive(Debug, Clone, Copy, PartialEq, Default)]
enum Lock {
    #[default]
    None,
    /// The stick is still pushed.
    Pushed,
    /// The stick has rested in its dead zone since this time.
    RestingSince(u64),
}

/// Shortest and longest step the wheel will time (seconds), as the maquette clamps its own
/// (`Math.max(8, Math.min(100, …))`). A step shorter than this is noise; a longer one was a stall, and pretending
/// it was 100 ms keeps one late frame from reading as a crawl.
const STEP_S: (f64, f64) = (0.008, 0.100);

/// How long a client may go without reporting the stick before the gesture is treated as abandoned (ms). A client
/// polls every frame, so a gap this long means it stopped polling (suspended, or the wheel closed under it).
const POLL_LAPSE_MS: u64 = 400;

/// Gesture state of one stick.
#[derive(Debug, Clone, Default)]
pub(crate) struct Stick {
    /// Pushed past the dead zone.
    active: bool,
    /// This push opened a wheel.
    opened: bool,
    /// The wheel of this side was open at some point during this push.
    saw_wheel: bool,
    lock: Lock,
    angle: f64,
    /// Net rotation since the push began, radians.
    sweep: f64,
    /// Smoothed sweep speed, rad/s.
    speed: Option<f64>,
    /// When the client last reported this stick (ms), for the real elapsed time of the next step.
    last_ms: u64,
    armed: bool,
    just_armed: bool,
    /// Net rotation while not armed.
    net: f64,
    /// Seconds spent below the idle speed.
    idle: f64,
    /// Ring position in entries since arming (fractional).
    pos: f64,
    /// Whole entries already turned since arming.
    applied: f64,
    /// Net rotation since the last step, for the distance guard.
    span: f64,
    /// Fraction of an entry the ring sits at; survives pauses and re-arming (DIAL-27).
    frac: f64,
    next_strip_ms: u64,
    strip_stepped: bool,
}

impl Stick {
    /// A D-pad or tap turn lands exactly on an entry.
    pub(crate) fn snap(&mut self) {
        self.frac = 0.0;
    }

    pub(crate) fn step(
        &mut self,
        side: Side,
        (x, y): (f64, f64),
        now: u64,
        ctx: &Ctx,
        t: &Timings,
        out: &mut Vec<Output>,
    ) {
        let mag = x.hypot(y);
        let mine = ctx.wheel.is_some_and(|w| w.side == side);
        if !mine {
            self.frac = 0.0;
        }

        // The app closed this side's wheel while the stick was still pushed: lock until it rests.
        if self.active && self.saw_wheel && !mine && self.lock == Lock::None {
            self.lock = Lock::Pushed;
        }
        if self.lock != Lock::None {
            if mag < t.stick_deadzone {
                let since = match self.lock {
                    Lock::RestingSince(at) => at,
                    _ => now,
                };
                self.lock =
                    if now.saturating_sub(since) >= t.wheel_rearm_ms { Lock::None } else { Lock::RestingSince(since) };
            } else {
                self.lock = Lock::Pushed;
            }
            if self.lock != Lock::None {
                return;
            }
        }

        if mag < t.stick_deadzone {
            if self.active && self.opened && mine {
                let editing = ctx.wheel.is_some_and(|w| w.editing);
                out.push(if editing { Intent::WheelRest } else { Intent::WheelClose }.into());
            }
            self.active = false;
            self.opened = false;
            self.saw_wheel = false;
            self.strip_stepped = false;
            return;
        }
        if mine {
            self.saw_wheel = true;
        }

        let angle = y.atan2(x);
        let deck = ctx.strips_visible;
        if !self.active {
            *self = Self { active: true, angle, last_ms: now, frac: self.frac, saw_wheel: mine, ..Self::default() };
            if !deck {
                if ctx.wheel.is_none() {
                    out.push(Intent::WheelOpen { side, from_strip: false }.into());
                    self.opened = true;
                }
                return;
            }
        } else {
            let d = (angle - self.angle + 3.0 * PI).rem_euclid(2.0 * PI) - PI;
            self.sweep += d;
            self.angle = angle;
            if mine {
                self.turn(side, d, now, ctx, t, out);
                return;
            }
            self.last_ms = now;
        }

        // Deck strips, no wheel open: rotation opens the wheel on the strip's item; a straight ↑ / ↓ moves the strip.
        // One push opens at most one wheel, even if the app has not reacted to the intent yet.
        if !deck || ctx.wheel.is_some() || self.opened {
            return;
        }
        if self.sweep.abs() >= t.strip_rotate_open {
            out.push(Intent::WheelOpen { side, from_strip: true }.into());
            self.opened = true;
            return;
        }
        if now < self.next_strip_ms || y.abs() < x.abs() {
            return;
        }
        out.push(Intent::StripMove(side, if y < 0.0 { -1 } else { 1 }).into());
        let (first, repeat) = t.strip_repeat_ms;
        self.next_strip_ms = now + if self.strip_stepped { repeat } else { first };
        self.strip_stepped = true;
    }

    /// The click wheel: the ring follows the stick, and the rate at which entries pass is read off a curve of the
    /// smoothed sweep speed.
    ///
    /// The logic, the tuning and the timing are the maquette's (`strips.js` `stickAxis`): the client reports where
    /// the stick *is* once per display frame, and each step is timed by the real interval since the last report,
    /// clamped to [`STEP_S`] exactly as the maquette clamps its own (DIAL-36). Nothing is resampled and nothing is
    /// inferred about what happened between reports, because nothing happens between reports: a client that is late
    /// hands over a longer interval with the sweep that belongs to it, and the speed, the rate and the idle timer
    /// all come out the same. A stick held still reports the same position, so `d` is zero and the speed decays and
    /// disarms as the maquette's still frames do.
    fn turn(&mut self, side: Side, d: f64, now: u64, ctx: &Ctx, t: &Timings, out: &mut Vec<Output>) {
        let gap = now.saturating_sub(self.last_ms);
        self.last_ms = now;
        // The client stopped polling (suspended, or it reports only when the stick moves): start the turn over
        // rather than charge the whole lapse to one step.
        if gap > POLL_LAPSE_MS {
            self.speed = None;
            self.disarm();
            return;
        }
        #[allow(clippy::cast_precision_loss)]
        self.frame(side, d, (gap as f64) / 1000.0, ctx, t, out);
    }

    /// One frame of the click wheel: `d` is the stick's sweep since the client's last report, `dt` the real time
    /// that took (seconds).
    fn frame(&mut self, side: Side, d: f64, dt: f64, ctx: &Ctx, t: &Timings, out: &mut Vec<Output>) {
        let tune = &t.wheel;
        // The left wheel turns the opposite way.
        let dd = if side == Side::Left { -d } else { d };
        let dt = dt.clamp(STEP_S.0, STEP_S.1);
        let raw = (d.abs() / dt).min(60.0);
        let speed = self.speed.map_or(raw, |s| (s * tune.smooth + raw) / (tune.smooth + 1.0));
        self.speed = Some(speed);

        let ramp = ((speed - tune.speed_deadzone) / tune.speed_deadzone.max(0.05)).clamp(0.0, 1.0).powi(2);
        let floor = tune.curve.first().map_or(0.0, |&(s, _)| s);
        let rate = (tune.rate_at(speed.max(floor)) * tune.rate_scale).min(tune.rate_max) * ramp;
        let moving = speed >= tune.speed_deadzone;

        if !self.armed {
            self.net += dd;
            if moving && self.net.abs() > tune.arm_angle {
                self.arm(0.0, false);
                return;
            }
            if self.net.abs() > tune.guard_angle {
                // A very slow sweep arms with its distance banked, so it steps now.
                self.arm(self.net, true);
            } else {
                return;
            }
        }
        if !self.just_armed {
            self.span += dd;
        }
        self.just_armed = false;

        if speed < tune.idle_speed {
            self.idle += dt;
            if self.idle > tune.idle_secs {
                self.disarm();
                return;
            }
        } else {
            self.idle = 0.0;
        }
        if speed >= tune.guard_max_speed {
            self.span = 0.0;
        }

        if dd.abs() > 0.002 {
            self.pos += dd.signum() * rate * dt;
        }
        if self.span.abs() > tune.guard_angle {
            let sign = self.span.signum();
            if (self.pos - self.applied) * sign < 1.0 {
                self.pos = self.applied + sign;
            }
            self.span = 0.0;
        }
        if let Some(wheel) = ctx.wheel.filter(|w| !w.loops && w.len > 0) {
            #[allow(clippy::cast_precision_loss)]
            let (index, last) = (wheel.index as f64, (wheel.len - 1) as f64);
            let (lo, hi) = (self.applied - index, self.applied + (last - index));
            if self.pos < lo || self.pos > hi {
                self.pos = self.pos.clamp(lo, hi);
                self.span = 0.0;
            }
        }

        let rounded = (self.pos + 0.5).floor();
        if (rounded - self.applied).abs() >= 1.0 {
            #[allow(clippy::cast_possible_truncation)]
            let steps = (rounded - self.applied) as i32;
            self.applied = rounded;
            self.span = 0.0;
            out.push(Intent::WheelTurn(steps).into());
            out.push(Effect::HapticTick.into());
        }
        self.frac = (self.pos - self.applied).clamp(-0.5, 0.5);
        out.push(Intent::WheelDrag { frac: self.frac, settle_ms: tune.drag_ms_at(speed) }.into());
    }

    /// A pause: the turn starts over (the ring keeps where it sits).
    fn disarm(&mut self) {
        self.armed = false;
        self.net = 0.0;
        self.span = 0.0;
        self.pos = 0.0;
        self.applied = 0.0;
    }

    fn arm(&mut self, span: f64, just_armed: bool) {
        self.armed = true;
        self.pos = self.frac;
        self.applied = 0.0;
        self.span = span;
        self.idle = 0.0;
        self.just_armed = just_armed;
    }
}
