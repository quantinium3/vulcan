export type Server = {
  id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  private_key_path: string;
  passphrase: string | null;
  is_default: boolean;
  created_at: string;
};

export type NewServer = {
  name: string;
  host: string;
  port: number;
  username: string;
  private_key_path: string;
  passphrase: string | null;
};

export type ConnectionStatus =
  | { state: "Disconnected" }
  | { state: "Connecting"; server_id: number }
  | { state: "Connected"; server_id: number }
  | { state: "Reconnecting"; server_id: number; attempt: number; last_error: string };

export type CommandOutput = {
  stdout: string;
  stderr: string;
  exit_code: number | null;
};

export type ScriptOutputEvent =
  | { kind: "Stdout"; run_id: string; data: string }
  | { kind: "Stderr"; run_id: string; data: string }
  | { kind: "Finished"; run_id: string; exit_code: number | null }
  | { kind: "Failed"; run_id: string; error: string }
  | { kind: "Cancelled"; run_id: string };

export const STATUS_EVENT = "ssh://status-changed";
export const SCRIPT_OUTPUT_EVENT = "ssh://script-output";

export type Chunk = { stream: "out" | "err"; text: string };

export type AgentError = {
  kind: "Disconnected" | "Failed";
  message: string;
};

export type Disk = {
  name: string;
  mount_point: string;
  file_system: string;
  total_space: number;
  available_space: number;
  is_removable: boolean;
};

export type SysInfo = {
  name: string | null;
  kernel_version: string | null;
  os_version: string | null;
  long_os_version: string | null;
  long_kernel_version: string | null;
  distribution_id: string;
  distribution_id_like: string[];
  hostname: string | null;
  cpu_arch: string;
  physical_core_count: number | null;
  total_memory: number;
  total_swap: number;
  disks: Disk[];
};

export type ProvisionRun = {
  server_id: number;
  status: "finished" | "failed" | "cancelled";
  exit_code: number | null;
  error: string | null;
  chunks: Chunk[];
  finished_at: string;
};

export type AgentVersion = {
  version: string;
};

export type PackageDesiredState = "installed" | "removed";

export type PackageStatus =
  | "pending"
  | "installing"
  | "installed"
  | "failed"
  | "removing"
  | "removed";

export type AgentPackage = {
  id: string;
  name: string;
  description: string | null;
  desired_state: PackageDesiredState;
  status: PackageStatus;
  installed: boolean;
  last_error: string | null;
};

export type ParameterType = "string" | "secure_string";

export type ParameterSummary = {
  key: string;
  type: ParameterType;
  version: number;
  created_at: number;
  updated_at: number;
};

export type ParameterDetail = {
  key: string;
  type: ParameterType;
  version: number;
  value: string | null;
};

export type ParameterWrite = {
  key: string;
  version: number;
};

export type ProxyKind = "proxy" | "redirect" | "static";

export type TlsMode = "auto" | "custom" | "off";

export type UpstreamScheme = "http" | "https";

export type ProxyHost = {
  id: string;
  kind: ProxyKind;
  priority: number;
  enabled: boolean;
  upstream_container: string | null;
  upstream_host: string | null;
  upstream_port: number | null;
  upstream_scheme: UpstreamScheme;
  redirect_to: string | null;
  redirect_status: number | null;
  static_root: string | null;
  tls_mode: TlsMode;
  tls_certificate_parameter: string | null;
  tls_private_key_parameter: string | null;
  dns_provider_id: string | null;
  created_at: number;
  updated_at: number;
  domains: string[];
};

export type ProxyStatus = {
  hosts: number;
  enabled_hosts: number;
  last_applied_hash: string | null;
  pending: boolean;
};

export type DeploymentStatus =
  | "pending"
  | "deploying"
  | "running"
  | "failed"
  | "stopping"
  | "stopped";

export type Builder = "railpack" | "nixpacks" | "dockerfile";

export type EnvScope = "runtime" | "build" | "both";

export type DeploymentSource = {
  repository: string;
  git_ref: string;
  subdirectory: string | null;
  credential_key: string | null;
  builder: Builder;
  dockerfile_path: string | null;
  install_command: string | null;
  build_command: string | null;
  start_command: string | null;
};

export type DeploymentEnv = {
  name: string;
  scope: EnvScope;
  value: string | null;
  parameter_key: string | null;
};

export type DeploymentVolume = {
  container_path: string;
  volume_name: string;
  read_only: boolean;
};

export type DeploymentPort = {
  host_port: number;
  protocol: "tcp" | "udp";
  exposed: boolean;
};

export type DeploymentRelease = {
  id: string;
  deployment_id: string;
  tag: string;
  image: string;
  digest: string | null;
  source_ref: string | null;
  commit_sha: string | null;
  created_at: number;
};

