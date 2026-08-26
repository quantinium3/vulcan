import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Eye,
  History,
  Pause,
  Play,
  Search,
  Server,
  TriangleAlert,
  Unplug,
} from "lucide-react";
import { followAgentLogs, getAgentLogHistory, listSystemUnits, readJournal } from "@/api";
import { ServerOverview } from "@/components/server-overview";
import { Fallback } from "@/components/sysinfo-state";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConnection } from "@/hooks/use-connection";
import { useLogStream, type Frame } from "@/hooks/use-log-stream";
import { agentErrorMessage } from "@/lib/agent-error";
import { cn } from "@/lib/utils";
import type { AgentLine, AgentMarker, SystemUnit } from "@/types";

export const Route = createFileRoute("/logs")({
  component: Logs,
});

const TAIL = 500;
const MAX_LINES = 5000;

type Row = { line: AgentLine; gap?: string };

function levelClass(level: string): string {
  switch (level.toUpperCase()) {
    case "ERROR":
      return "text-destructive";
    case "WARN":
      return "text-amber-600 dark:text-amber-500";
    case "DEBUG":
    case "TRACE":
      return "text-muted-foreground";
    default:
      return "";
  }
}

function LineTable({ rows, empty }: { rows: Row[]; empty: string }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [rows.length]);

  if (rows.length === 0) {
    return <p className="text-muted-foreground py-8 text-center text-sm">{empty}</p>;
  }

  return (
    <div className="bg-muted/30 max-h-[32rem] min-h-64 overflow-y-auto rounded-md border p-2 font-mono text-xs">
      {rows.map((row, i) => (
        <div key={i}>
          {row.gap && (
            <div className="text-muted-foreground border-border my-1 border-t border-dashed py-1 text-center">
              {row.gap}
            </div>
          )}
          <div className="flex gap-2 py-0.5 leading-relaxed">
            <span className="text-muted-foreground shrink-0">
              {new Date(row.line.at).toLocaleTimeString()}
            </span>
            <span className={cn("w-12 shrink-0 uppercase", levelClass(row.line.level))}>
              {row.line.level}
            </span>
            <span className="text-muted-foreground max-w-56 shrink-0 truncate">
              {row.line.target}
            </span>
            <span className="break-all">{row.line.message}</span>
          </div>
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}

function Logs() {
  const { servers, loaded, selected, status } = useConnection();

  const [rows, setRows] = useState<Row[]>([]);
  const [marker, setMarker] = useState<AgentMarker | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [history, setHistory] = useState<AgentLine[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [since, setSince] = useState("");

  const [units, setUnits] = useState<SystemUnit[]>([]);
  const [unit, setUnit] = useState("__all__");
  const [journal, setJournal] = useState<AgentLine[]>([]);
  const [journalError, setJournalError] = useState<string | null>(null);
  const [journalLoading, setJournalLoading] = useState(false);
  const [journalSince, setJournalSince] = useState("1 hour ago");

  const pendingGap = useRef<string | null>(null);
  const connected = status.state === "Connected";

  const onFrame = useCallback((frame: Frame) => {
    switch (frame.event) {
      case "agent":
        setMarker(JSON.parse(frame.data) as AgentMarker);
        break;
      case "line": {
        const line = JSON.parse(frame.data) as AgentLine;
        const gap = pendingGap.current;
        pendingGap.current = null;
        setRows((current) =>
          [...current, { line, gap: gap ?? undefined }].slice(-MAX_LINES),
        );
        break;
      }
      case "lagged":
        // The agent drops rather than buffering forever; mark the hole.
        pendingGap.current = frame.data;
        break;
    }
  }, []);

  const onClosed = useCallback((reason: string | null) => {
    if (reason && reason !== "cancelled") setLiveError(reason);
  }, []);

  const { running, start, stop } = useLogStream({ onFrame, onClosed });

  const follow = useCallback(async () => {
    setLiveError(null);
    try {
      await start((streamId) => followAgentLogs(streamId, TAIL));
    } catch (err: unknown) {
      setLiveError(agentErrorMessage(err));
    }
  }, [start]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistory(await getAgentLogHistory(TAIL, since.trim() || null));
    } catch (err: unknown) {
      setHistoryError(agentErrorMessage(err));
    } finally {
      setHistoryLoading(false);
    }
  }, [since]);

  const loadJournal = useCallback(async () => {
    setJournalLoading(true);
    setJournalError(null);
    try {
      setJournal(
        await readJournal(
          unit === "__all__" ? null : unit,
          TAIL,
          journalSince.trim() || null,
        ),
      );
    } catch (err: unknown) {
      setJournalError(agentErrorMessage(err));
    } finally {
      setJournalLoading(false);
    }
  }, [unit, journalSince]);

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    listSystemUnits()
      .then((found) => {
        if (!cancelled) setUnits(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [connected]);

  useEffect(() => {
    if (!connected) return;
    setRows([]);
    follow();
    return () => {
      stop();
    };
  }, [connected, follow, stop]);

  if (!loaded) return null;

  if (servers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Logs</h1>
        <ServerOverview />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-medium">Logs</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            arges
            {marker && <Badge variant="outline">v{marker.version}</Badge>}
            {running && (
              <Badge variant="secondary">
                <Eye className="mr-1 size-3" />
                live
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            {selected
              ? `The agent and everything else journald sees on ${selected.name}.`
              : "Select a server to read its logs."}
          </CardDescription>
          <CardAction>
            {connected &&
              (running ? (
                <Button variant="outline" size="sm" onClick={stop}>
                  <Pause className="size-3.5" />
                  Pause
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={follow}>
                  <Play className="size-3.5" />
                  Follow
                </Button>
              ))}
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {!connected ? (
            <Fallback
              icon={<Unplug className="size-6" />}
              title="Not connected"
              detail="Connect to a server from the sidebar to read its agent logs."
            />
          ) : (
            <Tabs defaultValue="live">
              <TabsList>
                <TabsTrigger value="live">Live</TabsTrigger>
                <TabsTrigger value="history">
                  <History className="size-3.5" />
                  Agent history
                </TabsTrigger>
                <TabsTrigger value="journal">
                  <Server className="size-3.5" />
                  System journal
                </TabsTrigger>
              </TabsList>

              <TabsContent value="live" className="flex flex-col gap-3">
                {liveError && (
                  <Alert variant="destructive">
                    <TriangleAlert className="size-4" />
                    <AlertTitle>Log stream problem</AlertTitle>
                    <AlertDescription>{liveError}</AlertDescription>
                  </Alert>
                )}

                <p className="text-muted-foreground text-xs">
                  This is an in-memory buffer from the running process — it is wiped when the
                  agent restarts. If you are chasing a crash, use History instead; it reads
                  journald and survives restarts.
                </p>

                <LineTable rows={rows} empty="Waiting for the agent to say something…" />
              </TabsContent>

              <TabsContent value="history" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="relative min-w-56 flex-1">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
                    <Input
                      value={since}
                      onChange={(e) => setSince(e.target.value)}
                      placeholder="since — e.g. 1 hour ago, yesterday, 2026-08-26"
                      className="pl-8"
                      autoComplete="off"
                      spellCheck={false}
                      aria-label="Only show entries since"
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={historyLoading}
                    onClick={loadHistory}
                  >
                    <History className="size-3.5" />
                    {historyLoading ? "Reading…" : "Read journal"}
                  </Button>
                </div>

                {historyError && (
                  <Alert variant="destructive">
                    <TriangleAlert className="size-4" />
                    <AlertTitle>Couldn't read the journal</AlertTitle>
                    <AlertDescription>{historyError}</AlertDescription>
                  </Alert>
                )}

                <p className="text-muted-foreground text-xs">
                  Read from journald, so it survives restarts and includes systemd's own
                  messages — those are what tell you why the agent died.
                </p>

                <LineTable
                  rows={history.map((line) => ({ line }))}
                  empty="Nothing read yet. Choose a window and read the journal."
                />
              </TabsContent>

              <TabsContent value="journal" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end gap-2">
                  <Select value={unit} onValueChange={setUnit}>
                    <SelectTrigger className="w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Everything on the host</SelectItem>
                      {units.map((found) => (
                        <SelectItem key={found.name} value={found.name}>
                          {found.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="relative min-w-48 flex-1">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
                    <Input
                      value={journalSince}
                      onChange={(e) => setJournalSince(e.target.value)}
                      placeholder="since — e.g. 10 min ago, yesterday"
                      className="pl-8"
                      autoComplete="off"
                      spellCheck={false}
                      aria-label="Only show entries since"
                    />
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={journalLoading}
                    onClick={loadJournal}
                  >
                    <Server className="size-3.5" />
                    {journalLoading ? "Reading…" : "Read"}
                  </Button>
                </div>

                {journalError && (
                  <Alert variant="destructive">
                    <TriangleAlert className="size-4" />
                    <AlertTitle>Couldn't read the journal</AlertTitle>
                    <AlertDescription>{journalError}</AlertDescription>
                  </Alert>
                )}

                <p className="text-muted-foreground text-xs">
                  Read straight over SSH with journalctl, not through the agent — so it covers
                  every unit on the host, not just arges. Entries can contain anything the
                  server logs, including secrets other services print.
                </p>

                <LineTable
                  rows={journal.map((line) => ({ line }))}
                  empty="Nothing read yet. Pick a unit and a window, then read."
                />
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
