use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use anyhow::{anyhow, bail, Context, Result};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use russh::client::{self, AuthResult, Config, Handle, Msg};
use russh::ChannelWriteHalf;
use russh::keys::{load_secret_key, HashAlg, PrivateKeyWithHashAlg};
use russh::{Channel, ChannelMsg, Disconnect};
use serde::de::DeserializeOwned;
use sqlx::SqlitePool;
use tauri::{AppHandle, Emitter};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot, watch, Mutex, Semaphore};
use tokio::time::sleep;

use crate::db::provision_runs;
use crate::db::servers::{self, Server};
use crate::ssh::handler::SshHandler;
use crate::ssh::types::{
    ApiResponse, Chunk, CommandOutput, ConnectionStatus, LogStreamEvent, ScriptOutputEvent,
    TerminalEvent,
};

const STATUS_EVENT: &str = "ssh://status-changed";
const SCRIPT_OUTPUT_EVENT: &str = "ssh://script-output";
const TERMINAL_EVENT: &str = "ssh://terminal";
const LOG_STREAM_EVENT: &str = "ssh://log-stream";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const RUN_COMMAND_WAIT: Duration = Duration::from_secs(10);
const COMMAND_TIMEOUT: Duration = Duration::from_secs(120);
const SCRIPT_IDLE_TIMEOUT: Duration = Duration::from_secs(300);
const NO_IDLE_TIMEOUT: Duration = Duration::from_secs(60 * 60 * 24 * 30);
const PROVISION_CONNECT_WAIT: Duration = Duration::from_secs(90);
const KEEPALIVE_INTERVAL: Duration = Duration::from_secs(30);
const MAX_BACKOFF_SECS: u64 = 30;
const AGENT_SOCKET: &str = "/run/arges/arges.sock";
const AGENT_TIMEOUT_SECS: u64 = 10;
const MAX_LOG_BYTES: usize = 256 * 1024;
const MAX_CONCURRENT_COMMANDS: usize = 3;
const CHANNEL_OPEN_ATTEMPTS: usize = 4;
const CHANNEL_OPEN_BACKOFF: Duration = Duration::from_millis(200);

pub struct Tunnel {
    local_port: u16,
    _shutdown: oneshot::Sender<()>,
}

impl Tunnel {
    pub fn local_port(&self) -> u16 {
        self.local_port
    }
}

struct Inner {
    handle: Option<Arc<Handle<SshHandler>>>,
    generation: u64,
}

#[derive(Clone)]
pub struct SshManager {
    inner: Arc<Mutex<Inner>>,
    generation_counter: Arc<AtomicU64>,
    status_tx: watch::Sender<ConnectionStatus>,
    status_rx: watch::Receiver<ConnectionStatus>,
    pool: SqlitePool,
    app: AppHandle,
    streams: Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>,
    shells: Arc<Mutex<HashMap<String, ChannelWriteHalf<Msg>>>>,
    log_streams: Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>,
    command_slots: Arc<Semaphore>,
}

enum Step {
    Msg(ChannelMsg),
    Closed,
    Cancelled,
    Idle,
}

enum StreamOutcome {
    Finished(Option<u32>),
    Cancelled,
}

struct StreamJob<'a> {
    run_id: &'a str,
    command: &'a str,
    stdin: Option<Vec<u8>>,
    idle: Duration,
}

impl SshManager {
    pub fn new(pool: SqlitePool, app: AppHandle) -> Self {
        let (status_tx, status_rx) = watch::channel(ConnectionStatus::Disconnected);
        Self {
            inner: Arc::new(Mutex::new(Inner {
                handle: None,
                generation: 0,
            })),
            generation_counter: Arc::new(AtomicU64::new(0)),
            status_tx,
            status_rx,
            pool,
            app,
            streams: Arc::new(Mutex::new(HashMap::new())),
            shells: Arc::new(Mutex::new(HashMap::new())),
            log_streams: Arc::new(Mutex::new(HashMap::new())),
            command_slots: Arc::new(Semaphore::new(MAX_CONCURRENT_COMMANDS)),
        }
    }

    pub fn status(&self) -> ConnectionStatus {
        self.status_rx.borrow().clone()
    }

