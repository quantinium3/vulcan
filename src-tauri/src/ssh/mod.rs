mod handler;
mod manager;
mod types;

pub use manager::SshManager;
pub use types::{
    AgentError, AgentLine, AgentPackage, AgentService, AgentVersion, Chunk, CommandOutput,
    ConnectionStatus, Deployment, DeploymentHistory, DeploymentInput, DeploymentRelease,
    HostHistory, MetricsSnapshot, ParameterDetail, ParameterSummary,
    ParameterWrite, ProxyHost, ProxyHostInput, ProxyStatus, ReleaseResponse, RetentionResult,
    SysInfo, SystemUnit,
};

use sqlx::SqlitePool;
use tauri::State;

use crate::db::provision_runs::{self, ProvisionRun};
use crate::db::servers::{self, NewServer, Server};

const SETUP_SCRIPT: &str = include_str!("../../scripts/setup.sh");

fn to_string_err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

fn to_agent_err(e: anyhow::Error) -> AgentError {
    AgentError::Failed(format!("{e:#}"))
}

fn ensure_connected(manager: &SshManager) -> Result<(), AgentError> {
    if matches!(manager.status(), ConnectionStatus::Connected { .. }) {
        Ok(())
    } else {
        Err(AgentError::Disconnected(
            "no active SSH connection to this server".into(),
        ))
    }
}

const MAX_KEY_LEN: usize = 512;
const MAX_VALUE_LEN: usize = 8 * 1024;

