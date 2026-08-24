import { StatusDot, statusLabel, statusTone } from "@/components/status-dot";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConnection } from "@/hooks/use-connection";
import type { SysInfoState } from "@/hooks/use-sysinfo";
import { formatBytes } from "@/lib/format";

type Tile = {
  label: string;
  value: React.ReactNode;
  detail: string;
};

function StatTile({ tile, pending }: { tile: Tile; pending: boolean }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1.5">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {tile.label}
        </span>
        {pending ? (
          <>
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-3 w-16" />
          </>
        ) : (
          <>
            <div className="truncate text-lg leading-6">{tile.value}</div>
            <span className="text-muted-foreground truncate text-xs" title={tile.detail}>
              {tile.detail}
            </span>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function StatTiles({ state }: { state: SysInfoState }) {
  const { status, selected } = useConnection();
  const sysinfo = state.status === "ready" ? state.sysinfo : null;
  const pending = state.status === "loading";

  const cores = sysinfo?.physical_core_count;

  const tiles: Tile[] = [
    {
      label: "Status",
      value: (
        <span className="flex items-center gap-2">
          <StatusDot tone={statusTone(status)} />
          {statusLabel(status)}
        </span>
      ),
      detail: selected?.name ?? "No server selected",
    },
    {
      label: "OS",
      value: sysinfo?.name ?? "—",
      detail: sysinfo?.os_version ?? "Unavailable",
    },
    {
      label: "CPU",
      value: cores == null ? "—" : `${cores} ${cores === 1 ? "core" : "cores"}`,
      detail: sysinfo?.cpu_arch ?? "Unavailable",
    },
    {
      label: "Memory",
      value: sysinfo ? formatBytes(sysinfo.total_memory) : "—",
      detail: sysinfo
        ? sysinfo.total_swap > 0
          ? `${formatBytes(sysinfo.total_swap)} swap`
          : "No swap"
        : "Unavailable",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile) => (
        <StatTile key={tile.label} tile={tile} pending={pending && tile.label !== "Status"} />
      ))}
    </div>
  );
}
