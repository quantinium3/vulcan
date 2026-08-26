import { useCallback, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RotateCw, TerminalSquare, TriangleAlert, Unplug } from "lucide-react";
import { ServerOverview } from "@/components/server-overview";
import { TerminalView, type SessionState } from "@/components/terminal-view";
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
import { useConnection } from "@/hooks/use-connection";

export const Route = createFileRoute("/command-center")({
  component: CommandCenter,
});

function CommandCenter() {
  const { servers, loaded, selected, status } = useConnection();
  const [state, setState] = useState<SessionState>({ status: "opening" });
  const [nonce, setNonce] = useState(0);

  const connected = status.state === "Connected";

  // A new id per server and per reconnect, so switching servers tears the old
  // shell down instead of writing into it.
  const sessionId = useMemo(
    () => `${selected?.id ?? "none"}-${nonce}`,
    [selected?.id, nonce],
  );

  const reopen = useCallback(() => setNonce((n) => n + 1), []);

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Command center</h1>
        <ServerOverview />
      </div>
    );
  }

  function badge() {
    switch (state.status) {
      case "open":
        return <Badge>connected</Badge>;
      case "opening":
        return <Badge variant="secondary">opening</Badge>;
      case "closed":
        return (
          <Badge variant="outline">
            closed{state.exitCode !== null ? ` (${state.exitCode})` : ""}
          </Badge>
        );
      case "error":
        return <Badge variant="outline">failed</Badge>;
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h1 className="text-lg font-medium">Command center</h1>

      <Card className="flex min-h-0 flex-1 flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Shell
            {connected && badge()}
          </CardTitle>
          <CardDescription>
            {selected
              ? `A login shell on ${selected.name}, over the same SSH connection Vulcan already holds.`
              : "Select a server to open a shell."}
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={!connected}
              onClick={reopen}
              aria-label="Restart the shell session"
            >
              <RotateCw className="size-3.5" />
              New session
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
          {!connected ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <Unplug className="text-muted-foreground size-6" />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium">Not connected</p>
                <p className="text-muted-foreground mx-auto max-w-md text-sm">
                  Connect to a server from the sidebar and the shell opens here.
                </p>
              </div>
            </div>
          ) : (
            <>
              {state.status === "error" && (
                <Alert variant="destructive">
                  <TriangleAlert className="size-4" />
                  <AlertTitle>Couldn't open a shell</AlertTitle>
                  <AlertDescription>{state.error}</AlertDescription>
                </Alert>
              )}

              {state.status === "closed" && (
                <Alert>
                  <TerminalSquare className="size-4" />
                  <AlertTitle>Session ended</AlertTitle>
                  <AlertDescription>
                    The shell exited. Start a new session to run more commands.
                  </AlertDescription>
                </Alert>
              )}

              <div className="bg-background min-h-0 flex-1 overflow-hidden rounded-md border p-2">
                <TerminalView
                  sessionId={sessionId}
                  onStateChange={setState}
                  reopenNonce={nonce}
                />
              </div>

              <p className="text-muted-foreground text-xs">
                This is a real login shell as the SSH user — everything you type runs on the
                server with that user's privileges.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
