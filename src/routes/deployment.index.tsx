import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BuildSheet } from "@/components/build-sheet";
import { DeploymentSheet } from "@/components/deployment-sheet";
import { DeploymentsCard } from "@/components/deployments-card";
import { ServerOverview } from "@/components/server-overview";
import { useConnection } from "@/hooks/use-connection";
import { useDeployments } from "@/hooks/use-deployments";
import type { Deployment } from "@/types";

export const Route = createFileRoute("/deployment/")({
  component: Deployments,
});

function Deployments() {
  const { servers, loaded, selected } = useConnection();
  const { state, refreshing, refresh, setRunning, save } = useDeployments();

  const [building, setBuilding] = useState<Deployment | null>(null);
  const [creating, setCreating] = useState(false);

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Deployments</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Deployments</h1>

      <DeploymentsCard
        state={state}
        description={
          selected
            ? `Applications running on ${selected.name}.`
            : "Select a server to see its deployments."
        }
        refreshing={refreshing}
        refresh={refresh}
        onBuild={setBuilding}
        onSetRunning={setRunning}
        onCreate={() => setCreating(true)}
      />

      <DeploymentSheet open={creating} onOpenChange={setCreating} onSave={save} />

      <BuildSheet
        deployment={building}
        onOpenChange={(open) => {
          if (!open) setBuilding(null);
        }}
        onDone={refresh}
      />
    </div>
  );
}
