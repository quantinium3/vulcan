import { CheckCircle2, Loader2, ScrollText, XCircle } from "lucide-react";
import { LogView } from "@/components/log-view";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  provisionRunId,
  useProvisioning,
  useStoredProvisionRun,
} from "@/hooks/use-provisioning";
import { formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ProvisioningSheet({ serverId }: { serverId: number }) {
  const live = useProvisioning(provisionRunId(serverId));
  const stored = useStoredProvisionRun(serverId, live);
  const run = live ?? stored;

  const running = run?.status === "running";
  const failed = run?.status === "failed" || (run?.status === "finished" && run.exitCode !== 0);
  const succeeded = run?.status === "finished" && run.exitCode === 0;

  const outcome = !run
    ? "This server has never been provisioned."
    : running
      ? "Installing Docker, Caddy and the arges agent…"
      : succeeded
        ? "Setup completed successfully."
        : run.status === "cancelled"
          ? "Setup was cancelled."
          : run.status === "failed"
            ? (run.error ?? "Setup failed.")
            : `Setup exited with code ${run.exitCode ?? "unknown"}.`;

  const description =
    run?.finishedAt && !running
      ? `${outcome} Last run ${formatTimestamp(run.finishedAt)}.`
      : outcome;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={!run}
          className={cn("text-muted-foreground", failed && "text-destructive")}
          aria-label="Provisioning logs"
        >
          {running ? (
            <Loader2 className="size-4 animate-spin" />
          ) : failed ? (
            <XCircle className="size-4" />
          ) : succeeded ? (
            <CheckCircle2 className="size-4 text-green-500" />
          ) : (
            <ScrollText className="size-4" />
          )}
        </Button>
      </SheetTrigger>

      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Provisioning</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-hidden p-4">
          <LogView
            chunks={run?.chunks ?? []}
            placeholder={
              running ? "Waiting for output…" : "No provisioning logs stored for this server."
            }
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
