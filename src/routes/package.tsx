import { createFileRoute } from "@tanstack/react-router";
import { PackagesCard } from "@/components/packages-card";
import { ServerOverview } from "@/components/server-overview";
import { useConnection } from "@/hooks/use-connection";
import { usePackages } from "@/hooks/use-packages";

export const Route = createFileRoute("/package")({
  component: Packages,
});

function Packages() {
  const { servers, loaded, selected } = useConnection();
  const { state, submitting, actionError, refreshing, refresh, setInstalled } = usePackages();

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Packages</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Packages</h1>

      <PackagesCard
        state={state}
        submitting={submitting}
        actionError={actionError}
        refreshing={refreshing}
        refresh={refresh}
        onSetInstalled={setInstalled}
        description={
          selected
            ? `Software Vulcan can install on ${selected.name}.`
            : "Select a server to manage its packages."
        }
      />
    </div>
  );
}
