import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import { listReleases } from "@/api";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { agentErrorMessage } from "@/lib/agent-error";
import { formatUnixSeconds } from "@/lib/format";
import type { Deployment, DeploymentRelease } from "@/types";

type Props = {
  deployment: Deployment | null;
  onOpenChange: (open: boolean) => void;
  onRollback: (id: string, releaseId: string) => Promise<void>;
};

type State =
  | { status: "loading" }
  | { status: "ready"; releases: DeploymentRelease[] }
  | { status: "error"; error: string };

function ReleaseRow({
  release,
  active,
  desired,
  busy,
  onRollback,
}: {
  release: DeploymentRelease;
  active: boolean;
  desired: boolean;
  busy: boolean;
  onRollback: () => void;
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-mono text-sm" title={release.tag}>
            {release.tag}
          </span>
          {active && <Badge>live</Badge>}
          {desired && !active && <Badge variant="secondary">rolling out</Badge>}
        </div>

        <div className="text-muted-foreground mt-1 flex min-w-0 items-center gap-2 font-mono text-xs">
          {release.commit_sha && <span className="shrink-0">{release.commit_sha.slice(0, 7)}</span>}
          {release.source_ref && <span className="truncate">@{release.source_ref}</span>}
          {release.digest && (
            <span className="truncate" title={release.digest}>
              {release.digest.replace("sha256:", "").slice(0, 12)}
            </span>
          )}
        </div>
      </div>

      <div className="text-muted-foreground hidden shrink-0 text-xs sm:block">
        {formatUnixSeconds(release.created_at)}
      </div>

      <Button
        variant="outline"
        size="sm"
        disabled={desired || busy}
        onClick={onRollback}
        title={desired ? "Already the release arges is converging on" : undefined}
      >
        {busy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <RotateCcw className="size-3.5" />
        )}
        Roll back
      </Button>
    </div>
  );
}

export function ReleasesSheet({ deployment, onOpenChange, onRollback }: Props) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [pending, setPending] = useState<DeploymentRelease | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const id = deployment?.id ?? null;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const releases = await listReleases(id);
      setState({ status: "ready", releases });
    } catch (err: unknown) {
      setState({ status: "error", error: agentErrorMessage(err) });
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setState({ status: "loading" });
    setError(null);
    load();
  }, [id, load]);

  async function confirm() {
    if (!pending || !deployment) return;
    setBusy(true);
    setError(null);
    try {
      await onRollback(deployment.id, pending.id);
      setPending(null);
      await load();
    } catch (err: unknown) {
      setError(agentErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function body() {
    if (state.status === "loading") return <LoadingRows rows={4} />;

    if (state.status === "error") {
      return (
        <Fallback
          icon={<TriangleAlert className="size-6" />}
          title="Couldn't read the release history"
          detail={state.error}
          onRetry={load}
        />
      );
    }

    if (state.releases.length === 0) {
      return (
        <Fallback
          icon={<History className="size-6" />}
          title="No releases yet"
          detail="Build this deployment to push an image and register the first release."
        />
      );
    }

    return (
      <div className="divide-border divide-y">
        {state.releases.map((release) => (
          <ReleaseRow
            key={release.id}
            release={release}
            active={deployment?.active_release_id === release.id}
            desired={deployment?.desired_release_id === release.id}
            busy={busy && pending?.id === release.id}
            onRollback={() => {
              setError(null);
              setPending(release);
            }}
          />
        ))}
      </div>
    );
  }

  const zeroDowntime =
    deployment !== null && deployment.ports.length === 0 && deployment.proxy_host_id !== null;

  return (
    <>
      <Sheet
        open={deployment !== null}
        onOpenChange={(open) => {
          if (busy) return;
          onOpenChange(open);
        }}
      >
        <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{deployment?.name} releases</SheetTitle>
            <SheetDescription>
              Newest first. Rolling back re-points arges at an older image that is already in
              the registry — nothing is rebuilt.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {error && (
              <Alert variant="destructive" className="mb-4">
                <TriangleAlert className="size-4" />
                <AlertTitle>Couldn't roll back</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {body()}
          </div>

          <SheetFooter>
            <div className="flex justify-end">
              <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (busy) return;
          if (!next) {
            setPending(null);
            setError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Roll back to {pending?.tag}?</AlertDialogTitle>
            <AlertDialogDescription>
              {zeroDowntime
                ? "The old image starts alongside the current one and traffic moves only once it is healthy."
                : "This deployment publishes a host port, so the running container stops before the older one starts. Expect brief downtime."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              Roll back
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
