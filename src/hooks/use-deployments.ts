import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDeployment,
  deleteDeployment,
  listDeployments,
  rollbackDeployment,
  setDeploymentRunning,
  updateDeployment,
} from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import type { DeploymentInput } from "@/lib/deployment-schema";
import type { Deployment } from "@/types";

export type DeploymentsState =
  | { status: "loading" }
  | { status: "ready"; deployments: Deployment[] }
  | AgentFailure;

const SETTLING = new Set(["pending", "deploying", "stopping"]);

export function useDeployments() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<DeploymentsState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;

    try {
      const deployments = await listDeployments();
      if (generation.current === mine) setState({ status: "ready", deployments });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, []);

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

  // A rollout moves through pending -> deploying -> running on the agent's own
  // reconciler, so the only way to see it land is to keep asking.
  useEffect(() => {
    if (state.status !== "ready") return;
    if (!state.deployments.some((d) => SETTLING.has(d.status))) return;

    const timer = setTimeout(load, 2000);
    return () => clearTimeout(timer);
  }, [state, load]);

  const setRunning = useCallback(
    async (id: string, running: boolean) => {
      await setDeploymentRunning(id, running);
      await load();
    },
    [load],
  );

  const rollback = useCallback(
    async (id: string, releaseId: string) => {
      await rollbackDeployment(id, releaseId);
      await load();
    },
    [load],
  );

  const save = useCallback(
    async (input: DeploymentInput, id: string | null) => {
      if (id) {
        await updateDeployment(id, input);
      } else {
        await createDeployment(input);
      }
      await load();
    },
    [load],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteDeployment(id);
      await load();
    },
    [load],
  );

  return { state, refreshing, refresh, setRunning, rollback, save, remove };
}
