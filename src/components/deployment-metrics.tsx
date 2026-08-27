import { RotateCw, TriangleAlert, Unplug } from "lucide-react";
import { MetricChart } from "@/components/metric-chart";
import { RangePicker } from "@/components/range-picker";
import { Fallback } from "@/components/sysinfo-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useDeploymentMetrics } from "@/hooks/use-metrics";
import { formatBytes } from "@/lib/format";
import {
  formatCompactBytes,
  formatCpu,
  formatRate,
  formatWholePercent,
  last,
} from "@/lib/metrics";
import type { Deployment } from "@/types";

const PRIMARY = "var(--chart-1)";
const SECONDARY = "var(--chart-3)";

export function DeploymentMetrics({ deployment }: { deployment: Deployment }) {
  const { state, range, setRange, refresh } = useDeploymentMetrics(deployment.id);

  const pending = state.status === "loading";
  const points = state.status === "ready" ? state.history.points : [];
  const current = last(points);
  const limit = deployment.memory_limit_mb ? deployment.memory_limit_mb * 1024 * 1024 : undefined;
  const peak = points.reduce((highest, point) => Math.max(highest, point.cpu_percent_max), 0);

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-sm">
            {deployment.status === "running"
              ? "Sampled every 15 seconds while the container runs."
              : "This deployment is not running, so the series stops where it was."}
          </span>
          <div className="flex items-center gap-2">
            <RangePicker value={range} onChange={setRange} />
            <Button size="icon" variant="ghost" onClick={refresh} aria-label="Refresh metrics">
              <RotateCw className="size-4" />
            </Button>
          </div>
        </div>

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
              value={current ? formatCpu(current.cpu_percent) : "—"}
              detail={points.length > 0 ? `peak ${formatCpu(peak)}` : undefined}
              series={[{ key: "cpu", label: "CPU", color: PRIMARY }]}
              data={points.map((point) => ({ ts: point.ts, cpu: point.cpu_percent }))}
              range={range}
              format={formatCpu}
              axisFormat={formatWholePercent}
              pending={pending}
              empty="No samples for this deployment yet"
            />

            <MetricChart
              title="Memory"
              value={current ? formatBytes(current.memory_used) : "—"}
              detail={limit ? `limit ${formatBytes(limit)}` : undefined}
              series={[{ key: "memory", label: "Used", color: PRIMARY }]}
              data={points.map((point) => ({ ts: point.ts, memory: point.memory_used }))}
              range={range}
              format={formatBytes}
              axisFormat={formatCompactBytes}
              domainMax={limit}
              pending={pending}
              empty="No samples for this deployment yet"
            />

            <MetricChart
              title="Network"
              value={current ? formatRate(current.network_rx_bps) : "—"}
              detail={current ? `${formatRate(current.network_tx_bps)} out` : undefined}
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
              empty="No samples for this deployment yet"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
