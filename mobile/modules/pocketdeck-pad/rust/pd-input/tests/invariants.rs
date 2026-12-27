//! The controller invariants (D-08, controller-contract §4) and the binding rules, as executable checks.

use pd_input::{
    Button, Ctx, Decision, Dir, Effect, Face, FocusCtx, InputCore, Intent, Output, RawEvent, Side, Timings, WheelCtx,
};

/// Drives an `InputCore` with a clock and a context, and collects the intents.
struct Pad {
    input: InputCore,
    ctx: Ctx,
    now: u64,
}

impl Pad {
    fn new() -> Self {
        Self { input: InputCore::default(), ctx: Ctx::default(), now: 1_000 }
    }
    fn with(ctx: Ctx) -> Self {
        Self { ctx, ..Self::new() }
    }
    fn send(&mut self, event: RawEvent) -> Vec<Output> {
        self.input.step(event, self.now, &self.ctx)
    }
    fn press(&mut self, button: Button) -> Vec<Output> {
        self.send(RawEvent::Button { button, pressed: true })
    }
    fn release(&mut self, button: Button) -> Vec<Output> {
        self.send(RawEvent::Button { button, pressed: false })
    }
    fn tap(&mut self, button: Button) -> Vec<Output> {
        let mut out = self.press(button);
        self.now += 40;
        out.extend(self.release(button));
        out
    }
    fn wait(&mut self, ms: u64) -> Vec<Output> {
        self.now += ms;
        self.send(RawEvent::Tick)
    }
    fn trigger(&mut self, side: Side, value: f64) -> Vec<Output> {
        self.send(RawEvent::Trigger { side, value })
    }
    fn pull(&mut self, side: Side) -> Vec<Output> {
        let mut out = self.trigger(side, 1.0);
        out.extend(self.trigger(side, 0.0));
        out
    }
    fn stick(&mut self, side: Side, x: f64, y: f64) -> Vec<Output> {
        self.now += 16;
        self.send(RawEvent::Stick { side, x, y })
    }
    /// Sweep the stick around its rim from `from` to `to` degrees in `step`-degree samples.
    fn sweep(&mut self, side: Side, from: f64, to: f64, step: f64) -> Vec<Output> {
        let mut out = Vec::new();
        let mut deg = from;
        while (step > 0.0 && deg <= to) || (step < 0.0 && deg >= to) {
            let rad = deg.to_radians();
            out.extend(self.stick(side, rad.cos(), rad.sin()));
            deg += step;
        }
        out
    }
}

fn intents(out: &[Output]) -> Vec<Intent> {
    out.iter().filter_map(|o| if let Output::Intent(i) = o { Some(*i) } else { None }).collect()
}
fn effects(out: &[Output]) -> Vec<Effect> {
    out.iter().filter_map(|o| if let Output::Effect(e) = o { Some(*e) } else { None }).collect()
}
fn wheel(side: Side) -> Option<WheelCtx> {
    Some(WheelCtx { side, len: 10, index: 3, loops: true, editing: false })
}
/// Everything except the visual `WheelDrag`.
fn actions(out: &[Output]) -> Vec<Intent> {
    intents(out).into_iter().filter(|i| !matches!(i, Intent::WheelDrag { .. })).collect()
}

// ---------- INV-1: Y is a modifier only ----------

#[test]
fn y_alone_does_nothing_on_press_hold_or_release() {
    let mut pad = Pad::new();
    assert!(pad.press(Button::Y).is_empty());
    assert!(pad.wait(2_000).is_empty());
    assert!(pad.release(Button::Y).is_empty());
    assert_eq!(pad.input.next_deadline(), None);
}

#[test]
fn y_plus_a_control_without_a_chord_does_nothing() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    for button in [Button::A, Button::L3, Button::R3] {
        assert!(pad.tap(button).is_empty(), "Y + {button:?}");
    }
    // Y + ← / → resizes only a focused side panel; on the main pane it does nothing, and never navigates.
    assert!(pad.tap(Button::Left).is_empty());
    assert!(pad.tap(Button::Right).is_empty());
    // Y + X is Undo only while an undo toast shows.
    assert!(pad.tap(Button::X).is_empty());
}

