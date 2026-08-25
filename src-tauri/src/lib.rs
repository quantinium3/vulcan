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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
