//! What the overlay draws.

pub mod frame;
pub mod wheel;

use serde::{Deserialize, Serialize};

/// The visual weight of a status, so color is never the only cue (UXA-R67): each tone also has a shape in the UIs.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Tone {
    /// Nothing to see.
    #[default]
    Neutral,
    /// Running.
    Busy,
    /// The user is needed.
    Attention,
    /// Failed.
    Error,
    /// Done, connected (the maquette's `--st-ok`).
    Ok,
}
