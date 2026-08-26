import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyProxyConfig,
  createProxyHost,
  deleteProxyHost,
  getProxyStatus,
  listProxyHosts,
  setProxyHostEnabled,
  updateProxyHost,
} from "@/api";
import type { ProxyState } from "@/components/proxy-card";
import { useConnection } from "@/hooks/use-connection";
import { toAgentFailure } from "@/lib/agent-error";
import type { ProxyHostRequest } from "@/lib/proxy-schema";

export function useProxy() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<ProxyState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [applying, setApplying] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;

    try {
      const [hosts, proxyStatus] = await Promise.all([listProxyHosts(), getProxyStatus()]);
      if (generation.current === mine) {
        setState({ status: "ready", hosts, proxyStatus });
      }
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

  const save = useCallback(
    async (request: ProxyHostRequest, id: string | null) => {
      if (id) {
        await updateProxyHost(id, request);
      } else {
        await createProxyHost(request);
      }
      await load();
    },
    [load],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteProxyHost(id);
      await load();
    },
    [load],
  );

  const toggle = useCallback(
    async (id: string, enabled: boolean) => {
      await setProxyHostEnabled(id, enabled);
      await load();
    },
    [load],
  );

  const apply = useCallback(async () => {
    setApplying(true);
    try {
      await applyProxyConfig();
      await load();
    } finally {
      setApplying(false);
    }
  }, [load]);

  return { state, refreshing, applying, refresh, save, remove, toggle, apply };
}
