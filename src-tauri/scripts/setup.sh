#!/usr/bin/env bash
set -euo pipefail

DOCKER_INSTALL_URL='https://get.docker.com'
BINARY_BASE_URL='https://github.com/quantinium3/arges/releases/download/v0.3.9'
BINARY_SHA256_X86_64='5b75b0e5ad79d55d9d2a50d8aa9453550d88a1414d820af177de64e0f7428b18'
BINARY_SHA256_AARCH64='ff95d2cf794a2e0f89fb69efc8178172375c26917c99317de36fd1e7fb46fe79'
SERVICE_NAME='arges'
SOCKET_PATH='/run/arges/arges.sock'
CONFIG_DIR='/etc/arges'
DB_PATH='/var/lib/arges/arges.db'
MASTER_KEY_PATH='/var/lib/arges/master.key'

USE_SUDO=0
WORKDIR=''
BINARY_NAME=''
BINARY_SHA256=''

main() {
    step "Checking host"
    detect_privileges
    uname -srm
    if [ -r /etc/os-release ]; then
        # shellcheck disable=SC1091
        . /etc/os-release
        echo "detected ${PRETTY_NAME:-unknown}"
    fi
    have systemctl || die "systemd is required, systemctl not found"
    detect_arch
    ensure_curl

    WORKDIR="$(mktemp -d)"
    trap 'rm -rf "$WORKDIR"' EXIT

    step "Installing Docker"
    install_docker
    priv systemctl enable --now docker
    priv systemctl is-active --quiet docker || die "docker failed to start"
    priv docker version --format '{{.Server.Version}}' >/dev/null || die "docker daemon not responding"
    echo "docker is running"

    step "Fetching arges binary"
    install_binary

    step "Writing configuration"
    priv install -d -m 0750 -o root -g root "$CONFIG_DIR"
    write_master_key
    write_env
    write_unit

    step "Starting $SERVICE_NAME"
    priv systemctl daemon-reload
    priv systemctl enable "$SERVICE_NAME"
    priv systemctl restart "$SERVICE_NAME"
    wait_for_socket
    echo "arges listening privately on $SOCKET_PATH"

    step "Done"
    priv systemctl --no-pager --lines=0 status "$SERVICE_NAME" docker || true
}

step() {
    echo
    echo "==> $*"
}

die() {
    echo "ERROR: $*" >&2
    exit 1
}

have() {
    command -v "$1" >/dev/null 2>&1
}

detect_privileges() {
    if [ "$(id -u)" -eq 0 ]; then
        USE_SUDO=0
        echo "running as root"
    elif have sudo && sudo -n true 2>/dev/null; then
        USE_SUDO=1
        echo "running as $(id -un) with passwordless sudo"
    else
        die "need root, or a user with passwordless sudo (NOPASSWD in sudoers); got $(id -un) (uid $(id -u))"
    fi
}

priv() {
    if [ "$USE_SUDO" -eq 1 ]; then
        sudo -n "$@"
    else
        "$@"
    fi
}

noninteractive() {
    priv env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a "$@"
}

ensure_curl() {
    have curl && return 0
    echo "curl not found, installing it"
    if have apt-get; then
        noninteractive apt-get update -y
        noninteractive apt-get install -y curl ca-certificates
    elif have dnf; then
        priv dnf -y install curl ca-certificates
    else
        die "curl is required but neither apt-get nor dnf is available"
    fi
}

write_priv_file() {
    local mode="$1" path="$2"
    priv install -D -m "$mode" -o root -g root /dev/null "$path"
    priv tee "$path" >/dev/null
}

install_docker() {
    if have docker; then
        echo "docker already present: $(docker --version)"
        return 0
    fi

    local installer="$WORKDIR/get-docker.sh"
    curl -fsSL --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 \
        -o "$installer" "$DOCKER_INSTALL_URL"
    echo "downloaded installer from $DOCKER_INSTALL_URL ($(stat -c %s "$installer") bytes)"
    chmod 0755 "$installer"
    noninteractive sh "$installer"
}