    fn set_status(&self, status: ConnectionStatus) {
        let _ = self.status_tx.send(status.clone());
        let _ = self.app.emit(STATUS_EVENT, status);
    }

    /// Loads `id` from the DB, tears down whatever connection is currently
    /// active (if any), and starts dialing the new server in the
    /// background. Bumping the generation counter invalidates any
    /// in-flight reconnect loop for the server we're switching away from.
    pub async fn connect_to_server(&self, id: i64) -> Result<()> {
        let server = servers::get(&self.pool, id)
            .await?
            .ok_or_else(|| anyhow!("server {id} not found"))?;

        let my_generation = self.generation_counter.fetch_add(1, Ordering::SeqCst) + 1;
        self.replace_handle(my_generation, None).await;
        self.set_status(ConnectionStatus::Connecting { server_id: id });

        let manager = self.clone();
        tauri::async_runtime::spawn(async move {
            manager.run_connection_loop(server, my_generation).await;
        });

        Ok(())
    }

    /// Tears down the active connection and does not reconnect until
    /// `connect_to_server` is called again.
    pub async fn disconnect(&self) {
        let my_generation = self.generation_counter.fetch_add(1, Ordering::SeqCst) + 1;
        self.replace_handle(my_generation, None).await;
        self.set_status(ConnectionStatus::Disconnected);
    }

    async fn replace_handle(&self, generation: u64, new_handle: Option<Arc<Handle<SshHandler>>>) {
        let mut inner = self.inner.lock().await;
        if let Some(old) = inner.handle.take() {
            let _ = old.disconnect(Disconnect::ByApplication, "", "en").await;
        }
        inner.generation = generation;
        inner.handle = new_handle;
    }

    async fn generation_is_current(&self, generation: u64) -> bool {
        self.inner.lock().await.generation == generation
    }

    async fn run_connection_loop(&self, server: Server, my_generation: u64) {
        let mut attempt: u32 = 0;

        loop {
            if !self.generation_is_current(my_generation).await {
                return;
            }

            self.set_status(ConnectionStatus::Connecting {
                server_id: server.id,
            });

            let dial_result = match tokio::time::timeout(CONNECT_TIMEOUT, self.dial(&server)).await
            {
                Ok(result) => result,
                Err(_) => Err(anyhow!("connection attempt timed out")),
            };

            match dial_result {
                Ok((handle, mut died_rx)) => {
                    let mut inner = self.inner.lock().await;
                    if inner.generation != my_generation {
                        // Superseded while we were dialing; drop this handle.
                        let _ = handle.disconnect(Disconnect::ByApplication, "", "en").await;
                        return;
                    }
                    inner.handle = Some(Arc::new(handle));
                    drop(inner);

                    attempt = 0;
                    self.set_status(ConnectionStatus::Connected {
                        server_id: server.id,
                    });

                    // Blocks until the handler's `disconnected` callback fires.
                    died_rx.recv().await;

                    if !self.generation_is_current(my_generation).await {
                        return;
                    }
                    let mut inner = self.inner.lock().await;
                    if inner.generation == my_generation {
                        inner.handle = None;
                    }
                }
                Err(e) => {
                    if !self.generation_is_current(my_generation).await {
                        return;
                    }
                    attempt += 1;
                    self.set_status(ConnectionStatus::Reconnecting {
                        server_id: server.id,
                        attempt,
                        last_error: format!("{e:#}"),
                    });
                    let backoff_secs = (1u64 << attempt.min(5)).min(MAX_BACKOFF_SECS);
                    sleep(Duration::from_secs(backoff_secs)).await;
                }
            }
        }
    }

    async fn dial(
        &self,
        server: &Server,
    ) -> Result<(Handle<SshHandler>, mpsc::UnboundedReceiver<()>)> {
        let key = load_secret_key(&server.private_key_path, server.passphrase.as_deref())
            .context("failed to load private key")?;
        let key = PrivateKeyWithHashAlg::new(Arc::new(key), Some(HashAlg::Sha256));

        let (died_tx, died_rx) = mpsc::unbounded_channel();
        let handler = SshHandler {
            host: server.host.clone(),
            port: server.port as u16,
            died_tx,
        };

        let config = Arc::new(Config {
            keepalive_interval: Some(KEEPALIVE_INTERVAL),
            keepalive_max: 3,
            inactivity_timeout: None,
            ..Default::default()
        });

        let mut handle =
            client::connect(config, (server.host.as_str(), server.port as u16), handler)
                .await
                .context("failed to connect")?;

        let auth = handle
            .authenticate_publickey(server.username.clone(), key)
            .await
            .context("authentication request failed")?;

        match auth {
            AuthResult::Success => Ok((handle, died_rx)),
            AuthResult::Failure { .. } => Err(anyhow!("authentication rejected by server")),
        }
    }

