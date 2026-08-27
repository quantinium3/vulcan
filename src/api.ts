import { invoke } from "@tauri-apps/api/core";
import type { DeploymentInput } from "./lib/deployment-schema";
import type { ProxyHostRequest } from "./lib/proxy-schema";
import type {
  AgentLine,
  AgentPackage,
  AgentService,
  BuildPlan,
  Deployment,
  DeploymentRelease,
  ReleaseResponse,
  AgentVersion,
  CommandOutput,
  ConnectionStatus,
  DeploymentHistory,
  HostHistory,
  MetricsSnapshot,
  NewServer,
  ParameterDetail,
  ParameterSummary,
  ParameterWrite,
  ProvisionRun,
  ProxyHost,
  ProxyStatus,
  RetentionResult,
  Server,
  SysInfo,
  SystemUnit,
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

export const getMetrics = () => invoke<MetricsSnapshot>("get_metrics");

export const getMetricsHistory = (from: number, to: number, step?: number) =>
  invoke<HostHistory>("get_metrics_history", { from, to, step });

export const getDeploymentMetrics = (id: string, from: number, to: number, step?: number) =>
  invoke<DeploymentHistory>("get_deployment_metrics", { id, from, to, step });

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

export const listProxyHosts = () => invoke<ProxyHost[]>("list_proxy_hosts");

export const getProxyStatus = () => invoke<ProxyStatus>("get_proxy_status");

export const createProxyHost = (input: ProxyHostRequest) =>
  invoke<ProxyHost>("create_proxy_host", { input });

export const updateProxyHost = (id: string, input: ProxyHostRequest) =>
  invoke<ProxyHost>("update_proxy_host", { id, input });

export const deleteProxyHost = (id: string) => invoke<void>("delete_proxy_host", { id });

export const setProxyHostEnabled = (id: string, enabled: boolean) =>
  invoke<void>("set_proxy_host_enabled", { id, enabled });

export const applyProxyConfig = () => invoke<void>("apply_proxy_config");

export const listDeployments = () => invoke<Deployment[]>("list_deployments");

export const getDeployment = (id: string) => invoke<Deployment>("get_deployment", { id });

export const listReleases = (id: string) =>
  invoke<DeploymentRelease[]>("list_releases", { id });

export const registerRelease = (
  id: string,
  tag: string,
  commitSha: string | null,
  sourceRef: string | null,
  deploy: boolean,
) =>
  invoke<ReleaseResponse>("register_release", {
    id,
    tag,
    commitSha,
    sourceRef,
    deploy,
  });

export const rollbackDeployment = (id: string, releaseId: string) =>
  invoke<void>("rollback_deployment", { id, releaseId });

export const setDeploymentRunning = (id: string, running: boolean) =>
  invoke<void>("set_deployment_running", { id, running });

export const getServices = () => invoke<AgentService[]>("get_services");

export const setServiceEnabled = (id: string, enabled: boolean) =>
  invoke<void>("set_service_enabled", { id, enabled });

export const getBuildPlan = (id: string) => invoke<BuildPlan>("get_build_plan", { id });

export const runBuild = (runId: string, id: string, deploy: boolean) =>
  invoke<void>("run_build", { runId, id, deploy });

export const createDeployment = (input: DeploymentInput) =>
  invoke<Deployment>("create_deployment", { input });

export const updateDeployment = (id: string, input: DeploymentInput) =>
  invoke<Deployment>("update_deployment", { id, input });

export const deleteDeployment = (id: string) => invoke<void>("delete_deployment", { id });

export const openShell = (sessionId: string, cols: number, rows: number) =>
  invoke<void>("open_shell", { sessionId, cols, rows });

export const writeShell = (sessionId: string, data: string) =>
  invoke<void>("write_shell", { sessionId, data });

export const resizeShell = (sessionId: string, cols: number, rows: number) =>
  invoke<void>("resize_shell", { sessionId, cols, rows });

export const closeShell = (sessionId: string) =>
  invoke<boolean>("close_shell", { sessionId });

export const followDeploymentLogs = (streamId: string, id: string, tail: number) =>
  invoke<void>("follow_deployment_logs", { streamId, id, tail });

export const followServiceLogs = (streamId: string, id: string, tail: number) =>
  invoke<void>("follow_service_logs", { streamId, id, tail });

export const followAgentLogs = (streamId: string, tail: number) =>
  invoke<void>("follow_agent_logs", { streamId, tail });

export const getAgentLogHistory = (tail: number, since: string | null) =>
  invoke<AgentLine[]>("get_agent_log_history", { tail, since });

export const cancelLogStream = (streamId: string) =>
  invoke<boolean>("cancel_log_stream", { streamId });

export const listSystemUnits = () => invoke<SystemUnit[]>("list_system_units");

export const readJournal = (unit: string | null, tail: number, since: string | null) =>
  invoke<AgentLine[]>("read_journal", { unit, tail, since });

export const runRetention = () => invoke<RetentionResult>("run_retention");
