import { RotateCw, TriangleAlert, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { SysInfoState } from "@/hooks/use-sysinfo";
import type { SysInfo } from "@/types";

export function Fallback({
  icon,
  title,
  detail,
  onRetry,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="text-muted-foreground">{icon}</div>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground mx-auto max-w-md text-sm break-words">{detail}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw className="size-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-border divide-y">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-[8rem_1fr] items-center gap-4 py-2.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-40" />
        </div>
      ))}
    </div>
  );
}

export function SysInfoBody({
  state,
  refresh,
  loading,
  children,
}: {
  state: SysInfoState;
  refresh: () => void;
  loading: React.ReactNode;
  children: (sysinfo: SysInfo) => React.ReactNode;
}) {
  if (state.status === "loading") return <>{loading}</>;

  if (state.status === "disconnected") {
    return (
      <Fallback
        icon={<Unplug className="size-6" />}
        title="Not connected"
        detail={`Vulcan needs an active SSH connection before it can read system information (${state.error}).`}
        onRetry={refresh}
      />
    );
  }

  if (state.status === "error") {
    return (
      <Fallback
        icon={<TriangleAlert className="size-6" />}
        title="Couldn't read system information"
        detail={state.error}
        onRetry={refresh}
      />
    );
  }

  return <>{children(state.sysinfo)}</>;
}