    pub async fn wait_until_connected(&self, max_wait: Duration) -> Result<()> {
        if matches!(self.status(), ConnectionStatus::Connected { .. }) {
            return Ok(());
        }
        if matches!(self.status(), ConnectionStatus::Disconnected) {
            bail!("not connected to any server");
        }

        let mut rx = self.status_rx.clone();
        let wait = async {
            loop {
                if matches!(*rx.borrow(), ConnectionStatus::Connected { .. }) {
                    return;
                }
                if rx.changed().await.is_err() {
                    return;
                }
            }
        };

        let _ = tokio::time::timeout(max_wait, wait).await;

        match self.status() {
            ConnectionStatus::Connected { .. } => Ok(()),
            ConnectionStatus::Reconnecting {
                attempt,
                last_error,
                ..
            } => bail!(
                "still reconnecting (attempt {attempt}, last error: {last_error}); try again shortly"
            ),
            ConnectionStatus::Connecting { .. } => bail!("still connecting; try again shortly"),
            ConnectionStatus::Disconnected => bail!("not connected to any server"),
        }
    }

    pub async fn run_command(&self, command: &str) -> Result<CommandOutput> {
        self.exec_command(command, None).await
    }

    async fn open_session(handle: &Handle<SshHandler>) -> Result<Channel<Msg>> {
        let mut last = None;

        for attempt in 0..CHANNEL_OPEN_ATTEMPTS {
            match handle.channel_open_session().await {
                Ok(channel) => return Ok(channel),
                Err(err) => {
                    last = Some(err);
                    if attempt + 1 < CHANNEL_OPEN_ATTEMPTS {
                        sleep(CHANNEL_OPEN_BACKOFF * (attempt as u32 + 1)).await;
                    }
                }
            }
        }

        match last {
            Some(err) => Err(anyhow!(err)),
            None => Err(anyhow!("the server refused a new channel")),
        }
    }

    async fn exec_command(
        &self,
        command: &str,
        stdin: Option<Vec<u8>>,
    ) -> Result<CommandOutput> {
        self.wait_until_connected(RUN_COMMAND_WAIT).await?;

        let _slot = self
            .command_slots
            .clone()
            .acquire_owned()
            .await
            .context("command queue closed")?;

        let handle = {
            let inner = self.inner.lock().await;
            inner
                .handle
                .clone()
                .ok_or_else(|| anyhow!("not connected"))?
        };

        let mut channel = Self::open_session(&handle)
            .await
            .context("failed to open channel")?;
        channel
            .exec(true, command)
            .await
            .context("failed to exec command")?;

        if let Some(data) = stdin {
            channel
                .data_bytes(data)
                .await
                .context("failed to write stdin")?;
            channel.eof().await.context("failed to send eof")?;
        }

        let mut stdout = Vec::new();
        let mut stderr = Vec::new();
        let mut exit_code = None;

        let drain = async {
            while let Some(msg) = channel.wait().await {
                match msg {
                    ChannelMsg::Data { data } => stdout.extend_from_slice(&data),
                    ChannelMsg::ExtendedData { data, .. } => stderr.extend_from_slice(&data),
                    ChannelMsg::ExitStatus { exit_status } => exit_code = Some(exit_status),
                    ChannelMsg::Close => break,
                    _ => {}
                }
            }
        };

        if tokio::time::timeout(COMMAND_TIMEOUT, drain).await.is_err() {
            let _ = channel.close().await;
            bail!("command timed out after {}s", COMMAND_TIMEOUT.as_secs());
        }

        Ok(CommandOutput {
            stdout: String::from_utf8_lossy(&stdout).into_owned(),
            stderr: String::from_utf8_lossy(&stderr).into_owned(),
            exit_code,
        })
    }

