//! The English of the few labels Pocketdeck took from its locale catalogue (`core/app/locales/en/pocketdeck.ftl`).
//! Each constant is named after its message ID.

pub const WHEEL_LAUNCH_AGENT: &str = "Launch agent";
pub const FORM_STEP_PROJECT: &str = "Project";
pub const FORM_STEP_WORKSPACE: &str = "Workspace";
pub const FORM_STEP_OPTIONS: &str = "Options";
pub const FORM_AGENT_DEFAULT: &str = "Host's default agent";
pub const FORM_START: &str = "Start blank";
pub const FORM_START_DETAIL: &str = "the agent's defaults";
pub const FORM_PV_AGENT: &str = "Next: project, workspace, then it opens blank.";
pub const FORM_PV_AGENT_DEFAULT: &str = "The host picks the agent. Next: project, workspace.";
pub const WHEEL_DECISION: &str = "DECISION";
pub const WHEEL_TUI_KEYS: &str = "TUI KEYS";

/// `form-workspaces`.
#[must_use]
pub fn form_workspaces(count: usize) -> String {
    match count {
        1 => "1 workspace".to_owned(),
        n => format!("{n} workspaces"),
    }
}

/// `form-pv-start`.
#[must_use]
pub fn form_pv_start(agent: &str, place: &str) -> String {
    format!("Opens a blank {agent} session in {place}.")
}
