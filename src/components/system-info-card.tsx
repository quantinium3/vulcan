import { RotateCw } from "lucide-react";
import { LoadingRows, SysInfoBody } from "@/components/sysinfo-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SysInfoState } from "@/hooks/use-sysinfo";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SysInfo } from "@/types";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] items-center gap-4 py-2.5">
      <span className="text-muted-foreground text-sm">{label}</span>
      <div className="min-w-0 text-sm">{children}</div>
    </div>
  );
}

function Value({ children }: { children: string | null | undefined }) {
  if (!children) return <span className="text-muted-foreground text-sm">Unknown</span>;
  return (
    <span className="block truncate text-sm" title={children}>
      {children}
    </span>
  );
}

function Details({ sysinfo, version }: { sysinfo: SysInfo; version: string | null }) {
  const cores = sysinfo.physical_core_count;

  return (
    <div className="divide-border divide-y">
      <Row label="Agent">
        <Value>{version ? `arges v${version}` : null}</Value>
      </Row>
      <Row label="Hostname">
        <Value>{sysinfo.hostname}</Value>
      </Row>
      <Row label="OS">
        <Value>{sysinfo.name}</Value>
      </Row>
      <Row label="OS version">
        <Value>{sysinfo.os_version}</Value>
      </Row>
      <Row label="OS (full)">
        <Value>{sysinfo.long_os_version}</Value>
      </Row>
      <Row label="Distribution">
        <Value>{sysinfo.distribution_id}</Value>
      </Row>
      <Row label="Based on">
        {sysinfo.distribution_id_like.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {sysinfo.distribution_id_like.map((id) => (
              <Badge key={id} variant="secondary">
                {id}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-muted-foreground text-sm">None</span>
        )}
      </Row>
      <Row label="Kernel">
        <Value>{sysinfo.kernel_version}</Value>
      </Row>
      <Row label="Kernel (full)">
        <Value>{sysinfo.long_kernel_version}</Value>
      </Row>
      <Row label="Architecture">
        <Value>{sysinfo.cpu_arch}</Value>
      </Row>
      <Row label="Physical cores">
        <Value>{cores === null ? null : String(cores)}</Value>
      </Row>
      <Row label="Memory">
        <Value>{formatBytes(sysinfo.total_memory)}</Value>
      </Row>
      <Row label="Swap">
        {sysinfo.total_swap > 0 ? (
          <Value>{formatBytes(sysinfo.total_swap)}</Value>
        ) : (
          <span className="text-muted-foreground text-sm">None</span>
        )}
      </Row>
    </div>
  );
}

export function SystemInfoCard({
  state,
  refresh,
  version,
}: {
  state: SysInfoState;
  refresh: () => void;
  version: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>System</CardTitle>
        <CardDescription>Reported by the arges agent on this server.</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            disabled={state.status === "loading"}
            onClick={refresh}
            aria-label="Refresh system information"
          >
            <RotateCw className={cn("size-4", state.status === "loading" && "animate-spin")} />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent>
        <SysInfoBody state={state} refresh={refresh} loading={<LoadingRows rows={8} />}>
          {(sysinfo) => <Details sysinfo={sysinfo} version={version} />}
        </SysInfoBody>
      </CardContent>
    </Card>
  );
}
