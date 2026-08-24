use anyhow::bail;
use russh::client::{DisconnectReason, Handler};
use russh::keys::known_hosts::learn_known_hosts;
use russh::keys::{check_known_hosts, PublicKeyOrCertificate};
use tokio::sync::mpsc::UnboundedSender;

/// Per-connection handler. Verifies the server's host key against
/// `~/.ssh/known_hosts` (trust-on-first-use: an unknown host is learned and
/// accepted, a *changed* host key is rejected outright), and signals the
/// owning `SshManager` when the connection dies so it can start reconnecting.
pub struct SshHandler {
    pub host: String,
    pub port: u16,
    pub died_tx: UnboundedSender<()>,
}

impl Handler for SshHandler {
    type Error = anyhow::Error;

    async fn check_server_key(
        &mut self,
        server_public_key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        let key = match server_public_key {
            PublicKeyOrCertificate::PublicKey { key, .. } => key,
            PublicKeyOrCertificate::Certificate(_) => {
                bail!("certificate-based host keys are not supported");
            }
        };

        match check_known_hosts(&self.host, self.port, key) {
            Ok(true) => Ok(true),
            Ok(false) => {
                learn_known_hosts(&self.host, self.port, key)?;
                Ok(true)
            }
            Err(russh::keys::Error::KeyChanged { .. }) => {
                bail!(
                    "host key for {}:{} does not match known_hosts (possible man-in-the-middle)",
                    self.host,
                    self.port
                );
            }
            Err(e) => Err(e.into()),
        }
    }

    async fn disconnected(
        &mut self,
        reason: DisconnectReason<Self::Error>,
    ) -> Result<(), Self::Error> {
        let _ = self.died_tx.send(());
        match reason {
            DisconnectReason::ReceivedDisconnect(_) => Ok(()),
            DisconnectReason::Error(e) => Err(e),
        }
    }
}
