use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};

use crate::ssh::Chunk;

pub const MIGRATION_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS provision_runs (
    server_id    INTEGER PRIMARY KEY,
    status       TEXT NOT NULL,
    exit_code    INTEGER,
    error        TEXT,
    chunks       TEXT NOT NULL,
    finished_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"#;

#[derive(Debug, Clone, FromRow)]
struct Row {
    server_id: i64,
    status: String,
    exit_code: Option<i64>,
    error: Option<String>,
    chunks: String,
    finished_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProvisionRun {
    pub server_id: i64,
    pub status: String,
    pub exit_code: Option<i64>,
    pub error: Option<String>,
    pub chunks: Vec<Chunk>,
    pub finished_at: String,
}

pub async fn save(
    pool: &SqlitePool,
    server_id: i64,
    status: &str,
    exit_code: Option<u32>,
    error: Option<String>,
    chunks: &[Chunk],
) -> sqlx::Result<()> {
    let encoded = serde_json::to_string(chunks).unwrap_or_else(|_| "[]".to_string());

    sqlx::query(
        r#"INSERT INTO provision_runs (server_id, status, exit_code, error, chunks, finished_at)
           VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(server_id) DO UPDATE SET
               status = excluded.status,
               exit_code = excluded.exit_code,
               error = excluded.error,
               chunks = excluded.chunks,
               finished_at = excluded.finished_at"#,
    )
    .bind(server_id)
    .bind(status)
    .bind(exit_code.map(i64::from))
    .bind(error)
    .bind(encoded)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn latest(pool: &SqlitePool, server_id: i64) -> sqlx::Result<Option<ProvisionRun>> {
    let row = sqlx::query_as::<_, Row>("SELECT * FROM provision_runs WHERE server_id = ?")
        .bind(server_id)
        .fetch_optional(pool)
        .await?;

    Ok(row.map(|row| ProvisionRun {
        server_id: row.server_id,
        status: row.status,
        exit_code: row.exit_code,
        error: row.error,
        chunks: serde_json::from_str(&row.chunks).unwrap_or_default(),
        finished_at: row.finished_at,
    }))
}

pub async fn delete_for_server(pool: &SqlitePool, server_id: i64) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM provision_runs WHERE server_id = ?")
        .bind(server_id)
        .execute(pool)
        .await?;
    Ok(())
}
