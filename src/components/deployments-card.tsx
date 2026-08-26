import { useState } from "react";
import {
  Hammer,
  History,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Rocket,
  Square,
  Trash2,
  TriangleAlert,
  Unplug,
} from "lucide-react";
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
import type { DeploymentsState } from "@/hooks/use-deployments";
import { agentErrorMessage } from "@/lib/agent-error";
import { formatUnixSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Deployment, DeploymentStatus } from "@/types";

type Props = {
  state: DeploymentsState;
  description: string;
  refreshing: boolean;
  refresh: () => void;
  onBuild: (deployment: Deployment) => void;
  onSetRunning: (id: string, running: boolean) => Promise<void>;
  onCreate: () => void;
  onEdit: (deployment: Deployment) => void;
  onDelete: (deployment: Deployment) => void;
  onHistory: (deployment: Deployment) => void;
};

const STATUS_VARIANT: Record<DeploymentStatus, "default" | "secondary" | "outline"> = {
  running: "default",
  deploying: "secondary",
  pending: "outline",
  stopping: "secondary",
  stopped: "outline",
  failed: "outline",
};

const SETTLING = new Set<DeploymentStatus>(["pending", "deploying", "stopping"]);

function exposure(deployment: Deployment): string {
  if (deployment.ports.length > 0) {
    return deployment.ports.map((port) => `:${port.host_port}`).join(", ");
  }
  if (deployment.proxy_host_id) return "via proxy";
  return "internal";
}

function DeploymentRow({
  deployment,
  busy,
  onBuild,
  onToggle,
  onEdit,
  onDelete,
  onHistory,
}: {
  deployment: Deployment;
  busy: boolean;
  onBuild: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
}) {
  const settled =
    deployment.active_release_id !== null &&
    deployment.active_release_id === deployment.desired_release_id;
  const running = deployment.desired_state === "running";

  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-mono text-sm">{deployment.name}</span>
          <Badge variant={STATUS_VARIANT[deployment.status]}>
            {SETTLING.has(deployment.status) && (
              <RotateCw className="mr-1 size-3 animate-spin" />
            )}
            {deployment.status}
          </Badge>
          {deployment.ports.length === 0 && deployment.proxy_host_id && (
            <Badge variant="outline">zero-downtime</Badge>
          )}
        </div>

        <div className="text-muted-foreground mt-1 flex min-w-0 items-center gap-2 font-mono text-xs">
          <span className="truncate">{deployment.source?.repository ?? "no source"}</span>
          {deployment.source && <span className="shrink-0">@{deployment.source.git_ref}</span>}
        </div>

        {deployment.last_error && (
          <p className="text-destructive mt-1 truncate text-xs" title={deployment.last_error}>
            {deployment.last_error}
          </p>
        )}
      </div>

      <div className="text-muted-foreground hidden shrink-0 flex-col items-end text-xs sm:flex">
        <span>{exposure(deployment)}</span>
        <span title={`Updated ${formatUnixSeconds(deployment.updated_at)}`}>
          {settled ? "in sync" : "rollout pending"}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          className={cn("size-8", running ? "text-muted-foreground" : "text-primary")}
          onClick={onToggle}
          aria-label={`${running ? "Stop" : "Start"} ${deployment.name}`}
        >
          {running ? <Square className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          onClick={onHistory}
          aria-label={`Release history for ${deployment.name}`}
        >
          <History className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          onClick={onEdit}
          aria-label={`Edit ${deployment.name}`}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive size-8"
          onClick={onDelete}
          aria-label={`Delete ${deployment.name}`}
        >
          <Trash2 className="size-4" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!deployment.source}
          onClick={onBuild}
          title={deployment.source ? undefined : "This deployment has no source configured"}
        >
          <Hammer className="size-3.5" />
          Build
        </Button>
      </div>
    </div>
  );
}

export function DeploymentsCard({
  state,
  description,
  refreshing,
  refresh,
  onBuild,
  onSetRunning,
  onCreate,
  onEdit,
  onDelete,
  onHistory,
}: Props) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loading = refreshing || state.status === "loading";

  async function toggle(deployment: Deployment) {
    setActionError(null);
    setBusy(deployment.id);
    try {
      await onSetRunning(deployment.id, deployment.desired_state !== "running");
    } catch (err: unknown) {
      setActionError(agentErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function body() {
    if (state.status === "loading") return <LoadingRows rows={4} />;

    if (state.status === "disconnected") {
      return (
        <Fallback
          icon={<Unplug className="size-6" />}
          title="Not connected"
          detail={`Vulcan needs an active SSH connection before it can read deployments (${state.error}).`}
          onRetry={refresh}
        />
      );
    }

    if (state.status === "error") {
      return (
        <Fallback
          icon={<TriangleAlert className="size-6" />}
          title="Couldn't read deployments"
          detail={state.error}
          onRetry={refresh}
        />
      );
    }

    if (state.deployments.length === 0) {
      return (
        <Fallback
          icon={<Rocket className="size-6" />}
          title="No deployments yet"
          detail="A deployment pairs a git repository with a builder. Vulcan builds it here and pushes the image to the server's registry."
        />
      );
    }

    return (
      <div className="divide-border divide-y">
        {state.deployments.map((deployment) => (
          <DeploymentRow
            key={deployment.id}
            deployment={deployment}
            busy={busy === deployment.id}
            onBuild={() => onBuild(deployment)}
            onToggle={() => toggle(deployment)}
            onEdit={() => onEdit(deployment)}
            onDelete={() => onDelete(deployment)}
            onHistory={() => onHistory(deployment)}
          />
        ))}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deployments</CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              disabled={loading}
              onClick={refresh}
              aria-label="Refresh deployments"
            >
              <RotateCw className={cn("size-4", loading && "animate-spin")} />
            </Button>
            <Button size="sm" disabled={state.status !== "ready"} onClick={onCreate}>
              <Plus className="size-3.5" />
              New
            </Button>
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {actionError && (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" />
            <AlertTitle>Couldn't update the deployment</AlertTitle>
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {body()}
      </CardContent>
    </Card>
  );
}
