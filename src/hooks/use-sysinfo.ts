import { useCallback, useEffect, useState } from "react";
import { getSysInfo } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import type { AgentError, SysInfo } from "@/types";

export type SysInfoState =
  | { status: "loading" }
  | { status: "ready"; sysinfo: SysInfo }
  | { status: "disconnected"; error: string }
  | { status: "error"; error: string };

function isAgentError(err: unknown): err is AgentError {
  return (
    typeof err === "object" &&
    err !== null &&
    "kind" in err &&
    (err.kind === "Disconnected" || err.kind === "Failed")
  );
}

function toState(err: unknown): SysInfoState {
  if (isAgentError(err)) {
    return err.kind === "Disconnected"
      ? { status: "disconnected", error: err.message }
      : { status: "error", error: err.message };
  }

  return { status: "error", error: String(err) };
}

export function useSysInfo() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<SysInfoState>({ status: "loading" });
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    getSysInfo()
      .then((sysinfo) => {
        if (!cancelled) setState({ status: "ready", sysinfo });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState(toState(err));
      });

    return () => {
      cancelled = true;
    };
  }, [status.state, activeId, nonce]);

  return { state, refresh };
}
