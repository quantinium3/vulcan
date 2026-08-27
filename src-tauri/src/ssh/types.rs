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
pub enum LogStreamEvent {
    Frame {
        stream_id: String,
        event: String,
        data: String,
    },
    Closed {
        stream_id: String,
        reason: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind")]
pub enum TerminalEvent {
    Output {
        session_id: String,
        data: String,
    },
    Closed {
        session_id: String,
        exit_code: Option<u32>,
    },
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyHost {
    pub id: String,
    pub kind: String,
    pub priority: i64,
    pub enabled: bool,
    #[serde(default)]
    pub upstream_container: Option<String>,
    #[serde(default)]
    pub upstream_host: Option<String>,
    #[serde(default)]
    pub upstream_port: Option<i64>,
    pub upstream_scheme: String,
    #[serde(default)]
    pub redirect_to: Option<String>,
    #[serde(default)]
    pub redirect_status: Option<i64>,
    #[serde(default)]
    pub static_root: Option<String>,
    pub tls_mode: String,
    #[serde(default)]
    pub tls_certificate_parameter: Option<String>,
    #[serde(default)]
    pub tls_private_key_parameter: Option<String>,
    #[serde(default)]
    pub dns_provider_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub domains: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyStatus {
    pub hosts: i64,
    pub enabled_hosts: i64,
    #[serde(default)]
    pub last_applied_hash: Option<String>,
    pub pending: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyHostInput {
    pub kind: String,
    pub domains: Vec<String>,
    pub priority: i64,
    pub enabled: bool,
    pub upstream_container: Option<String>,
    pub upstream_host: Option<String>,
    pub upstream_port: Option<i64>,
    pub upstream_scheme: String,
    pub redirect_to: Option<String>,
    pub redirect_status: Option<i64>,
    pub static_root: Option<String>,
    pub tls_mode: String,
    pub tls_certificate_parameter: Option<String>,
    pub tls_private_key_parameter: Option<String>,
    pub dns_provider_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentSource {
    pub repository: String,
    pub git_ref: String,
    #[serde(default)]
    pub subdirectory: Option<String>,
    #[serde(default)]
    pub credential_key: Option<String>,
    pub builder: String,
    #[serde(default)]
    pub dockerfile_path: Option<String>,
    #[serde(default)]
    pub install_command: Option<String>,
    #[serde(default)]
    pub build_command: Option<String>,
    #[serde(default)]
    pub start_command: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentEnv {
    pub name: String,
    pub scope: String,
    #[serde(default)]
    pub value: Option<String>,
    #[serde(default)]
    pub parameter_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentVolume {
    pub container_path: String,
    pub volume_name: String,
    pub read_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentPort {
    pub host_port: i64,
    pub protocol: String,
    pub exposed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentRelease {
    pub id: String,
    pub deployment_id: String,
    pub tag: String,
    pub image: String,
    #[serde(default)]
    pub digest: Option<String>,
    #[serde(default)]
    pub source_ref: Option<String>,
    #[serde(default)]
    pub commit_sha: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Deployment {
    pub id: String,
    pub name: String,
    pub desired_state: String,
    pub status: String,
    #[serde(default)]
    pub last_error: Option<String>,
    #[serde(default)]
    pub desired_release_id: Option<String>,
    #[serde(default)]
    pub active_release_id: Option<String>,
    #[serde(default)]
    pub container_port: Option<i64>,
    #[serde(default)]
    pub memory_limit_mb: Option<i64>,
    #[serde(default)]
    pub cpu_shares: Option<i64>,
    #[serde(default)]
    pub health_path: Option<String>,
    pub health_timeout_seconds: i64,
    #[serde(default)]
    pub proxy_host_id: Option<String>,
    pub retained_releases: i64,
    pub created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub source: Option<DeploymentSource>,
    #[serde(default)]
    pub env: Vec<DeploymentEnv>,
    #[serde(default)]
    pub volumes: Vec<DeploymentVolume>,
    #[serde(default)]
    pub ports: Vec<DeploymentPort>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReleaseResponse {
    pub release: DeploymentRelease,
    pub deploying: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentService {
    pub id: String,
    pub container: String,
    pub enabled: bool,
    pub running: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentSourceInput {
    pub repository: String,
    pub git_ref: Option<String>,
    pub subdirectory: Option<String>,
    pub credential_key: Option<String>,
    pub builder: Option<String>,
    pub dockerfile_path: Option<String>,
    pub install_command: Option<String>,
    pub build_command: Option<String>,
    pub start_command: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentEnvInput {
    pub name: String,
    pub scope: Option<String>,
    pub value: Option<String>,
    pub parameter_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentVolumeInput {
    pub container_path: String,
    pub volume_name: Option<String>,
    pub read_only: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentPortInput {
    pub host_port: i64,
    pub protocol: Option<String>,
    pub exposed: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentInput {
    pub name: String,
    pub container_port: Option<i64>,
    pub memory_limit_mb: Option<i64>,
    pub cpu_shares: Option<i64>,
    pub health_path: Option<String>,
    pub health_timeout_seconds: Option<i64>,
    pub proxy_host_id: Option<String>,
    pub retained_releases: Option<i64>,
    pub source: Option<DeploymentSourceInput>,
    pub env: Option<Vec<DeploymentEnvInput>>,
    pub volumes: Option<Vec<DeploymentVolumeInput>>,
    pub ports: Option<Vec<DeploymentPortInput>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentLine {
    pub at: i64,
    pub level: String,
    pub target: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemUnit {
    pub name: String,
    pub active: String,
    pub sub: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetentionResult {
    pub pruned_releases: i64,
    pub garbage_collected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostSample {
    pub ts: i64,
    pub window_seconds: i64,
    pub cpu_percent: f64,
    pub memory_used: i64,
    pub memory_total: i64,
    pub swap_used: i64,
    pub swap_total: i64,
    pub load_one: f64,
    pub load_five: f64,
    pub load_fifteen: f64,
    pub network_rx_bytes: i64,
    pub network_tx_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilesystemSample {
    pub ts: i64,
    pub mount_point: String,
    pub total_bytes: i64,
    pub available_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentSample {
    pub name: String,
    pub ts: i64,
    pub deployment_id: String,
    pub window_seconds: i64,
    pub cpu_percent: f64,
    pub memory_used: i64,
    pub memory_limit: Option<i64>,
    pub network_rx_bytes: i64,
    pub network_tx_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricsSnapshot {
    pub host: Option<HostSample>,
    #[serde(default)]
    pub filesystems: Vec<FilesystemSample>,
    #[serde(default)]
    pub deployments: Vec<DeploymentSample>,
    pub sample_interval: i64,
    pub retention: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostPoint {
    pub ts: i64,
    pub cpu_percent: f64,
    pub cpu_percent_max: f64,
    pub memory_used: i64,
    pub memory_total: i64,
    pub swap_used: i64,
    pub swap_total: i64,
    pub load_one: f64,
    pub load_five: f64,
    pub load_fifteen: f64,
    pub network_rx_bps: f64,
    pub network_tx_bps: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilesystemPoint {
    pub ts: i64,
    pub total_bytes: i64,
    pub available_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilesystemSeries {
    pub mount_point: String,
    #[serde(default)]
    pub points: Vec<FilesystemPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostHistory {
    pub from: i64,
    pub to: i64,
    pub step: i64,
    #[serde(default)]
    pub host: Vec<HostPoint>,
    #[serde(default)]
    pub filesystems: Vec<FilesystemSeries>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentPoint {
    pub ts: i64,
    pub cpu_percent: f64,
    pub cpu_percent_max: f64,
    pub memory_used: i64,
    pub memory_limit: Option<i64>,
    pub network_rx_bps: f64,
    pub network_tx_bps: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentHistory {
    pub from: i64,
    pub to: i64,
    pub step: i64,
    pub deployment_id: String,
    pub name: String,
    #[serde(default)]
    pub points: Vec<DeploymentPoint>,
}
