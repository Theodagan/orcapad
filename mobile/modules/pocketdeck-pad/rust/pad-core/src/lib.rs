//! The pad layer's core: Pocketdeck's input core, wheels, launch form, dial geometry and panel widths, behind the
//! JSON protocol of `mobile/src/pad/ARCHITECTURE.md`. `PROVENANCE.md` says what was lifted from where.

pub mod context;
mod jni;
pub mod locale;
pub mod navigation;
mod pad_core;
pub mod protocol;
pub mod settings;
pub mod view;

pub use pad_core::PadCore;
