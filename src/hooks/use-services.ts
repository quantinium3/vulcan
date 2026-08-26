import { useCallback, useEffect, useRef, useState } from "react";
import { getServices, setServiceEnabled } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import type { AgentService } from "@/types";

export type ServicesState =
  | { status: "loading" }
  | { status: "ready"; services: AgentService[] }
  | AgentFailure;

export function useServices() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<ServicesState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;

    try {
      const services = await getServices();
      if (generation.current === mine) setState({ status: "ready", services });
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

  const setEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      await setServiceEnabled(id, enabled);
      await load();
    },
    [load],
  );

  return { state, refreshing, refresh, setEnabled };
}
