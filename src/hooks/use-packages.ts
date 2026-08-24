import { useCallback, useEffect, useRef, useState } from "react";
import { getPackages, installPackage, removePackage, resyncPackages } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, agentErrorMessage, toAgentFailure } from "@/lib/agent-error";
import type { AgentPackage } from "@/types";

const POLL_INTERVAL_MS = 2000;

export type PackagesState =
  | { status: "loading" }
  | { status: "ready"; packages: AgentPackage[] }
  | AgentFailure;

export function isSettling(pkg: AgentPackage) {
  if (pkg.status === "pending" || pkg.status === "installing" || pkg.status === "removing") {
    return true;
  }
  if (pkg.status === "failed") return false;

  return (pkg.desired_state === "installed") !== (pkg.status === "installed");
}

export function usePackages() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<PackagesState>({ status: "loading" });
  const [submitting, setSubmitting] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const fetchWith = useCallback(async (fetcher: () => Promise<AgentPackage[]>) => {
    const mine = ++generation.current;

    try {
      const packages = await fetcher();
      if (generation.current === mine) setState({ status: "ready", packages });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, []);

  const load = useCallback(() => fetchWith(getPackages), [fetchWith]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchWith(resyncPackages);
    } finally {
      setRefreshing(false);
    }
  }, [fetchWith]);

  useEffect(() => {
    load();
  }, [load, status.state, activeId]);

  useEffect(() => {
    if (state.status !== "ready") return;
    if (!state.packages.some(isSettling)) return;

    const timer = setTimeout(load, POLL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [state, load]);

  const setInstalled = useCallback(
    async (id: string, installed: boolean) => {
      setActionError(null);
      setSubmitting((ids) => [...ids, id]);

      try {
        await (installed ? installPackage(id) : removePackage(id));
      } catch (err: unknown) {
        setActionError(agentErrorMessage(err));
      } finally {
        setSubmitting((ids) => ids.filter((each) => each !== id));
        load();
      }
    },
    [load],
  );

  return { state, submitting, actionError, refreshing, refresh, setInstalled };
}
