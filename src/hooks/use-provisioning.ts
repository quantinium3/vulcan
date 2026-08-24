import { useEffect, useState, useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { getLastProvisionRun } from "@/api";
import {
  SCRIPT_OUTPUT_EVENT,
  type Chunk,
  type ProvisionRun,
  type ScriptOutputEvent,
} from "@/types";

export type RunStatus = "running" | "finished" | "failed" | "cancelled";

export type RunState = {
  runId: string;
  chunks: Chunk[];
  status: RunStatus;
  exitCode: number | null;
  error: string | null;
  finishedAt: string | null;
};

export function provisionRunId(serverId: number): string {
  return `setup-${serverId}`;
}

let runs: Record<string, RunState> = {};
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function runFor(runId: string): RunState {
  return (
    runs[runId] ?? {
      runId,
      chunks: [],
      status: "running",
      exitCode: null,
      error: null,
      finishedAt: null,
    }
  );
}

export function resetRun(runId: string) {
  runs = {
    ...runs,
    [runId]: {
      runId,
      chunks: [],
      status: "running",
      exitCode: null,
      error: null,
      finishedAt: null,
    },
  };
  emit();
}

function update(runId: string, patch: Partial<RunState>) {
  runs = { ...runs, [runId]: { ...runFor(runId), ...patch } };
  emit();
}

function appendChunk(runId: string, stream: Chunk["stream"], text: string) {
  const run = runFor(runId);
  const last = run.chunks[run.chunks.length - 1];
  const chunks =
    last && last.stream === stream
      ? [...run.chunks.slice(0, -1), { stream, text: last.text + text }]
      : [...run.chunks, { stream, text }];

  runs = { ...runs, [runId]: { ...run, chunks, status: "running" } };
  emit();
}

function handle(event: ScriptOutputEvent) {
  switch (event.kind) {
    case "Stdout":
      appendChunk(event.run_id, "out", event.data);
      break;
    case "Stderr":
      appendChunk(event.run_id, "err", event.data);
      break;
    case "Finished":
      update(event.run_id, { status: "finished", exitCode: event.exit_code });
      break;
    case "Failed":
      update(event.run_id, { status: "failed", error: event.error });
      break;
    case "Cancelled":
      update(event.run_id, { status: "cancelled" });
      break;
  }
}

let started = false;

export function watchProvisioning() {
  if (started) return;
  started = true;
  listen<ScriptOutputEvent>(SCRIPT_OUTPUT_EVENT, (event) => handle(event.payload)).catch(() => {});
}

export function useProvisioning(runId: string | null): RunState | null {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => runs,
    () => runs,
  );

  return runId ? (snapshot[runId] ?? null) : null;
}

function toRunState(serverId: number, run: ProvisionRun): RunState {
  return {
    runId: provisionRunId(serverId),
    chunks: run.chunks,
    status: run.status,
    exitCode: run.exit_code,
    error: run.error,
    finishedAt: run.finished_at,
  };
}

export function useStoredProvisionRun(serverId: number, live: RunState | null): RunState | null {
  const [stored, setStored] = useState<RunState | null>(null);
  const settled = live === null || live.status !== "running";

  useEffect(() => {
    let cancelled = false;

    getLastProvisionRun(serverId)
      .then((run) => {
        if (!cancelled) setStored(run ? toRunState(serverId, run) : null);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [serverId, settled]);

  return stored;
}
