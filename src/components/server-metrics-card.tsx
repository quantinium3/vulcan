import { RotateCw, TriangleAlert, Unplug } from "lucide-react";
import { MetricChart } from "@/components/metric-chart";
import { RangePicker } from "@/components/range-picker";
import { Fallback } from "@/components/sysinfo-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { MetricsState } from "@/hooks/use-metrics";
import { formatBytes } from "@/lib/format";
import {
  formatAge,
  formatCompactBytes,
  formatCpu,
  formatLoad,
  formatRate,
  formatWholePercent,
  last,
  type RangeId,
} from "@/lib/metrics";

const PRIMARY = "var(--chart-1)";
const SECONDARY = "var(--chart-3)";

type Props = {
  state: MetricsState;
  range: RangeId;
  onRangeChange: (range: RangeId) => void;
  refresh: () => void;
};

export function ServerMetricsCard({ state, range, onRangeChange, refresh }: Props) {
  const pending = state.status === "loading";
  const ready = state.status === "ready" ? state : null;
  const host = ready?.snapshot.host ?? null;
  const points = ready?.history.host ?? [];

  const peak = points.reduce((highest, point) => Math.max(highest, point.cpu_percent_max), 0);
  const traffic = last(points);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Resources</CardTitle>
        <CardDescription>
          {host ? `Sampled ${formatAge(host.ts)}` : "Waiting for the first sample"}
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          <RangePicker value={range} onChange={onRangeChange} />
          <Button size="icon" variant="ghost" onClick={refresh} aria-label="Refresh metrics">
            <RotateCw className="size-4" />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent>
        {state.status === "disconnected" ? (
          <Fallback
            icon={<Unplug className="size-6" />}
            title="Not connected"
            detail={`Vulcan needs an active SSH connection before it can read metrics (${state.error}).`}
            onRetry={refresh}
          />
        ) : state.status === "error" ? (
          <Fallback
            icon={<TriangleAlert className="size-6" />}
            title="Couldn't read metrics"
            detail={state.error}
            onRetry={refresh}
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            <MetricChart
              title="CPU"
              value={host ? formatCpu(host.cpu_percent) : "—"}
              detail={points.length > 0 ? `peak ${formatCpu(peak)}` : undefined}
              series={[{ key: "cpu", label: "CPU", color: PRIMARY }]}
              data={points.map((point) => ({ ts: point.ts, cpu: point.cpu_percent }))}
              range={range}
              format={formatCpu}
              axisFormat={formatWholePercent}
              domainMax={100}
              pending={pending}
            />

            <MetricChart
              title="Memory"
              value={host ? formatBytes(host.memory_used) : "—"}
              detail={host ? `of ${formatBytes(host.memory_total)}` : undefined}
              series={[{ key: "memory", label: "Used", color: PRIMARY }]}
              data={points.map((point) => ({ ts: point.ts, memory: point.memory_used }))}
              range={range}
              format={formatBytes}
              axisFormat={formatCompactBytes}
              domainMax={host?.memory_total}
              pending={pending}
            />

            <MetricChart
              title="Load"
              value={host ? formatLoad(host.load_one) : "—"}
              detail={
                host ? `${formatLoad(host.load_five)} · ${formatLoad(host.load_fifteen)}` : undefined
              }
              series={[{ key: "load", label: "1 minute", color: PRIMARY }]}
              data={points.map((point) => ({ ts: point.ts, load: point.load_one }))}
              range={range}
              format={formatLoad}
              pending={pending}
            />

            <MetricChart
              title="Network"
              value={traffic ? formatRate(traffic.network_rx_bps) : "—"}
              detail={traffic ? `${formatRate(traffic.network_tx_bps)} out` : undefined}
              series={[
                { key: "rx", label: "In", color: PRIMARY },
                { key: "tx", label: "Out", color: SECONDARY, dashed: true },
              ]}
              data={points.map((point) => ({
                ts: point.ts,
                rx: point.network_rx_bps,
                tx: point.network_tx_bps,
              }))}
              range={range}
              format={formatRate}
              axisFormat={formatCompactBytes}
              pending={pending}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
