import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Pause, Play, ShieldAlert, TriangleAlert } from "lucide-react";
import { followDeploymentLogs } from "@/api";
import { LogTerminal, type LogTerminalHandle } from "@/components/log-terminal";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLogStream, type Frame } from "@/hooks/use-log-stream";
import { agentErrorMessage } from "@/lib/agent-error";
import type { ContainerMarker, Deployment, StreamEnd } from "@/types";

type Props = {
  deployment: Deployment;
};

const TAIL = 500;

export function DeploymentLogs({ deployment }: Props) {
  const term = useRef<LogTerminalHandle>(null);
  const [container, setContainer] = useState<ContainerMarker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<string | null>(null);

  const onFrame = useCallback((frame: Frame) => {
    switch (frame.event) {
      case "container": {
        const marker = JSON.parse(frame.data) as ContainerMarker;
        setContainer((previous) => {
          // A deployment's container is renamed on every release, so a new
          // marker mid-session means the app was redeployed underneath us.
          // Saying so is more useful than silently swapping the output.
          if (previous && previous.container !== marker.container) {
            term.current?.notice(
              `redeployed: now following ${marker.container}${
                marker.release ? ` (${marker.release})` : ""
              }`,
            );
          }
          return marker;
        });
        setEnded(null);
        break;
      }
      case "line":
        term.current?.writeLine(frame.data);
        break;
      case "error":
        setError(frame.data);
        break;
      case "end": {
        const end = JSON.parse(frame.data) as StreamEnd;
        setEnded(end.reason);
        term.current?.notice(end.reason);
        break;
      }
    }
  }, []);

  const onClosed = useCallback((reason: string | null) => {
    if (reason && reason !== "cancelled") setError(reason);
  }, []);

  const { running, start, stop } = useLogStream({ onFrame, onClosed });

  const follow = useCallback(async () => {
    setError(null);
    setEnded(null);
    try {
      await start((streamId) => followDeploymentLogs(streamId, deployment.id, TAIL));
    } catch (err: unknown) {
      setError(agentErrorMessage(err));
    }
  }, [start, deployment.id]);

  useEffect(() => {
    follow();
    return () => {
      stop();
    };
  }, [follow, stop]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Alert>
        <ShieldAlert className="size-4" />
        <AlertTitle>Logs can contain secrets</AlertTitle>
        <AlertDescription>
          Plenty of apps print their configuration on startup, and those values are the
          decrypted contents of your parameter store. Treat this pane like the secrets
          themselves. Output is capped on the server at 10MB × 3 files per container, so
          older lines are gone rather than truncated silently.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>Log stream problem</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card className="flex min-h-0 flex-1 flex-col">
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            {container ? (
              <>
                <span className="font-mono text-xs">{container.container}</span>
                {container.release && (
                  <Badge variant="outline">{container.release}</Badge>
                )}
              </>
            ) : (
              <span className="text-muted-foreground text-xs">
                {running ? "connecting…" : "not following"}
              </span>
            )}

            {running ? (
              <Badge variant="secondary">
                <Eye className="mr-1 size-3" />
                live
              </Badge>
            ) : (
              ended && <Badge variant="outline">stopped</Badge>
            )}

            <div className="ml-auto flex items-center gap-2">
              {running ? (
                <Button variant="outline" size="sm" onClick={stop}>
                  <Pause className="size-3.5" />
                  Pause
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={follow}>
                  <Play className="size-3.5" />
                  Follow
                </Button>
              )}
            </div>
          </div>

          <div className="bg-background min-h-64 flex-1 overflow-hidden rounded-md border p-2">
            <LogTerminal ref={term} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
