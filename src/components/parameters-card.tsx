import { useMemo, useState } from "react";
import {
  KeyRound,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
  TriangleAlert,
  Unplug,
} from "lucide-react";
import { ParameterSheet, type SaveInput, type SheetTarget } from "@/components/parameter-sheet";
import { ParameterValue } from "@/components/parameter-value";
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
import { formatUnixSeconds } from "@/lib/format";
import { groupByPrefix, leafOf, matchesSearch } from "@/lib/parameters";
import { cn } from "@/lib/utils";
import type { ParameterSummary } from "@/types";

export type ParametersState =
  | { status: "loading" }
  | { status: "ready"; parameters: ParameterSummary[] }
  | AgentFailure;

type Props = {
  state: ParametersState;
  description: string;
  refreshing: boolean;
  refresh: () => void;
  onSave: (input: SaveInput) => Promise<void>;
  onDelete: (key: string) => Promise<void>;
  onRead: (key: string, decrypt: boolean) => Promise<string | null>;
};

function ParameterRow({
  parameter,
  onRead,
  onEdit,
  onDelete,
}: {
  parameter: ParameterSummary;
  onRead: (key: string, decrypt: boolean) => Promise<string | null>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const secret = parameter.type === "secure_string";

  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-mono text-sm" title={parameter.key}>
            {leafOf(parameter.key)}
          </span>
          <Badge variant={secret ? "secondary" : "outline"}>
            {secret ? "Encrypted" : "Plain"}
          </Badge>
        </div>

        <div className="mt-1 flex min-w-0 items-center gap-2">
          <ParameterValue
            parameterKey={parameter.key}
            type={parameter.type}
            onRead={onRead}
            className="min-w-0 flex-1"
          />
        </div>
      </div>

      <div className="text-muted-foreground hidden shrink-0 flex-col items-end text-xs sm:flex">
        <span>v{parameter.version}</span>
        <span title={`Created ${formatUnixSeconds(parameter.created_at)}`}>
          {formatUnixSeconds(parameter.updated_at)}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          onClick={onEdit}
          aria-label={`Edit ${parameter.key}`}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive size-8"
          onClick={onDelete}
          aria-label={`Delete ${parameter.key}`}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function ParametersCard({
  state,
  description,
  refreshing,
  refresh,
  onSave,
  onDelete,
  onRead,
}: Props) {
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<SheetTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ParameterSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const busy = refreshing || state.status === "loading";
  const parameters = state.status === "ready" ? state.parameters : [];

  const groups = useMemo(
    () => groupByPrefix(parameters.filter((parameter) => matchesSearch(parameter, search))),
    [parameters, search],
  );

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(pendingDelete.key);
      setPendingDelete(null);
    } catch (err: unknown) {
      setDeleteError(String(err));
    } finally {
      setDeleting(false);
    }
  }

  function body() {
    if (state.status === "loading") return <LoadingRows rows={5} />;

    if (state.status === "disconnected") {
      return (
        <Fallback
          icon={<Unplug className="size-6" />}
          title="Not connected"
          detail={`Vulcan needs an active SSH connection before it can read parameters (${state.error}).`}
          onRetry={refresh}
        />
      );
    }

    if (state.status === "error") {
      return (
        <Fallback
          icon={<TriangleAlert className="size-6" />}
          title="Couldn't read parameters"
          detail={state.error}
          onRetry={refresh}
        />
      );
    }

    if (state.parameters.length === 0) {
      return (
        <Fallback
          icon={<KeyRound className="size-6" />}
          title="No parameters yet"
          detail="Store configuration values and secrets here, then read them back by key."
        />
      );
    }

    if (groups.length === 0) {
      return (
        <Fallback
          icon={<Search className="size-6" />}
          title="No matches"
          detail={`Nothing stored under a key matching "${search.trim()}".`}
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.prefix} className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground font-mono text-xs">{group.prefix}</span>
              <span className="bg-border h-px flex-1" />
            </div>

            <div className="divide-border divide-y">
              {group.parameters.map((parameter) => (
                <ParameterRow
                  key={parameter.key}
                  parameter={parameter}
                  onRead={onRead}
                  onEdit={() => setTarget({ mode: "edit", parameter })}
                  onDelete={() => {
                    setDeleteError(null);
                    setPendingDelete(parameter);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Parameters</CardTitle>
          <CardDescription>{description}</CardDescription>
          <CardAction>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={refresh}
                aria-label="Refresh parameters"
              >
                <RotateCw className={cn("size-4", busy && "animate-spin")} />
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setTarget({
                    mode: "create",
                    prefix: groups.length === 1 ? groups[0].prefix : "/",
                  })
                }
              >
                <Plus className="size-3.5" />
                New
              </Button>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {state.status === "ready" && state.parameters.length > 0 && (
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by key"
                className="pl-8 font-mono"
                autoComplete="off"
                spellCheck={false}
                aria-label="Filter parameters by key"
              />
            </div>
          )}

          {body()}
        </CardContent>
      </Card>

      <ParameterSheet
        target={target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        onSave={onSave}
        onRead={onRead}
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
            <AlertDialogTitle>Delete this parameter?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{pendingDelete?.key}</span> is removed from the host.
              {pendingDelete?.type === "secure_string" &&
                " The encrypted value is destroyed and cannot be recovered."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError && <p className="text-destructive text-sm">{deleteError}</p>}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