    async fn agent_request<T: DeserializeOwned>(
        &self,
        method: &str,
        path: &str,
        body: Option<String>,
    ) -> Result<Option<T>> {
        let with_body = if body.is_some() {
            " -H 'content-type: application/json' --data-binary @-"
        } else {
            ""
        };

        let command = format!(
            "if [ \"$(id -u)\" -eq 0 ]; then CURL=curl; else CURL=\"sudo -n curl\"; fi; \
             $CURL -sS --fail-with-body --max-time {AGENT_TIMEOUT_SECS} -X {method}{with_body} \
             --unix-socket {AGENT_SOCKET} 'http://localhost{path}'"
        );

        let output = self
            .exec_command(&command, body.map(String::into_bytes))
            .await?;

        if output.exit_code != Some(0) {
            let reported = serde_json::from_str::<ApiResponse<serde_json::Value>>(&output.stdout)
                .ok()
                .map(|envelope| envelope.message);

            let detail = match reported.as_deref() {
                Some(message) if !message.trim().is_empty() => message.trim(),
                _ if !output.stderr.trim().is_empty() => output.stderr.trim(),
                _ if !output.stdout.trim().is_empty() => output.stdout.trim(),
                _ => "no output",
            };
            bail!("agent request to {path} failed: {detail}");
        }

        let envelope: ApiResponse<T> = serde_json::from_str(&output.stdout)
            .with_context(|| format!("agent returned an unexpected response for {path}"))?;

        if !envelope.success {
            bail!("agent reported failure for {path}: {}", envelope.message);
        }

        Ok(envelope.data)
    }

    pub async fn agent_get<T: DeserializeOwned>(&self, path: &str) -> Result<T> {
        self.agent_request("GET", path, None)
            .await?
            .ok_or_else(|| anyhow!("agent returned no data for {path}"))
    }

    pub async fn agent_post(&self, path: &str) -> Result<()> {
        self.agent_request::<serde_json::Value>("POST", path, None)
            .await?;
        Ok(())
    }

    pub async fn agent_post_json<T: DeserializeOwned>(&self, path: &str) -> Result<T> {
        self.agent_request("POST", path, None)
            .await?
            .ok_or_else(|| anyhow!("agent returned no data for {path}"))
    }

    /// Opens an interactive login shell on a PTY. Output is emitted as
    /// base64 so a multi-byte character split across two reads survives the
    /// trip to the terminal intact.
    pub async fn open_shell(&self, session_id: String, cols: u32, rows: u32) -> Result<()> {
        self.wait_until_connected(RUN_COMMAND_WAIT).await?;

        let handle = {
            let inner = self.inner.lock().await;
            inner
                .handle
                .clone()
                .ok_or_else(|| anyhow!("not connected"))?
        };

        let channel = Self::open_session(&handle)
            .await
            .context("failed to open a shell channel")?;

        channel
            .request_pty(true, "xterm-256color", cols, rows, 0, 0, &[])
            .await
            .context("the server refused a pseudo-terminal")?;
        channel
            .request_shell(true)
            .await
            .context("the server refused a shell")?;

        let (mut read_half, write_half) = channel.split();

        self.shells
            .lock()
            .await
            .insert(session_id.clone(), write_half);

        let manager = self.clone();
        tauri::async_runtime::spawn(async move {
            let mut exit_code = None;

            while let Some(msg) = read_half.wait().await {
                match msg {
                    ChannelMsg::Data { ref data } => {
                        manager.emit_terminal(TerminalEvent::Output {
                            session_id: session_id.clone(),
                            data: BASE64.encode(&data[..]),
                        });
                    }
                    ChannelMsg::ExtendedData { ref data, .. } => {
                        manager.emit_terminal(TerminalEvent::Output {
                            session_id: session_id.clone(),
                            data: BASE64.encode(&data[..]),
                        });
                    }
                    ChannelMsg::ExitStatus { exit_status } => exit_code = Some(exit_status),
                    ChannelMsg::Eof | ChannelMsg::Close => break,
                    _ => {}
                }
            }

            manager.shells.lock().await.remove(&session_id);
            manager.emit_terminal(TerminalEvent::Closed {
                session_id,
                exit_code,
            });
        });

        Ok(())
    }

