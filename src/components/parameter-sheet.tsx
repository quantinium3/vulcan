import { useEffect, useMemo, useState } from "react";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { agentErrorMessage } from "@/lib/agent-error";
import {
  defaultParameterValues,
  normalizeKey,
  parameterSchema,
} from "@/lib/parameter-schema";
import { cn } from "@/lib/utils";
import type { ParameterSummary } from "@/types";

export type SheetTarget =
  | { mode: "create"; prefix: string }
  | { mode: "edit"; parameter: ParameterSummary };

export type SaveInput = {
  key: string;
  value: string;
  encrypted: boolean;
};

type Props = {
  target: SheetTarget | null;
  onOpenChange: (open: boolean) => void;
  onSave: (input: SaveInput) => Promise<void>;
  onRead: (key: string, decrypt: boolean) => Promise<string | null>;
};

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; error: string };

export function ParameterSheet({ target, onOpenChange, onSave, onRead }: Props) {
  const [saveError, setSaveError] = useState<string | null>(null);
  const [load, setLoad] = useState<LoadState>({ status: "idle" });
  const [revealing, setRevealing] = useState(false);

  const editing = target?.mode === "edit" ? target.parameter : null;
  const secret = editing?.type === "secure_string";

  const defaults = useMemo(() => {
    if (target?.mode === "edit") {
      return {
        key: target.parameter.key,
        value: "",
        encrypted: target.parameter.type === "secure_string",
      };
    }

    return defaultParameterValues(target?.prefix ?? "/");
  }, [target]);

  const form = useForm({
    defaultValues: defaults,
    validators: {
      onChange: parameterSchema,
      onBlur: parameterSchema,
      onSubmit: parameterSchema,
    },
    onSubmit: async ({ value }) => {
      setSaveError(null);
      try {
        await onSave({
          key: editing ? editing.key : normalizeKey(value.key),
          value: value.value,
          encrypted: value.encrypted,
        });
        onOpenChange(false);
      } catch (err: unknown) {
        setSaveError(agentErrorMessage(err));
      }
    },
  });

  useEffect(() => {
    if (!target) return;

    setSaveError(null);
    setRevealing(false);

    form.reset(defaults);

    if (target.mode === "create") {
      setLoad({ status: "idle" });
      return;
    }

    const parameter = target.parameter;

    if (parameter.type === "secure_string") {
      setLoad({ status: "idle" });
      return;
    }

    let cancelled = false;
    setLoad({ status: "loading" });
    onRead(parameter.key, false)
      .then((value) => {
        if (cancelled) return;
        setLoad({ status: "idle" });
        form.setFieldValue("value", value ?? "");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoad({ status: "failed", error: agentErrorMessage(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [target, defaults, form, onRead]);

  async function revealCurrent() {
    if (!editing) return;
    setRevealing(true);
    try {
      const value = await onRead(editing.key, true);
      form.setFieldValue("value", value ?? "");
    } catch (err: unknown) {
      setSaveError(agentErrorMessage(err));
    } finally {
      setRevealing(false);
    }
  }

  return (
    <Sheet open={target !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{editing ? "Edit parameter" : "New parameter"}</SheetTitle>
          <SheetDescription>
            {editing
              ? "Saving writes a new version and replaces the stored value."
              : "Keys look like a path, for example /app/db/password."}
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
              name="key"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Key</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      className="font-mono"
                      placeholder="/app/db/password"
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={editing !== null}
                      disabled={editing !== null}
                    />
                    <FieldDescription>
                      {editing
                        ? "A key cannot be renamed. Delete it and create a new one instead."
                        : "Leading slash is added for you. No empty segments or trailing slash."}
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            <form.Field
              name="value"
              children={(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Value</FieldLabel>
                    <textarea
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      rows={4}
                      spellCheck={false}
                      autoComplete="off"
                      disabled={load.status === "loading"}
                      className={cn(
                        "border-input bg-transparent dark:bg-input/30 placeholder:text-muted-foreground",
                        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
                        "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
                        "w-full rounded-md border px-3 py-2 font-mono text-sm shadow-xs outline-none",
                        "disabled:cursor-not-allowed disabled:opacity-50",
                      )}
                    />
                    <FieldDescription>
                      {load.status === "loading"
                        ? "Reading the current value…"
                        : secret
                          ? "The stored secret is not shown. Anything you type replaces it."
                          : "Stored as written, including whitespace."}
                    </FieldDescription>
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                );
              }}
            />

            {secret && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                disabled={revealing}
                onClick={revealCurrent}
              >
                {revealing && <Loader2 className="size-3.5 animate-spin" />}
                Load current value
              </Button>
            )}

            <form.Field
              name="encrypted"
              children={(field) => (
                <Field orientation="horizontal">
                  <input
                    id={field.name}
                    name={field.name}
                    type="checkbox"
                    checked={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.checked)}
                    className="border-input accent-primary size-4 shrink-0 rounded-sm border"
                  />
                  <div className="flex flex-col gap-1">
                    <FieldLabel htmlFor={field.name}>Encrypt this value</FieldLabel>
                    <FieldDescription>
                      Encrypted values are stored sealed with the host master key and are never
                      returned unless you explicitly ask to decrypt them.
                    </FieldDescription>
                  </div>
                </Field>
              )}
            />

            {load.status === "failed" && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" />
                <AlertTitle>Couldn't read the current value</AlertTitle>
                <AlertDescription>{load.error}</AlertDescription>
              </Alert>
            )}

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
                  disabled={isSubmitting || load.status === "loading"}
                  onClick={() => form.handleSubmit()}
                >
                  {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                  {editing ? "Save new version" : "Create parameter"}
                </Button>
              </div>
            )}
          />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
