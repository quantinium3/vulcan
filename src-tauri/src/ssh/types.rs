use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "state")]
pub enum ConnectionStatus {
    Disconnected,
    Connecting {
        server_id: i64,
    },
    Connected {
        server_id: i64,
    },
    Reconnecting {
        server_id: i64,
        attempt: u32,
        last_error: String,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct CommandOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind")]
pub enum ScriptOutputEvent {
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
        exit_code: Option<u32>,
    },
    Failed {
        run_id: String,
        error: String,
    },
    Cancelled {
        run_id: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Disk {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub total_space: u64,
    pub available_space: u64,
    pub is_removable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SysInfo {
    pub name: Option<String>,
    pub kernel_version: Option<String>,
    pub os_version: Option<String>,
    pub long_os_version: Option<String>,
    pub long_kernel_version: Option<String>,
    pub distribution_id: String,
    #[serde(default)]
    pub distribution_id_like: Vec<String>,
    pub hostname: Option<String>,
    pub cpu_arch: String,
    pub physical_core_count: Option<usize>,
    pub total_memory: u64,
    pub total_swap: u64,
    #[serde(default)]
    pub disks: Vec<Disk>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub message: String,
    pub data: Option<T>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", content = "message")]
pub enum AgentError {
    Disconnected(String),
    Failed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Chunk {
    pub stream: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentVersion {
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPackage {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub desired_state: String,
    pub status: String,
    pub installed: bool,
    #[serde(default)]
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterSummary {
    pub key: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub version: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterDetail {
    pub key: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub version: i64,
    #[serde(default)]
    pub value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterWrite {
    pub key: String,
    pub version: i64,
}
