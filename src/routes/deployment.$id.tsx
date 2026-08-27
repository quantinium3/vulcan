import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Hammer,
  History,
  Activity,
  Play,
  RotateCw,
  ScrollText,
  Square,
  Trash2,
  TriangleAlert,
  Unplug,
} from "lucide-react";
import { BuildSheet } from "@/components/build-sheet";
import { DeploymentForm } from "@/components/deployment-form";
import { DeploymentLogs } from "@/components/deployment-logs";
import { DeploymentMetrics } from "@/components/deployment-metrics";
import { ReleasesSheet } from "@/components/releases-sheet";
import { Fallback, LoadingRows } from "@/components/sysinfo-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDeployment } from "@/hooks/use-deployment";
import { useDeployments } from "@/hooks/use-deployments";
import { agentErrorMessage } from "@/lib/agent-error";
import { cn } from "@/lib/utils";
import type { Deployment, DeploymentStatus } from "@/types";

export const Route = createFileRoute("/deployment/$id")({
  component: DeploymentDetail,
});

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
  if (deployment.proxy_host_id) return "served through the proxy";
  return "internal only";
}

function DeploymentDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { state, refreshing, refresh, reload } = useDeployment(id);
  const { setRunning, rollback, save, remove } = useDeployments();

  const [building, setBuilding] = useState<Deployment | null>(null);
  const [history, setHistory] = useState<Deployment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const deployment = state.status === "ready" ? state.deployment : null;

  async function toggle() {
    if (!deployment) return;
    setActionError(null);
    setBusy(true);
    try {
      await setRunning(deployment.id, deployment.desired_state !== "running");
      await reload();
    } catch (err: unknown) {
      setActionError(agentErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    if (!deployment) return;
    setDeleting(true);
    setActionError(null);
    try {
      await remove(deployment.id);
      navigate({ to: "/deployment" });
    } catch (err: unknown) {
      setActionError(agentErrorMessage(err));
      setDeleting(false);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <Card>
          <CardContent className="pt-6">
            <LoadingRows rows={5} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <div className="flex flex-col gap-4">
        <Link to="/deployment" className="text-muted-foreground w-fit text-sm hover:underline">
          <ArrowLeft className="mr-1 inline size-3.5" />
          All deployments
        </Link>
        <Card>
          <CardContent className="pt-6">
            <Fallback
              icon={
                state.status === "disconnected" ? (
                  <Unplug className="size-6" />
                ) : (
                  <TriangleAlert className="size-6" />
                )
              }
              title={
                state.status === "disconnected"
                  ? "Not connected"
                  : "Couldn't read this deployment"
              }
              detail={state.error}
              onRetry={refresh}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const running = state.deployment.desired_state === "running";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Link to="/deployment" className="text-muted-foreground w-fit text-sm hover:underline">
        <ArrowLeft className="mr-1 inline size-3.5" />
        All deployments
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-lg font-medium">{state.deployment.name}</h1>
        <Badge variant={STATUS_VARIANT[state.deployment.status]}>
          {SETTLING.has(state.deployment.status) && (
            <RotateCw className="mr-1 size-3 animate-spin" />
          )}
          {state.deployment.status}
        </Badge>
        {state.deployment.ports.length === 0 && state.deployment.proxy_host_id && (
          <Badge variant="outline">zero-downtime</Badge>
        )}
        <span className="text-muted-foreground text-sm">{exposure(state.deployment)}</span>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            disabled={refreshing}
            onClick={refresh}
            aria-label="Refresh"
          >
            <RotateCw className={cn("size-4", refreshing && "animate-spin")} />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setHistory(state.deployment)}>
            <History className="size-3.5" />
            Releases
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={toggle}>
            {running ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
            {running ? "Stop" : "Start"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete deployment"
          >
            <Trash2 className="size-3.5" />
          </Button>
          <Button
            size="sm"
            disabled={!state.deployment.source}
            onClick={() => setBuilding(state.deployment)}
            title={
              state.deployment.source ? undefined : "This deployment has no source configured"
            }
          >
            <Hammer className="size-3.5" />
            Build
          </Button>
        </div>
      </div>

      {state.deployment.last_error && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>Last rollout failed</AlertTitle>
          <AlertDescription>{state.deployment.last_error}</AlertDescription>
        </Alert>
      )}

      {actionError && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>Couldn't update the deployment</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="settings" className="flex min-h-0 flex-1 flex-col">
        <TabsList>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="metrics">
            <Activity className="size-3.5" />
            Metrics
          </TabsTrigger>
          <TabsTrigger value="logs">
            <ScrollText className="size-3.5" />
            Logs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="min-h-0 flex-1">
          <Card>
            <CardContent className="pt-6">
              <DeploymentForm
                deployment={state.deployment}
                onSave={save}
                onDone={reload}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics" className="min-h-0 flex-1">
          <DeploymentMetrics deployment={state.deployment} />
        </TabsContent>

        <TabsContent value="logs" className="min-h-0 flex-1">
          <DeploymentLogs deployment={state.deployment} />
        </TabsContent>
      </Tabs>

      <ReleasesSheet
        deployment={history}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
        onRollback={async (deploymentId, releaseId) => {
          await rollback(deploymentId, releaseId);
          await reload();
        }}
      />

      <BuildSheet
        deployment={building}
        onOpenChange={(open) => {
          if (!open) setBuilding(null);
        }}
        onDone={reload}
      />

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(next) => {
          if (deleting) return;
          if (!next) setConfirmDelete(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {state.deployment.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its container is removed and every release is deleted along with the images in
              the registry. Volumes are kept. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                doDelete();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
