import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { agentErrorMessage } from "@/lib/agent-error";
import { cn } from "@/lib/utils";
import type { ParameterType } from "@/types";

const MASK = "••••••••••••";

type RevealState =
  | { status: "hidden" }
  | { status: "loading" }
  | { status: "shown"; value: string }
  | { status: "error"; error: string };

type Props = {
  parameterKey: string;
  type: ParameterType;
  onRead: (key: string, decrypt: boolean) => Promise<string | null>;
  className?: string;
};

export function ParameterValue({ parameterKey, type, onRead, className }: Props) {
  const [state, setState] = useState<RevealState>({ status: "hidden" });
  const secret = type === "secure_string";

  async function toggle() {
    if (state.status === "shown" || state.status === "error") {
      setState({ status: "hidden" });
      return;
    }
    if (state.status === "loading") return;

    setState({ status: "loading" });
    try {
      const value = await onRead(parameterKey, secret);
      setState({ status: "shown", value: value ?? "" });
    } catch (err: unknown) {
      setState({ status: "error", error: agentErrorMessage(err) });
    }
  }

  const revealed = state.status === "shown";

  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      <span
        className={cn(
          "truncate font-mono text-xs",
          state.status === "error" ? "text-destructive" : "text-muted-foreground",
          !revealed && "select-none",
        )}
        title={revealed ? state.value : undefined}
      >
        {state.status === "shown"
          ? state.value.length === 0
            ? "(empty)"
            : state.value
          : state.status === "error"
            ? state.error
            : MASK}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground size-6 shrink-0"
        onClick={toggle}
        disabled={state.status === "loading"}
        aria-label={`${revealed ? "Hide" : "Show"} value of ${parameterKey}`}
        aria-pressed={revealed}
      >
        {state.status === "loading" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : revealed ? (
          <EyeOff className="size-3.5" />
        ) : (
          <Eye className="size-3.5" />
        )}
      </Button>
    </span>
  );
}
