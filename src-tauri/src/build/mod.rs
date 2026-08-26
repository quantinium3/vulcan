pub mod process;
pub mod types;

use std::path::PathBuf;

use anyhow::{anyhow, bail, Context, Result};
use tauri::{AppHandle, Emitter, State};

use crate::build::process::{Runner, BUILD_OUTPUT_EVENT};
use crate::build::types::{BuildOutputEvent, BuildPlan, ToolStatus};
use crate::ssh::{AgentError, Deployment, SshManager};

const REGISTRY_PORT: u32 = 5000;

fn to_agent_err(e: anyhow::Error) -> AgentError {
    AgentError::Failed(format!("{e:#}"))
}

async fn tool_status(program: &str, args: &[&str], hint: &str) -> ToolStatus {
    let output = tokio::process::Command::new(program)
        .args(args)
        .output()
        .await;

    match output {
        Ok(output) if output.status.success() => {
            let text = String::from_utf8_lossy(&output.stdout);
            ToolStatus {
                name: program.to_string(),
                found: true,
                version: text.lines().next().map(|line| line.trim().to_string()),
                hint: hint.to_string(),
            }
        }
        _ => ToolStatus {
            name: program.to_string(),
            found: false,
            version: None,
            hint: hint.to_string(),
        },
    }
}

async fn tools_for(builder: &str) -> Vec<ToolStatus> {
    let mut tools = vec![
        tool_status("git", &["--version"], "Install git from your package manager").await,
        tool_status(
            "docker",
            &["version", "--format", "{{.Server.Version}}"],
            "Install Docker and make sure the daemon is running",
        )
        .await,
    ];

    match builder {
        "railpack" => tools.push(
            tool_status(
                "railpack",
                &["--version"],
                "Install railpack: https://railpack.com",
            )
            .await,
        ),
        "nixpacks" => tools.push(
            tool_status(
                "nixpacks",
                &["--version"],
                "Install nixpacks: https://nixpacks.com",
            )
            .await,
        ),
        _ => {}
    }

    tools
}

#[tauri::command]
pub async fn get_build_plan(
    id: String,
    manager: State<'_, SshManager>,
) -> Result<BuildPlan, AgentError> {
    let deployment: Deployment = manager
        .agent_get(&format!("/api/deployment/{id}"))
        .await
        .map_err(to_agent_err)?;

    let source = deployment
        .source
        .clone()
        .ok_or_else(|| AgentError::Failed(format!("{} has no source configured", deployment.name)))?;

    let build_env: Vec<_> = deployment
        .env
        .iter()
        .filter(|env| env.scope == "build" || env.scope == "both")
        .collect();

    Ok(BuildPlan {
        deployment_id: deployment.id.clone(),
        deployment_name: deployment.name.clone(),
        repository: source.repository.clone(),
        git_ref: source.git_ref.clone(),
        subdirectory: source.subdirectory.clone(),
        builder: source.builder.clone(),
        dockerfile_path: source.dockerfile_path.clone(),
        install_command: source.install_command.clone(),
        build_command: source.build_command.clone(),
        start_command: source.start_command.clone(),
        uses_credential: source.credential_key.is_some(),
        build_env_names: build_env.iter().map(|env| env.name.clone()).collect(),
        secret_build_env_names: build_env
            .iter()
            .filter(|env| env.parameter_key.is_some())
            .map(|env| env.name.clone())
            .collect(),
        zero_downtime: deployment.ports.is_empty() && deployment.proxy_host_id.is_some(),
        tools: tools_for(&source.builder).await,
    })
}

/// Clones, builds, pushes and registers. Every step is streamed to the UI; the
/// caller has already confirmed the plan, because the commands baked into it
/// come from the agent and run here.
#[tauri::command]
pub async fn run_build(
    run_id: String,
    id: String,
    deploy: bool,
    app: AppHandle,
    manager: State<'_, SshManager>,
) -> Result<(), AgentError> {
    let runner = Runner::new(app.clone(), run_id.clone());
    let manager = manager.inner().clone();

    match build(&runner, &manager, &id, deploy).await {
        Ok((tag, deploying)) => {
            let _ = app.emit(
                BUILD_OUTPUT_EVENT,
                BuildOutputEvent::Finished {
                    run_id,
                    tag,
                    deploying,
                },
            );
            Ok(())
        }
        Err(e) => {
            let error = format!("{e:#}");
            runner.note(format!("\nBuild failed: {error}"));
            let _ = app.emit(
                BUILD_OUTPUT_EVENT,
                BuildOutputEvent::Failed {
                    run_id,
                    error: error.clone(),
                },
            );
            Err(AgentError::Failed(error))
        }
    }
}

