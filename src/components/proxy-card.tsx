import { useMemo, useState } from "react";
import {
  Globe,
  Pencil,
  Plus,
  Power,
  RotateCw,
  Search,
  Trash2,
  TriangleAlert,
  Unplug,
  Waypoints,
} from "lucide-react";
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
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AgentFailure } from "@/lib/agent-error";
import { agentErrorMessage } from "@/lib/agent-error";
import { formatUnixSeconds } from "@/lib/format";
import { matchesSearch, renderOrder, tlsLabel, upstreamTarget } from "@/lib/proxy";
import { cn } from "@/lib/utils";
import type { ProxyHost, ProxyKind, ProxyStatus } from "@/types";

export type ProxyState =
  | { status: "loading" }
  | { status: "ready"; hosts: ProxyHost[]; proxyStatus: ProxyStatus }
  | AgentFailure;

type Props = {
  state: ProxyState;
  description: string;
  refreshing: boolean;
  applying: boolean;
  refresh: () => void;
  onApply: () => Promise<void>;
  onToggle: (id: string, enabled: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onEdit: (host: ProxyHost) => void;
  onCreate: () => void;
};

const KIND_LABEL: Record<ProxyKind, string> = {
  proxy: "Proxy",
  redirect: "Redirect",
  static: "Static",
};

function ProxyRow({
  host,
  busy,
  onToggle,
  onDelete,
  onEdit,
}: {
  host: ProxyHost;
  busy: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const [primary, ...aliases] = host.domains;

  return (
    <div className={cn("flex items-center gap-4 py-3", !host.enabled && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-mono text-sm" title={host.domains.join(", ")}>
            {primary}
          </span>
          {aliases.length > 0 && (
            <span className="text-muted-foreground shrink-0 text-xs">+{aliases.length}</span>
          )}
          <Badge variant="outline">{KIND_LABEL[host.kind]}</Badge>
          {!host.enabled && <Badge variant="secondary">Disabled</Badge>}
        </div>

        <div className="text-muted-foreground mt-1 flex min-w-0 items-center gap-2 font-mono text-xs">
          <Waypoints className="size-3 shrink-0" />
          <span className="truncate">{upstreamTarget(host)}</span>
        </div>
      </div>

      <div className="text-muted-foreground hidden shrink-0 flex-col items-end text-xs sm:flex">
        <span>{tlsLabel(host)}</span>
        <span title={`Updated ${formatUnixSeconds(host.updated_at)}`}>
          priority {host.priority}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          className={cn("size-8", host.enabled ? "text-muted-foreground" : "text-primary")}
          onClick={onToggle}
          aria-label={`${host.enabled ? "Disable" : "Enable"} ${primary}`}
        >
          <Power className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          onClick={onEdit}
          aria-label={`Edit ${primary}`}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive size-8"
          onClick={onDelete}
          aria-label={`Delete ${primary}`}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function ProxyCard({
  state,
  description,
  refreshing,
  applying,
  refresh,
  onApply,
  onToggle,
  onDelete,
  onEdit,
  onCreate,
}: Props) {
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ProxyHost | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  const busy = refreshing || state.status === "loading";
  const hosts = state.status === "ready" ? state.hosts : [];
  const proxyStatus = state.status === "ready" ? state.proxyStatus : null;

  const visible = useMemo(
    () => renderOrder(hosts.filter((host) => matchesSearch(host, search))),
    [hosts, search],
  );

  async function toggle(host: ProxyHost) {
    setActionError(null);
    setToggling(host.id);
    try {
      await onToggle(host.id, !host.enabled);
    } catch (err: unknown) {
      setActionError(agentErrorMessage(err));
    } finally {
      setToggling(null);
    }
  }

  async function apply() {
    setActionError(null);
    try {
      await onApply();
    } catch (err: unknown) {
      setActionError(agentErrorMessage(err));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(pendingDelete.id);
      setPendingDelete(null);
    } catch (err: unknown) {
      setDeleteError(agentErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function body() {
    if (state.status === "loading") return <LoadingRows rows={4} />;

    if (state.status === "disconnected") {
      return (
        <Fallback
          icon={<Unplug className="size-6" />}
          title="Not connected"
          detail={`Vulcan needs an active SSH connection before it can read the proxy configuration (${state.error}).`}
          onRetry={refresh}
        />
      );
    }

    if (state.status === "error") {
      return (
        <Fallback
          icon={<TriangleAlert className="size-6" />}
          title="Couldn't read the proxy configuration"
          detail={state.error}
          onRetry={refresh}
        />
      );
    }

    if (state.hosts.length === 0) {
      return (
        <Fallback
          icon={<Globe className="size-6" />}
          title="No proxy hosts yet"
          detail="Point a domain at a container, another host, a redirect or a static root. Caddy reloads as soon as you save."
        />
      );
    }

    if (visible.length === 0) {
      return (
        <Fallback
          icon={<Search className="size-6" />}
          title="No matches"
          detail={`No proxy host matches "${search.trim()}".`}
        />
      );
    }

    return (
      <div className="divide-border divide-y">
        {visible.map((host) => (
          <ProxyRow
            key={host.id}
            host={host}
            busy={toggling === host.id}
            onToggle={() => toggle(host)}
            onDelete={() => {
              setDeleteError(null);
              setPendingDelete(host);
            }}
            onEdit={() => onEdit(host)}
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Proxy</CardTitle>
          <CardDescription>{description}</CardDescription>
          <CardAction>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={refresh}
                aria-label="Refresh proxy hosts"
              >
                <RotateCw className={cn("size-4", busy && "animate-spin")} />
              </Button>
              <Button size="sm" disabled={state.status !== "ready"} onClick={onCreate}>
                <Plus className="size-3.5" />
                New
              </Button>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {proxyStatus && (
            <div className="bg-muted/40 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border px-3 py-2 text-sm">
              <span className="text-muted-foreground">
                {proxyStatus.enabled_hosts} of {proxyStatus.hosts} enabled
              </span>
              <span className="text-muted-foreground font-mono text-xs">
                {proxyStatus.last_applied_hash
                  ? `applied ${proxyStatus.last_applied_hash.slice(0, 12)}`
                  : "never applied"}
              </span>
              <div className="ml-auto flex items-center gap-2">
                {proxyStatus.pending && <Badge variant="secondary">Reload pending</Badge>}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!proxyStatus.pending || applying}
                  onClick={apply}
                >
                  {applying ? (
                    <RotateCw className="size-3.5 animate-spin" />
                  ) : (
                    <Waypoints className="size-3.5" />
                  )}
                  Retry reload
                </Button>
              </div>
            </div>
          )}

          {actionError && (
            <Alert variant="destructive">
              <TriangleAlert className="size-4" />
              <AlertTitle>Couldn't update the proxy</AlertTitle>
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          {state.status === "ready" && state.hosts.length > 0 && (
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by domain or upstream"
                className="pl-8 font-mono"
                autoComplete="off"
                spellCheck={false}
                aria-label="Filter proxy hosts"
              />
            </div>
          )}

          {body()}
        </CardContent>
      </Card>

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
            <AlertDialogTitle>Delete this proxy host?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.domains.join(", ")} will stop being served as soon as Caddy
              reloads. This cannot be undone.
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
    </>
  );
}
