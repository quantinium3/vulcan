import { useEffect, useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Loader2, TriangleAlert } from "lucide-react";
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
  REDIRECT_STATUSES,
  defaultProxyValues,
  proxySchema,
  toFormValues,
  toRequest,
  type ProxyHostRequest,
} from "@/lib/proxy-schema";
import type { ProxyHost } from "@/types";

export type ProxySheetTarget = { mode: "create" } | { mode: "edit"; host: ProxyHost };

type Props = {
  target: ProxySheetTarget | null;
  onOpenChange: (open: boolean) => void;
  onSave: (request: ProxyHostRequest, id: string | null) => Promise<void>;
};

export function ProxySheet({ target, onOpenChange, onSave }: Props) {
  const [saveError, setSaveError] = useState<string | null>(null);

  const editing = target?.mode === "edit" ? target.host : null;

  const form = useForm({
    defaultValues: defaultProxyValues(),
    validators: {
      onChange: proxySchema,
      onBlur: proxySchema,
      onSubmit: proxySchema,
    },
    onSubmit: async ({ value }) => {
      setSaveError(null);
      try {
        await onSave(toRequest(value), editing?.id ?? null);
        onOpenChange(false);
      } catch (err: unknown) {
        setSaveError(agentErrorMessage(err));
      }
    },
  });

  useEffect(() => {
    if (!target) return;
    setSaveError(null);
    form.reset(target.mode === "edit" ? toFormValues(target.host) : defaultProxyValues());
  }, [target, form]);

  return (
    <Sheet open={target !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{editing ? "Edit proxy host" : "New proxy host"}</SheetTitle>
          <SheetDescription>
            Saving reloads Caddy straight away. If the reload fails the host is still saved,
            and you can retry from the proxy page.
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
            <form.Field
              name="domains"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Domains</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      className="font-mono"
                      placeholder="app.example.com, www.example.com"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <FieldDescription>
                      Bare hostnames, separated by commas or spaces. No scheme, port or path. A
                      domain can only belong to one host.
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <form.Field
              name="kind"
              children={(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>Kind</FieldLabel>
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
                      <SelectItem value="proxy">Proxy to an upstream</SelectItem>
                      <SelectItem value="redirect">Redirect elsewhere</SelectItem>
                      <SelectItem value="static">Serve static files</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            <form.Subscribe
              selector={(state) => state.values.kind}
              children={(kind) => (
                <>
                  {kind === "proxy" && (
                    <>
                      <form.Field
                        name="upstreamKind"
                        children={(field) => (
                          <Field>
                            <FieldLabel htmlFor={field.name}>Upstream type</FieldLabel>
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
                                <SelectItem value="container">Docker container</SelectItem>
                                <SelectItem value="host">Host or IP address</SelectItem>
                              </SelectContent>
                            </Select>
                            <FieldDescription>
                              A container is reached by name on the arges network. A host is
                              reached directly.
                            </FieldDescription>
                          </Field>
                        )}
                      />

                      <form.Subscribe
                        selector={(state) => state.values.upstreamKind}
                        children={(upstreamKind) =>
                          upstreamKind === "container" ? (
                            <form.Field
                              name="upstreamContainer"
                              children={(field) => {
                                const isInvalid =
                                  field.state.meta.isTouched && !field.state.meta.isValid;
                                return (
                                  <Field data-invalid={isInvalid}>
                                    <FieldLabel htmlFor={field.name}>Container</FieldLabel>
                                    <Input
                                      id={field.name}
                                      name={field.name}
                                      value={field.state.value}
                                      onBlur={field.handleBlur}
                                      onChange={(e) => field.handleChange(e.target.value)}
                                      aria-invalid={isInvalid}
                                      className="font-mono"
                                      placeholder="grafana"
                                      autoComplete="off"
                                      spellCheck={false}
                                    />
                                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                                  </Field>
                                );
                              }}
                            />
                          ) : (
                            <form.Field
                              name="upstreamHost"
                              children={(field) => {
                                const isInvalid =
                                  field.state.meta.isTouched && !field.state.meta.isValid;
                                return (
                                  <Field data-invalid={isInvalid}>
                                    <FieldLabel htmlFor={field.name}>Host</FieldLabel>
                                    <Input
                                      id={field.name}
                                      name={field.name}
                                      value={field.state.value}
                                      onBlur={field.handleBlur}
                                      onChange={(e) => field.handleChange(e.target.value)}
                                      aria-invalid={isInvalid}
                                      className="font-mono"
                                      placeholder="10.0.0.14"
                                      autoComplete="off"
                                      spellCheck={false}
                                    />
                                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                                  </Field>
                                );
                              }}
                            />
                          )
                        }
                      />

                      <div className="grid grid-cols-2 gap-4">
                        <form.Field
                          name="upstreamPort"
                          children={(field) => {
                            const isInvalid =
                              field.state.meta.isTouched && !field.state.meta.isValid;
                            return (
                              <Field data-invalid={isInvalid}>
                                <FieldLabel htmlFor={field.name}>Port</FieldLabel>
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
                                {isInvalid && <FieldError errors={field.state.meta.errors} />}
                              </Field>
                            );
                          }}
                        />

                        <form.Field
                          name="upstreamScheme"
                          children={(field) => (
                            <Field>
                              <FieldLabel htmlFor={field.name}>Scheme</FieldLabel>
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
                                  <SelectItem value="http">http</SelectItem>
                                  <SelectItem value="https">https</SelectItem>
                                </SelectContent>
                              </Select>
                            </Field>
                          )}
                        />
                      </div>
                    </>
                  )}

                  {kind === "redirect" && (
                    <>
                      <form.Field
                        name="redirectTo"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched && !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel htmlFor={field.name}>Redirect to</FieldLabel>
                              <Input
                                id={field.name}
                                name={field.name}
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(e) => field.handleChange(e.target.value)}
                                aria-invalid={isInvalid}
                                className="font-mono"
                                placeholder="https://example.com"
                                autoComplete="off"
                                spellCheck={false}
                              />
                              {isInvalid && <FieldError errors={field.state.meta.errors} />}
                            </Field>
                          );
                        }}
                      />

                      <form.Field
                        name="redirectStatus"
                        children={(field) => (
                          <Field>
                            <FieldLabel htmlFor={field.name}>Status</FieldLabel>
                            <Select
                              value={String(field.state.value)}
                              onValueChange={(value) => field.handleChange(Number(value))}
                            >
                              <SelectTrigger id={field.name} className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {REDIRECT_STATUSES.map((status) => (
                                  <SelectItem key={status} value={String(status)}>
                                    {status}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FieldDescription>
                              308 keeps the method and is permanent. Use 302 or 307 while testing.
                            </FieldDescription>
                          </Field>
                        )}
                      />
                    </>
                  )}

                  {kind === "static" && (
                    <form.Field
                      name="staticRoot"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Static root</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              className="font-mono"
                              placeholder="/srv/docs"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <FieldDescription>
                              A path inside the Caddy container, not on the host.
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

            <form.Field
              name="tlsMode"
              children={(field) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>TLS</FieldLabel>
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
                      <SelectItem value="auto">Automatic certificate</SelectItem>
                      <SelectItem value="custom">Certificate from parameters</SelectItem>
                      <SelectItem value="off">No TLS</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    Automatic issues and renews a certificate over HTTP. Turning TLS off serves
                    plain HTTP only.
                  </FieldDescription>
                </Field>
              )}
            />

            <form.Subscribe
              selector={(state) => state.values.tlsMode}
              children={(tlsMode) =>
                tlsMode === "custom" ? (
                  <>
                    <form.Field
                      name="tlsCertificateParameter"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Certificate parameter</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              className="font-mono"
                              placeholder="/tls/app/certificate"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <FieldDescription>
                              The PEM chain is read from the parameter store, not stored here.
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />

                    <form.Field
                      name="tlsPrivateKeyParameter"
                      children={(field) => {
                        const isInvalid =
                          field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>Private key parameter</FieldLabel>
                            <Input
                              id={field.name}
                              name={field.name}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(e.target.value)}
                              aria-invalid={isInvalid}
                              className="font-mono"
                              placeholder="/tls/app/private-key"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <FieldDescription>
                              Store this as an encrypted parameter.
                            </FieldDescription>
                            {isInvalid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        );
                      }}
                    />
                  </>
                ) : null
              }
            />

            <form.Field
              name="priority"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Priority</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={String(field.state.value)}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(Number(e.target.value))}
                      aria-invalid={isInvalid}
                      inputMode="numeric"
                      className="font-mono"
                      autoComplete="off"
                    />
                    <FieldDescription>
                      Lower numbers are matched first. Leave at 100 unless two hosts overlap.
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <form.Field
              name="enabled"
              children={(field) => (
                <Field orientation="horizontal">
                  <Switch
                    id={field.name}
                    checked={field.state.value}
                    onBlur={field.handleBlur}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                  />
                  <div className="flex flex-col gap-1">
                    <FieldLabel htmlFor={field.name}>Enabled</FieldLabel>
                    <FieldDescription>
                      A disabled host keeps its configuration but is left out of the rendered
                      Caddy config.
                    </FieldDescription>
                  </div>
                </Field>
              )}
            />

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
                  disabled={isSubmitting}
                  onClick={() => form.handleSubmit()}
                >
                  {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                  {editing ? "Save changes" : "Create proxy host"}
                </Button>
              </div>
            )}
          />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