    pub async fn write_shell(&self, session_id: &str, data: &str) -> Result<()> {
        let payload = BASE64
            .decode(data)
            .context("the terminal sent malformed input")?;

        let shells = self.shells.lock().await;
        let shell = shells
            .get(session_id)
            .ok_or_else(|| anyhow!("that terminal session is no longer open"))?;

        shell
            .data_bytes(payload)
            .await
            .context("failed to write to the shell")
    }

    pub async fn resize_shell(&self, session_id: &str, cols: u32, rows: u32) -> Result<()> {
        let shells = self.shells.lock().await;
        let Some(shell) = shells.get(session_id) else {
            return Ok(());
        };

        shell
            .window_change(cols, rows, 0, 0)
            .await
            .context("failed to resize the shell")
    }

    pub async fn close_shell(&self, session_id: &str) -> bool {
        let shell = self.shells.lock().await.remove(session_id);

        match shell {
            Some(shell) => {
                let _ = shell.eof().await;
                let _ = shell.close().await;
                true
            }
            None => false,
        }
    }

    fn emit_terminal(&self, event: TerminalEvent) {
        let _ = self.app.emit(TERMINAL_EVENT, event);
    }

    pub async fn open_tunnel(&self, remote_host: &str, remote_port: u32) -> Result<Tunnel> {
        self.wait_until_connected(RUN_COMMAND_WAIT).await?;

        let handle = {
            let inner = self.inner.lock().await;
            inner
                .handle
                .clone()
                .ok_or_else(|| anyhow!("not connected"))?
        };

        let listener = TcpListener::bind(("127.0.0.1", 0))
            .await
            .context("failed to bind a local port for the registry tunnel")?;
        let local_port = listener.local_addr()?.port();

        let (shutdown_tx, mut shutdown_rx) = oneshot::channel::<()>();
        let remote_host = remote_host.to_string();

        tokio::spawn(async move {
            loop {
                let socket = tokio::select! {
                    _ = &mut shutdown_rx => return,
                    accepted = listener.accept() => match accepted {
                        Ok((socket, _)) => socket,
                        Err(_) => return,
                    },
                };

                let handle = handle.clone();
                let remote_host = remote_host.clone();

                tokio::spawn(async move {
                    let channel = match handle
                        .channel_open_direct_tcpip(&remote_host, remote_port, "127.0.0.1", 0)
                        .await
                    {
                        Ok(channel) => channel,
                        Err(e) => {
                            eprintln!("registry tunnel channel refused: {e}");
                            return;
                        }
                    };

                    let mut stream = channel.into_stream();
                    let mut socket = socket;
                    let _ = tokio::io::copy_bidirectional(&mut socket, &mut stream).await;
                });
            }
        });

        Ok(Tunnel {
            local_port,
            _shutdown: shutdown_tx,
        })
    }

    /// Follows a server-sent-events endpoint on the agent socket. One
    /// connection carries both the replayed backlog and the live tail, so this
    /// is opened once and held — never polled.
    pub async fn agent_sse(&self, stream_id: String, path: &str) -> Result<()> {
        self.wait_until_connected(RUN_COMMAND_WAIT).await?;

        let handle = {
            let inner = self.inner.lock().await;
            inner
                .handle
                .clone()
                .ok_or_else(|| anyhow!("not connected"))?
        };

        let mut channel = Self::open_session(&handle)
            .await
            .context("failed to open a log channel")?;

        // -N disables curl's buffering, without which frames arrive in bursts.
        let command = format!(
            "if [ \"$(id -u)\" -eq 0 ]; then CURL=curl; else CURL=\"sudo -n curl\"; fi; \
             $CURL -sS -N --unix-socket {AGENT_SOCKET} 'http://localhost{path}'"
        );
        channel
            .exec(true, command.as_str())
            .await
            .context("failed to start the log stream")?;

        let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
        self.log_streams
            .lock()
            .await
            .insert(stream_id.clone(), cancel_tx);

        let manager = self.clone();
        tauri::async_runtime::spawn(async move {
            let mut buffer: Vec<u8> = Vec::new();
            let mut event: Option<String> = None;
            let mut data: Vec<String> = Vec::new();
            let mut reason: Option<String> = None;

            loop {
                let msg = tokio::select! {
                    _ = &mut cancel_rx => {
                        reason = Some("cancelled".to_string());
                        break;
                    }
                    msg = channel.wait() => msg,
                };

                let Some(msg) = msg else { break };

                match msg {
                    ChannelMsg::Data { data: ref chunk } => buffer.extend_from_slice(chunk),
                    ChannelMsg::ExtendedData { data: ref chunk, .. } => {
                        let text = String::from_utf8_lossy(chunk).trim().to_string();
                        if !text.is_empty() {
                            reason = Some(text);
                        }
                    }
                    ChannelMsg::Eof | ChannelMsg::Close => break,
                    _ => {}
                }

                for (name, payload) in drain_frames(&mut buffer, &mut event, &mut data) {
                    manager.emit_log(LogStreamEvent::Frame {
                        stream_id: stream_id.clone(),
                        event: name,
                        data: payload,
                    });
                }
            }

            manager.log_streams.lock().await.remove(&stream_id);
            manager.emit_log(LogStreamEvent::Closed { stream_id, reason });
        });

        Ok(())
    }