export type Deployment = {
  id: string;
  name: string;
  desired_state: "running" | "stopped";
  status: DeploymentStatus;
  last_error: string | null;
  desired_release_id: string | null;
  active_release_id: string | null;
  container_port: number | null;
  memory_limit_mb: number | null;
  cpu_shares: number | null;
  health_path: string | null;
  health_timeout_seconds: number;
  proxy_host_id: string | null;
  retained_releases: number;
  created_at: number;
  updated_at: number;
  source: DeploymentSource | null;
  env: DeploymentEnv[];
  volumes: DeploymentVolume[];
  ports: DeploymentPort[];
};

export type ReleaseResponse = {
  release: DeploymentRelease;
  deploying: boolean;
};

export type AgentService = {
  id: string;
  container: string;
  enabled: boolean;
  running: boolean;
};

export type ToolStatus = {
  name: string;
  found: boolean;
  version: string | null;
  hint: string;
};

export type BuildPlan = {
  deployment_id: string;
  deployment_name: string;
  repository: string;
  git_ref: string;
  subdirectory: string | null;
  builder: Builder;
  dockerfile_path: string | null;
  install_command: string | null;
  build_command: string | null;
  start_command: string | null;
  uses_credential: boolean;
  build_env_names: string[];
  secret_build_env_names: string[];
  zero_downtime: boolean;
  tools: ToolStatus[];
};

export type BuildOutputEvent =
  | { kind: "Step"; run_id: string; name: string }
  | { kind: "Stdout"; run_id: string; data: string }
  | { kind: "Stderr"; run_id: string; data: string }
  | { kind: "Finished"; run_id: string; tag: string; deploying: boolean }
  | { kind: "Failed"; run_id: string; error: string };

export const BUILD_OUTPUT_EVENT = "build://output";

export type TerminalEvent =
  | { kind: "Output"; session_id: string; data: string }
  | { kind: "Closed"; session_id: string; exit_code: number | null };

export const TERMINAL_EVENT = "ssh://terminal";

export type LogStreamEvent =
  | { kind: "Frame"; stream_id: string; event: string; data: string }
  | { kind: "Closed"; stream_id: string; reason: string | null };

export const LOG_STREAM_EVENT = "ssh://log-stream";

export type ContainerMarker = {
  container: string;
  source: string;
  release: string | null;
};

export type StreamEnd = {
  container: string;
  reason: string;
};

export type AgentMarker = {
  source: string;
  version: string;
  buffered: number;
};

export type AgentLine = {
  at: number;
  level: string;
  target: string;
  message: string;
};

export type SystemUnit = {
  name: string;
  active: string;
  sub: string;
  description: string;
};

export type RetentionResult = {
  pruned_releases: number;
  garbage_collected: boolean;
};

export type HostSample = {
  ts: number;
  window_seconds: number;
  cpu_percent: number;
  memory_used: number;
  memory_total: number;
  swap_used: number;
  swap_total: number;
  load_one: number;
  load_five: number;
  load_fifteen: number;
  network_rx_bytes: number;
  network_tx_bytes: number;
};

export type FilesystemSample = {
  ts: number;
  mount_point: string;
  total_bytes: number;
  available_bytes: number;
};

export type DeploymentSample = {
  name: string;
  ts: number;
  deployment_id: string;
  window_seconds: number;
  cpu_percent: number;
  memory_used: number;
  memory_limit: number | null;
  network_rx_bytes: number;
  network_tx_bytes: number;
};

export type MetricsSnapshot = {
  host: HostSample | null;
  filesystems: FilesystemSample[];
  deployments: DeploymentSample[];
  sample_interval: number;
  retention: number;
};

export type HostPoint = {
  ts: number;
  cpu_percent: number;
  cpu_percent_max: number;
  memory_used: number;
  memory_total: number;
  swap_used: number;
  swap_total: number;
  load_one: number;
  load_five: number;
  load_fifteen: number;
  network_rx_bps: number;
  network_tx_bps: number;
};

export type FilesystemPoint = {
  ts: number;
  total_bytes: number;
  available_bytes: number;
};

export type FilesystemSeries = {
  mount_point: string;
  points: FilesystemPoint[];
};

export type HostHistory = {
  from: number;
  to: number;
  step: number;
  host: HostPoint[];
  filesystems: FilesystemSeries[];
};

export type DeploymentPoint = {
  ts: number;
  cpu_percent: number;
  cpu_percent_max: number;
  memory_used: number;
  memory_limit: number | null;
  network_rx_bps: number;
  network_tx_bps: number;
};

export type DeploymentHistory = {
  from: number;
  to: number;
  step: number;
  deployment_id: string;
  name: string;
  points: DeploymentPoint[];
};
