import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Loader2,
  ShieldAlert,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { LogView } from "@/components/log-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { getBuildPlan } from "@/api";
import { agentErrorMessage } from "@/lib/agent-error";
import { useBuild } from "@/hooks/use-build";
import type { BuildPlan, Deployment } from "@/types";

type Props = {
  deployment: Deployment | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
};

type PlanState =
  | { status: "loading" }
  | { status: "ready"; plan: BuildPlan }
  | { status: "error"; error: string };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className="text-muted-foreground shrink-0 text-xs">{label}</span>
      <span className="min-w-0 truncate text-right font-mono text-xs" title={value}>
        {value}
      </span>
    </div>
  );
}

function CommandRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;

  return (
    <div className="flex flex-col gap-1 py-1.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <code className="bg-muted/60 rounded px-2 py-1 font-mono text-xs break-all">{value}</code>
    </div>
  );
}

export function BuildSheet({ deployment, onOpenChange, onDone }: Props) {
  const [plan, setPlan] = useState<PlanState>({ status: "loading" });
  const [deploy, setDeploy] = useState(true);
  const { state, chunks, start, reset } = useBuild();

  useEffect(() => {
    if (!deployment) return;

    reset();
    setDeploy(true);
    setPlan({ status: "loading" });

    let cancelled = false;
    getBuildPlan(deployment.id)
      .then((plan) => {
        if (!cancelled) setPlan({ status: "ready", plan });
      })
      .catch((err: unknown) => {
        if (!cancelled) setPlan({ status: "error", error: agentErrorMessage(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [deployment, reset]);

  const running = state.status === "running";
  const missing =
    plan.status === "ready" ? plan.plan.tools.filter((tool) => !tool.found) : [];
  const hasCommands =
    plan.status === "ready" &&
    Boolean(
      plan.plan.install_command || plan.plan.build_command || plan.plan.start_command,
    );

  function body() {
    if (plan.status === "loading") {
      return (
        <div className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
          <Loader2 className="size-4 animate-spin" />
          Reading the build configuration from the server…
        </div>
      );
    }

    if (plan.status === "error") {
      return (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>Couldn't read the build configuration</AlertTitle>
          <AlertDescription>{plan.error}</AlertDescription>
        </Alert>
      );
    }

    const p = plan.plan;

    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-md border px-3 py-2">
          <div className="divide-border divide-y">
            <Row label="Repository" value={p.repository} />
            <Row label="Ref" value={p.git_ref} />
            {p.subdirectory && <Row label="Build root" value={p.subdirectory} />}
            <Row label="Builder" value={p.builder} />
            {p.dockerfile_path && <Row label="Dockerfile" value={p.dockerfile_path} />}
          </div>
        </div>

        {hasCommands && (
          <Alert>
            <ShieldAlert className="size-4" />
            <AlertTitle>These commands run on this machine</AlertTitle>
            <AlertDescription className="flex flex-col gap-0">
              <span className="mb-1">
                They come from the deployment's configuration on the server, not from
                this app. Check them before building.
              </span>
              <CommandRow label="Install" value={p.install_command} />
              <CommandRow label="Build" value={p.build_command} />
              <CommandRow label="Start" value={p.start_command} />
            </AlertDescription>
          </Alert>
        )}

        {p.build_env_names.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs">
              Build arguments ({p.build_env_names.length})
            </span>
            <div className="flex flex-wrap gap-1">
              {p.build_env_names.map((name) => (
                <Badge
                  key={name}
                  variant={p.secret_build_env_names.includes(name) ? "secondary" : "outline"}
                >
                  {name}
                </Badge>
              ))}
            </div>
            {p.secret_build_env_names.length > 0 && (
              <p className="text-muted-foreground text-xs">
                Highlighted values are decrypted from the parameter store and passed as
                build arguments. They are redacted from this log, but a Dockerfile build
                bakes build arguments into image history.
              </p>
            )}
          </div>
        )}

        <Alert>
          <CircleAlert className="size-4" />
          <AlertTitle>
            {p.zero_downtime ? "Zero-downtime rollout" : "Brief downtime on rollout"}
          </AlertTitle>
          <AlertDescription>
            {p.zero_downtime
              ? "This deployment is served through Caddy, so the new container starts and passes its health check before traffic moves."
              : "This deployment publishes a host port, so the old container must stop before the new one can bind it."}
          </AlertDescription>
        </Alert>

        {missing.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" />
            <AlertTitle>Missing build tools</AlertTitle>
            <AlertDescription className="flex flex-col gap-1">
              {missing.map((tool) => (
                <span key={tool.name}>
                  <code className="font-mono">{tool.name}</code> — {tool.hint}
                </span>
              ))}
            </AlertDescription>
          </Alert>
        )}

        {state.status !== "idle" && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm">
              {running && <Loader2 className="size-4 animate-spin" />}
              {state.status === "finished" && (
                <CheckCircle2 className="size-4 text-emerald-600" />
              )}
              {state.status === "failed" && <XCircle className="text-destructive size-4" />}
              <span>
                {running && state.step}
                {state.status === "finished" &&
                  `Registered ${state.tag}${state.deploying ? ", rolling out now" : ""}`}
                {state.status === "failed" && "Build failed"}
              </span>
            </div>
            <LogView chunks={chunks} placeholder="Waiting for output…" />
            {state.status === "failed" && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" />
                <AlertTitle>Build failed</AlertTitle>
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <Sheet
      open={deployment !== null}
      onOpenChange={(open) => {
        if (running) return;
        onOpenChange(open);
      }}
    >
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Build {deployment?.name}</SheetTitle>
          <SheetDescription>
            Vulcan clones and builds locally, pushes to the server's registry over the SSH
            tunnel, then registers the release.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{body()}</div>

        <SheetFooter>
          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={deploy}
                onCheckedChange={setDeploy}
                disabled={running || state.status === "finished"}
              />
              Deploy after building
            </label>

            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={running}
                onClick={() => {
                  if (state.status === "finished") onDone();
                  onOpenChange(false);
                }}
              >
                {state.status === "finished" ? "Done" : "Cancel"}
              </Button>
              <Button
                disabled={
                  running ||
                  plan.status !== "ready" ||
                  missing.length > 0 ||
                  state.status === "finished"
                }
                onClick={() => deployment && start(deployment.id, deploy)}
              >
                {running && <Loader2 className="size-3.5 animate-spin" />}
                {state.status === "failed" ? "Retry build" : "Build"}
              </Button>
            </div>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
