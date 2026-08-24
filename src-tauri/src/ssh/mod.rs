mod handler;
mod manager;
mod types;

pub use manager::SshManager;
pub use types::{
    AgentError, AgentPackage, AgentVersion, Chunk, CommandOutput, ConnectionStatus, SysInfo,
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
