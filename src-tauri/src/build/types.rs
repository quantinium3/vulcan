use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum BuildOutputEvent {
    Step {
        run_id: String,
        name: String,
    },
    Stdout {
        run_id: String,
        data: String,
    },
    Stderr {
        run_id: String,
        data: String,
    },
    Finished {
        run_id: String,
        tag: String,
        deploying: bool,
    },
    Failed {
        run_id: String,
        error: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolStatus {
    pub name: String,
    pub found: bool,
    pub version: Option<String>,
    pub hint: String,
}

/// What the desktop is about to execute locally, resolved from the server's
/// stored source config. Shown for confirmation before every build: these
/// commands come from the agent and run on the user's machine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildPlan {
    pub deployment_id: String,
    pub deployment_name: String,
    pub repository: String,
    pub git_ref: String,
    pub subdirectory: Option<String>,
    pub builder: String,
    pub dockerfile_path: Option<String>,
    pub install_command: Option<String>,
    pub build_command: Option<String>,
    pub start_command: Option<String>,
    pub uses_credential: bool,
    pub build_env_names: Vec<String>,
    pub secret_build_env_names: Vec<String>,
    pub zero_downtime: bool,
    pub tools: Vec<ToolStatus>,
}