async fn build(
    runner: &Runner,
    manager: &SshManager,
    id: &str,
    deploy: bool,
) -> Result<(String, bool)> {
    runner.step("Reading configuration");

    let deployment: Deployment = manager
        .agent_get(&format!("/api/deployment/{id}"))
        .await
        .context("failed to read the deployment from the agent")?;

    let source = deployment
        .source
        .clone()
        .ok_or_else(|| anyhow!("{} has no source configured", deployment.name))?;

    runner.note(format!(
        "{} <- {} @ {}",
        deployment.name, source.repository, source.git_ref
    ));

    ensure_registry_running(runner, manager).await?;

    let mut secrets = Vec::new();

    let token = match &source.credential_key {
        Some(key) => {
            runner.note(format!("Reading git credential from {key}"));
            let value = read_parameter(manager, key).await?;
            secrets.push(value.clone());
            Some(value)
        }
        None => None,
    };

    runner.step("Cloning");

    let workdir = tempdir()?;
    let checkout = workdir.join("src");

    let clone_url = match &token {
        Some(token) => inject_token(&source.repository, token)?,
        None => source.repository.clone(),
    };

    runner
        .run(
            "git",
            &[
                "clone".into(),
                "--depth".into(),
                "1".into(),
                "--branch".into(),
                source.git_ref.clone(),
                clone_url,
                checkout.to_string_lossy().to_string(),
            ],
            None,
            &[("GIT_TERMINAL_PROMPT".into(), "0".into())],
            &secrets,
        )
        .await
        .context("failed to clone the repository")?;

    let commit_sha = runner
        .capture("git", &["rev-parse".into(), "HEAD".into()], Some(&checkout))
        .await
        .unwrap_or_default();
    let short_sha = commit_sha.chars().take(7).collect::<String>();

    let context_dir = match &source.subdirectory {
        Some(subdirectory) => checkout.join(subdirectory),
        None => checkout.clone(),
    };

    if !context_dir.is_dir() {
        bail!(
            "the build directory {} does not exist in the repository",
            source.subdirectory.as_deref().unwrap_or(".")
        );
    }

    runner.step("Resolving build environment");

    let mut build_env: Vec<(String, String)> = Vec::new();

    for env in &deployment.env {
        if env.scope != "build" && env.scope != "both" {
            continue;
        }

        let value = match (&env.value, &env.parameter_key) {
            (Some(value), None) => value.clone(),
            (None, Some(key)) => {
                let value = read_parameter(manager, key).await?;
                secrets.push(value.clone());
                value
            }
            _ => bail!("env {} has neither a value nor a parameter_key", env.name),
        };

        build_env.push((env.name.clone(), value));
    }

    if build_env.is_empty() {
        runner.note("No build-scope variables");
    } else {
        let names: Vec<_> = build_env.iter().map(|(name, _)| name.as_str()).collect();
        runner.note(format!("Build arguments: {}", names.join(", ")));
    }

    let tag = if short_sha.is_empty() {
        format!("build-{}", now_secs())
    } else {
        format!("{short_sha}-{}", now_secs())
    };

    runner.step("Building");

    let tunnel = manager
        .open_tunnel("127.0.0.1", REGISTRY_PORT)
        .await
        .context(
            "failed to forward the registry port, check that AllowTcpForwarding is enabled on the server",
        )?;

    let local_ref = format!(
        "localhost:{}/{}:{tag}",
        tunnel.local_port(),
        deployment.name
    );

    match source.builder.as_str() {
        "dockerfile" => {
            let mut args: Vec<String> = vec!["build".into(), "-t".into(), local_ref.clone()];

            if let Some(path) = &source.dockerfile_path {
                args.push("-f".into());
                args.push(checkout.join(path).to_string_lossy().to_string());
            }
            for (name, value) in &build_env {
                args.push("--build-arg".into());
                args.push(format!("{name}={value}"));
            }
            args.push(".".into());

            runner
                .run("docker", &args, Some(&context_dir), &[], &secrets)
                .await
                .context("docker build failed")?;
        }
        "railpack" => {
            let mut args: Vec<String> = vec!["build".into(), "--name".into(), local_ref.clone()];

            for (name, value) in &build_env {
                args.push("--env".into());
                args.push(format!("{name}={value}"));
            }
            if source.install_command.is_some() {
                bail!(
                    "railpack has no install command override; move it into a railpack.json in the repository"
                );
            }
            if let Some(command) = &source.build_command {
                args.push("--build-cmd".into());
                args.push(command.clone());
            }
            if let Some(command) = &source.start_command {
                args.push("--start-cmd".into());
                args.push(command.clone());
            }
            args.push(".".into());

            let env = railpack_env(runner).await?;

            runner
                .run("railpack", &args, Some(&context_dir), &env, &secrets)
                .await
                .context("railpack build failed")?;
        }
        "nixpacks" => {
            let mut args: Vec<String> = vec!["build".into(), ".".into(), "--name".into(), local_ref.clone()];

            for (name, value) in &build_env {
                args.push("--env".into());
                args.push(format!("{name}={value}"));
            }
            if let Some(command) = &source.install_command {
                args.push("--install-cmd".into());
                args.push(command.clone());
            }
            if let Some(command) = &source.build_command {
                args.push("--build-cmd".into());
                args.push(command.clone());
            }
            if let Some(command) = &source.start_command {
                args.push("--start-cmd".into());
                args.push(command.clone());
            }

            runner
                .run("nixpacks", &args, Some(&context_dir), &[], &secrets)
                .await
                .context("nixpacks build failed")?;
        }
        other => bail!("unknown builder {other}"),
    }

    runner.step("Pushing");
    runner.note(format!(
        "Pushing to the server registry over the tunnel on port {}",
        tunnel.local_port()
    ));

    runner
        .run("docker", &["push".into(), local_ref.clone()], None, &[], &secrets)
        .await
        .context("docker push failed")?;

    let _ = runner
        .run("docker", &["rmi".into(), local_ref.clone()], None, &[], &secrets)
        .await;

    drop(tunnel);

    runner.step("Registering");

    let body = serde_json::json!({
        "tag": tag,
        "commit_sha": if commit_sha.is_empty() { None } else { Some(&commit_sha) },
        "source_ref": source.git_ref,
        "deploy": deploy,
    })
    .to_string();

    let response: crate::ssh::ReleaseResponse = manager
        .agent_post_body(&format!("/api/deployment/{id}/release"), body)
        .await
        .context("the agent rejected the release")?;

    runner.note(format!(
        "Registered {} ({})",
        response.release.tag,
        response.release.digest.as_deref().unwrap_or("no digest")
    ));

    if response.deploying {
        runner.note("The agent is rolling this release out now.");
    } else {
        runner.note("Registered without deploying.");
    }

    Ok((tag, response.deploying))
}

