import { Loader2, RotateCw, TriangleAlert, Unplug } from "lucide-react";
import { LogView } from "@/components/log-view";
import { Fallback, LoadingRows } from "@/components/sysinfo-state";
import { StatusDot, type StatusTone } from "@/components/status-dot";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { type PackagesState, isSettling } from "@/hooks/use-packages";
import { cn } from "@/lib/utils";
import type { AgentPackage } from "@/types";

function toneFor(pkg: AgentPackage, busy: boolean): StatusTone {
  if (pkg.status === "failed") return "red";
  if (busy) return "yellow";
  return pkg.status === "installed" ? "green" : "red";
}

function labelFor(pkg: AgentPackage, busy: boolean) {
  if (busy && pkg.status !== "installing" && pkg.status !== "removing") {
    return pkg.desired_state === "installed" ? "Queued to install" : "Queued to remove";
  }

  switch (pkg.status) {
    case "installed":
      return "Installed";
    case "installing":
      return "Installing…";
    case "removing":
      return "Removing…";
    case "pending":
      return "Queued";
    case "failed":
      return pkg.desired_state === "installed" ? "Install failed" : "Remove failed";
    default:
      return "Not installed";
  }
}

function firstLine(error: string) {
  return error.split("\n").find((line) => line.trim().length > 0) ?? error;
}

function ErrorSheet({ pkg }: { pkg: AgentPackage }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button size="sm" variant="ghost" className="text-muted-foreground">
          Details
        </Button>
      </SheetTrigger>

      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{pkg.name}</SheetTitle>
          <SheetDescription>
            {labelFor(pkg, false)}. This is what the package manager reported.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-hidden p-4">
          <LogView
            chunks={pkg.last_error ? [{ stream: "err", text: pkg.last_error }] : []}
            placeholder="The agent recorded no output for this failure."
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ActionButton({
  pkg,
  busy,
  onSetInstalled,
}: {
  pkg: AgentPackage;
  busy: boolean;
  onSetInstalled: (id: string, installed: boolean) => void;
}) {
  if (busy) {
    return (
      <Button size="sm" variant="outline" disabled className="w-24">
        <Loader2 className="size-3.5 animate-spin" />
        {pkg.desired_state === "installed" ? "Installing" : "Removing"}
      </Button>
    );
  }

  if (pkg.status === "failed") {
    return (
      <Button
        size="sm"
        variant="outline"
        className="w-24"
        onClick={() => onSetInstalled(pkg.id, pkg.desired_state === "installed")}
      >
        Retry
      </Button>
    );
  }

  if (pkg.installed) {
    return (
      <Button
        size="sm"
        variant="outline"
        className="w-24"
        onClick={() => onSetInstalled(pkg.id, false)}
      >
        Remove
      </Button>
    );
  }

  return (
    <Button size="sm" className="w-24" onClick={() => onSetInstalled(pkg.id, true)}>
      Install
    </Button>
  );
}

function PackageRow({
  pkg,
  busy,
  onSetInstalled,
}: {
  pkg: AgentPackage;
  busy: boolean;
  onSetInstalled: (id: string, installed: boolean) => void;
}) {
  const failed = pkg.status === "failed";

  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-sm">{pkg.name}</span>
          <span className="text-muted-foreground truncate text-xs" title={pkg.description ?? ""}>
            {pkg.description}
          </span>
        </div>

        <div className="mt-1 flex min-w-0 items-center gap-2">
          <StatusDot tone={toneFor(pkg, busy)} />
          <span
            className={cn(
              "truncate text-xs",
              failed ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {labelFor(pkg, busy)}
            {failed && pkg.last_error ? ` · ${firstLine(pkg.last_error)}` : null}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {failed && <ErrorSheet pkg={pkg} />}
        <ActionButton pkg={pkg} busy={busy} onSetInstalled={onSetInstalled} />
      </div>
    </div>
  );
}

export function PackagesCard({
  state,
  submitting,
  actionError,
  refreshing,
  refresh,
  onSetInstalled,
  description,
}: {
  state: PackagesState;
  submitting: string[];
  actionError: string | null;
  refreshing: boolean;
  refresh: () => void;
  onSetInstalled: (id: string, installed: boolean) => void;
  description: string;
}) {
  const busy = refreshing || state.status === "loading";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Packages</CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            onClick={refresh}
            aria-label="Refresh packages"
          >
            <RotateCw className={cn("size-4", busy && "animate-spin")} />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {actionError && (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" />
            <AlertTitle>The agent rejected that request</AlertTitle>
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        <PackagesBody
          state={state}
          submitting={submitting}
          refresh={refresh}
          onSetInstalled={onSetInstalled}
        />
      </CardContent>
    </Card>
  );
}

function PackagesBody({
  state,
  submitting,
  refresh,
  onSetInstalled,
}: {
  state: PackagesState;
  submitting: string[];
  refresh: () => void;
  onSetInstalled: (id: string, installed: boolean) => void;
}) {
  if (state.status === "loading") return <LoadingRows rows={5} />;

  if (state.status === "disconnected") {
    return (
      <Fallback
        icon={<Unplug className="size-6" />}
        title="Not connected"
        detail={`Vulcan needs an active SSH connection before it can manage packages (${state.error}).`}
        onRetry={refresh}
      />
    );
  }

  if (state.status === "error") {
    return (
      <Fallback
        icon={<TriangleAlert className="size-6" />}
        title="Couldn't read packages"
        detail={state.error}
        onRetry={refresh}
      />
    );
  }

  if (state.packages.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        The agent reported no packages for this host.
      </p>
    );
  }

  return (
    <div className="divide-border divide-y">
      {state.packages.map((pkg) => (
        <PackageRow
          key={pkg.id}
          pkg={pkg}
          busy={submitting.includes(pkg.id) || isSettling(pkg)}
          onSetInstalled={onSetInstalled}
        />
      ))}
    </div>
  );
}
