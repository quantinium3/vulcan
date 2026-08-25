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