#[test]
fn no_context_ever_binds_an_intent_to_y_alone() {
    let contexts = [
        Ctx::default(),
        Ctx { wheel: wheel(Side::Left), ..Ctx::default() },
        Ctx { keys_open: true, has_text_target: true, ..Ctx::default() },
        Ctx { in_tui: true, ..Ctx::default() },
        Ctx { strips_visible: true, undo_toast: true, recording: true, ..Ctx::default() },
    ];
    for ctx in contexts {
        let mut pad = Pad::with(ctx.clone());
        assert!(pad.tap(Button::Y).is_empty(), "{ctx:?}");
    }
}

// ---------- INV-2 / INV-3: Y + L1 / R1, tap and hold, no double-tap ----------

#[test]
fn y_shoulder_tap_focuses_that_panel_on_release() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    assert!(pad.press(Button::L1).is_empty(), "nothing fires on the press: the hold might follow");
    pad.now += 100;
    assert_eq!(intents(&pad.release(Button::L1)), [Intent::PanelFocus(Side::Left)]);
    assert_eq!(intents(&pad.tap(Button::R1)), [Intent::PanelFocus(Side::Right)]);
}

#[test]
fn y_shoulder_hold_toggles_that_panel_at_450_ms_with_a_pulse_and_no_tap_after() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    pad.press(Button::R1);
    assert_eq!(pad.input.next_deadline(), Some(pad.now + 450));
    assert!(pad.wait(449).is_empty());
    let out = pad.wait(1);
    assert_eq!(intents(&out), [Intent::PanelToggle(Side::Right)]);
    assert_eq!(effects(&out), [Effect::HapticPulse]);
    assert!(pad.wait(1_000).is_empty(), "the hold fires once");
    assert!(pad.release(Button::R1).is_empty(), "no tap after a hold");
}

#[test]
fn a_y_r1_hold_is_not_felt_where_the_screen_has_no_right_panel() {
    let mut pad = Pad::with(Ctx { no_right_panel: true, ..Ctx::default() });
    pad.press(Button::Y);
    pad.press(Button::R1);
    let out = pad.wait(450);
    assert_eq!(intents(&out), [Intent::PanelToggle(Side::Right)], "the app still hears it, to say so");
    assert!(effects(&out).is_empty(), "but nothing is felt");
    // The left panel is still felt.
    pad.release(Button::R1);
    pad.press(Button::L1);
    assert_eq!(effects(&pad.wait(450)), [Effect::HapticPulse]);
}

#[test]
fn y_both_shoulders_held_toggle_the_pair_once() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    pad.press(Button::L1);
    pad.now += 100;
    pad.press(Button::R1);
    assert!(pad.wait(360).is_empty(), "L1 alone has been held 460 ms, but the pair waits for R1");
    let out = pad.wait(90);
    assert_eq!(intents(&out), [Intent::PanelToggleBoth]);
    assert_eq!(effects(&out), [Effect::HapticPulse]);
    assert!(pad.release(Button::L1).is_empty() && pad.release(Button::R1).is_empty());
}

#[test]
fn there_is_no_double_tap() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    let mut all = pad.tap(Button::L1);
    pad.now += 80;
    all.extend(pad.tap(Button::L1));
    assert_eq!(
        intents(&all),
        [Intent::PanelFocus(Side::Left), Intent::PanelFocus(Side::Left)],
        "two taps are two taps"
    );
}

#[test]
fn shoulders_without_y_step_items_at_once() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.press(Button::L1)), [Intent::ItemPrev]);
    assert_eq!(intents(&pad.press(Button::R1)), [Intent::ItemNext]);
    assert!(pad.wait(2_000).is_empty(), "no hold without Y");
}

// ---------- INV-4: B never navigates ----------

#[test]
fn b_dismisses_and_only_y_b_goes_back() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.tap(Button::B)), [Intent::ActDismiss]);
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::B)), [Intent::NavBack]);
}

#[test]
fn b_never_produces_a_navigation_intent_in_any_context() {
    for ctx in [
        Ctx::default(),
        Ctx { wheel: wheel(Side::Right), ..Ctx::default() },
        Ctx { keys_open: true, ..Ctx::default() },
        Ctx { in_tui: true, ..Ctx::default() },
    ] {
        let mut pad = Pad::with(ctx);
        let out = intents(&pad.tap(Button::B));
        assert!(!out.iter().any(|i| matches!(i, Intent::NavBack | Intent::NavMove(_))), "{out:?}");
    }
}

