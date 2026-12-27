//! The few labels Pocketdeck took from its locale catalogue (`core/app/locales/{en,fr}/pocketdeck.ftl`), one method
//! per message ID, so a message cannot lack a language.

use serde::{Deserialize, Deserializer};

/// The language of the core's own labels.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Locale {
    /// English, also for a language the core does not have.
    #[default]
    En,
    /// French.
    Fr,
}

impl<'de> Deserialize<'de> for Locale {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let name = Option::<String>::deserialize(deserializer)?;
        Ok(if name.as_deref() == Some("fr") { Self::Fr } else { Self::En })
    }
}

impl Locale {
    fn pick(self, en: &'static str, fr: &'static str) -> &'static str {
        match self {
            Self::En => en,
            Self::Fr => fr,
        }
    }

    pub fn wheel_launch_agent(self) -> &'static str {
        self.pick("Launch agent", "Lancer un agent")
    }

    pub fn form_step_project(self) -> &'static str {
        self.pick("Project", "Projet")
    }

    pub fn form_step_workspace(self) -> &'static str {
        self.pick("Workspace", "Espace de travail")
    }

    pub fn form_step_options(self) -> &'static str {
        self.pick("Options", "Options")
    }

    pub fn form_agent_default(self) -> &'static str {
        self.pick("Host's default agent", "Agent par défaut de l’hôte")
    }

    pub fn form_start(self) -> &'static str {
        self.pick("Start blank", "Démarrer à vide")
    }

    pub fn form_start_detail(self) -> &'static str {
        self.pick("the agent's defaults", "les réglages de l’agent")
    }

    pub fn form_pv_agent(self) -> &'static str {
        self.pick(
            "Next: project, workspace, then it opens blank.",
            "Ensuite : projet, espace de travail, puis la session s’ouvre vide.",
        )
    }

    pub fn form_pv_agent_default(self) -> &'static str {
        self.pick(
            "The host picks the agent. Next: project, workspace.",
            "L’hôte choisit l’agent. Ensuite : projet, espace de travail.",
        )
    }

    pub fn form_workspaces(self, count: usize) -> String {
        match (self, count) {
            (Self::En, 1) => "1 workspace".to_owned(),
            (Self::En, n) => format!("{n} workspaces"),
            (Self::Fr, 1) => "1 espace de travail".to_owned(),
            (Self::Fr, n) => format!("{n} espaces de travail"),
        }
    }

    pub fn form_pv_start(self, agent: &str, place: &str) -> String {
        match self {
            Self::En => format!("Opens a blank {agent} session in {place}."),
            Self::Fr => format!("Ouvre une session {agent} vide dans {place}."),
        }
    }

    pub fn wheel_decision(self) -> &'static str {
        self.pick("DECISION", "DÉCISION")
    }

    pub fn wheel_tui_keys(self) -> &'static str {
        self.pick("TUI KEYS", "TOUCHES TUI")
    }

    pub fn wheel_edit(self) -> &'static str {
        self.pick("EDIT WHEEL", "MODIFIER LA ROUE")
    }

    pub fn wheel_edit_keys(self, pinned: bool) -> &'static str {
        if pinned {
            self.pick("↑↓ Move · A Unpin · X Hide", "↑↓ Déplacer · A Détacher · X Masquer")
        } else {
            self.pick("↑↓ Move · A Pin · X Hide", "↑↓ Déplacer · A Épingler · X Masquer")
        }
    }

    /// Orcapad Lite's own: hidden entries come back from the left panel's Menu.
    pub fn wheel_edit_done(self, hidden: usize) -> String {
        match (self, hidden) {
            (Self::En, 0) => "B Done".to_owned(),
            (Self::En, n) => format!("B Done · {n} hidden (see Menu)"),
            (Self::Fr, 0) => "B Terminé".to_owned(),
            (Self::Fr, n) => format!("B Terminé · masquées : {n} (voir Menu)"),
        }
    }

    pub fn wheel_edit_undo(self, entry: &str) -> String {
        match self {
            Self::En => format!("Y+X Undo · “{entry}” hidden"),
            Self::Fr => format!("Y+X Annuler · «\u{a0}{entry}\u{a0}» masqué"),
        }
    }

    pub fn wheel_hide_last(self) -> &'static str {
        self.pick("A wheel keeps at least 2 entries", "Une roue garde au moins 2 entrées")
    }
}