fn percent_encode(input: &str, keep_slash: bool) -> String {
    let mut out = String::with_capacity(input.len());

    for byte in input.as_bytes() {
        let literal = matches!(byte, b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9')
            || matches!(byte, b'-' | b'_' | b'.' | b'~')
            || (keep_slash && *byte == b'/');

        if literal {
            out.push(*byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }

    out
}

fn normalize_key(key: &str) -> Result<String, AgentError> {
    let key = format!("/{}", key.trim().trim_start_matches('/'));

    if key.len() > MAX_KEY_LEN {
        return Err(AgentError::Failed(format!(
            "key must be at most {MAX_KEY_LEN} bytes, got {}",
            key.len()
        )));
    }
    if key == "/" || key.ends_with('/') || key.contains("//") {
        return Err(AgentError::Failed(
            "key must look like /a/b: no empty segments and no trailing slash".into(),
        ));
    }
    if key.chars().any(|c| c.is_control()) {
        return Err(AgentError::Failed(
            "key must not contain control characters".into(),
        ));
    }

    Ok(key)
}

fn normalize_prefix(prefix: &str) -> Result<String, AgentError> {
    let prefix = format!("/{}", prefix.trim().trim_start_matches('/'));

    if prefix.len() > MAX_KEY_LEN {
        return Err(AgentError::Failed(format!(
            "prefix must be at most {MAX_KEY_LEN} bytes, got {}",
            prefix.len()
        )));
    }
    if prefix.chars().any(|c| c.is_control()) {
        return Err(AgentError::Failed(
            "prefix must not contain control characters".into(),
        ));
    }

    Ok(prefix)
}

fn parameter_path(key: &str) -> String {
    format!("/api/parameter{}", percent_encode(key, true))
}

fn check_package_id(id: &str) -> Result<(), AgentError> {
    let safe = !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '+'));

    if safe {
        Ok(())
    } else {
        Err(AgentError::Failed(format!("invalid package id {id:?}")))
    }
}

#[tauri::command]
pub async fn list_servers(pool: State<'_, SqlitePool>) -> Result<Vec<Server>, String> {
    servers::list(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn add_server(
    input: NewServer,
    pool: State<'_, SqlitePool>,
    manager: State<'_, SshManager>,
) -> Result<Server, String> {
    let server = servers::insert(&pool, input)
        .await
        .map_err(|e| e.to_string())?;

    manager
        .provision(server.id, SETUP_SCRIPT)
        .await
        .map_err(to_string_err)?;

    Ok(server)
}

#[tauri::command]
pub async fn update_server(
    id: i64,
    input: NewServer,
    pool: State<'_, SqlitePool>,
) -> Result<(), String> {
    servers::update(&pool, id, input)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_server(id: i64, pool: State<'_, SqlitePool>) -> Result<(), String> {
    provision_runs::delete_for_server(&pool, id)
        .await
        .map_err(|e| e.to_string())?;
    servers::delete(&pool, id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_default_server(id: i64, pool: State<'_, SqlitePool>) -> Result<(), String> {
    servers::set_default(&pool, id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn connect_to_server(id: i64, manager: State<'_, SshManager>) -> Result<(), String> {
    manager.connect_to_server(id).await.map_err(to_string_err)
}

#[tauri::command]
pub async fn disconnect(manager: State<'_, SshManager>) -> Result<(), String> {
    manager.disconnect().await;
    Ok(())
}

#[tauri::command]
pub fn get_connection_status(manager: State<'_, SshManager>) -> ConnectionStatus {
    manager.status()
}

#[tauri::command]
pub async fn run_command(
    command: String,
    manager: State<'_, SshManager>,
) -> Result<CommandOutput, String> {
    manager.run_command(&command).await.map_err(to_string_err)
}

#[tauri::command]
pub async fn stream_command(
    run_id: String,
    command: String,
    manager: State<'_, SshManager>,
) -> Result<(), String> {
    manager
        .stream_command(run_id, &command)
        .await
        .map_err(to_string_err)
}

#[tauri::command]
pub async fn cancel_stream(run_id: String, manager: State<'_, SshManager>) -> Result<bool, String> {
    Ok(manager.cancel_stream(&run_id).await)
}

#[tauri::command]
pub async fn provision_server(id: i64, manager: State<'_, SshManager>) -> Result<(), String> {
    manager
        .provision(id, SETUP_SCRIPT)
        .await
        .map_err(to_string_err)
}

#[tauri::command]
pub async fn get_sysinfo(manager: State<'_, SshManager>) -> Result<SysInfo, AgentError> {
    ensure_connected(&manager)?;
    manager
        .agent_get("/api/sysinfo")
        .await
        .map_err(to_agent_err)
}

fn range_query(from: Option<i64>, to: Option<i64>, step: Option<i64>) -> String {
    let mut parts = Vec::new();

    if let Some(from) = from {
        parts.push(format!("from={from}"));
    }
    if let Some(to) = to {
        parts.push(format!("to={to}"));
    }
    if let Some(step) = step {
        parts.push(format!("step={step}"));
    }

    if parts.is_empty() {
        String::new()
    } else {
        format!("?{}", parts.join("&"))
    }
}

#[tauri::command]
pub async fn get_metrics(manager: State<'_, SshManager>) -> Result<MetricsSnapshot, AgentError> {
    ensure_connected(&manager)?;
    manager
        .agent_get("/api/metrics")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_metrics_history(
    from: Option<i64>,
    to: Option<i64>,
    step: Option<i64>,
    manager: State<'_, SshManager>,
) -> Result<HostHistory, AgentError> {
    ensure_connected(&manager)?;

    let path = format!("/api/metrics/history{}", range_query(from, to, step));

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_deployment_metrics(
    id: String,
    from: Option<i64>,
    to: Option<i64>,
    step: Option<i64>,
    manager: State<'_, SshManager>,
) -> Result<DeploymentHistory, AgentError> {
    ensure_connected(&manager)?;

    let path = format!(
        "{}/metrics{}",
        deployment_path(&id),
        range_query(from, to, step)
    );

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_last_provision_run(
    id: i64,
    pool: State<'_, SqlitePool>,
) -> Result<Option<ProvisionRun>, String> {
    provision_runs::latest(&pool, id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_agent_version(manager: State<'_, SshManager>) -> Result<AgentVersion, AgentError> {
    ensure_connected(&manager)?;
    manager
        .agent_get("/api/version")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_packages(manager: State<'_, SshManager>) -> Result<Vec<AgentPackage>, AgentError> {
    ensure_connected(&manager)?;
    manager
        .agent_get("/api/package")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn resync_packages(
    manager: State<'_, SshManager>,
) -> Result<Vec<AgentPackage>, AgentError> {
    ensure_connected(&manager)?;
    manager
        .agent_post_json("/api/package/resync")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn install_package(id: String, manager: State<'_, SshManager>) -> Result<(), AgentError> {
    ensure_connected(&manager)?;
    check_package_id(&id)?;
    manager
        .agent_post(&format!("/api/package/{id}/install"))
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn remove_package(id: String, manager: State<'_, SshManager>) -> Result<(), AgentError> {
    ensure_connected(&manager)?;
    check_package_id(&id)?;
    manager
        .agent_post(&format!("/api/package/{id}/remove"))
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn list_parameters(
    prefix: Option<String>,
    manager: State<'_, SshManager>,
) -> Result<Vec<ParameterSummary>, AgentError> {
    ensure_connected(&manager)?;

    let path = match prefix {
        Some(prefix) => format!(
            "/api/parameter?prefix={}",
            percent_encode(&normalize_prefix(&prefix)?, false)
        ),
        None => "/api/parameter".to_string(),
    };

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_parameter(
    key: String,
    decrypt: bool,
    manager: State<'_, SshManager>,
) -> Result<ParameterDetail, AgentError> {
    ensure_connected(&manager)?;

    let key = normalize_key(&key)?;
    let query = if decrypt { "?decrypt=true" } else { "" };
    let path = format!("{}{query}", parameter_path(&key));

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn put_parameter(
    key: String,
    value: String,
    encrypted: bool,
    manager: State<'_, SshManager>,
) -> Result<ParameterWrite, AgentError> {
    ensure_connected(&manager)?;

    let key = normalize_key(&key)?;

    if value.len() > MAX_VALUE_LEN {
        return Err(AgentError::Failed(format!(
            "value must be at most {MAX_VALUE_LEN} bytes, got {}",
            value.len()
        )));
    }

    let body = serde_json::json!({
        "type": if encrypted { "secure_string" } else { "string" },
        "value": value,
    })
    .to_string();

    manager
        .agent_put(&parameter_path(&key), body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn delete_parameter(
    key: String,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let key = normalize_key(&key)?;

    manager
        .agent_delete(&parameter_path(&key))
        .await
        .map_err(to_agent_err)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SHELL_METACHARACTERS: [char; 14] = [
        '\'', '"', '`', '$', '(', ')', ';', '|', '&', '<', '>', ' ', '\n', '\\',
    ];

    #[test]
    fn a_key_is_normalized_to_a_leading_slash() {
        assert_eq!(normalize_key("app/name").unwrap(), "/app/name");
        assert_eq!(normalize_key("/app/name").unwrap(), "/app/name");
        assert_eq!(normalize_key("  /app/name  ").unwrap(), "/app/name");
    }

    #[test]
    fn malformed_keys_are_rejected() {
        for key in ["", "/", "//", "/app//name", "/app/name/", "/app/na\u{0}me"] {
            assert!(normalize_key(key).is_err(), "expected {key:?} to be rejected");
        }
    }

    #[test]
    fn an_over_long_key_is_rejected() {
        assert!(normalize_key(&"a".repeat(MAX_KEY_LEN)).is_err());
    }

    #[test]
    fn shell_metacharacters_never_survive_into_the_request_path() {
        let hostile = [
            "/app/$(whoami)",
            "/app/`id`",
            "/app/'; rm -rf /; '",
            "/app/a b",
            "/app/a|b",
            "/app/a&b",
            "/app/a;b",
            "/app/a>b",
            "/app/a\"b",
            "/app/a\\b",
        ];

        for key in hostile {
            let normalized = normalize_key(key).expect("arges accepts these key shapes");
            let path = parameter_path(&normalized);

            for meta in SHELL_METACHARACTERS {
                assert!(
                    !path.contains(meta),
                    "{path:?} still contains {meta:?} from key {key:?}"
                );
            }
        }
    }

    #[test]
    fn encoding_keeps_slashes_in_paths_and_escapes_them_in_queries() {
        assert_eq!(percent_encode("/app/db", true), "/app/db");
        assert_eq!(percent_encode("/app/db", false), "%2Fapp%2Fdb");
    }

    #[test]
    fn a_prefix_with_metacharacters_is_encoded() {
        let prefix = normalize_prefix("/app/$(id)").unwrap();
        let encoded = percent_encode(&prefix, false);

        for meta in SHELL_METACHARACTERS {
            assert!(!encoded.contains(meta), "{encoded:?} contains {meta:?}");
        }
    }
}

fn proxy_path(id: &str) -> String {
    format!("/api/proxy/{}", percent_encode(id, false))
}

#[tauri::command]
pub async fn list_proxy_hosts(
    manager: State<'_, SshManager>,
) -> Result<Vec<ProxyHost>, AgentError> {
    ensure_connected(&manager)?;

    manager.agent_get("/api/proxy").await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_proxy_status(manager: State<'_, SshManager>) -> Result<ProxyStatus, AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_get("/api/proxy/status")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn create_proxy_host(
    input: ProxyHostInput,
    manager: State<'_, SshManager>,
) -> Result<ProxyHost, AgentError> {
    ensure_connected(&manager)?;

    let body = serde_json::to_string(&input).map_err(|e| AgentError::Failed(e.to_string()))?;

    manager
        .agent_post_body("/api/proxy", body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn update_proxy_host(
    id: String,
    input: ProxyHostInput,
    manager: State<'_, SshManager>,
) -> Result<ProxyHost, AgentError> {
    ensure_connected(&manager)?;

    let body = serde_json::to_string(&input).map_err(|e| AgentError::Failed(e.to_string()))?;

    manager
        .agent_put(&proxy_path(&id), body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn delete_proxy_host(
    id: String,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_delete(&proxy_path(&id))
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn set_proxy_host_enabled(
    id: String,
    enabled: bool,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let action = if enabled { "enable" } else { "disable" };
    let path = format!("{}/{action}", proxy_path(&id));

    manager.agent_post(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn apply_proxy_config(manager: State<'_, SshManager>) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_post("/api/proxy/apply")
        .await
        .map_err(to_agent_err)
}

fn deployment_path(id: &str) -> String {
    format!("/api/deployment/{}", percent_encode(id, false))
}

#[tauri::command]
pub async fn list_deployments(
    manager: State<'_, SshManager>,
) -> Result<Vec<Deployment>, AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_get("/api/deployment")
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_deployment(
    id: String,
    manager: State<'_, SshManager>,
) -> Result<Deployment, AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_get(&deployment_path(&id))
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn list_releases(
    id: String,
    manager: State<'_, SshManager>,
) -> Result<Vec<DeploymentRelease>, AgentError> {
    ensure_connected(&manager)?;

    let path = format!("{}/release", deployment_path(&id));

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn register_release(
    id: String,
    tag: String,
    commit_sha: Option<String>,
    source_ref: Option<String>,
    deploy: bool,
    manager: State<'_, SshManager>,
) -> Result<ReleaseResponse, AgentError> {
    ensure_connected(&manager)?;

    let body = serde_json::json!({
        "tag": tag,
        "commit_sha": commit_sha,
        "source_ref": source_ref,
        "deploy": deploy,
    })
    .to_string();

    let path = format!("{}/release", deployment_path(&id));

    manager
        .agent_post_body(&path, body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn rollback_deployment(
    id: String,
    release_id: String,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let path = format!(
        "{}/rollback/{}",
        deployment_path(&id),
        percent_encode(&release_id, false)
    );

    manager.agent_post(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn set_deployment_running(
    id: String,
    running: bool,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let action = if running { "start" } else { "stop" };
    let path = format!("{}/{action}", deployment_path(&id));

    manager.agent_post(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_services(
    manager: State<'_, SshManager>,
) -> Result<Vec<AgentService>, AgentError> {
    ensure_connected(&manager)?;

    manager.agent_get("/api/service").await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn set_service_enabled(
    id: String,
    enabled: bool,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let action = if enabled { "enable" } else { "disable" };
    let path = format!("/api/service/{}/{action}", percent_encode(&id, false));

    manager.agent_post(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn create_deployment(
    input: DeploymentInput,
    manager: State<'_, SshManager>,
) -> Result<Deployment, AgentError> {
    ensure_connected(&manager)?;

    let body = serde_json::to_string(&input).map_err(|e| AgentError::Failed(e.to_string()))?;

    manager
        .agent_post_body("/api/deployment", body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn update_deployment(
    id: String,
    input: DeploymentInput,
    manager: State<'_, SshManager>,
) -> Result<Deployment, AgentError> {
    ensure_connected(&manager)?;

    let body = serde_json::to_string(&input).map_err(|e| AgentError::Failed(e.to_string()))?;

    manager
        .agent_put(&deployment_path(&id), body)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn delete_deployment(
    id: String,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_delete(&deployment_path(&id))
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn open_shell(
    session_id: String,
    cols: u32,
    rows: u32,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    manager
        .open_shell(session_id, cols, rows)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn write_shell(
    session_id: String,
    data: String,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    manager
        .write_shell(&session_id, &data)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn resize_shell(
    session_id: String,
    cols: u32,
    rows: u32,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    manager
        .resize_shell(&session_id, cols, rows)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn close_shell(
    session_id: String,
    manager: State<'_, SshManager>,
) -> Result<bool, AgentError> {
    Ok(manager.close_shell(&session_id).await)
}

#[tauri::command]
pub async fn follow_deployment_logs(
    stream_id: String,
    id: String,
    tail: i64,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let path = format!("{}/logs?tail={tail}", deployment_path(&id));

    manager
        .agent_sse(stream_id, &path)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn follow_service_logs(
    stream_id: String,
    id: String,
    tail: i64,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let path = format!(
        "/api/service/{}/logs?tail={tail}",
        percent_encode(&id, false)
    );

    manager
        .agent_sse(stream_id, &path)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn follow_agent_logs(
    stream_id: String,
    tail: i64,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    ensure_connected(&manager)?;

    let path = format!("/api/agent/logs?tail={tail}");

    manager
        .agent_sse(stream_id, &path)
        .await
        .map_err(to_agent_err)
}

#[tauri::command]
pub async fn get_agent_log_history(
    tail: i64,
    since: Option<String>,
    manager: State<'_, SshManager>,
) -> Result<Vec<AgentLine>, AgentError> {
    ensure_connected(&manager)?;

    let mut path = format!("/api/agent/logs/history?tail={tail}");
    if let Some(since) = since.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        path.push_str(&format!("&since={}", percent_encode(since, false)));
    }

    manager.agent_get(&path).await.map_err(to_agent_err)
}

#[tauri::command]
pub async fn cancel_log_stream(
    stream_id: String,
    manager: State<'_, SshManager>,
) -> Result<bool, AgentError> {
    Ok(manager.cancel_sse(&stream_id).await)
}

fn shell_single_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', r"'\''"))
}

/// journalctl priority maps onto tracing levels the same way arges does, so a
/// line read here reads identically to one from the agent's own endpoint.
fn level_of(priority: Option<&str>) -> String {
    match priority {
        Some("0") | Some("1") | Some("2") | Some("3") => "ERROR",
        Some("4") => "WARN",
        Some("5") => "INFO",
        Some("6") => "DEBUG",
        _ => "TRACE",
    }
    .to_string()
}

#[tauri::command]
pub async fn list_system_units(
    manager: State<'_, SshManager>,
) -> Result<Vec<SystemUnit>, AgentError> {
    ensure_connected(&manager)?;

    let output = manager
        .run_command(
            "systemctl list-units --type=service --all --no-legend --no-pager --plain",
        )
        .await
        .map_err(to_agent_err)?;

    if output.exit_code != Some(0) {
        return Err(AgentError::Failed(format!(
            "could not list services: {}",
            output.stderr.trim()
        )));
    }

    let mut units = Vec::new();

    for line in output.stdout.lines() {
        let mut parts = line.split_whitespace();
        let (Some(name), Some(_load), Some(active), Some(sub)) =
            (parts.next(), parts.next(), parts.next(), parts.next())
        else {
            continue;
        };

        units.push(SystemUnit {
            name: name.trim_start_matches('\u{25cf}').to_string(),
            active: active.to_string(),
            sub: sub.to_string(),
            description: parts.collect::<Vec<_>>().join(" "),
        });
    }

    units.sort_by(|a, b| a.name.cmp(&b.name));

    Ok(units)
}

#[tauri::command]
pub async fn read_journal(
    unit: Option<String>,
    tail: i64,
    since: Option<String>,
    manager: State<'_, SshManager>,
) -> Result<Vec<AgentLine>, AgentError> {
    ensure_connected(&manager)?;

    let tail = tail.clamp(1, 5000);
    let mut command = String::from("journalctl");

    if let Some(unit) = unit.as_deref().map(str::trim).filter(|u| !u.is_empty()) {
        command.push_str(&format!(" -u {}", shell_single_quote(unit)));
    }
    if let Some(since) = since.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        command.push_str(&format!(" --since {}", shell_single_quote(since)));
    }

    // Reading other units' entries needs root or membership of adm /
    // systemd-journal. Without one of those journalctl quietly returns only
    // the caller's own journal rather than failing, so escalate up front.
    let command = format!(
        "if [ \"$(id -u)\" -eq 0 ] || id -nG | grep -qw adm || id -nG | grep -qw systemd-journal; \
         then {command} -n {tail} -o json --no-pager; \
         else sudo -n {command} -n {tail} -o json --no-pager; fi"
    );

    let output = manager
        .run_command(&command)
        .await
        .map_err(to_agent_err)?;

    if output.exit_code != Some(0) {
        return Err(AgentError::Failed(format!(
            "journalctl failed: {}",
            output.stderr.trim()
        )));
    }

    let mut lines = Vec::new();

    for raw in output.stdout.lines() {
        let Ok(entry) = serde_json::from_str::<serde_json::Value>(raw) else {
            continue;
        };

        let message = match entry.get("MESSAGE") {
            Some(serde_json::Value::String(text)) => text.clone(),
            // A binary message comes back as an array of byte values.
            Some(serde_json::Value::Array(bytes)) => bytes
                .iter()
                .filter_map(|b| b.as_u64())
                .map(|b| b as u8 as char)
                .collect(),
            _ => continue,
        };

        let at = entry
            .get("__REALTIME_TIMESTAMP")
            .and_then(|v| v.as_str())
            .and_then(|v| v.parse::<i64>().ok())
            .map(|micros| micros / 1000)
            .unwrap_or(0);

        let target = entry
            .get("TARGET")
            .and_then(|v| v.as_str())
            .or_else(|| entry.get("SYSLOG_IDENTIFIER").and_then(|v| v.as_str()))
            .unwrap_or("unknown")
            .to_string();

        lines.push(AgentLine {
            at,
            level: level_of(entry.get("PRIORITY").and_then(|v| v.as_str())),
            target,
            message,
        });
    }

    Ok(lines)
}

#[tauri::command]
pub async fn run_retention(
    manager: State<'_, SshManager>,
) -> Result<RetentionResult, AgentError> {
    ensure_connected(&manager)?;

    manager
        .agent_post_json("/api/deployment/retention")
        .await
        .map_err(to_agent_err)
}