    pub async fn cancel_sse(&self, stream_id: &str) -> bool {
        match self.log_streams.lock().await.remove(stream_id) {
            Some(sender) => {
                let _ = sender.send(());
                true
            }
            None => false,
        }
    }

    fn emit_log(&self, event: LogStreamEvent) {
        let _ = self.app.emit(LOG_STREAM_EVENT, event);
    }

    pub async fn agent_post_body<T: DeserializeOwned>(
        &self,
        path: &str,
        body: String,
    ) -> Result<T> {
        self.agent_request("POST", path, Some(body))
            .await?
            .ok_or_else(|| anyhow!("agent returned no data for {path}"))
    }

    pub async fn agent_put<T: DeserializeOwned>(&self, path: &str, body: String) -> Result<T> {
        self.agent_request("PUT", path, Some(body))
            .await?
            .ok_or_else(|| anyhow!("agent returned no data for {path}"))
    }

    pub async fn agent_delete(&self, path: &str) -> Result<()> {
        self.agent_request::<serde_json::Value>("DELETE", path, None)
            .await?;
        Ok(())
    }

    pub async fn run_script_streaming(
        &self,
        run_id: String,
        script: &str,
        journal: Option<i64>,
    ) -> Result<()> {
        self.stream(
            run_id,
            "bash -s",
            Some(script.as_bytes().to_vec()),
            SCRIPT_IDLE_TIMEOUT,
            journal,
        )
        .await
    }

    pub async fn stream_command(&self, run_id: String, command: &str) -> Result<()> {
        self.stream(run_id, command, None, NO_IDLE_TIMEOUT, None)
            .await
    }

    pub async fn cancel_stream(&self, run_id: &str) -> bool {
        let sender = self.streams.lock().await.remove(run_id);
        match sender {
            Some(sender) => {
                let _ = sender.send(());
                true
            }
            None => false,
        }
    }

    async fn stream(
        &self,
        run_id: String,
        command: &str,
        stdin: Option<Vec<u8>>,
        idle: Duration,
        journal: Option<i64>,
    ) -> Result<()> {
        self.wait_until_connected(RUN_COMMAND_WAIT).await?;

        let handle = {
            let inner = self.inner.lock().await;
            inner
                .handle
                .clone()
                .ok_or_else(|| anyhow!("not connected"))?
        };

        let (cancel_tx, cancel_rx) = oneshot::channel();
        self.streams.lock().await.insert(run_id.clone(), cancel_tx);

        let mut chunks = Vec::new();
        let job = StreamJob {
            run_id: &run_id,
            command,
            stdin,
            idle,
        };
        let result = self.pump(handle, job, cancel_rx, &mut chunks).await;
        self.streams.lock().await.remove(&run_id);

        match result {
            Ok(StreamOutcome::Finished(exit_code)) => {
                self.journal(journal, "finished", exit_code, None, &chunks)
                    .await;
                self.emit_script_output(ScriptOutputEvent::Finished { run_id, exit_code });
                Ok(())
            }
            Ok(StreamOutcome::Cancelled) => {
                self.journal(journal, "cancelled", None, None, &chunks)
                    .await;
                self.emit_script_output(ScriptOutputEvent::Cancelled { run_id });
                Ok(())
            }
            Err(e) => {
                let error = format!("{e:#}");
                self.journal(journal, "failed", None, Some(error.clone()), &chunks)
                    .await;
                self.emit_script_output(ScriptOutputEvent::Failed { run_id, error });
                Err(e)
            }
        }
    }