// ---------- INV-5: the wheel is a stick-hold gesture ----------

#[test]
fn pushing_a_stick_past_the_dead_zone_opens_that_sides_wheel() {
    let mut pad = Pad::new();
    assert!(pad.stick(Side::Left, 0.3, 0.3).is_empty(), "inside the dead zone nothing happens");
    assert_eq!(intents(&pad.stick(Side::Left, 0.9, 0.0)), [Intent::WheelOpen { side: Side::Left, from_strip: false }]);
    let mut pad = Pad::new();
    assert_eq!(
        intents(&pad.stick(Side::Right, 0.0, -0.8)),
        [Intent::WheelOpen { side: Side::Right, from_strip: false }]
    );
}

#[test]
fn returning_to_centre_closes_the_wheel_without_selecting() {
    let mut pad = Pad::new();
    pad.stick(Side::Right, 1.0, 0.0);
    pad.ctx.wheel = wheel(Side::Right);
    pad.stick(Side::Right, 0.9, 0.2);
    let out = intents(&pad.stick(Side::Right, 0.0, 0.0));
    assert_eq!(out, [Intent::WheelClose]);
}

#[test]
fn rotating_turns_the_wheel_forward_on_the_right_and_against_the_stick_on_the_left() {
    for (side, expected_sign) in [(Side::Right, 1), (Side::Left, -1)] {
        let mut pad = Pad::new();
        pad.stick(side, 1.0, 0.0);
        pad.ctx.wheel = wheel(side);
        let out = pad.sweep(side, 10.0, 350.0, 10.0);
        let turned: i32 =
            intents(&out).iter().filter_map(|i| if let Intent::WheelTurn(n) = i { Some(*n) } else { None }).sum();
        assert!(turned.signum() == expected_sign && turned.abs() >= 2, "{side:?} turned {turned}");
        assert!(effects(&out).contains(&Effect::HapticTick), "each detent ticks");
        assert!(!actions(&out).iter().any(|i| !matches!(i, Intent::WheelTurn(_))), "turning never activates anything");
    }
}

#[test]
fn the_wheel_turns_at_the_same_pace_however_late_the_client_samples_the_stick() {
    // DIAL-36. Clients poll the stick every display frame; a client under load polls more slowly, so the same
    // sweep arrives as fewer, longer steps. Each step is timed by its real interval, so the pace must not change:
    // a wheel that browses three times slower because the screen behind it is busy was the clunkiness the owner
    // reported (2026-11-30), from a 60 Hz resampling grid that has since been removed.
    // Three rad/s for two seconds, polled every `period` ms. `Pad::stick` advances the clock by 16 itself.
    let turned_at = |period: u64| {
        let mut pad = Pad::new();
        pad.stick(Side::Right, 0.85, 0.0);
        pad.ctx.wheel = wheel(Side::Right);
        let (mut turned, mut rad, samples) = (0, 0.0, 2000 / period);
        for _ in 0..samples {
            pad.now += period - 16;
            #[allow(clippy::cast_precision_loss)]
            {
                rad += 3.0 * (period as f64) / 1000.0;
            }
            let out = pad.stick(Side::Right, 0.85 * rad.cos(), 0.85 * rad.sin());
            turned += intents(&out)
                .iter()
                .filter_map(|i| if let Intent::WheelTurn(n) = i { Some(*n) } else { None })
                .sum::<i32>();
        }
        turned
    };
    let (fast, rest) = (turned_at(17), [turned_at(33), turned_at(50), turned_at(66)]);
    for (slow, hz) in rest.into_iter().zip([30, 20, 15]) {
        assert!(
            (slow - fast).abs() <= 1,
            "at {hz} Hz the wheel turned {slow} entries where a 60 Hz client turned {fast}"
        );
    }
}

