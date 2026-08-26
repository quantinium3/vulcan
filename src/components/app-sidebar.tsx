import { Link, useRouterState } from "@tanstack/react-router";
import {
  Globe,
  KeyRound,
  LayoutDashboard,
  Package,
  Rocket,
  ScrollText,
  SquareTerminal,
} from "lucide-react";
import { ServerSwitcher } from "@/components/server-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

const NAV_ITEMS = [
  { title: "Overview", to: "/", icon: LayoutDashboard },
  { title: "Packages", to: "/package", icon: Package },
  { title: "Parameters", to: "/parameter", icon: KeyRound },
  { title: "Proxy", to: "/proxy", icon: Globe },
  { title: "Deployments", to: "/deployment", icon: Rocket },
  { title: "Command center", to: "/command-center", icon: SquareTerminal },
  { title: "Agent logs", to: "/agent-logs", icon: ScrollText },
] as const;

export function AppSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <ServerSwitcher />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === item.to}
                    tooltip={item.title}
                  >
                    <Link to={item.to}>
                      <item.icon className="size-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
