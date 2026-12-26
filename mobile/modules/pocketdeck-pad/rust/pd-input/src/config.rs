//! Timings and thresholds: data, never code (controller-contract §9, UXA-R72).

/// Gesture timings and thresholds. Defaults are the contract's; Settings › Controls may change the exposed ones.
#[derive(Debug, Clone, PartialEq)]
pub struct Timings {
    /// A chord held this long fires its hold (Y + L1 / R1, Y + Select). Milliseconds.
    pub chord_hold_ms: u64,
    /// Start held this long toggles dictation. Milliseconds.
    pub start_hold_ms: u64,
    /// A held this long confirms a remote write (push, merge; D-54). Twice the chord hold: a chord toggles a panel
    /// and is undone by the same chord, a push cannot be undone, so a press that is merely slow must never reach
    /// it, and the progress ring must be on screen long enough to be read and let go of. Milliseconds.
    pub confirm_hold_ms: u64,
    /// A stick pushed past this magnitude opens its wheel.
    pub stick_deadzone: f64,
    /// On the Deck, a sweep of this many radians opens the wheel from its strip (≈ 40°).
    pub strip_rotate_open: f64,
    /// After a wheel was closed under a pushed stick, the stick must rest this long before it can open one again
    /// (DIAL-31). Milliseconds.
    pub wheel_rearm_ms: u64,
    /// Delay before a held strip push repeats: first repeat, then the following ones. Milliseconds.
    pub strip_repeat_ms: (u64, u64),
    /// A trigger registers (scrolls) from this pull (PAD-15).
    pub trigger_register: f64,
    /// A trigger counts as pressed for discrete actions (chords, split keys, TUI) from this pull.
    pub trigger_press: f64,
    /// In a wheel a trigger validates or dismisses only from this firm pull (DIAL-10). There is no peek (D-38).
    pub trigger_validate: f64,
    /// A trigger must fall below this pull before it can fire a discrete action again.
    pub trigger_release: f64,
    /// The click-wheel tuning.
    pub wheel: WheelTune,
}

impl Default for Timings {
    fn default() -> Self {
        Self {
            chord_hold_ms: 450,
            start_hold_ms: 650,
            confirm_hold_ms: 900,
            stick_deadzone: 0.5,
            strip_rotate_open: std::f64::consts::PI * 0.22,
            wheel_rearm_ms: 200,
            strip_repeat_ms: (320, 160),
            trigger_register: 0.08,
            trigger_press: 0.5,
            trigger_validate: 0.80,
            trigger_release: 0.3,
            wheel: WheelTune::default(),
        }
    }
}

/// Click-wheel tuning, from the maquette's lab trials (DIAL-21, DIAL-24, DIAL-26).
///
/// The ring follows the stick. How fast items pass is a rate (items per second) read off a curve of the smoothed
/// sweep speed, because people turn faster than they want items to fly.
#[derive(Debug, Clone, PartialEq)]
pub struct WheelTune {
    /// Speed dead zone, rad/s: slower sweeps do not drive the rate.
    pub speed_deadzone: f64,
    /// Angular arming zone, radians (≈ 7°): jitter never starts a turn.
    pub arm_angle: f64,
    /// Distance guard, radians: however slowly the stick turns, the wheel steps at least once per this much net
    /// sweep (DIAL-26).
    pub guard_angle: f64,
    /// Above this speed (rad/s) the guard is off: fast sweeps are paced by the curve alone.
    pub guard_max_speed: f64,
    /// Smoothing weight of the speed filter (7/8, as the iPod wheel).
    pub smooth: f64,
    /// Scale applied to the curve.
    pub rate_scale: f64,
    /// Hard cap, items per second.
    pub rate_max: f64,
    /// `(sweep speed rad/s, items per second)` points, interpolated on a log speed axis.
    pub curve: Vec<(f64, f64)>,
    /// Below this speed (rad/s) the turn is considered paused.
    pub idle_speed: f64,
    /// A pause this long (seconds) disarms the turn.
    pub idle_secs: f64,
    /// Ring animation duration at slow, medium and fast sweeps. Milliseconds.
    pub drag_ms: (f64, f64, f64),
}

impl Default for WheelTune {
    fn default() -> Self {
        Self {
            speed_deadzone: 0.3,
            arm_angle: 0.12,
            guard_angle: 1.05,
            guard_max_speed: 1.2,
            smooth: 7.0,
            rate_scale: 1.35,
            rate_max: 15.0,
            curve: vec![(0.3, 0.25), (1.0, 0.8), (2.2, 1.8), (4.0, 3.2), (8.0, 5.0), (13.0, 6.4), (35.0, 11.0)],
            idle_speed: 0.15,
            idle_secs: 0.35,
            drag_ms: (75.0, 110.0, 70.0),
        }
    }
}

impl WheelTune {
    /// Items per second at a smoothed sweep speed, before the scale, cap and ramp.
    #[must_use]
    pub fn rate_at(&self, speed: f64) -> f64 {
        let Some(&(first_speed, first_rate)) = self.curve.first() else { return 0.0 };
        if speed <= first_speed {
            return first_rate;
        }
        for pair in self.curve.windows(2) {
            let ((s0, r0), (s1, r1)) = (pair[0], pair[1]);
            if speed <= s1 {
                let f = (speed.ln() - s0.ln()) / (s1.ln() - s0.ln());
                return r0 + (r1 - r0) * f;
            }
        }
        self.curve.last().map_or(first_rate, |&(_, rate)| rate)
    }

    /// Ring animation duration for a sweep speed. Milliseconds.
    #[must_use]
    pub fn drag_ms_at(&self, speed: f64) -> f64 {
        let (slow, mid, fast) = self.drag_ms;
        if speed < 1.5 {
            slow
        } else if speed < 4.0 {
            slow + (mid - slow) * (speed - 1.5) / 2.5
        } else if speed < 12.0 {
            mid + (fast - mid) * (speed - 4.0) / 8.0
        } else {
            fast
        }
    }
}
