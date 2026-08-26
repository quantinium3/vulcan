import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { open } from "@tauri-apps/plugin-dialog";
import { homeDir, join } from "@tauri-apps/api/path";
import { FolderOpen, TriangleAlert } from "lucide-react";
import { addServer } from "@/api";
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
import { refreshServers } from "@/hooks/use-connection";
import { defaultServerValues, serverSchema } from "@/lib/server-schema";

async function defaultKeyDir(): Promise<string | undefined> {
  try {
    return await join(await homeDir(), ".ssh");
  } catch {
    return undefined;
  }
}

export function AddServerForm() {
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: defaultServerValues,
    validators: {
      onBlur: serverSchema,
      onSubmit: serverSchema,
    },
    onSubmit: async ({ value }) => {
      setSubmitError(null);
      const parsed = serverSchema.parse(value);
      try {
        await addServer({
          name: parsed.name,
          host: parsed.host,
          port: parsed.port,
          username: parsed.username,
          private_key_path: parsed.private_key_path,
          passphrase: parsed.passphrase.trim() === "" ? null : parsed.passphrase,
        });
        await refreshServers();
        navigate({ to: "/" });
      } catch (err) {
        setSubmitError(String(err));
      }
    },
  });

  return (
    <form
      className="max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field
          name="name"
          children={(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Server name</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  aria-invalid={isInvalid}
                  placeholder="production-1"
                  autoComplete="off"
                />
                <FieldDescription>A label for this server inside Vulcan.</FieldDescription>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        />

        <div className="flex gap-4">
          <form.Field
            name="host"
            children={(field) => {
              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <Field data-invalid={isInvalid} className="flex-1">
                  <FieldLabel htmlFor={field.name}>Host</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    aria-invalid={isInvalid}
                    placeholder="203.0.113.10"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <FieldDescription>IPv4, IPv6, or hostname.</FieldDescription>
                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                </Field>
              );
            }}
          />

          <form.Field
            name="port"
            children={(field) => {
              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <Field data-invalid={isInvalid} className="w-28">
                  <FieldLabel htmlFor={field.name}>SSH port</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    aria-invalid={isInvalid}
                    inputMode="numeric"
                    placeholder="22"
                  />
                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                </Field>
              );
            }}
          />
        </div>

        <form.Field
          name="username"
          children={(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Username</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  aria-invalid={isInvalid}
                  autoComplete="off"
                />
                <FieldDescription>
                  Use root, or any user with passwordless sudo. Provisioning installs Docker and a
                  systemd unit, so it cannot answer a sudo password prompt.
                </FieldDescription>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        />

        <form.Field
          name="private_key_path"
          children={(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Private key</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id={field.name}
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    aria-invalid={isInvalid}
                    placeholder="/home/you/.ssh/id_ed25519"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      const selected = await open({
                        multiple: false,
                        directory: false,
                        title: "Select private key",
                        defaultPath: await defaultKeyDir(),
                      });
                      if (typeof selected === "string") {
                        field.handleChange(selected);
                        field.handleBlur();
                      }
                    }}
                  >
                    <FolderOpen className="size-4" />
                    Browse
                  </Button>
                </div>
                <FieldDescription>
                  The key stays on disk. Only its absolute path is stored.
                </FieldDescription>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        />

        <form.Field
          name="passphrase"
          children={(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Passphrase</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  type="password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  aria-invalid={isInvalid}
                  placeholder="Leave empty if the key has none"
                  autoComplete="off"
                />
                <FieldDescription>
                  Optional. Stored in plain text in the local database.
                </FieldDescription>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        />

        <Alert>
          <TriangleAlert className="size-4" />
          <AlertTitle>Adding this server provisions it immediately</AlertTitle>
          <AlertDescription>
            Vulcan connects over SSH, installs Docker, and installs the arges agent as a systemd
            service. The agent then starts its own reverse proxy on ports 80 and 443 and a private
            image registry. This needs root: log in as root, or as a user whose sudoers entry is
            NOPASSWD. An existing Docker install is left alone. Progress appears on the Overview
            page.
          </AlertDescription>
        </Alert>

        {submitError && <FieldError errors={[{ message: submitError }]} />}

        <div className="flex gap-2">
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting] as const}
            children={([canSubmit, isSubmitting]) => (
              <Button type="submit" disabled={!canSubmit || isSubmitting}>
                {isSubmitting ? "Adding…" : "Add & provision"}
              </Button>
            )}
          />
          <Button type="button" variant="outline" onClick={() => navigate({ to: "/" })}>
            Cancel
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
