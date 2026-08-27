import { createFileRoute } from "@tanstack/react-router";
import { DiskPressure } from "@/components/disk-pressure";
import { DisksCard } from "@/components/disks-card";
import { ServerMetricsCard } from "@/components/server-metrics-card";
import { ServerOverview } from "@/components/server-overview";
import { ServicesCard } from "@/components/services-card";
import { StatTiles } from "@/components/stat-tiles";
import { StorageTrendCard } from "@/components/storage-trend-card";
import { SystemInfoCard } from "@/components/system-info-card";
import { useConnection } from "@/hooks/use-connection";
import { useAgentVersion } from "@/hooks/use-agent-version";
import { useMetrics } from "@/hooks/use-metrics";
import { useServices } from "@/hooks/use-services";
import { useSysInfo } from "@/hooks/use-sysinfo";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { servers, loaded } = useConnection();
  const { state, refresh: refreshSysInfo } = useSysInfo();
  const { version, refresh: refreshVersion } = useAgentVersion();
  const services = useServices();
  const metrics = useMetrics();

  function refresh() {
    refreshSysInfo();
    refreshVersion();
  }

  const disks = state.status === "ready" ? state.sysinfo.disks : null;

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Overview</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Overview</h1>

      <DiskPressure state={state} onPruned={refreshSysInfo} />

      <StatTiles state={state} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ServerOverview />
        <SystemInfoCard state={state} refresh={refresh} version={version} />
      </div>

      <ServicesCard
        state={services.state}
        refreshing={services.refreshing}
        refresh={services.refresh}
        onSetEnabled={services.setEnabled}
      />

      <DisksCard state={state} refresh={refresh} />

      <ServerMetricsCard
        state={metrics.state}
        range={metrics.range}
        onRangeChange={metrics.setRange}
        refresh={metrics.refresh}
      />

      <StorageTrendCard
        state={metrics.state}
        range={metrics.range}
        refresh={metrics.refresh}
        disks={disks}
      />
    </div>
  );
}
