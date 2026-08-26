import * as z from "zod";
import type { ProxyHost, ProxyKind, TlsMode, UpstreamScheme } from "@/types";

export const MAX_DOMAIN_LEN = 253;
export const REDIRECT_STATUSES = [301, 302, 307, 308] as const;

export function splitDomains(input: string): string[] {
  return input
    .split(/[\s,]+/)
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);
}

export function domainsError(input: string): string | null {
  const domains = splitDomains(input);

  if (domains.length === 0) return "At least one domain is required";

  const seen = new Set<string>();

  for (const domain of domains) {
    if (domain.length > MAX_DOMAIN_LEN) {
      return `${domain} must be at most ${MAX_DOMAIN_LEN} characters`;
    }
    if (domain.includes("/") || domain.includes(" ") || domain.includes(":")) {
      return `${domain} must be a bare hostname, without a scheme, port or path`;
    }
    if (seen.has(domain)) return `${domain} is listed twice`;
    seen.add(domain);
  }

  return null;
}

function parameterPathError(value: string, label: string): string | null {
  if (value.trim().length === 0) return `${label} is required for a custom certificate`;
  if (!value.startsWith("/")) return `${label} must be a parameter path starting with /`;
  return null;
}

export const proxySchema = z
  .object({
    kind: z.enum(["proxy", "redirect", "static"]),
    domains: z.string(),
    priority: z
      .number()
      .int("Priority must be a whole number")
      .min(0, "Priority must be zero or greater"),
    enabled: z.boolean(),
    upstreamKind: z.enum(["container", "host"]),
    upstreamContainer: z.string(),
    upstreamHost: z.string(),
    upstreamPort: z.string(),
    upstreamScheme: z.enum(["http", "https"]),
    redirectTo: z.string(),
    redirectStatus: z.number().int(),
    staticRoot: z.string(),
    tlsMode: z.enum(["auto", "custom", "off"]),
    tlsCertificateParameter: z.string(),
    tlsPrivateKeyParameter: z.string(),
  })
  .superRefine((value, ctx) => {
    const domains = domainsError(value.domains);
    if (domains) ctx.addIssue({ code: "custom", path: ["domains"], message: domains });

    if (value.kind === "proxy") {
      if (value.upstreamKind === "container" && value.upstreamContainer.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["upstreamContainer"],
          message: "Container name is required",
        });
      }
      if (value.upstreamKind === "host" && value.upstreamHost.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["upstreamHost"],
          message: "Host is required",
        });
      }

      const port = Number(value.upstreamPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        ctx.addIssue({
          code: "custom",
          path: ["upstreamPort"],
          message: "Port must be between 1 and 65535",
        });
      }
    }

    if (value.kind === "redirect" && value.redirectTo.trim().length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["redirectTo"],
        message: "Redirect target is required",
      });
    }

    if (value.kind === "static" && value.staticRoot.trim().length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["staticRoot"],
        message: "Static root is required",
      });
    }

    if (value.tlsMode === "custom") {
      const cert = parameterPathError(value.tlsCertificateParameter, "Certificate");
      if (cert) {
        ctx.addIssue({ code: "custom", path: ["tlsCertificateParameter"], message: cert });
      }

      const key = parameterPathError(value.tlsPrivateKeyParameter, "Private key");
      if (key) {
        ctx.addIssue({ code: "custom", path: ["tlsPrivateKeyParameter"], message: key });
      }
    }
  });

export type ProxyFormValues = {
  kind: ProxyKind;
  domains: string;
  priority: number;
  enabled: boolean;
  upstreamKind: "container" | "host";
  upstreamContainer: string;
  upstreamHost: string;
  upstreamPort: string;
  upstreamScheme: UpstreamScheme;
  redirectTo: string;
  redirectStatus: number;
  staticRoot: string;
  tlsMode: TlsMode;
  tlsCertificateParameter: string;
  tlsPrivateKeyParameter: string;
};

export function defaultProxyValues(): ProxyFormValues {
  return {
    kind: "proxy",
    domains: "",
    priority: 100,
    enabled: true,
    upstreamKind: "container",
    upstreamContainer: "",
    upstreamHost: "",
    upstreamPort: "",
    upstreamScheme: "http",
    redirectTo: "",
    redirectStatus: 308,
    staticRoot: "",
    tlsMode: "auto",
    tlsCertificateParameter: "",
    tlsPrivateKeyParameter: "",
  };
}

export function toFormValues(host: ProxyHost): ProxyFormValues {
  const defaults = defaultProxyValues();

  return {
    ...defaults,
    kind: host.kind,
    domains: host.domains.join(", "),
    priority: host.priority,
    enabled: host.enabled,
    upstreamKind: host.upstream_host ? "host" : "container",
    upstreamContainer: host.upstream_container ?? "",
    upstreamHost: host.upstream_host ?? "",
    upstreamPort: host.upstream_port ? String(host.upstream_port) : "",
    upstreamScheme: host.upstream_scheme,
    redirectTo: host.redirect_to ?? "",
    redirectStatus: host.redirect_status ?? defaults.redirectStatus,
    staticRoot: host.static_root ?? "",
    tlsMode: host.tls_mode,
    tlsCertificateParameter: host.tls_certificate_parameter ?? "",
    tlsPrivateKeyParameter: host.tls_private_key_parameter ?? "",
  };
}

export type ProxyHostRequest = {
  kind: ProxyKind;
  domains: string[];
  priority: number;
  enabled: boolean;
  upstream_container: string | null;
  upstream_host: string | null;
  upstream_port: number | null;
  upstream_scheme: UpstreamScheme;
  redirect_to: string | null;
  redirect_status: number | null;
  static_root: string | null;
  tls_mode: TlsMode;
  tls_certificate_parameter: string | null;
  tls_private_key_parameter: string | null;
  dns_provider_id: string | null;
};

export function toRequest(value: ProxyFormValues): ProxyHostRequest {
  const proxy = value.kind === "proxy";
  const container = proxy && value.upstreamKind === "container";
  const host = proxy && value.upstreamKind === "host";
  const custom = value.tlsMode === "custom";

  return {
    kind: value.kind,
    domains: splitDomains(value.domains),
    priority: value.priority,
    enabled: value.enabled,
    upstream_container: container ? value.upstreamContainer.trim() : null,
    upstream_host: host ? value.upstreamHost.trim() : null,
    upstream_port: proxy ? Number(value.upstreamPort) : null,
    upstream_scheme: value.upstreamScheme,
    redirect_to: value.kind === "redirect" ? value.redirectTo.trim() : null,
    redirect_status: value.kind === "redirect" ? value.redirectStatus : null,
    static_root: value.kind === "static" ? value.staticRoot.trim() : null,
    tls_mode: value.tlsMode,
    tls_certificate_parameter: custom ? value.tlsCertificateParameter.trim() : null,
    tls_private_key_parameter: custom ? value.tlsPrivateKeyParameter.trim() : null,
    dns_provider_id: null,
  };
}
