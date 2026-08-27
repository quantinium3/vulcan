import { useCallback, useEffect, useRef, useState } from "react";
import { getDeploymentMetrics, getMetrics, getMetricsHistory } from "@/api";
import { useConnection } from "@/hooks/use-connection";
import { type AgentFailure, toAgentFailure } from "@/lib/agent-error";
import { RANGES, type RangeId, rangeSeconds } from "@/lib/metrics";
import type { DeploymentHistory, HostHistory, MetricsSnapshot } from "@/types";

const POLL_INTERVAL = 15_000;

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

  const load = useCallback(async () => {
    const mine = ++generation.current;
    const to = now();

    try {
      const [snapshot, history] = await Promise.all([
        getMetrics(),
        getMetricsHistory(to - rangeSeconds(range), to),
      ]);

      if (generation.current === mine) setState({ status: "ready", snapshot, history });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, [range]);

  useEffect(() => {
    setState({ status: "loading" });
  }, [range, activeId]);

  useEffect(() => {
    load();

    if (status.state !== "Connected") return;

    const timer = setInterval(load, POLL_INTERVAL);
    return () => clearInterval(timer);
  }, [load, status.state, activeId]);

  return { state, range, setRange, refresh: load };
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
