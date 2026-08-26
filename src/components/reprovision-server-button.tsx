import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { provisionServer } from "@/api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { provisionRunId, resetRun, useProvisioning } from "@/hooks/use-provisioning";
import { cn } from "@/lib/utils";
import type { Server } from "@/types";

type Props = {
  server: Server;
};

export function ReprovisionServerButton({ server }: Props) {
  const run = useProvisioning(provisionRunId(server.id));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const running = busy || run?.status === "running";

  async function confirmReprovision() {
    setBusy(true);
    setError(null);
    try {
      resetRun(provisionRunId(server.id));
      await provisionServer(server.id);
      setOpen(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={running}
          className="text-muted-foreground hover:text-foreground"
          aria-label={`Reprovision ${server.name}`}
        >
          <RefreshCw className={cn("size-4", running && "animate-spin")} />
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reprovision {server.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This re-runs the setup script over SSH to upgrade the arges agent to the version Vulcan
            ships, then restarts the service. Docker is left as it is, and the agent brings its own
            proxy and registry containers back up. The agent is briefly unavailable while it
            restarts. Follow the output in the provisioning logs.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(e) => {
              e.preventDefault();
              confirmReprovision();
            }}
          >
            {busy ? "Starting…" : "Reprovision"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