#[test]
fn jitter_inside_the_arming_angle_never_turns_the_wheel() {
    let mut pad = Pad::new();
    pad.stick(Side::Right, 1.0, 0.0);
    pad.ctx.wheel = wheel(Side::Right);
    let mut out = Vec::new();
    for _ in 0..40 {
        out.extend(pad.stick(Side::Right, 1.0, 0.03));
        out.extend(pad.stick(Side::Right, 1.0, -0.03));
    }
    assert!(actions(&out).is_empty(), "{:?}", actions(&out));
}

#[test]
fn a_very_slow_sweep_still_steps_once_per_eighth_of_a_turn_or_so() {
    // DIAL-26: the distance guard. 2° every 100 ms is 0.35 rad/s, far below the pace the rate curve would step at.
    let mut pad = Pad::new();
    pad.stick(Side::Right, 1.0, 0.0);
    pad.ctx.wheel = wheel(Side::Right);
    let mut turned = 0;
    for step in 1..=90 {
        pad.now += 84;
        let rad = f64::from(step * 2).to_radians();
        let out = pad.stick(Side::Right, rad.cos(), rad.sin());
        turned += intents(&out)
            .iter()
            .filter_map(|i| if let Intent::WheelTurn(n) = i { Some(*n) } else { None })
            .sum::<i32>();
    }
    assert!((2..=6).contains(&turned), "180° of slow sweep turned {turned}");
}

#[test]
fn a_ring_that_does_not_loop_stops_at_its_ends() {
    let mut pad = Pad::new();
    pad.stick(Side::Right, 1.0, 0.0);
    // Four entries, the last one selected: turning forward has nowhere to go.
    pad.ctx.wheel = Some(WheelCtx { side: Side::Right, len: 4, index: 3, loops: false, editing: false });
    let out = pad.sweep(Side::Right, 10.0, 700.0, 12.0);
    assert!(!intents(&out).iter().any(|i| matches!(i, Intent::WheelTurn(n) if *n > 0)), "{:?}", actions(&out));
}

#[test]
fn a_wheel_closed_under_a_pushed_stick_stays_closed_until_the_stick_rests_200_ms() {
    // DIAL-31.
    let mut pad = Pad::new();
    pad.stick(Side::Left, -1.0, 0.0);
    pad.ctx.wheel = wheel(Side::Left);
    pad.stick(Side::Left, -0.9, 0.1);
    pad.ctx.wheel = None; // the app closed it (a selection, a quick action)
    assert!(pad.stick(Side::Left, -0.9, 0.2).is_empty(), "the push that is still held does not reopen it");
    assert!(pad.stick(Side::Left, 0.1, 0.0).is_empty());
    assert!(pad.stick(Side::Left, -1.0, 0.0).is_empty(), "a dip and re-push inside 200 ms does not reopen it either");
    pad.stick(Side::Left, 0.0, 0.0);
    pad.now += 220;
    pad.stick(Side::Left, 0.0, 0.0);
    assert_eq!(intents(&pad.stick(Side::Left, -1.0, 0.0)), [Intent::WheelOpen { side: Side::Left, from_strip: false }]);
}

#[test]
fn a_second_stick_does_not_open_a_wheel_over_an_open_one() {
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Left), ..Ctx::default() });
    assert!(pad.stick(Side::Right, 1.0, 0.0).is_empty());
}

// ---------- INV-6: triggers decide in a wheel; A / B / X are quick actions; Y + B closes ----------

#[test]
fn the_opposite_trigger_validates_and_the_same_side_trigger_dismisses() {
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Left), ..Ctx::default() });
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::WheelValidate]);
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::WheelDismiss]);
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Right), ..Ctx::default() });
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::WheelValidate]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::WheelDismiss]);
}

#[test]
fn there_is_no_peek_a_half_pull_does_nothing_until_it_is_firm() {
    // D-38, DIAL-10.
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Left), ..Ctx::default() });
    for value in [0.1, 0.3, 0.5, 0.79] {
        assert!(pad.trigger(Side::Right, value).is_empty(), "pull {value}");
    }
    assert_eq!(intents(&pad.trigger(Side::Right, 0.8)), [Intent::WheelValidate]);
    assert!(pad.trigger(Side::Right, 1.0).is_empty(), "one pull validates once");
    assert!(pad.trigger(Side::Right, 0.5).is_empty());
    assert!(pad.trigger(Side::Right, 0.9).is_empty(), "it must be released before it validates again");
    pad.trigger(Side::Right, 0.0);
    assert_eq!(intents(&pad.trigger(Side::Right, 1.0)), [Intent::WheelValidate]);
}

