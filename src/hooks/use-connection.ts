import { useEffect, useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { connectToServer, getConnectionStatus, listServers } from "@/api";
import { STATUS_EVENT, type ConnectionStatus, type Server } from "@/types";

type State = {
  servers: Server[];
  status: ConnectionStatus;
  error: string | null;
  loaded: boolean;
};

let state: State = {
  servers: [],
  status: { state: "Disconnected" },
  error: null,
  loaded: false,
};

const listeners = new Set<() => void>();

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshServers() {
  try {
    setState({ servers: await listServers(), error: null, loaded: true });
  } catch (err) {
    setState({ error: String(err), loaded: true });
  }
}

export async function selectServer(id: number) {
  try {
    await connectToServer(id);
    setState({ error: null });
  } catch (err) {
    setState({ error: String(err) });
  }
}

let started = false;

function start() {
  if (started) return;
  started = true;

  refreshServers();
  getConnectionStatus()
    .then((status) => setState({ status }))
    .catch(() => {});
  listen<ConnectionStatus>(STATUS_EVENT, (event) => setState({ status: event.payload })).catch(
    () => {},
  );
}

export function useConnection() {
  useEffect(start, []);

  const snapshot = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );

  const activeId = "server_id" in snapshot.status ? snapshot.status.server_id : null;
  const selected =
    snapshot.servers.find((server) => server.id === activeId) ??
    snapshot.servers.find((server) => server.is_default) ??
    snapshot.servers[0] ??
    null;

  return {
    servers: snapshot.servers,
    status: snapshot.status,
    error: snapshot.error,
    loaded: snapshot.loaded,
    activeId,
    selected,
    select: selectServer,
    refresh: refreshServers,
  };
}
