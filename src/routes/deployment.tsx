import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { BuildSheet } from "@/components/build-sheet";
import { DeploymentSheet, type DeploymentSheetTarget } from "@/components/deployment-sheet";
import { DeploymentsCard } from "@/components/deployments-card";
import { ReleasesSheet } from "@/components/releases-sheet";
import { ServerOverview } from "@/components/server-overview";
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
import { useConnection } from "@/hooks/use-connection";
import { useDeployments } from "@/hooks/use-deployments";
import { agentErrorMessage } from "@/lib/agent-error";
import type { Deployment } from "@/types";

export const Route = createFileRoute("/deployment")({
  component: Deployments,
});

function Deployments() {
  const { servers, loaded, selected } = useConnection();
  const { state, refreshing, refresh, setRunning, save, remove, rollback } = useDeployments();

  const [building, setBuilding] = useState<Deployment | null>(null);
  const [history, setHistory] = useState<Deployment | null>(null);
  const [target, setTarget] = useState<DeploymentSheetTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Deployment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Deployments</h1>
        <ServerOverview />
      </div>
    );
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await remove(pendingDelete.id);
      setPendingDelete(null);
    } catch (err: unknown) {
      setDeleteError(agentErrorMessage(err));
    } finally {
      setDeleting(false);
    }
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
        onCreate={() => setTarget({ mode: "create" })}
        onEdit={(deployment) => setTarget({ mode: "edit", deployment })}
        onDelete={(deployment) => {
          setDeleteError(null);
          setPendingDelete(deployment);
        }}
        onHistory={setHistory}
      />

      <ReleasesSheet
        deployment={history}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
        onRollback={rollback}
      />

      <DeploymentSheet
        target={target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        onSave={save}
      />

      <BuildSheet
        deployment={building}
        onOpenChange={(open) => {
          if (!open) setBuilding(null);
        }}
        onDone={refresh}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (deleting) return;
          if (!next) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its container is removed and every release is deleted along with the images in
              the registry. Volumes are kept. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError && (
            <Alert variant="destructive">
              <TriangleAlert className="size-4" />
              <AlertTitle>Couldn't delete</AlertTitle>
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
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
