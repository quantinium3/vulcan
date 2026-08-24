import { createFileRoute } from "@tanstack/react-router";
import { DisksCard } from "@/components/disks-card";
import { ServerOverview } from "@/components/server-overview";
import { StatTiles } from "@/components/stat-tiles";
import { SystemInfoCard } from "@/components/system-info-card";
import { useConnection } from "@/hooks/use-connection";
import { useAgentVersion } from "@/hooks/use-agent-version";
import { useSysInfo } from "@/hooks/use-sysinfo";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { servers, loaded } = useConnection();
  const { state, refresh: refreshSysInfo } = useSysInfo();
  const { version, refresh: refreshVersion } = useAgentVersion();

  function refresh() {
    refreshSysInfo();
    refreshVersion();
  }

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

      <StatTiles state={state} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ServerOverview />
        <SystemInfoCard state={state} refresh={refresh} version={version} />
      </div>

      <DisksCard state={state} refresh={refresh} />
    </div>
  );
}
