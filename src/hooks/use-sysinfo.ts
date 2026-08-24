import { useCallback, useEffect, useState } from "react";
import { getSysInfo } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import type { SysInfo } from "@/types";

export type SysInfoState = { status: "loading" } | { status: "ready"; sysinfo: SysInfo } | AgentFailure;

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
        if (!cancelled) setState(toAgentFailure(err));
      });

    return () => {
      cancelled = true;
    };
  }, [status.state, activeId, nonce]);

  return { state, refresh };
}
