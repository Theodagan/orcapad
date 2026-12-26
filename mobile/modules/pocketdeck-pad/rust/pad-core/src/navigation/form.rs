//! Wheel forms (DIAL-32 … DIAL-35): a form filled by wheel steps, each step a ring of its own outside the wheel.
//! Launch agent is the first (the maquette's `newSessionForm`): agent › project › workspace › options. A project with
//! one workspace skips the workspace step; the last step starts the session.
//!
//! The form works on a snapshot of what the hosts offer ([`LaunchData`]), taken by the facade when the form opens.
//! It never invents a choice: the agents are the ones a host can start (UXA-R57), and a host that does not let the
//! client pick the agent offers "its default agent" only.

use serde::Deserialize;

use super::wheel::{turn_index, Ring, SETTLE_MS};

/// A host the form can start sessions on.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct LaunchHost {
    /// The host.
    pub host: String,
    /// The agents the client may pick there (`extra.launch.agents`); empty when the host starts its own default.
    pub agents: Vec<String>,
}

/// A workspace the form can start a session in.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct LaunchWorkspace {
    /// Its host.
    pub host: String,
    /// Its id.
    pub id: String,
    /// Its name.
    pub name: String,
    /// The project it belongs to.
    pub project: String,
    /// Its branch, when known.
    pub branch: Option<String>,
}

/// Where the form starts from: the current session's host, workspace and agent preselect their steps.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct LaunchHere {
    /// The host.
    pub host: String,
    /// The workspace.
    pub workspace: String,
    /// The agent running there.
    pub agent: String,
}

/// What the hosts offer, when the form opens.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
pub struct LaunchData {
    /// The connected hosts.
    pub hosts: Vec<LaunchHost>,
    /// Their workspaces.
    pub workspaces: Vec<LaunchWorkspace>,
    /// The session the form was opened from.
    pub here: Option<LaunchHere>,
}

/// The agent to start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Agent {
    /// One the host lets the client pick.
    Named(String),
    /// The host's own default (a host without `extra.launch.agents`).
    HostDefault,
}

/// A step of the form.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Step {
    /// Which agent.
    Agent,
    /// Which project.
    Project,
    /// Which workspace of the project.
    Workspace,
    /// How to start it.
    Options,
}

/// One entry of a step.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FormEntry {
    /// An agent.
    Agent(Agent),
    /// A project and how many workspaces it has for the chosen agent.
    Project {
        /// Its name.
        name: String,
        /// Its workspaces.
        workspaces: usize,
    },
    /// A workspace.
    Workspace {
        /// Its host.
        host: String,
        /// Its id.
        id: String,
        /// Its name.
        name: String,
        /// Its branch.
        branch: Option<String>,
    },
    /// Start the session blank, with the agent's defaults (D-44). Model and mode join this step when the port
    /// lists them per host.
    Start,
}

impl FormEntry {
    /// A stable key.
    #[must_use]
    pub fn key(&self) -> String {
        match self {
            Self::Agent(Agent::Named(a)) => format!("form:agent:{a}"),
            Self::Agent(Agent::HostDefault) => "form:agent:default".to_owned(),
            Self::Project { name, .. } => format!("form:project:{name}"),
            Self::Workspace { host, id, .. } => format!("form:workspace:{host}:{id}"),
            Self::Start => "form:start".to_owned(),
        }
    }
}

/// One level of the form: a ring of entries.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FormLevel {
    /// Which step.
    pub step: Step,
    /// Its entries.
    pub entries: Vec<FormEntry>,
    /// The lit one.
    pub index: usize,
    /// Where its ring sits.
    pub ring: Ring,
}

impl FormLevel {
    fn new(step: Step, entries: Vec<FormEntry>, index: usize) -> Self {
        Self { step, index: index.min(entries.len().saturating_sub(1)), entries, ring: Ring::default() }
    }

    /// The lit entry.
    #[must_use]
    pub fn selected(&self) -> Option<&FormEntry> {
        self.entries.get(self.index)
    }

