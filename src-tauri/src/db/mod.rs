pub mod provision_runs;
pub mod servers;

use sqlx::SqlitePool;
use tauri::{AppHandle, Manager};
use tauri_plugin_sql::{DbInstances, DbPool, Migration, MigrationKind};

pub const DB_URL: &str = "sqlite:vulcan.db";

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create servers table",
            sql: servers::MIGRATION_SQL,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create provision_runs table",
            sql: provision_runs::MIGRATION_SQL,
            kind: MigrationKind::Up,
        },
    ]
}

/// Retrieves the `SqlitePool` that `tauri-plugin-sql` opened and migrated for
/// `DB_URL` during its own plugin setup (see the `preload` config in
/// `tauri.conf.json`). Panics if called before that setup ran.
pub fn pool(app: &AppHandle) -> SqlitePool {
    let instances = app.state::<DbInstances>();
    let lock = tauri::async_runtime::block_on(instances.0.read());
    match lock
        .get(DB_URL)
        .expect("sql plugin should have preloaded the database")
    {
        DbPool::Sqlite(pool) => pool.clone(),
    }
}