const BUILDKIT_CONTAINER: &str = "vulcan-buildkit";

/// railpack talks to BuildKit directly rather than through the docker CLI, and
/// refuses to run without BUILDKIT_HOST. If the user has set one we respect it;
/// otherwise we keep a dedicated buildkit container alive for the purpose.
async fn railpack_env(runner: &Runner) -> Result<Vec<(String, String)>> {
    if let Ok(host) = std::env::var("BUILDKIT_HOST") {
        runner.note(format!("Using BUILDKIT_HOST={host}"));
        return Ok(Vec::new());
    }

    let running = runner
        .capture(
            "docker",
            &[
                "ps".into(),
                "--filter".into(),
                format!("name=^/{BUILDKIT_CONTAINER}$"),
                "--format".into(),
                "{{.Names}}".into(),
            ],
            None,
        )
        .await
        .unwrap_or_default();

    if running.trim() != BUILDKIT_CONTAINER {
        runner.note(format!(
            "railpack needs a BuildKit daemon; starting the privileged container {BUILDKIT_CONTAINER}"
        ));

        let _ = runner
            .capture("docker", &["rm".into(), "-f".into(), BUILDKIT_CONTAINER.into()], None)
            .await;

        runner
            .run(
                "docker",
                &[
                    "run".into(),
                    "-d".into(),
                    "--privileged".into(),
                    "--restart".into(),
                    "unless-stopped".into(),
                    "--name".into(),
                    BUILDKIT_CONTAINER.into(),
                    "moby/buildkit".into(),
                ],
                None,
                &[],
                &[],
            )
            .await
            .context("failed to start a BuildKit container for railpack")?;
    }

    Ok(vec![(
        "BUILDKIT_HOST".into(),
        format!("docker-container://{BUILDKIT_CONTAINER}"),
    )])
}

async fn ensure_registry_running(runner: &Runner, manager: &SshManager) -> Result<()> {
    let services: Vec<crate::ssh::AgentService> = manager
        .agent_get("/api/service")
        .await
        .context("failed to read the agent's services")?;

    let registry = services.iter().find(|service| service.id == "registry");

    match registry {
        Some(service) if service.running => Ok(()),
        Some(_) => {
            runner.note("The registry is not running, enabling it");
            manager
                .agent_post("/api/service/registry/enable")
                .await
                .context("failed to enable the registry service")?;
            Ok(())
        }
        None => bail!("the agent did not report a registry service"),
    }
}

async fn read_parameter(manager: &SshManager, key: &str) -> Result<String> {
    let detail: crate::ssh::ParameterDetail = manager
        .agent_get(&format!("/api/parameter{key}?decrypt=true"))
        .await
        .with_context(|| format!("failed to read the parameter {key}"))?;

    detail
        .value
        .ok_or_else(|| anyhow!("the parameter {key} has no value"))
}

fn inject_token(repository: &str, token: &str) -> Result<String> {
    let Some(rest) = repository.strip_prefix("https://") else {
        bail!("a git credential can only be used with an https:// repository URL");
    };

    let rest = match rest.split_once('@') {
        Some((_, after)) => after,
        None => rest,
    };

    Ok(format!("https://{token}@{rest}"))
}

fn tempdir() -> Result<PathBuf> {
    let base = std::env::temp_dir().join(format!("vulcan-build-{}", now_secs()));
    std::fs::create_dir_all(&base).context("failed to create a build directory")?;
    Ok(base)
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}
