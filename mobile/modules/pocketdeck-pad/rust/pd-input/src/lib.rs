//! PocketDeck input core (`docs/architecture/controller-contract.md`, v1.0).
//!
//! Raw controller input goes in, **intents** and **effects** come out:
//!
//! ```text
//! shell (raw events + monotonic time) → InputCore::step → [Intent | Effect] → app core (zones) → UI
//! ```
//!
//! Rules this crate enforces by construction:
//! - **Pure.** No I/O, no clock, no threads; time arrives with each call (D-19).
//! - **No dependencies**, not even on other PocketDeck crates (PRD §10.1).
//! - **The controller invariants (D-08)** hold for every input sequence; `tests/invariants.rs` checks them.
//!
//! ```
//! use pd_input::{Button, Ctx, InputCore, Intent, Output, RawEvent};
//!
//! let mut input = InputCore::default();
//! let ctx = Ctx::default();
//! let out = input.step(RawEvent::Button { button: Button::A, pressed: true }, 0, &ctx);
//! assert_eq!(out, vec![Output::Intent(Intent::ActPrimary)]);
//! ```

mod config;
mod core;
mod ctx;
mod intent;
mod stick;
mod types;

pub use crate::config::{Timings, WheelTune};
pub use crate::core::InputCore;
pub use crate::ctx::{Ctx, FocusCtx, WheelCtx};
pub use crate::intent::{Decision, Effect, Intent, Output};
pub use crate::types::{Button, Dir, Face, RawEvent, Side};
