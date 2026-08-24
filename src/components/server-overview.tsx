import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { DeleteServerButton } from "@/components/delete-server-button";
import { ProvisioningSheet } from "@/components/provisioning-sheet";
import { ReprovisionServerButton } from "@/components/reprovision-server-button";
import { SecretValue } from "@/components/secret-value";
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
import { useConnection } from "@/hooks/use-connection";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] items-center gap-4 py-2.5">
      <span className="text-muted-foreground text-sm">{label}</span>
      <div className="min-w-0 text-sm">{children}</div>
    </div>
  );
}

export function ServerOverview() {
  const { servers, selected, activeId, refresh, error } = useConnection();

  if (servers.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No servers yet</CardTitle>
          <CardDescription>Add a server to start provisioning.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link to="/server/new">
              <Plus className="size-4" />
              Add server
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!selected) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Connection
          {selected.is_default && <Badge variant="secondary">default</Badge>}
        </CardTitle>
        <CardDescription>How Vulcan reaches {selected.name}.</CardDescription>
        <CardAction className="flex items-center gap-1">
          <ProvisioningSheet serverId={selected.id} />
          <ReprovisionServerButton server={selected} />
          <DeleteServerButton
            server={selected}
            isActive={selected.id === activeId}
            onDeleted={refresh}
          />
        </CardAction>
      </CardHeader>

      <CardContent>
        <div className="divide-border divide-y">
          <Row label="Host">
            <SecretValue value={selected.host} label="host" />
          </Row>
          <Row label="Port">
            <span className="font-mono text-sm">{selected.port}</span>
          </Row>
          <Row label="Username">
            <span className="font-mono text-sm">{selected.username}</span>
          </Row>
          <Row label="Private key">
            <span className="block truncate font-mono text-sm" title={selected.private_key_path}>
              {selected.private_key_path}
            </span>
          </Row>
          <Row label="Passphrase">
            {selected.passphrase ? (
              <SecretValue value={selected.passphrase} label="passphrase" />
            ) : (
              <span className="text-muted-foreground text-sm">None</span>
            )}
          </Row>
          <Row label="Added">
            <span className="text-sm">{selected.created_at}</span>
          </Row>
        </div>

        {error && <p className="text-destructive mt-4 text-sm">{error}</p>}
      </CardContent>
    </Card>
  );
}
