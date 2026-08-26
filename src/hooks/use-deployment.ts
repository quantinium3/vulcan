import { useCallback, useEffect, useRef, useState } from "react";
import { getDeployment } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import type { Deployment } from "@/types";

export type DeploymentState =
  | { status: "loading" }
  | { status: "ready"; deployment: Deployment }
  | AgentFailure;

const SETTLING = new Set(["pending", "deploying", "stopping"]);

export function useDeployment(id: string) {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<DeploymentState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;

    try {
      const deployment = await getDeployment(id);
      if (generation.current === mine) setState({ status: "ready", deployment });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, [id]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
  }, [load, status.state, activeId]);

  useEffect(() => {
    if (state.status !== "ready") return;
    if (!SETTLING.has(state.deployment.status)) return;

    const timer = setTimeout(load, 2000);
    return () => clearTimeout(timer);
  }, [state, load]);

  return { state, refreshing, refresh, reload: load };
}