    async fn journal(
        &self,
        server_id: Option<i64>,
        status: &str,
        exit_code: Option<u32>,
        error: Option<String>,
        chunks: &[Chunk],
    ) {
        let Some(server_id) = server_id else { return };

        let trimmed = trim_chunks(chunks, MAX_LOG_BYTES);
        if let Err(e) =
            provision_runs::save(&self.pool, server_id, status, exit_code, error, &trimmed).await
        {
            eprintln!("failed to persist provisioning log for server {server_id}: {e}");
        }
    }

    async fn pump(
        &self,
        handle: Arc<Handle<SshHandler>>,
        job: StreamJob<'_>,
        mut cancel_rx: oneshot::Receiver<()>,
        chunks: &mut Vec<Chunk>,
    ) -> Result<StreamOutcome> {
        let StreamJob {
            run_id,
            command,
            stdin,
            idle,
        } = job;

        let mut channel = Self::open_session(&handle)
            .await
            .context("failed to open channel")?;
        channel
            .exec(true, command)
            .await
            .context("failed to exec command")?;

        if let Some(data) = stdin {
            channel
                .data_bytes(data)
                .await
                .context("failed to write stdin")?;
            channel.eof().await.context("failed to send eof")?;
        }

        let mut exit_code = None;

        loop {
            let step = tokio::select! {
                biased;
                _ = &mut cancel_rx => Step::Cancelled,
                res = tokio::time::timeout(idle, channel.wait()) => match res {
                    Ok(Some(msg)) => Step::Msg(msg),
                    Ok(None) => Step::Closed,
                    Err(_) => Step::Idle,
                },
            };

            match step {
                Step::Cancelled => {
                    let _ = channel.close().await;
                    return Ok(StreamOutcome::Cancelled);
                }
                Step::Idle => {
                    let _ = channel.close().await;
                    bail!("no output for {}s, aborting", idle.as_secs());
                }
                Step::Closed => break,
                Step::Msg(ChannelMsg::Data { data }) => {
                    let text = String::from_utf8_lossy(&data).into_owned();
                    chunks.push(Chunk {
                        stream: "out".to_string(),
                        text: text.clone(),
                    });
                    self.emit_script_output(ScriptOutputEvent::Stdout {
                        run_id: run_id.to_string(),
                        data: text,
                    })
                }
                Step::Msg(ChannelMsg::ExtendedData { data, .. }) => {
                    let text = String::from_utf8_lossy(&data).into_owned();
                    chunks.push(Chunk {
                        stream: "err".to_string(),
                        text: text.clone(),
                    });
                    self.emit_script_output(ScriptOutputEvent::Stderr {
                        run_id: run_id.to_string(),
                        data: text,
                    })
                }
                Step::Msg(ChannelMsg::ExitStatus { exit_status }) => exit_code = Some(exit_status),
                Step::Msg(ChannelMsg::Close) => break,
                Step::Msg(_) => {}
            }
        }

        Ok(StreamOutcome::Finished(exit_code))
    }

    pub async fn provision(&self, server_id: i64, script: &'static str) -> Result<()> {
        let run_id = format!("setup-{server_id}");
        if self.streams.lock().await.contains_key(&run_id) {
            bail!("provisioning is already running for this server");
        }

        let manager = self.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = manager.connect_to_server(server_id).await {
                manager.emit_script_output(ScriptOutputEvent::Failed {
                    run_id,
                    error: format!("{e:#}"),
                });
                return;
            }

            if let Err(e) = manager.wait_until_connected(PROVISION_CONNECT_WAIT).await {
                manager.emit_script_output(ScriptOutputEvent::Failed {
                    run_id,
                    error: format!("{e:#}"),
                });
                return;
            }

            if let Err(e) = manager
                .run_script_streaming(run_id, script, Some(server_id))
                .await
            {
                eprintln!("provisioning failed for server {server_id}: {e:#}");
            }
        });

        Ok(())
    }

    fn emit_script_output(&self, event: ScriptOutputEvent) {
        let _ = self.app.emit(SCRIPT_OUTPUT_EVENT, event);
    }
}

