import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProxyCard } from "@/components/proxy-card";
import { ProxySheet, type ProxySheetTarget } from "@/components/proxy-sheet";
import { ServerOverview } from "@/components/server-overview";
import { useConnection } from "@/hooks/use-connection";
import { useProxy } from "@/hooks/use-proxy";

export const Route = createFileRoute("/proxy")({
  component: Proxy,
});

function Proxy() {
  const { servers, loaded, selected } = useConnection();
  const { state, refreshing, applying, refresh, save, remove, toggle, apply } = useProxy();
  const [target, setTarget] = useState<ProxySheetTarget | null>(null);

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Proxy</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Proxy</h1>

      <ProxyCard
        state={state}
        description={
          selected
            ? `Domains Caddy serves on ${selected.name}.`
            : "Select a server to manage its proxy hosts."
        }
        refreshing={refreshing}
        applying={applying}
        refresh={refresh}
        onApply={apply}
        onToggle={toggle}
        onDelete={remove}
        onEdit={(host) => setTarget({ mode: "edit", host })}
        onCreate={() => setTarget({ mode: "create" })}
      />

      <ProxySheet
        target={target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        onSave={save}
      />
    </div>
  );
}
