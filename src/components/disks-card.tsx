import { SysInfoBody } from "@/components/sysinfo-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SysInfoState } from "@/hooks/use-sysinfo";
import { realDisks } from "@/lib/disks";
import { formatBytes, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Disk } from "@/types";

function DiskRow({ disk }: { disk: Disk }) {
  const used = Math.max(disk.total_space - disk.available_space, 0);
  const fraction = disk.total_space > 0 ? used / disk.total_space : 0;
  const tight = fraction >= 0.9;

  return (
    <div className="flex flex-col gap-1.5">
      <span className="truncate text-sm" title={disk.mount_point}>
        {disk.mount_point}
      </span>

      <div className="bg-muted h-2.5 w-full overflow-hidden rounded-full">
        <div
          className={cn("h-full rounded-full", tight ? "bg-destructive" : "bg-foreground")}
          style={{ width: `${Math.min(fraction, 1) * 100}%` }}
        />
      </div>

      <span className="text-muted-foreground text-xs">
        {formatBytes(disk.available_space)} free of {formatBytes(disk.total_space)}
      </span>

      <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="truncate" title={disk.name}>
          {disk.name}
        </span>
        <span>·</span>
        <span>{disk.file_system}</span>
        <span>·</span>
        <span className="whitespace-nowrap">{formatPercent(fraction)} used</span>
        {disk.is_removable && <Badge variant="secondary">removable</Badge>}
      </div>
    </div>
  );
}

function LoadingDisks() {
  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-2.5 w-full rounded-full" />
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-44" />
        </div>
      ))}
    </div>
  );
}

export function DisksCard({ state, refresh }: { state: SysInfoState; refresh: () => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Disks</CardTitle>
        <CardDescription>Mounted filesystems backed by a physical device.</CardDescription>
      </CardHeader>

      <CardContent>
        <SysInfoBody state={state} refresh={refresh} loading={<LoadingDisks />}>
          {(sysinfo) => {
            const disks = realDisks(sysinfo.disks);

            if (disks.length === 0) {
              return <p className="text-muted-foreground text-sm">No disks reported.</p>;
            }

            return (
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {disks.map((disk) => (
                  <DiskRow key={`${disk.name}-${disk.mount_point}`} disk={disk} />
                ))}
              </div>
            );
          }}
        </SysInfoBody>
      </CardContent>
    </Card>
  );
}
