import { useEffect, useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Globe, Loader2, Network, Plus, Server, Trash2, TriangleAlert } from "lucide-react";
import { listProxyHosts } from "@/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { agentErrorMessage } from "@/lib/agent-error";
import {
  type DeploymentInput,
  defaultDeploymentValues,
  deploymentSchema,
  toFormValues,
  toInput,
} from "@/lib/deployment-schema";
import type { Deployment, ProxyHost } from "@/types";

export type DeploymentSheetTarget =
  | { mode: "create" }
  | { mode: "edit"; deployment: Deployment };

type Props = {
  target: DeploymentSheetTarget | null;
  onOpenChange: (open: boolean) => void;
  onSave: (input: DeploymentInput, id: string | null) => Promise<void>;
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-2">
      <span className="text-muted-foreground text-xs font-medium">{children}</span>
      <Separator className="flex-1" />
    </div>
  );
}

export function DeploymentSheet({ target, onOpenChange, onSave }: Props) {
  const [saveError, setSaveError] = useState<string | null>(null);
  const [proxyHosts, setProxyHosts] = useState<ProxyHost[]>([]);

  const editing = target?.mode === "edit" ? target.deployment : null;
  const extraPorts = editing !== null && editing.ports.length > 1;

  const form = useForm({
    defaultValues: defaultDeploymentValues(),
    validators: {
      onChange: deploymentSchema,
      onBlur: deploymentSchema,
      onSubmit: deploymentSchema,
    },
    onSubmit: async ({ value }) => {
      setSaveError(null);
      try {
        await onSave(toInput(value), editing?.id ?? null);
        onOpenChange(false);
      } catch (err: unknown) {
        setSaveError(agentErrorMessage(err));
      }
    },
  });

  useEffect(() => {
    if (!target) return;

    setSaveError(null);
    form.reset(
      target.mode === "edit" ? toFormValues(target.deployment) : defaultDeploymentValues(),
    );

    let cancelled = false;
    listProxyHosts()
      .then((hosts) => {
        if (!cancelled) setProxyHosts(hosts);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [target, form]);

  return (
    <Sheet open={target !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{editing ? `Edit ${editing.name}` : "New deployment"}</SheetTitle>
          <SheetDescription>
            A deployment pairs a git repository with a builder. Vulcan builds it on this
            machine and pushes the image to the server's registry.
          </SheetDescription>
        </SheetHeader>

        <form
          className="min-h-0 flex-1 overflow-y-auto px-4"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            {extraPorts && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" />
                <AlertTitle>This deployment publishes several host ports</AlertTitle>
                <AlertDescription>
                  The form only models one, so saving here would drop the rest. Edit it
                  through the agent API instead.
                </AlertDescription>
              </Alert>
            )}

            <form.Field
              name="name"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value.toLowerCase())}
                      aria-invalid={isInvalid}
                      className="font-mono"
                      placeholder="my-app"
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={editing !== null}
                      disabled={editing !== null}
                    />
                    <FieldDescription>
                      {editing
                        ? "The name is the registry repository and cannot be changed."
                        : "Becomes the registry repository, so lowercase letters, digits and dashes only."}
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <SectionLabel>How it is reached</SectionLabel>

            <form.Field
              name="exposure"
              children={(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>Exposure</FieldLabel>
                  <Select
                    value={field.state.value}
                    onValueChange={(value) =>
                      field.handleChange(value as typeof field.state.value)
                    }
                  >
                    <SelectTrigger id={field.name} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="proxy">
                        <Globe className="size-3.5" />
                        A domain through Caddy
                      </SelectItem>
                      <SelectItem value="port">
                        <Network className="size-3.5" />
                        A port on the host IP
                      </SelectItem>
                      <SelectItem value="internal">
                        <Server className="size-3.5" />
                        Internal only
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            <form.Subscribe
              selector={(state) => state.values.exposure}
              children={(exposure) => (
                <>
                  <Alert>
                    {exposure === "port" ? (
                      <TriangleAlert className="size-4" />
                    ) : (
                      <Globe className="size-4" />
                    )}
                    <AlertTitle>
                      {exposure === "port"
                        ? "Rollouts restart in place"
                        : exposure === "proxy"
                          ? "Zero-downtime rollouts"
                          : "Reachable only from other containers"}
                    </AlertTitle>
                    <AlertDescription>
                      {exposure === "port"
                        ? "A published host port cannot be bound by two containers at once, so the old one stops before the new one starts. Host ports are unique across the whole server — a clash is rejected."
                        : exposure === "proxy"
                          ? "Caddy moves traffic only once the new container passes its health check, so the old one keeps serving until then."
                          : "Nothing outside the arges network can reach it. Useful for workers and databases."}
                    </AlertDescription>
                  </Alert>

                  {exposure !== "internal" && (
                    <form.Field
                      name="containerPort"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Container port</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              inputMode="numeric"
                              className="font-mono"
                              placeholder="3000"
                              autoComplete="off"
                            />
                            <FieldDescription>
                              The port your app listens on inside the container.
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  )}

                  {exposure === "proxy" && (
                    <form.Field
                      name="proxyHostId"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Proxy host</FieldLabel>
                            <Select
                              value={field.state.value}
                              onValueChange={field.handleChange}
                            >
                              <SelectTrigger id={field.name} className="w-full">
                                <SelectValue placeholder="Choose a domain" />
                              </SelectTrigger>
                              <SelectContent>
                                {proxyHosts.map((host) => (
                                  <SelectItem key={host.id} value={host.id}>
                                    {host.domains.join(", ")}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FieldDescription>
                              {proxyHosts.length === 0
                                ? "No proxy hosts yet — create one on the Proxy page first."
                                : "arges points this host at the new container on every rollout."}
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  )}

                  {exposure === "port" && (
                    <form.Field
                      name="hostPort"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Host port</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              inputMode="numeric"
                              className="font-mono"
                              placeholder="8080"
                              autoComplete="off"
                            />
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  )}

                  {exposure !== "internal" && (
                    <form.Field
                      name="healthPath"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Health path</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              className="font-mono"
                              placeholder="/health"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <FieldDescription>
                              Optional. A rollout waits for this to answer before traffic
                              moves.
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  )}
                </>
              )}
            />

            <SectionLabel>Source</SectionLabel>

            <form.Field
              name="repository"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Repository</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      className="font-mono"
                      placeholder="https://github.com/user/repo.git"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <div className="grid grid-cols-2 gap-4">
              <form.Field
                name="gitRef"
                children={(field) => {
                  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Ref</FieldLabel>
                      <Input
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                        className="font-mono"
                        placeholder="main"
                        autoComplete="off"
                        spellCheck={false}
                      />
                      {isInvalid && <FieldError errors={field.state.meta.errors} />}
                    </Field>
                  );
                }}
              />

              <form.Field
                name="subdirectory"
                children={(field) => {
                  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Build root</FieldLabel>
                      <Input
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                        className="font-mono"
                        placeholder="apps/web"
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <FieldDescription>Optional, for monorepos.</FieldDescription>
                      {isInvalid && <FieldError errors={field.state.meta.errors} />}
                    </Field>
                  );
                }}
              />
            </div>

            <form.Field
              name="credentialKey"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Git credential</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      className="font-mono"
                      placeholder="/github/token"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <FieldDescription>
                      Optional. A parameter key holding a token, for private repositories.
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <SectionLabel>Builder</SectionLabel>

            <form.Field
              name="builder"
              children={(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>Builder</FieldLabel>
                  <Select
                    value={field.state.value}
                    onValueChange={(value) =>
                      field.handleChange(value as typeof field.state.value)
                    }
                  >
                    <SelectTrigger id={field.name} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="railpack">railpack</SelectItem>
                      <SelectItem value="nixpacks">nixpacks</SelectItem>
                      <SelectItem value="dockerfile">Dockerfile</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    Extra packages and version pins belong in a railpack.json or
                    nixpacks.toml in the repository, not here.
                  </FieldDescription>
                </Field>
              )}
            />

            <form.Subscribe
              selector={(state) => state.values.builder}
              children={(builder) => (
                <>
                  {builder === "dockerfile" && (
                    <form.Field
                      name="dockerfilePath"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Dockerfile path</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              className="font-mono"
                              placeholder="Dockerfile"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <FieldDescription>
                              Relative to the repository root.
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  )}

                  {builder !== "dockerfile" && (
                    <>
                      <form.Field
                        name="installCommand"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched && !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel htmlFor={field.name}>Install command</FieldLabel>
                              <Input
                                id={field.name}
                                name={field.name}
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(e) => field.handleChange(e.target.value)}
                                aria-invalid={isInvalid}
                                disabled={builder === "railpack"}
                                className="font-mono"
                                placeholder={
                                  builder === "railpack"
                                    ? "Not supported by railpack"
                                    : "npm ci"
                                }
                                autoComplete="off"
                                spellCheck={false}
                              />
                              {isInvalid && <FieldError errors={field.state.meta.errors} />}
                            </Field>
                          );
                        }}
                      />

                      <form.Field
                        name="buildCommand"
                        children={(field) => (
                          <Field>
                            <FieldLabel htmlFor={field.name}>Build command</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              className="font-mono"
                              placeholder="npm run build"
                              autoComplete="off"
                              spellCheck={false}
                            />
                          </Field>
                        )}
                      />

                      <form.Field
                        name="startCommand"
                        children={(field) => (
                          <Field>
                            <FieldLabel htmlFor={field.name}>Start command</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              className="font-mono"
                              placeholder="npm run start"
                              autoComplete="off"
                              spellCheck={false}
                            />
                          </Field>
                        )}
                      />
                    </>
                  )}
                </>
              )}
            />

            <SectionLabel>Environment</SectionLabel>

            <form.Field
              name="env"
              mode="array"
              children={(field) => (
                <div className="flex flex-col gap-3">
                  {field.state.value.map((_, i) => (
                    <div key={i} className="flex flex-col gap-2 rounded-md border p-3">
                      <div className="flex items-center gap-2">
                        <form.Field
                          name={`env[${i}].name`}
                          children={(sub) => (
                            <Input
                              value={sub.state.value}
                              onBlur={sub.handleBlur}
                              onChange={(e) => sub.handleChange(e.target.value)}
                              aria-invalid={
                                sub.state.meta.isTouched && !sub.state.meta.isValid
                              }
                              className="font-mono"
                              placeholder="DATABASE_URL"
                              autoComplete="off"
                              spellCheck={false}
                            />
                          )}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-8 shrink-0"
                          onClick={() => field.removeValue(i)}
                          aria-label="Remove variable"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <form.Field
                          name={`env[${i}].scope`}
                          children={(sub) => (
                            <Select
                              value={sub.state.value}
                              onValueChange={(value) =>
                                sub.handleChange(value as typeof sub.state.value)
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="runtime">Runtime only</SelectItem>
                                <SelectItem value="build">Build only</SelectItem>
                                <SelectItem value="both">Build and runtime</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <form.Field
                          name={`env[${i}].source`}
                          children={(sub) => (
                            <Select
                              value={sub.state.value}
                              onValueChange={(value) =>
                                sub.handleChange(value as typeof sub.state.value)
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="value">Literal value</SelectItem>
                                <SelectItem value="parameter">From a parameter</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>

                      <form.Subscribe
                        selector={(state) => state.values.env[i]?.source}
                        children={(source) =>
                          source === "parameter" ? (
                            <form.Field
                              name={`env[${i}].parameterKey`}
                              children={(sub) => (
                                <Input
                                  value={sub.state.value}
                                  onBlur={sub.handleBlur}
                                  onChange={(e) => sub.handleChange(e.target.value)}
                                  aria-invalid={
                                    sub.state.meta.isTouched && !sub.state.meta.isValid
                                  }
                                  className="font-mono"
                                  placeholder="/app/db/url"
                                  autoComplete="off"
                                  spellCheck={false}
                                />
                              )}
                            />
                          ) : (
                            <form.Field
                              name={`env[${i}].value`}
                              children={(sub) => (
                                <Input
                                  value={sub.state.value}
                                  onBlur={sub.handleBlur}
                                  onChange={(e) => sub.handleChange(e.target.value)}
                                  aria-invalid={
                                    sub.state.meta.isTouched && !sub.state.meta.isValid
                                  }
                                  className="font-mono"
                                  placeholder="value"
                                  autoComplete="off"
                                  spellCheck={false}
                                />
                              )}
                            />
                          )
                        }
                      />
                    </div>
                  ))}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                      field.pushValue({
                        name: "",
                        scope: "runtime",
                        source: "value",
                        value: "",
                        parameterKey: "",
                      })
                    }
                  >
                    <Plus className="size-3.5" />
                    Add variable
                  </Button>

                  <FieldDescription>
                    Build-scope variables are passed as build arguments. Frameworks that
                    inline values at build time, like NEXT_PUBLIC_*, need build or both — a
                    runtime-only variable arrives too late.
                  </FieldDescription>
                </div>
              )}
            />

            <SectionLabel>Volumes</SectionLabel>

            <form.Field
              name="volumes"
              mode="array"
              children={(field) => (
                <div className="flex flex-col gap-3">
                  {field.state.value.map((_, i) => (
                    <div key={i} className="flex flex-col gap-2 rounded-md border p-3">
                      <div className="flex items-center gap-2">
                        <form.Field
                          name={`volumes[${i}].containerPath`}
                          children={(sub) => (
                            <Input
                              value={sub.state.value}
                              onBlur={sub.handleBlur}
                              onChange={(e) => sub.handleChange(e.target.value)}
                              aria-invalid={
                                sub.state.meta.isTouched && !sub.state.meta.isValid
                              }
                              className="font-mono"
                              placeholder="/data"
                              autoComplete="off"
                              spellCheck={false}
                            />
                          )}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-8 shrink-0"
                          onClick={() => field.removeValue(i)}
                          aria-label="Remove volume"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>

                      <form.Field
                        name={`volumes[${i}].readOnly`}
                        children={(sub) => (
                          <label className="flex items-center gap-2 text-sm">
                            <Switch
                              checked={sub.state.value}
                              onCheckedChange={sub.handleChange}
                            />
                            Read only
                          </label>
                        )}
                      />
                    </div>
                  ))}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                      field.pushValue({ containerPath: "", volumeName: "", readOnly: false })
                    }
                  >
                    <Plus className="size-3.5" />
                    Add volume
                  </Button>
                </div>
              )}
            />

            <SectionLabel>Limits</SectionLabel>

            <div className="grid grid-cols-2 gap-4">
              <form.Field
                name="memoryLimitMb"
                children={(field) => {
                  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Memory (MB)</FieldLabel>
                      <Input
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                        inputMode="numeric"
                        className="font-mono"
                        placeholder="512"
                        autoComplete="off"
                      />
                      {isInvalid && <FieldError errors={field.state.meta.errors} />}
                    </Field>
                  );
                }}
              />

              <form.Field
                name="retainedReleases"
                children={(field) => {
                  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Releases kept</FieldLabel>
                      <Input
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                        inputMode="numeric"
                        className="font-mono"
                        autoComplete="off"
                      />
                      <FieldDescription>Older images are pruned.</FieldDescription>
                      {isInvalid && <FieldError errors={field.state.meta.errors} />}
                    </Field>
                  );
                }}
              />
            </div>

            {saveError && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" />
                <AlertTitle>Couldn't save</AlertTitle>
                <AlertDescription>{saveError}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </form>

        <SheetFooter>
          <form.Subscribe
            selector={(state) => state.isSubmitting}
            children={(isSubmitting) => (
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isSubmitting || extraPorts}
                  onClick={() => form.handleSubmit()}
                >
                  {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                  {editing ? "Save changes" : "Create deployment"}
                </Button>
              </div>
            )}
          />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
