import type { AgentError } from "@/types";

export type AgentFailure =
  | { status: "disconnected"; error: string }
  | { status: "error"; error: string };

export function isAgentError(err: unknown): err is AgentError {
  return (
    typeof err === "object" &&
    err !== null &&
    "kind" in err &&
    (err.kind === "Disconnected" || err.kind === "Failed")
  );
}

export function toAgentFailure(err: unknown): AgentFailure {
  if (isAgentError(err)) {
    return err.kind === "Disconnected"
      ? { status: "disconnected", error: err.message }
      : { status: "error", error: err.message };
  }

  return { status: "error", error: String(err) };
}

export function agentErrorMessage(err: unknown): string {
  return isAgentError(err) ? err.message : String(err);
}