#[test]
fn a_trigger_held_for_scrolling_does_not_validate_a_wheel_that_opens_under_it() {
    let mut pad = Pad::new();
    pad.trigger(Side::Right, 1.0);
    pad.ctx.wheel = wheel(Side::Left);
    assert_eq!(intents(&pad.trigger(Side::Right, 1.0)), [Intent::ScrollStop(Dir::Down)]);
    assert!(pad.trigger(Side::Right, 0.95).is_empty());
}

#[test]
fn in_a_wheel_a_b_x_are_quick_actions_and_y_b_closes_it() {
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Right), ..Ctx::default() });
    assert_eq!(intents(&pad.tap(Button::A)), [Intent::WheelQuick(Face::A)]);
    assert_eq!(intents(&pad.tap(Button::B)), [Intent::WheelQuick(Face::B)], "B is a quick action, not Cancel (D-39)");
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::WheelQuick(Face::X)]);
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::B)), [Intent::WheelClose], "Y + B closes without running the B quick action");
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::WheelEdit]);
}

#[test]
fn while_a_wheel_is_edited_the_arrows_move_the_entry_and_y_x_undoes_a_hide() {
    let editing = WheelCtx { side: Side::Left, len: 10, index: 3, loops: true, editing: true };
    let mut pad = Pad::with(Ctx { wheel: Some(editing), ..Ctx::default() });
    assert_eq!(intents(&pad.tap(Button::Up)), [Intent::WheelMove(-1)]);
    assert_eq!(intents(&pad.tap(Button::Down)), [Intent::WheelMove(1)]);
    assert_eq!(intents(&pad.tap(Button::Right)), [Intent::WheelTurn(1)], "← / → still choose the entry");
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::WheelEdit]);
    pad.ctx.undo_toast = true;
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::Undo]);
    pad.ctx.wheel = wheel(Side::Left);
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::WheelEdit], "a wheel that is not edited keeps Y + X");
}

#[test]
fn a_stick_back_at_its_centre_leaves_an_edited_wheel_open() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.stick(Side::Left, 0.0, 1.0)), [Intent::WheelOpen { side: Side::Left, from_strip: false }]);
    pad.ctx.wheel = Some(WheelCtx { side: Side::Left, len: 10, index: 3, loops: true, editing: true });
    assert_eq!(intents(&pad.stick(Side::Left, 0.0, 0.0)), [Intent::WheelRest]);
    assert!(pad.stick(Side::Left, 0.0, 0.0).is_empty(), "said once");
}

#[test]
fn the_d_pad_steps_a_wheel_exactly_one_entry() {
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Left), ..Ctx::default() });
    assert_eq!(intents(&pad.tap(Button::Down)), [Intent::WheelTurn(1)]);
    assert_eq!(intents(&pad.tap(Button::Right)), [Intent::WheelTurn(1)]);
    assert_eq!(intents(&pad.tap(Button::Up)), [Intent::WheelTurn(-1)]);
    assert_eq!(intents(&pad.tap(Button::Left)), [Intent::WheelTurn(-1)]);
}

// ---------- INV-7: stick clicks never select ----------

#[test]
fn stick_clicks_do_nothing_in_a_wheel_and_nothing_alone_off_the_deck() {
    let mut pad = Pad::with(Ctx { wheel: wheel(Side::Left), ..Ctx::default() });
    assert!(pad.tap(Button::L3).is_empty() && pad.tap(Button::R3).is_empty());
    let mut pad = Pad::new();
    assert!(pad.tap(Button::L3).is_empty() && pad.tap(Button::R3).is_empty());
}

