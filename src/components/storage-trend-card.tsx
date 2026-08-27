import { TriangleAlert, Unplug } from "lucide-react";
import { MetricChart } from "@/components/metric-chart";
import { Fallback } from "@/components/sysinfo-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MetricsState } from "@/hooks/use-metrics";
import { dedupeFilesystems } from "@/lib/disks";
import { formatBytes } from "@/lib/format";
import { formatWholePercent, type RangeId, usedFraction } from "@/lib/metrics";
import type { Disk } from "@/types";

const PRIMARY = "var(--chart-1)";

type Props = {
  state: MetricsState;
  range: RangeId;
  refresh: () => void;
  disks: Disk[] | null;
};

export function StorageTrendCard({ state, range, refresh, disks }: Props) {
  const pending = state.status === "loading";
  const ready = state.status === "ready" ? state : null;
  const series = dedupeFilesystems(ready?.history.filesystems ?? [], disks);
  const latest = ready?.snapshot.filesystems ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Storage trend</CardTitle>
        <CardDescription>How full each filesystem has been over the window.</CardDescription>
      </CardHeader>

      <CardContent>
        {state.status === "disconnected" ? (
          <Fallback
            icon={<Unplug className="size-6" />}
            title="Not connected"
            detail={`Vulcan needs an active SSH connection before it can read storage history (${state.error}).`}
            onRetry={refresh}
          />
        ) : state.status === "error" ? (
          <Fallback
            icon={<TriangleAlert className="size-6" />}
            title="Couldn't read storage history"
            detail={state.error}
            onRetry={refresh}
          />
        ) : series.length === 0 && !pending ? (
          <p className="text-muted-foreground py-6 text-center text-sm">No samples yet.</p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            {series.map((filesystem) => {
              const current = latest.find((disk) => disk.mount_point === filesystem.mount_point);
              const used = current
                ? usedFraction(current.total_bytes, current.available_bytes) * 100
                : 0;

              return (
                <MetricChart
                  key={filesystem.mount_point}
                  title={filesystem.mount_point}
                  value={current ? formatWholePercent(used) : "—"}
                  detail={
                    current
                      ? `${formatBytes(current.available_bytes)} free of ${formatBytes(current.total_bytes)}`
                      : undefined
                  }
                  series={[{ key: "used", label: "Used", color: PRIMARY }]}
                  data={filesystem.points.map((point) => ({
                    ts: point.ts,
                    used: usedFraction(point.total_bytes, point.available_bytes) * 100,
                  }))}
                  range={range}
                  format={formatWholePercent}
                  domainMax={100}
                  pending={pending}
                />
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
