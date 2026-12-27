# Provenance

Lifted from Pocketdeck, commit `70c148b5d4fcdc95017241cf04703b0406c5b60c`. Paths are under its `code/`.
`pd-input/`, `navigation/arrange.rs`, the wheel's edit mode and the French strings are from commit `cc31ff2`.

## Files

| Here                                         | Source                                                                                                  | Changes                                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pd-input/`                                  | `core/input/`                                                                                           | None (byte for byte).                                                                                                                                                                                                                                                                     |
| `Cargo.toml`                                 | `Cargo.toml`                                                                                            | Only the workspace package values and lints `pd-input` inherits, plus our members and dependencies.                                                                                                                                                                                       |
| `rustfmt.toml`                               | `rustfmt.toml`                                                                                          | None, so lifted code keeps its layout.                                                                                                                                                                                                                                                    |
| `pad-core/src/settings/panels.rs`            | `core/app/src/settings/panels.rs`                                                                       | None.                                                                                                                                                                                                                                                                                     |
| `pad-core/src/settings/mod.rs`               | `core/app/src/settings/range.rs`                                                                        | Only the default of `RESIZE_STEP_PX` (24).                                                                                                                                                                                                                                                |
| `pad-core/src/navigation/wheel.rs`           | `core/app/src/navigation/wheel.rs`                                                                      | `Ring`, `turn_index`, `Wheel` and its methods kept (with `slot`, `slide`, `editing`, `rested`). `go_wheel`, `do_wheel`, `quick_actions`, `add_sessions`, `Label`, `WheelAction` and `Wheel::decision` dropped. `WheelItem` is the contract's item. `Summon` carries kind, title and note. |
| `pad-core/src/navigation/form.rs`            | `core/app/src/navigation/form.rs`                                                                       | `HostId` / `WorkspaceId` are `String`; `LaunchRequest.launch: Option<LaunchOptions>` is `agent: Option<String>`; `Deserialize` on the launch data.                                                                                                                                        |
| `pad-core/src/navigation/arrange.rs`         | `core/app/src/navigation/arrange.rs`                                                                    | Serde, with the contract's names (`act` is `do`), and `Arrangement::ring` for `transient` entries.                                                                                                                                                                                        |
| `pad-core/src/view/wheel.rs`                 | `core/app/src/view/wheel.rs`                                                                            | Preview and badge come from the item, not `ItemFacts`; labels from `locale.rs`, not the catalogue; `Preview.mark` / `glyph` are `String` and it deserialises; `key_preview`, `decision_banner`, `tui_keys_banner` replaced by one `banner`; `Preview::code` dropped.                      |
| `pad-core/src/view/mod.rs`                   | `core/app/src/view/mod.rs`                                                                              | `Tone` only, without `Accent` (not in the contract).                                                                                                                                                                                                                                      |
| `pad-core/src/view/frame.rs`                 | `core/app/src/view/frame.rs`                                                                            | Dial and rim structs and constants, `s`, `est_w`, `stack_scale`, `dial`, `form_rims` only; `dial` is `pub`.                                                                                                                                                                               |
| `pad-core/src/navigation/ui.rs`              | `core/app/src/navigation/ui.rs`                                                                         | See below.                                                                                                                                                                                                                                                                                |
| `pad-core/src/pad_core.rs`                   | `core/app/src/app/mod.rs` (`input_event`, `apply_intent`), `adapters/driving/ffi/src/{runtime,json}.rs` | Rewritten around the JSON protocol.                                                                                                                                                                                                                                                       |
| `pad-core/src/locale.rs`                     | `core/app/locales/{en,fr}/pocketdeck.ftl`                                                               | The strings used, copied, behind a `Locale` with one method per message. The edit note is the Lite's own.                                                                                                                                                                                 |
| `pad-core/src/{context,protocol,jni,lib}.rs` | new                                                                                                     | The contract's types and the JNI surface.                                                                                                                                                                                                                                                 |

## Java

`android/.../Dial.java` keeps Pocketdeck's geometry and motion but not its colours, radii or text sizes: those come
from `DialTheme` (see `src/pad/ARCHITECTURE.md`, "Wheel look"). The stripes, glow and gradient hub are gone.

## Behaviour that differs from Pocketdeck

- Wheel entries come from the context. A side with no entries opens no wheel.
- A context update keeps the selection by item id, else clamps the index (Pocketdeck only clamps). It refreshes at
  the next context, not inside the validation itself. A wheel left without entries closes.
- `exclusive` replaces Pocketdeck's test for a dialog, keys or armed confirmation after an entry ran.
- A launch entry with nothing to launch in is sent as `wheel.run` (Pocketdeck opens its New session dialog).
- A summoned wheel ignores `WheelClose`: it can now arrive under a pushed stick, whose release must not close it.
  While it is edited, `pd-input` reports a resting stick as `WheelRest`, so a `WheelClose` then is asked for (Y + B,
  touch) and closes it as in Pocketdeck. Its `WheelRest` is ignored, so ending the edit never closes it.
- `transient` context items stand for Pocketdeck's `add_sessions`: they follow the entry before them, and are left out
  of an edit. A wheel with nothing else has no edit mode.
- The core owns the arrangements and the undo offer (Pocketdeck's settings and `app/undo.rs`): a hide is offered back
  through `wheel.edit` status, not a toast. A refused hide is `hideRefused` in it, until the next intent other than the
  ring's drag.
- No touch Edit / Up / Down / Pin / Hide buttons on the card. Its title and note say which buttons edit, and the undo
  offer or refused hide, because the open wheel covers the hint strip.
- A decision on a destructive command has a `danger` banner (the Lite's own).
- `scroll.stop` passes through an open wheel (Pocketdeck swallows it, which would leave the app scrolling), and
  `reset` sends it for a scroll still running.
- One haptic pulse, not two, when a request decision is armed.
- With `reduceMotion`, the dial's and rims' `settleMs` are 0 (Pocketdeck zeroes them in `Dial.java`).
- Panels: the core has no focus of its own. `Y + L1 / R1` sends the side pressed (the direction of Pocketdeck's one
  pane step) and pulses when that step lands on a closed panel; a step that goes nowhere sends nothing. The new width
  after `Y + ← / →` is remembered until the next context.

## Golden fixtures

`pad-core/tests/fixtures/{stick_traces,dials}.golden` (JSON, named so the formatter leaves them alone) were recorded once from Pocketdeck's own `pd-input` and `pd-app`
at the commit above, by a throwaway program kept outside both repositories:

1. `git -C <Pocketdeck> archive 70c148b code | tar -x -C <temp dir>`.
2. In that copy only, `fn dial` in `core/app/src/view/frame.rs` was made `pub`.
3. A crate beside it, depending on `pd-app`, `pd-input` and `pd-model`, ran `InputCore::step` and `Ui::apply` as
   `App::input_event` does, and drew with `view::wheel::wheel` and `view::frame::dial`.

Pocketdeck builds its GO / DO entries from registries, so after `WheelOpen` (and after a validation that refreshed
the wheel, keeping the index) the program replaced them with synthetic entries of the wanted count. Gestures, ring,
form and geometry are Pocketdeck's code throughout. The traces are synthetic stick paths on a jittered 60 Hz clock,
not recordings from a device.
