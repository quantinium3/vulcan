import { cn } from "@/lib/utils";
import type { ConnectionStatus } from "@/types";

export type StatusTone = "green" | "yellow" | "red";

const TONES: Record<StatusTone, string> = {
  green: "bg-green-500",
  yellow: "bg-yellow-500 animate-pulse",
  red: "bg-red-500",
};

export function statusTone(status: ConnectionStatus): StatusTone {
  switch (status.state) {
    case "Connected":
      return "green";
    case "Connecting":
    case "Reconnecting":
      return "yellow";
    default:
      return "red";
  }
}

export function statusLabel(status: ConnectionStatus): string {
  switch (status.state) {
    case "Connected":
      return "Connected";
    case "Connecting":
      return "Connecting";
    case "Reconnecting":
      return `Reconnecting (${status.attempt})`;
    default:
      return "Disconnected";
  }
}

export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span
      className={cn("size-2 shrink-0 rounded-full", TONES[tone], className)}
      aria-hidden="true"
    />
  );
}
