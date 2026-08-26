import { ScrollText } from "lucide-react";
import { LogView } from "@/components/log-view";
import { Fallback } from "@/components/sysinfo-state";
import { Card, CardContent } from "@/components/ui/card";
import type { Chunk, Deployment } from "@/types";

type Props = {
  deployment: Deployment;
};

/**
 * Container logs. The agent endpoint that serves these does not exist yet, so
 * this renders the empty state and the plumbing around it — swap `chunks` for
 * the fetched lines once the API lands.
 */
export function DeploymentLogs({ deployment }: Props) {
  const chunks: Chunk[] = [];
  const container = deployment.active_release_id
    ? `arges-${deployment.name}-…`
    : "no running container";

  if (chunks.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Fallback
            icon={<ScrollText className="size-6" />}
            title="Logs aren't wired up yet"
            detail={`Once the agent exposes a container log endpoint, output from ${container} appears here.`}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <LogView chunks={chunks} placeholder="No output yet." />
      </CardContent>
    </Card>
  );
}
