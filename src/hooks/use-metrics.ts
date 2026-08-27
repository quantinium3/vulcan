import { useCallback, useEffect, useRef, useState } from "react";
import { getDeploymentMetrics, getMetrics, getMetricsHistory } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import { RANGES, type RangeId, rangeSeconds } from "@/lib/metrics";
import type { DeploymentHistory, HostHistory, MetricsSnapshot } from "@/types";

const POLL_INTERVAL = 15_000;
const RETRY_DELAY = 1_500;
const MAX_RETRIES = 2;

export type MetricsState =
  | { status: "loading" }
  | { status: "ready"; snapshot: MetricsSnapshot; history: HostHistory }
  | AgentFailure;

export type DeploymentMetricsState =
  | { status: "loading" }
  | { status: "ready"; history: DeploymentHistory }
  | AgentFailure;

function now(): number {
  return Math.floor(Date.now() / 1000);
}

export function useMetrics() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<MetricsState>({ status: "loading" });
  const [range, setRange] = useState<RangeId>(RANGES[0].id);
  const generation = useRef(0);
  const retries = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRef = useRef<() => void>(() => {});

  const load = useCallback(async () => {
    const mine = ++generation.current;
    const to = now();

    if (retryTimer.current !== null) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }

    try {
      const [snapshot, history] = await Promise.all([
        getMetrics(),
        getMetricsHistory(to - rangeSeconds(range), to),
      ]);

      if (generation.current !== mine) return;
      retries.current = 0;
      setState({ status: "ready", snapshot, history });
    } catch (err: unknown) {
      if (generation.current !== mine) return;
      setState(toAgentFailure(err));

      if (retries.current < MAX_RETRIES) {
        retries.current += 1;
        retryTimer.current = setTimeout(() => loadRef.current(), RETRY_DELAY);
      }
    }
  }, [range]);

  loadRef.current = load;

  const refresh = useCallback(() => {
    retries.current = 0;
    load();
  }, [load]);

  useEffect(() => {
    retries.current = 0;
    setState({ status: "loading" });
  }, [range, activeId]);

  useEffect(() => {
    load();

    const timer = status.state === "Connected" ? setInterval(load, POLL_INTERVAL) : null;

    return () => {
      if (timer !== null) clearInterval(timer);
      if (retryTimer.current !== null) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
  }, [load, status.state, activeId]);

  return { state, range, setRange, refresh };
}

export function useDeploymentMetrics(id: string) {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<DeploymentMetricsState>({ status: "loading" });
  const [range, setRange] = useState<RangeId>(RANGES[0].id);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    const to = now();

    try {
      const history = await getDeploymentMetrics(id, to - rangeSeconds(range), to);
      if (generation.current === mine) setState({ status: "ready", history });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, [id, range]);

  useEffect(() => {
    setState({ status: "loading" });
  }, [id, range, activeId]);

  useEffect(() => {
    load();

    if (status.state !== "Connected") return;

    const timer = setInterval(load, POLL_INTERVAL);
    return () => clearInterval(timer);
  }, [load, status.state, activeId]);

  return { state, range, setRange, refresh: load };
}
