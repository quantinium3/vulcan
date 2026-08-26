import type { ProxyHost } from "@/types";

export function upstreamTarget(host: ProxyHost): string {
  switch (host.kind) {
    case "proxy": {
      const origin = host.upstream_container ?? host.upstream_host ?? "?";
      return `${host.upstream_scheme}://${origin}:${host.upstream_port ?? "?"}`;
    }
    case "redirect":
      return `${host.redirect_to ?? "?"} (${host.redirect_status ?? 308})`;
    case "static":
      return host.static_root ?? "?";
  }
}

export function tlsLabel(host: ProxyHost): string {
  switch (host.tls_mode) {
    case "auto":
      return host.dns_provider_id ? "TLS via DNS" : "TLS auto";
    case "custom":
      return "TLS custom";
    case "off":
      return "TLS off";
  }
}

export function matchesSearch(host: ProxyHost, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;

  return (
    host.domains.some((domain) => domain.includes(needle)) ||
    upstreamTarget(host).toLowerCase().includes(needle)
  );
}

export function renderOrder(hosts: ProxyHost[]): ProxyHost[] {
  return [...hosts].sort(
    (a, b) => a.priority - b.priority || a.domains[0].localeCompare(b.domains[0]),
  );
}