#[test]
fn on_the_deck_stick_clicks_run_the_strip_item_and_pushes_move_the_strip() {
    let mut pad = Pad::with(Ctx { strips_visible: true, ..Ctx::default() });
    assert_eq!(intents(&pad.tap(Button::L3)), [Intent::StripRun(Side::Left)]);
    assert_eq!(
        intents(&pad.stick(Side::Left, 0.0, 1.0)),
        [Intent::StripMove(Side::Left, 1)],
        "a straight push moves the strip"
    );
    assert!(pad.stick(Side::Left, 0.0, 1.0).is_empty(), "held: the first repeat waits 320 ms");
    pad.now += 320;
    assert_eq!(intents(&pad.stick(Side::Left, 0.0, 1.0)), [Intent::StripMove(Side::Left, 1)]);
    pad.stick(Side::Left, 0.0, 0.0);
    assert_eq!(intents(&pad.stick(Side::Right, 0.0, -1.0)), [Intent::StripMove(Side::Right, -1)]);
}

#[test]
fn on_the_deck_rotation_opens_the_full_wheel_from_the_strip() {
    let mut pad = Pad::with(Ctx { strips_visible: true, ..Ctx::default() });
    pad.stick(Side::Left, 1.0, 0.0); // a sideways push: no strip move
    let out = pad.sweep(Side::Left, 5.0, 60.0, 5.0);
    assert_eq!(actions(&out), [Intent::WheelOpen { side: Side::Left, from_strip: true }]);
}

// ---------- INV-8: L2 / R2 always scroll ----------

#[test]
fn triggers_scroll_with_their_analog_pull_and_stop_on_release() {
    let mut pad = Pad::new();
    assert!(pad.trigger(Side::Right, 0.05).is_empty(), "below 8 % nothing registers");
    assert_eq!(intents(&pad.trigger(Side::Right, 0.25)), [Intent::Scroll { dir: Dir::Down, pull: 0.25 }]);
    assert_eq!(intents(&pad.trigger(Side::Right, 1.0)), [Intent::Scroll { dir: Dir::Down, pull: 1.0 }]);
    assert_eq!(intents(&pad.trigger(Side::Right, 0.0)), [Intent::ScrollStop(Dir::Down)]);
    assert_eq!(intents(&pad.trigger(Side::Left, 1.0)), [Intent::Scroll { dir: Dir::Up, pull: 1.0 }]);
}

#[test]
fn triggers_scroll_whatever_is_focused_and_never_act_without_y() {
    let focus = FocusCtx {
        side_panel: Some(Side::Right),
        on_request: true,
        file_view: true,
        source_control: true,
        hold_confirm: true,
    };
    let mut pad =
        Pad::with(Ctx { focus, undo_toast: true, has_text_target: true, strips_visible: true, ..Ctx::default() });
    for side in [Side::Left, Side::Right] {
        let out = intents(&pad.pull(side));
        assert!(out.iter().all(|i| matches!(i, Intent::Scroll { .. } | Intent::ScrollStop(_))), "{out:?}");
    }
}

#[test]
fn with_y_triggers_arm_a_request_review_jump_hunks_or_stage_and_never_scroll() {
    let mut pad = Pad::with(Ctx { focus: FocusCtx { on_request: true, ..FocusCtx::default() }, ..Ctx::default() });
    pad.press(Button::Y);
    let out = pad.pull(Side::Left);
    assert_eq!(intents(&out), [Intent::RequestArm(Decision::Deny)]);
    assert_eq!(effects(&out), [Effect::HapticPulse]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::RequestArm(Decision::AllowOnce)]);

    pad.ctx.focus = FocusCtx { file_view: true, ..FocusCtx::default() };
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::HunkPrev]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::HunkNext]);

    pad.ctx.focus = FocusCtx { source_control: true, ..FocusCtx::default() };
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::FileUnstage]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::FileStage]);

    pad.ctx.focus = FocusCtx::default();
    // Elsewhere, Y + L2 / R2 snap to the message above or below (SES-10); never a scroll.
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::JumpPrev]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::JumpNext]);
}

// ---------- INV-9: no decision from a single input ----------

#[test]
fn no_input_sequence_produces_a_decision_only_an_armed_review() {
    // The input core has no "decide" intent at all: the strongest thing a trigger can do is arm a review,
    // which the app must confirm with the exact request (SAFE-1, SAFE-2).
    let mut pad = Pad::with(Ctx { focus: FocusCtx { on_request: true, ..FocusCtx::default() }, ..Ctx::default() });
    assert!(intents(&pad.pull(Side::Right)).iter().all(|i| matches!(i, Intent::Scroll { .. } | Intent::ScrollStop(_))));
    assert_eq!(intents(&pad.tap(Button::A)), [Intent::ActPrimary]);
}