    /// Whether the ring wraps (DIAL-30).
    #[must_use]
    pub fn loops(&self) -> bool {
        self.entries.len() > super::wheel::LOOP_MIN
    }

    /// Turn by `n` entries (the stick).
    pub fn turn(&mut self, n: i32) {
        let loops = self.loops();
        turn_index(&mut self.index, &mut self.ring, self.entries.len(), loops, n);
    }

    /// A whole-entry step (D-pad, tap).
    pub fn step(&mut self, n: i32) {
        self.turn(n);
        self.ring.frac_milli = 0;
        self.ring.settle_ms = SETTLE_MS;
    }
}

/// What the form asks the host for when it is complete.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LaunchRequest {
    /// The host.
    pub host: String,
    /// The workspace.
    pub workspace: String,
    /// The agent, where the host lets the client pick it.
    pub agent: Option<String>,
}

/// What follows an entry.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Next {
    Level(FormLevel),
    Done(LaunchRequest),
}

/// The Launch agent form.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LaunchForm {
    data: LaunchData,
    /// The levels opened so far: the last one is active, the others are its parents.
    pub levels: Vec<FormLevel>,
}

impl LaunchForm {
    /// The form on its first step, or `None` when no host has a workspace to start in.
    #[must_use]
    pub fn new(data: LaunchData) -> Option<Self> {
        let agents = agents(&data);
        if agents.is_empty() {
            return None;
        }
        let here = data.here.as_ref().map(|h| FormEntry::Agent(Agent::Named(h.agent.clone())));
        let index = here.and_then(|h| agents.iter().position(|e| *e == h)).unwrap_or(0);
        let first = FormLevel::new(Step::Agent, agents, index);
        Some(Self { data, levels: vec![first] })
    }

    /// The active level.
    #[must_use]
    pub fn active(&self) -> Option<&FormLevel> {
        self.levels.last()
    }

    /// The active level, to turn it.
    pub fn active_mut(&mut self) -> Option<&mut FormLevel> {
        self.levels.last_mut()
    }

    /// The next step the lit entry leads to, as a dry run (DIAL-32): nothing is applied.
    #[must_use]
    pub fn preview(&self) -> Option<FormLevel> {
        match self.next()? {
            Next::Level(level) => Some(level),
            Next::Done(_) => None,
        }
    }

    /// Take the lit entry: the next step opens, or the form is complete and says what to start.
    pub fn pick(&mut self) -> Option<LaunchRequest> {
        match self.next()? {
            Next::Level(level) => {
                self.levels.push(level);
                None
            }
            Next::Done(request) => Some(request),
        }
    }

    /// Step back one level. `false` when the first level was left: the form is closed.
    pub fn back(&mut self) -> bool {
        self.levels.pop();
        !self.levels.is_empty()
    }