fn trim_chunks(chunks: &[Chunk], budget: usize) -> Vec<Chunk> {
    let total: usize = chunks.iter().map(|chunk| chunk.text.len()).sum();
    if total <= budget {
        return chunks.to_vec();
    }

    let mut kept: Vec<Chunk> = Vec::new();
    let mut used = 0;

    for chunk in chunks.iter().rev() {
        if used + chunk.text.len() <= budget {
            used += chunk.text.len();
            kept.push(chunk.clone());
            continue;
        }

        let room = budget.saturating_sub(used);
        if room > 0 {
            let start = chunk.text.len() - room;
            let boundary = (start..chunk.text.len())
                .find(|i| chunk.text.is_char_boundary(*i))
                .unwrap_or(chunk.text.len());
            kept.push(Chunk {
                stream: chunk.stream.clone(),
                text: chunk.text[boundary..].to_string(),
            });
        }
        break;
    }

    kept.reverse();
    kept.insert(
        0,
        Chunk {
            stream: "err".to_string(),
            text: format!("[earlier output trimmed, showing last {budget} bytes]\n"),
        },
    );
    kept
}

/// Pulls complete SSE frames out of `buffer`, carrying partial state in
/// `event` and `data` so a frame split across two reads still assembles. A
/// frame ends at a blank line; comment lines (keep-alives) are ignored.
fn drain_frames(
    buffer: &mut Vec<u8>,
    event: &mut Option<String>,
    data: &mut Vec<String>,
) -> Vec<(String, String)> {
    let mut frames = Vec::new();

    while let Some(index) = buffer.iter().position(|byte| *byte == b'\n') {
        let raw = buffer.drain(..=index).collect::<Vec<_>>();
        let line = String::from_utf8_lossy(&raw);
        let line = line.trim_end_matches(['\r', '\n']);

        if line.is_empty() {
            if let Some(name) = event.take() {
                frames.push((name, data.join("\n")));
            }
            data.clear();
        } else if let Some(rest) = line.strip_prefix("event:") {
            *event = Some(rest.trim().to_string());
        } else if let Some(rest) = line.strip_prefix("data:") {
            data.push(rest.strip_prefix(' ').unwrap_or(rest).to_string());
        }
    }

    frames
}

#[cfg(test)]
mod tests {
    use super::drain_frames;

    fn run(chunks: &[&str]) -> Vec<(String, String)> {
        let mut buffer = Vec::new();
        let mut event = None;
        let mut data = Vec::new();
        let mut frames = Vec::new();

        for chunk in chunks {
            buffer.extend_from_slice(chunk.as_bytes());
            frames.extend(drain_frames(&mut buffer, &mut event, &mut data));
        }

        frames
    }

    #[test]
    fn parses_a_container_frame() {
        let frames = run(&["event: container\ndata: {\"container\":\"x\"}\n\n"]);
        assert_eq!(
            frames,
            vec![("container".to_string(), "{\"container\":\"x\"}".to_string())]
        );
    }

    #[test]
    fn assembles_a_frame_split_across_reads() {
        let frames = run(&["event: li", "ne\ndata: hel", "lo\n\n"]);
        assert_eq!(frames, vec![("line".to_string(), "hello".to_string())]);
    }

    #[test]
    fn keeps_an_empty_log_line() {
        let frames = run(&["event: line\ndata:\n\n"]);
        assert_eq!(frames, vec![("line".to_string(), String::new())]);
    }

    #[test]
    fn ignores_keep_alive_comments() {
        let frames = run(&[":\n\n", "event: line\ndata: after\n\n"]);
        assert_eq!(frames, vec![("line".to_string(), "after".to_string())]);
    }

    #[test]
    fn joins_multi_line_data() {
        let frames = run(&["event: line\ndata: one\ndata: two\n\n"]);
        assert_eq!(frames, vec![("line".to_string(), "one\ntwo".to_string())]);
    }
}