detect_arch() {
    local machine
    machine="$(uname -m)"

    case "$machine" in
        x86_64 | amd64)
            BINARY_NAME='arges-x86_64-unknown-linux-gnu'
            BINARY_SHA256="$BINARY_SHA256_X86_64"
            ;;
        aarch64 | arm64)
            BINARY_NAME='arges-aarch64-unknown-linux-gnu'
            BINARY_SHA256="$BINARY_SHA256_AARCH64"
            ;;
        *)
            die "no arges build for $machine, need x86_64 or aarch64"
            ;;
    esac

    echo "architecture $machine, using $BINARY_NAME"
}

install_binary() {
    local tmp="$WORKDIR/$SERVICE_NAME"

    curl -fsSL --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 \
        -o "$tmp" "$BINARY_BASE_URL/$BINARY_NAME"
    echo "downloaded $(stat -c %s "$tmp") bytes"

    echo "$BINARY_SHA256  $tmp" | sha256sum -c - >/dev/null \
        || die "sha256 mismatch, refusing to install"
    echo "sha256 verified"

    priv install -D -m 0755 -o root -g root "$tmp" "/usr/local/bin/$SERVICE_NAME.new"
    priv mv -f "/usr/local/bin/$SERVICE_NAME.new" "/usr/local/bin/$SERVICE_NAME"
    echo "installed /usr/local/bin/$SERVICE_NAME"
}

# TODO: migrate to the TPM-sealed systemd credential the upstream unit uses
# (LoadCredentialEncrypted + Environment=ARGES_MASTER_KEY_PATH=%d/master.key)
# instead of this plain key file, and sort out an off-box backup first.
write_master_key() {
    if priv test -e "$MASTER_KEY_PATH"; then
        echo "master key already present at $MASTER_KEY_PATH, leaving it alone"
        return 0
    fi

    priv install -d -m 0750 -o root -g root "$(dirname "$MASTER_KEY_PATH")"
    head -c 32 /dev/urandom | write_priv_file 0600 "$MASTER_KEY_PATH"
    priv test -s "$MASTER_KEY_PATH" || die "failed to write $MASTER_KEY_PATH"
    echo "generated a master key at $MASTER_KEY_PATH"
}

write_env() {
    write_priv_file 0640 "$CONFIG_DIR/arges.env" <<EOF
ARGES_APP_SOCKET=$SOCKET_PATH
ARGES_DB_PATH=$DB_PATH
ARGES_MASTER_KEY_PATH=$MASTER_KEY_PATH
ARGES_LOG_FORMAT=journald
RUST_LOG=arges=info,tower_http=info
EOF
    echo "wrote $CONFIG_DIR/arges.env"
}

write_unit() {
    write_priv_file 0644 "/etc/systemd/system/$SERVICE_NAME.service" <<EOF
[Unit]
Description=Arges agent
After=network-online.target
Wants=network-online.target
After=docker.service

[Service]
Type=exec
ExecStart=/usr/local/bin/$SERVICE_NAME
EnvironmentFile=$CONFIG_DIR/arges.env

RuntimeDirectory=arges
RuntimeDirectoryMode=0750
StateDirectory=arges
StateDirectoryMode=0750

Restart=on-failure
RestartSec=2s
KillSignal=SIGTERM
TimeoutStopSec=30s

StandardOutput=journal
StandardError=journal
LogRateLimitIntervalSec=0

PrivateTmp=yes
ProtectHome=yes
ProtectControlGroups=yes
RestrictNamespaces=yes
LockPersonality=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK

[Install]
WantedBy=multi-user.target
EOF
    echo "wrote /etc/systemd/system/$SERVICE_NAME.service"
}

wait_for_socket() {
    local i
    for i in $(seq 1 30); do
        if priv test -S "$SOCKET_PATH"; then
            return 0
        fi
        if ! priv systemctl is-active --quiet "$SERVICE_NAME"; then
            priv journalctl -u "$SERVICE_NAME" --no-pager --lines=50 || true
            die "$SERVICE_NAME exited before creating $SOCKET_PATH"
        fi
        sleep 1
    done
    priv journalctl -u "$SERVICE_NAME" --no-pager --lines=50 || true
    die "timed out waiting for $SOCKET_PATH"
}

main < /dev/null
