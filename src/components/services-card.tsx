import { useState } from "react";
import { Boxes, Globe, RotateCw, TriangleAlert, Unplug } from "lucide-react";
import { Fallback, LoadingRows } from "@/components/sysinfo-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { ServicesState } from "@/hooks/use-services";
import { agentErrorMessage } from "@/lib/agent-error";
import { cn } from "@/lib/utils";
import type { AgentService } from "@/types";

type Props = {
  state: ServicesState;
  refreshing: boolean;
  refresh: () => void;
  onSetEnabled: (id: string, enabled: boolean) => Promise<void>;
};

const DETAIL: Record<string, { title: string; blurb: string; icon: typeof Globe }> = {
  registry: {
    title: "Image registry",
    blurb: "Holds every image you push. Builds fail without it.",
    icon: Boxes,
  },
  "reverse-proxy": {
    title: "Reverse proxy",
    blurb: "Serves every proxy host on ports 80 and 443.",
    icon: Globe,
  },
};

function ServiceRow({
  service,
  busy,
  onToggle,
}: {
  service: AgentService;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const detail = DETAIL[service.id];
  const Icon = detail?.icon ?? Boxes;
  const stopped = service.enabled && !service.running;

  return (
    <div className="flex items-center gap-4 py-3">
      <Icon className="text-muted-foreground size-4 shrink-0" />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-medium">
            {detail?.title ?? service.id}
          </span>
          {service.running ? (
            <Badge>running</Badge>
          ) : service.enabled ? (
            <Badge variant="outline">stopped</Badge>
          ) : (
            <Badge variant="secondary">disabled</Badge>
          )}
        </div>
        <p className="text-muted-foreground mt-0.5 text-xs">
          {stopped
            ? "Enabled but not running — the container is down."
            : (detail?.blurb ?? service.container)}
        </p>
      </div>

      <span className="text-muted-foreground hidden shrink-0 font-mono text-xs sm:block">
        {service.container}
      </span>

      <Switch
        checked={service.enabled}
        disabled={busy}
        onCheckedChange={onToggle}
        aria-label={`${service.enabled ? "Disable" : "Enable"} ${service.id}`}
      />
    </div>
  );
}

export function ServicesCard({ state, refreshing, refresh, onSetEnabled }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loading = refreshing || state.status === "loading";
  const services = state.status === "ready" ? state.services : [];
  const degraded = services.filter((s) => s.enabled && !s.running);

  async function toggle(service: AgentService, enabled: boolean) {
    setError(null);
    setBusy(service.id);
    try {
      await onSetEnabled(service.id, enabled);
    } catch (err: unknown) {
      setError(agentErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function body() {
    if (state.status === "loading") return <LoadingRows rows={2} />;

    if (state.status === "disconnected") {
      return (
        <Fallback
          icon={<Unplug className="size-6" />}
          title="Not connected"
          detail={`Vulcan needs an active SSH connection before it can read services (${state.error}).`}
          onRetry={refresh}
        />
      );
    }

    if (state.status === "error") {
      return (
        <Fallback
          icon={<TriangleAlert className="size-6" />}
          title="Couldn't read services"
          detail={state.error}
          onRetry={refresh}
        />
      );
    }

    return (
      <div className="divide-border divide-y">
        {state.services.map((service) => (
          <ServiceRow
            key={service.id}
            service={service}
            busy={busy === service.id}
            onToggle={(enabled) => toggle(service, enabled)}
          />
        ))}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Services</CardTitle>
        <CardDescription>
          Containers arges runs for itself, separate from your deployments.
        </CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            disabled={loading}
            onClick={refresh}
            aria-label="Refresh services"
          >
            <RotateCw className={cn("size-4", loading && "animate-spin")} />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {degraded.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" />
            <AlertTitle>
              {degraded.length === 1
                ? `${DETAIL[degraded[0].id]?.title ?? degraded[0].id} is down`
                : "Services are down"}
            </AlertTitle>
            <AlertDescription>
              {degraded.some((s) => s.id === "reverse-proxy") &&
                "Nothing is being served on ports 80 and 443. "}
              {degraded.some((s) => s.id === "registry") &&
                "Builds cannot push images until this is back. "}
              Toggle it off and on to have arges recreate the container.
            </AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" />
            <AlertTitle>Couldn't change the service</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {body()}
      </CardContent>
    </Card>
  );
}
