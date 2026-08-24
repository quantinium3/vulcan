import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Plus, Server } from "lucide-react";
import { StatusDot, statusLabel, statusTone } from "@/components/status-dot";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { useConnection } from "@/hooks/use-connection";

export function ServerSwitcher() {
  const { servers, status, selected, activeId, select } = useConnection();
  const { isMobile } = useSidebar();

  const tone = selected ? statusTone(status) : "red";
  const label = selected ? statusLabel(status) : "No server";

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                <Server className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{selected?.name ?? "No server"}</span>
                <span className="text-muted-foreground flex items-center gap-1.5 truncate text-xs">
                  <StatusDot tone={tone} />
                  {label}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuLabel className="text-muted-foreground text-xs">Servers</DropdownMenuLabel>

            {servers.length === 0 && (
              <DropdownMenuItem disabled className="text-muted-foreground">
                No servers configured
              </DropdownMenuItem>
            )}

            {servers.map((server) => (
              <DropdownMenuItem
                key={server.id}
                className="gap-2 p-2"
                onSelect={() => {
                  if (server.id !== activeId) select(server.id);
                }}
              >
                <div className="flex size-6 items-center justify-center rounded-md border">
                  <Server className="size-3.5 shrink-0" />
                </div>
                <div className="grid flex-1 leading-tight">
                  <span className="truncate">{server.name}</span>
                  <span className="text-muted-foreground truncate text-xs">
                    {server.username}@{server.host}:{server.port}
                  </span>
                </div>
                {server.id === activeId && <Check className="size-4 shrink-0" />}
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator />

            <DropdownMenuItem asChild className="gap-2 p-2">
              <Link to="/server/new">
                <div className="flex size-6 items-center justify-center rounded-md border bg-transparent">
                  <Plus className="size-4" />
                </div>
                <span className="text-muted-foreground font-medium">Add server</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