// ---------- Start, Select, the rest of the tables ----------

#[test]
fn start_tap_opens_keys_only_where_there_is_a_text_target() {
    let mut pad = Pad::new();
    assert!(pad.tap(Button::Start).is_empty(), "no text target: nothing (PAD-7)");
    pad.ctx.has_text_target = true;
    assert_eq!(intents(&pad.tap(Button::Start)), [Intent::KeysToggle]);
    pad.ctx.recording = true;
    assert_eq!(intents(&pad.tap(Button::Start)), [Intent::MicStop]);
}

#[test]
fn start_hold_toggles_dictation_at_650_ms_and_is_not_a_tap() {
    let mut pad = Pad::with(Ctx { has_text_target: true, ..Ctx::default() });
    pad.press(Button::Start);
    assert!(pad.wait(649).is_empty());
    assert_eq!(intents(&pad.wait(1)), [Intent::DictationToggle]);
    assert!(pad.release(Button::Start).is_empty());
}

#[test]
fn y_select_hold_arms_stop_agent_with_a_pulse_and_select_alone_is_focus_mode() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.tap(Button::Select)), [Intent::FocusModeToggle]);
    pad.press(Button::Y);
    assert!(pad.press(Button::Select).is_empty());
    let out = pad.wait(450);
    assert_eq!(intents(&out), [Intent::AgentStopArm]);
    assert_eq!(effects(&out), [Effect::HapticPulse]);
    assert!(pad.release(Button::Select).is_empty());
}

#[test]
fn face_buttons_and_d_pad_on_a_screen() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.tap(Button::A)), [Intent::ActPrimary]);
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::ActSecondary]);
    assert_eq!(intents(&pad.tap(Button::Up)), [Intent::NavMove(Dir::Up)]);
    assert_eq!(intents(&pad.tap(Button::Right)), [Intent::NavMove(Dir::Right)]);
}

#[test]
fn y_arrows_resize_a_focused_side_panel_and_y_x_undoes_while_the_toast_shows() {
    let mut pad = Pad::with(Ctx {
        focus: FocusCtx { side_panel: Some(Side::Left), ..FocusCtx::default() },
        undo_toast: true,
        ..Ctx::default()
    });
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::Right)), [Intent::PanelResize(Dir::Right)]);
    assert_eq!(intents(&pad.tap(Button::Left)), [Intent::PanelResize(Dir::Left)]);
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::Undo]);
}

#[test]
fn y_down_goes_to_the_end_of_the_pane_but_not_in_a_wheel_or_while_typing() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::Down)), [Intent::JumpEnd]);
    pad.ctx.keys_open = true;
    assert_eq!(intents(&pad.tap(Button::Down)), []);
}

#[test]
fn y_up_folds_the_question_but_not_in_a_wheel_or_while_typing() {
    let mut pad = Pad::new();
    pad.press(Button::Y);
    assert_eq!(intents(&pad.tap(Button::Up)), [Intent::QuestionFold]);
    pad.ctx.keys_open = true;
    assert_eq!(intents(&pad.tap(Button::Up)), []);
}

#[test]
fn with_the_keys_open_the_pad_types() {
    let mut pad = Pad::with(Ctx { keys_open: true, has_text_target: true, ..Ctx::default() });
    assert_eq!(intents(&pad.tap(Button::A)), [Intent::KeysType]);
    assert_eq!(intents(&pad.tap(Button::B)), [Intent::KeysDeleteWord]);
    assert_eq!(intents(&pad.tap(Button::X)), [Intent::KeysShift]);
    assert_eq!(intents(&pad.tap(Button::L1)), [Intent::KeysCaret(-1)]);
    assert_eq!(intents(&pad.tap(Button::R1)), [Intent::KeysCaret(1)]);
    assert_eq!(intents(&pad.tap(Button::Down)), [Intent::KeysMove(Dir::Down)]);
    assert_eq!(intents(&pad.tap(Button::L3)), [Intent::KeysSpace], "KEY-10: a stick click types a space");
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::KeysTypeSide(Side::Left)]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::KeysTypeSide(Side::Right)]);
    assert_eq!(
        intents(&pad.stick(Side::Right, 0.7, -0.2)),
        [Intent::KeysStick { side: Side::Right, x: 0.7, y: -0.2 }],
        "sticks point at keys, they open no wheel"
    );
    assert_eq!(intents(&pad.tap(Button::Start)), [Intent::KeysToggle]);
    assert!(pad.tap(Button::Y).is_empty(), "never Y");
}

