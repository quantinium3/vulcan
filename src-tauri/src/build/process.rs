use std::process::Stdio;

use anyhow::{bail, Context, Result};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

use crate::build::types::BuildOutputEvent;

pub const BUILD_OUTPUT_EVENT: &str = "build://output";

pub struct Runner {
    app: AppHandle,
    run_id: String,
}

impl Runner {
    pub fn new(app: AppHandle, run_id: String) -> Self {
        Self { app, run_id }
    }

    pub fn note(&self, text: impl Into<String>) {
        self.emit(BuildOutputEvent::Stdout {
            run_id: self.run_id.clone(),
            data: format!("{}\n", text.into()),
        });
    }

    pub fn step(&self, text: impl Into<String>) {
        self.emit(BuildOutputEvent::Step {
            run_id: self.run_id.clone(),
            name: text.into(),
        });
    }

    fn emit(&self, event: BuildOutputEvent) {
        let _ = self.app.emit(BUILD_OUTPUT_EVENT, event);
    }

    /// Runs `program` with `args`, streaming both pipes to the UI as they
    /// arrive. `secrets` are redacted from the echoed command line so a token
    /// in a clone URL does not end up in the build log.
    pub async fn run(
        &self,
        program: &str,
        args: &[String],
        cwd: Option<&std::path::Path>,
        env: &[(String, String)],
        secrets: &[String],
    ) -> Result<()> {
        let shown = redact(&format!("{program} {}", args.join(" ")), secrets);
        self.note(format!("$ {shown}"));

        let mut command = Command::new(program);
        command
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        if let Some(cwd) = cwd {
            command.current_dir(cwd);
        }
        for (name, value) in env {
            command.env(name, value);
        }

        let mut child = command
            .spawn()
            .with_context(|| format!("failed to start {program}"))?;

        let stdout = child.stdout.take().context("no stdout pipe")?;
        let stderr = child.stderr.take().context("no stderr pipe")?;

        let out = self.pump(stdout, false, secrets.to_vec());
        let err = self.pump(stderr, true, secrets.to_vec());
        let (_, _) = tokio::join!(out, err);

        let status = child.wait().await.context("failed to wait for the build")?;

        if !status.success() {
            bail!(
                "{program} exited with {}",
                status
                    .code()
                    .map(|c| c.to_string())
                    .unwrap_or_else(|| "a signal".to_string())
            );
        }

        Ok(())
    }

    async fn pump<R>(&self, reader: R, is_stderr: bool, secrets: Vec<String>)
    where
        R: tokio::io::AsyncRead + Unpin,
    {
        let mut lines = BufReader::new(reader).lines();

        while let Ok(Some(line)) = lines.next_line().await {
            let data = format!("{}\n", redact(&line, &secrets));
            self.emit(if is_stderr {
                BuildOutputEvent::Stderr {
                    run_id: self.run_id.clone(),
                    data,
                }
            } else {
                BuildOutputEvent::Stdout {
                    run_id: self.run_id.clone(),
                    data,
                }
            });
        }
    }

    /// Captures stdout instead of streaming it, for the short commands whose
    /// output we need as a value (`git rev-parse`).
    pub async fn capture(
        &self,
        program: &str,
        args: &[String],
        cwd: Option<&std::path::Path>,
    ) -> Result<String> {
        let mut command = Command::new(program);
        command.args(args).stdin(Stdio::null());

        if let Some(cwd) = cwd {
            command.current_dir(cwd);
        }

        let output = command
            .output()
            .await
            .with_context(|| format!("failed to run {program}"))?;

        if !output.status.success() {
            bail!(
                "{program} failed: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            );
        }

        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    }
}

pub fn redact(text: &str, secrets: &[String]) -> String {
    let mut out = text.to_string();

    for secret in secrets {
        if secret.len() >= 4 {
            out = out.replace(secret.as_str(), "***");
        }
    }

    out
}
