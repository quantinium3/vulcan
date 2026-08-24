use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};

pub const MIGRATION_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS servers (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    name              TEXT NOT NULL,
    host              TEXT NOT NULL,
    port              INTEGER NOT NULL DEFAULT 22,
    username          TEXT NOT NULL,
    private_key_path  TEXT NOT NULL,
    passphrase        TEXT,
    is_default        INTEGER NOT NULL DEFAULT 0,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_servers_single_default
    ON servers(is_default) WHERE is_default = 1;
"#;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Server {
    pub id: i64,
    pub name: String,
    pub host: String,
    pub port: i64,
    pub username: String,
    pub private_key_path: String,
    pub passphrase: Option<String>,
    pub is_default: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct NewServer {
    pub name: String,
    pub host: String,
    pub port: i64,
    pub username: String,
    pub private_key_path: String,
    pub passphrase: Option<String>,
}

pub async fn list(pool: &SqlitePool) -> sqlx::Result<Vec<Server>> {
    sqlx::query_as::<_, Server>("SELECT * FROM servers ORDER BY id")
        .fetch_all(pool)
        .await
}

pub async fn get(pool: &SqlitePool, id: i64) -> sqlx::Result<Option<Server>> {
    sqlx::query_as::<_, Server>("SELECT * FROM servers WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
}

pub async fn get_default(pool: &SqlitePool) -> sqlx::Result<Option<Server>> {
    sqlx::query_as::<_, Server>("SELECT * FROM servers WHERE is_default = 1")
        .fetch_optional(pool)
        .await
}

/// Inserts a new server. The very first server ever added is automatically
/// marked as the default (the row that auto-connects on app startup); every
/// server after that starts out non-default.
pub async fn insert(pool: &SqlitePool, input: NewServer) -> sqlx::Result<Server> {
    let mut tx = pool.begin().await?;

    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM servers")
        .fetch_one(&mut *tx)
        .await?;
    let is_default = count == 0;

    let id = sqlx::query(
        r#"INSERT INTO servers (name, host, port, username, private_key_path, passphrase, is_default)
           VALUES (?, ?, ?, ?, ?, ?, ?)"#,
    )
    .bind(&input.name)
    .bind(&input.host)
    .bind(input.port)
    .bind(&input.username)
    .bind(&input.private_key_path)
    .bind(&input.passphrase)
    .bind(is_default)
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();

    let server = sqlx::query_as::<_, Server>("SELECT * FROM servers WHERE id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(server)
}

pub async fn update(pool: &SqlitePool, id: i64, input: NewServer) -> sqlx::Result<()> {
    sqlx::query(
        r#"UPDATE servers
           SET name = ?, host = ?, port = ?, username = ?, private_key_path = ?, passphrase = ?
           WHERE id = ?"#,
    )
    .bind(&input.name)
    .bind(&input.host)
    .bind(input.port)
    .bind(&input.username)
    .bind(&input.private_key_path)
    .bind(&input.passphrase)
    .bind(id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn delete(pool: &SqlitePool, id: i64) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;

    let was_default: Option<bool> =
        sqlx::query_scalar("SELECT is_default FROM servers WHERE id = ?")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;

    sqlx::query("DELETE FROM servers WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    if was_default == Some(true) {
        sqlx::query(
            "UPDATE servers SET is_default = 1
             WHERE id = (SELECT id FROM servers ORDER BY id LIMIT 1)",
        )
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

pub async fn set_default(pool: &SqlitePool, id: i64) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query("UPDATE servers SET is_default = 0")
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE servers SET is_default = 1 WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}
