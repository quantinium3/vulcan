mod build;
mod db;
mod ssh;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let pool = db::pool(app.handle());
            app.manage(pool.clone());

            let manager = ssh::SshManager::new(pool.clone(), app.handle().clone());
            app.manage(manager);

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                match db::servers::get_default(&pool).await {
                    Ok(Some(server)) => {
                        let manager = handle.state::<ssh::SshManager>();
                        let _ = manager.connect_to_server(server.id).await;
                    }
                    Ok(None) => {}
                    Err(e) => {
                        eprintln!("failed to look up default server on startup: {e}");
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ssh::list_servers,
            ssh::add_server,
            ssh::update_server,
            ssh::delete_server,
            ssh::set_default_server,
            ssh::connect_to_server,
            ssh::disconnect,
            ssh::get_connection_status,
            ssh::run_command,
            ssh::provision_server,
            ssh::stream_command,
            ssh::cancel_stream,
            ssh::get_sysinfo,
            ssh::get_metrics,
            ssh::get_metrics_history,
            ssh::get_deployment_metrics,
            ssh::get_agent_version,
            ssh::get_last_provision_run,
            ssh::get_packages,
            ssh::resync_packages,
            ssh::install_package,
            ssh::remove_package,
            ssh::list_parameters,
            ssh::get_parameter,
            ssh::put_parameter,
            ssh::delete_parameter,
            ssh::list_proxy_hosts,
            ssh::get_proxy_status,
            ssh::create_proxy_host,
            ssh::update_proxy_host,
            ssh::delete_proxy_host,
            ssh::set_proxy_host_enabled,
            ssh::apply_proxy_config,
            ssh::list_deployments,
            ssh::create_deployment,
            ssh::update_deployment,
            ssh::delete_deployment,
            ssh::get_deployment,
            ssh::list_releases,
            ssh::register_release,
            ssh::rollback_deployment,
            ssh::set_deployment_running,
            ssh::get_services,
            ssh::set_service_enabled,
            ssh::follow_deployment_logs,
            ssh::follow_service_logs,
            ssh::follow_agent_logs,
            ssh::get_agent_log_history,
            ssh::run_retention,
            ssh::list_system_units,
            ssh::read_journal,
            ssh::cancel_log_stream,
            ssh::open_shell,
            ssh::write_shell,
            ssh::resize_shell,
            ssh::close_shell,
            build::get_build_plan,
            build::run_build,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