    /// What the lit entry of the active level leads to.
    fn next(&self) -> Option<Next> {
        let path: Vec<&FormEntry> = self.levels.iter().filter_map(FormLevel::selected).collect();
        let agent = match path.first()? {
            FormEntry::Agent(a) => a,
            FormEntry::Project { .. } | FormEntry::Workspace { .. } | FormEntry::Start => return None,
        };
        let project = path.iter().find_map(|e| match e {
            FormEntry::Project { name, .. } => Some(name.as_str()),
            FormEntry::Agent(_) | FormEntry::Workspace { .. } | FormEntry::Start => None,
        });
        let workspace = path.iter().find_map(|e| match e {
            FormEntry::Workspace { host, id, .. } => Some((host.clone(), id.clone())),
            FormEntry::Agent(_) | FormEntry::Project { .. } | FormEntry::Start => None,
        });
        let here = self.data.here.as_ref();
        Some(match path.last()? {
            FormEntry::Agent(_) => {
                let projects = projects(&self.data, agent);
                let here_project = here.and_then(|h| {
                    self.data.workspaces.iter().find(|w| w.host == h.host && w.id == h.workspace).map(|w| &w.project)
                });
                let index = here_project
                    .and_then(|p| {
                        projects.iter().position(|e| matches!(e, FormEntry::Project { name, .. } if name == p))
                    })
                    .unwrap_or(0);
                Next::Level(FormLevel::new(Step::Project, projects, index))
            }
            FormEntry::Project { name, .. } => {
                let spaces = workspaces(&self.data, agent, name);
                if spaces.len() == 1 {
                    Next::Level(FormLevel::new(Step::Options, vec![FormEntry::Start], 0))
                } else {
                    let index = here
                        .and_then(|h| {
                            spaces.iter().position(
                                |e| matches!(e, FormEntry::Workspace { host, id, .. } if *host == h.host && *id == h.workspace),
                            )
                        })
                        .unwrap_or(0);
                    Next::Level(FormLevel::new(Step::Workspace, spaces, index))
                }
            }
            FormEntry::Workspace { .. } => Next::Level(FormLevel::new(Step::Options, vec![FormEntry::Start], 0)),
            FormEntry::Start => {
                // The workspace step was skipped when the project has one workspace.
                let (host, workspace) = workspace.or_else(|| {
                    workspaces(&self.data, agent, project?).into_iter().find_map(|e| match e {
                        FormEntry::Workspace { host, id, .. } => Some((host, id)),
                        FormEntry::Agent(_) | FormEntry::Project { .. } | FormEntry::Start => None,
                    })
                })?;
                let agent = match agent {
                    Agent::Named(a) => Some(a.clone()),
                    Agent::HostDefault => None,
                };
                Next::Done(LaunchRequest { host, workspace, agent })
            }
        })
    }
}

/// Whether a host can start this agent.
fn offers(host: &LaunchHost, agent: &Agent) -> bool {
    match agent {
        Agent::Named(a) => host.agents.contains(a),
        Agent::HostDefault => host.agents.is_empty(),
    }
}

/// The workspaces where this agent can start.
fn usable<'a>(data: &'a LaunchData, agent: &'a Agent) -> impl Iterator<Item = &'a LaunchWorkspace> {
    data.workspaces.iter().filter(move |w| data.hosts.iter().any(|h| h.host == w.host && offers(h, agent)))
}

/// The agents of the hosts that have a workspace: the named ones in the hosts' order, then the hosts' default.
fn agents(data: &LaunchData) -> Vec<FormEntry> {
    let mut out: Vec<Agent> = vec![];
    let with_space = data.hosts.iter().filter(|h| data.workspaces.iter().any(|w| w.host == h.host));
    for host in with_space.clone() {
        for a in &host.agents {
            let agent = Agent::Named(a.clone());
            if !out.contains(&agent) {
                out.push(agent);
            }
        }
    }
    if with_space.clone().any(|h| h.agents.is_empty()) {
        out.push(Agent::HostDefault);
    }
    out.into_iter().map(FormEntry::Agent).collect()
}

/// The projects where this agent can start, by name.
fn projects(data: &LaunchData, agent: &Agent) -> Vec<FormEntry> {
    let mut names: Vec<&str> = usable(data, agent).map(|w| w.project.as_str()).collect();
    names.sort_unstable();
    names.dedup();
    names
        .into_iter()
        .map(|name| FormEntry::Project {
            name: name.to_owned(),
            workspaces: usable(data, agent).filter(|w| w.project == name).count(),
        })
        .collect()
}

/// The workspaces of a project where this agent can start, by name.
fn workspaces(data: &LaunchData, agent: &Agent, project: &str) -> Vec<FormEntry> {
    let mut spaces: Vec<&LaunchWorkspace> = usable(data, agent).filter(|w| w.project == project).collect();
    spaces.sort_by(|a, b| a.name.cmp(&b.name));
    spaces
        .into_iter()
        .map(|w| FormEntry::Workspace {
            host: w.host.clone(),
            id: w.id.clone(),
            name: w.name.clone(),
            branch: w.branch.clone(),
        })
        .collect()
}
