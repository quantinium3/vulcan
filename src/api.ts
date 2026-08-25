import { invoke } from "@tauri-apps/api/core";
import type {
  AgentPackage,
  AgentVersion,
  CommandOutput,
  ConnectionStatus,
  NewServer,
  ParameterDetail,
  ParameterSummary,
  ParameterWrite,
  ProvisionRun,
  Server,
  SysInfo,
} from "./types";

export const listServers = () => invoke<Server[]>("list_servers");

export const addServer = (input: NewServer) => invoke<Server>("add_server", { input });

export const updateServer = (id: number, input: NewServer) =>
  invoke<void>("update_server", { id, input });

export const deleteServer = (id: number) => invoke<void>("delete_server", { id });

export const setDefaultServer = (id: number) => invoke<void>("set_default_server", { id });

export const connectToServer = (id: number) => invoke<void>("connect_to_server", { id });

export const disconnect = () => invoke<void>("disconnect");

export const getConnectionStatus = () => invoke<ConnectionStatus>("get_connection_status");

export const runCommand = (command: string) =>
  invoke<CommandOutput>("run_command", { command });

export const provisionServer = (id: number) => invoke<void>("provision_server", { id });

export const streamCommand = (runId: string, command: string) =>
  invoke<void>("stream_command", { runId, command });

export const cancelStream = (runId: string) => invoke<boolean>("cancel_stream", { runId });

export const getSysInfo = () => invoke<SysInfo>("get_sysinfo");

export const getLastProvisionRun = (id: number) =>
  invoke<ProvisionRun | null>("get_last_provision_run", { id });

export const getAgentVersion = () => invoke<AgentVersion>("get_agent_version");

export const getPackages = () => invoke<AgentPackage[]>("get_packages");

export const resyncPackages = () => invoke<AgentPackage[]>("resync_packages");

export const installPackage = (id: string) => invoke<void>("install_package", { id });

export const removePackage = (id: string) => invoke<void>("remove_package", { id });

export const listParameters = (prefix?: string) =>
  invoke<ParameterSummary[]>("list_parameters", { prefix: prefix ?? null });

export const getParameter = (key: string, decrypt: boolean) =>
  invoke<ParameterDetail>("get_parameter", { key, decrypt });

export const putParameter = (key: string, value: string, encrypted: boolean) =>
  invoke<ParameterWrite>("put_parameter", { key, value, encrypted });

export const deleteParameter = (key: string) => invoke<void>("delete_parameter", { key });
