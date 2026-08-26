import { useState } from "react";
import { HardDrive, Loader2, TriangleAlert } from "lucide-react";
import { runRetention } from "@/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SysInfoState } from "@/hooks/use-sysinfo";
import { agentErrorMessage } from "@/lib/agent-error";
import { realDisks } from "@/lib/disks";
import { formatBytes } from "@/lib/format";

type Props = {
  state: SysInfoState;
  onPruned: () => void;
};

const WARN_AT = 0.85;

/**
 * Disk is the failure mode that actually bites these hosts: the registry keeps
 * an image per release and every container keeps 10MB x 3 log files. Saying so
 * before a push fails is worth more than the error afterwards.
 */
export function DiskPressure({ state, onPruned }: Props) {
  const [pruning, setPruning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pruned, setPruned] = useState<string | null>(null);

  if (state.status !== "ready") return null;

  const tight = realDisks(state.sysinfo.disks)
    .map((disk) => ({
      disk,
      fraction:
        disk.total_space > 0
          ? (disk.total_space - disk.available_space) / disk.total_space
          : 0,
    }))
    .filter((entry) => entry.fraction >= WARN_AT)
    .sort((a, b) => b.fraction - a.fraction);

  if (tight.length === 0) return null;

  const worst = tight[0];

  async function prune() {
    setPruning(true);
    setError(null);
    try {
      const result = await runRetention();
      setPruned(
        result.pruned_releases === 0
          ? "Nothing to prune — every release is still within its retention count."
          : `Pruned ${result.pruned_releases} release${
              result.pruned_releases === 1 ? "" : "s"
            }${result.garbage_collected ? " and ran a registry garbage collection." : "."}`,
      );
      onPruned();
    } catch (err: unknown) {
      setError(agentErrorMessage(err));
    } finally {
      setPruning(false);
    }
  }

  return (
    <Alert variant="destructive">
      <TriangleAlert className="size-4" />
      <AlertTitle>
        {worst.disk.mount_point} is {Math.round(worst.fraction * 100)}% full
      </AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <span>
          {formatBytes(worst.disk.available_space)} free. The registry keeps an image for
          every release and each container keeps up to 30MB of logs, so builds and pushes
          are usually what fill a host. Pruning drops images past each deployment's retained
          release count.
          {error && ` Pruning failed: ${error}`}
          {pruned && !error && ` ${pruned}`}
        </span>

        <Button variant="outline" size="sm" disabled={pruning} onClick={prune}>
          {pruning ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <HardDrive className="size-3.5" />
          )}
          Prune old releases
        </Button>
      </AlertDescription>
    </Alert>
  );
}