#[test]
fn in_the_tui_triggers_scroll_y_triggers_send_esc_and_enter_and_both_stick_clicks_open_the_key_wheel() {
    let mut pad = Pad::with(Ctx { in_tui: true, ..Ctx::default() });
    // SCR-11, as the maquette: L2 / R2 scroll the TUI like everywhere; Escape and Enter are Y + L2 / R2.
    assert!(matches!(intents(&pad.pull(Side::Left))[..], [Intent::Scroll { dir: Dir::Up, .. }, ..]));
    pad.press(Button::Y);
    assert_eq!(intents(&pad.pull(Side::Left)), [Intent::TuiEsc]);
    assert_eq!(intents(&pad.pull(Side::Right)), [Intent::TuiEnter]);
    pad.release(Button::Y);
    assert!(pad.press(Button::R3).is_empty(), "one click alone does nothing");
    assert_eq!(
        intents(&pad.press(Button::L3)),
        [Intent::TuiKeys(Side::Right)],
        "the stick clicked first picks the side (DIAL-6)"
    );
}

#[test]
fn timings_are_data() {
    let mut pad = Pad::new();
    pad.input.set_timings(Timings { chord_hold_ms: 300, stick_deadzone: 0.7, ..Timings::default() });
    pad.press(Button::Y);
    pad.press(Button::L1);
    assert_eq!(intents(&pad.wait(300)), [Intent::PanelToggle(Side::Left)]);
    assert!(pad.stick(Side::Right, 0.6, 0.0).is_empty(), "0.6 is inside a 0.7 dead zone");
}

#[test]
fn repeated_press_events_for_a_button_already_down_are_ignored() {
    let mut pad = Pad::new();
    assert_eq!(intents(&pad.press(Button::A)), [Intent::ActPrimary]);
    assert!(pad.press(Button::A).is_empty(), "key auto-repeat from the platform must not repeat the action");
}

// ---------- D-54: remote writes are a hold to confirm ----------

#[test]
fn a_on_a_remote_write_confirms_only_after_the_whole_hold() {
    let mut pad = Pad::with(Ctx { focus: FocusCtx { hold_confirm: true, ..FocusCtx::default() }, ..Ctx::default() });
    let hold = Timings::default().confirm_hold_ms;
    assert!(hold > Timings::default().chord_hold_ms, "longer than a chord: a slow press never pushes");
    // A press starts the hold; nothing acts on the press itself.
    assert_eq!(intents(&pad.press(Button::A)), [Intent::HoldStart]);
    assert_eq!(pad.input.next_deadline(), Some(pad.now + hold));
    // Let go early: cancelled, nothing confirmed.
    assert!(intents(&pad.wait(hold - 100)).is_empty());
    assert_eq!(intents(&pad.release(Button::A)), [Intent::HoldCancel]);
    // Held through: confirmed once, felt, and the release after it is not a cancel or a press.
    pad.press(Button::A);
    let out = pad.wait(hold);
    assert_eq!(intents(&out), [Intent::HoldConfirm]);
    assert_eq!(effects(&out), [Effect::HapticPulse]);
    assert!(intents(&pad.wait(hold)).is_empty(), "once");
    assert!(intents(&pad.release(Button::A)).is_empty());
    // A tap is never a confirmation.
    let out = intents(&pad.tap(Button::A));
    assert!(!out.contains(&Intent::HoldConfirm) && !out.contains(&Intent::ActPrimary), "{out:?}");
    // Elsewhere A is a press as ever.
    pad.ctx.focus = FocusCtx::default();
    assert_eq!(intents(&pad.tap(Button::A)), [Intent::ActPrimary]);
}
