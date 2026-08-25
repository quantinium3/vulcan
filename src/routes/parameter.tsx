import { createFileRoute } from "@tanstack/react-router";
import { ParametersCard } from "@/components/parameters-card";
import { ServerOverview } from "@/components/server-overview";
import { useConnection } from "@/hooks/use-connection";
import { useParameters } from "@/hooks/use-parameters";

export const Route = createFileRoute("/parameter")({
  component: Parameters,
});

function Parameters() {
  const { servers, loaded, selected } = useConnection();
  const { state, refreshing, refresh, read, save, remove } = useParameters();

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Parameters</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Parameters</h1>

      <ParametersCard
        state={state}
        description={
          selected
            ? `Configuration values and secrets stored on ${selected.name}.`
            : "Select a server to manage its parameters."
        }
        refreshing={refreshing}
        refresh={refresh}
        onSave={save}
        onDelete={remove}
        onRead={read}
      />
    </div>
  );
}
