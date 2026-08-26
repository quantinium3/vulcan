import * as z from "zod";
import type { Builder, Deployment, EnvScope } from "@/types";

export const MAX_NAME_LEN = 63;

export type Exposure = "proxy" | "port" | "internal";

export function nameError(input: string): string | null {
  const name = input.trim();

  if (name.length === 0) return "Name is required";
  if (name.length > MAX_NAME_LEN) return `Name must be at most ${MAX_NAME_LEN} characters`;
  if (!/^[a-z0-9-]+$/.test(name)) {
    return "Only lowercase letters, digits and dashes — the name becomes the registry repository";
  }
  if (name.startsWith("-") || name.endsWith("-")) {
    return "Name may not start or end with a dash";
  }

  return null;
}

function portError(input: string, label: string): string | null {
  const port = Number(input);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return `${label} must be between 1 and 65535`;
  }
  return null;
}

export type EnvRow = {
  name: string;
  scope: EnvScope;
  source: "value" | "parameter";
  value: string;
  parameterKey: string;
};

export type VolumeRow = {
  containerPath: string;
  volumeName: string;
  readOnly: boolean;
};

export type DeploymentFormValues = {
  name: string;
  exposure: Exposure;
  containerPort: string;
  proxyHostId: string;
  hostPort: string;
  healthPath: string;
  memoryLimitMb: string;
  retainedReleases: string;
  repository: string;
  gitRef: string;
  subdirectory: string;
  credentialKey: string;
  builder: Builder;
  dockerfilePath: string;
  installCommand: string;
  buildCommand: string;
  startCommand: string;
  env: EnvRow[];
  volumes: VolumeRow[];
};

export const deploymentSchema = z
  .object({
    name: z.string(),
    exposure: z.enum(["proxy", "port", "internal"]),
    containerPort: z.string(),
    proxyHostId: z.string(),
    hostPort: z.string(),
    healthPath: z.string(),
    memoryLimitMb: z.string(),
    retainedReleases: z.string(),
    repository: z.string(),
    gitRef: z.string(),
    subdirectory: z.string(),
    credentialKey: z.string(),
    builder: z.enum(["railpack", "nixpacks", "dockerfile"]),
    dockerfilePath: z.string(),
    installCommand: z.string(),
    buildCommand: z.string(),
    startCommand: z.string(),
    env: z.array(
      z.object({
        name: z.string(),
        scope: z.enum(["runtime", "build", "both"]),
        source: z.enum(["value", "parameter"]),
        value: z.string(),
        parameterKey: z.string(),
      }),
    ),
    volumes: z.array(
      z.object({
        containerPath: z.string(),
        volumeName: z.string(),
        readOnly: z.boolean(),
      }),
    ),
  })
  .superRefine((value, ctx) => {
    const name = nameError(value.name);
    if (name) ctx.addIssue({ code: "custom", path: ["name"], message: name });

    if (value.repository.trim().length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["repository"],
        message: "Repository URL is required",
      });
    }
    if (value.gitRef.trim().length === 0) {
      ctx.addIssue({ code: "custom", path: ["gitRef"], message: "A git ref is required" });
    }
    if (value.subdirectory.startsWith("/")) {
      ctx.addIssue({
        code: "custom",
        path: ["subdirectory"],
        message: "Must be relative to the repository root",
      });
    }
    if (value.credentialKey.trim() && !value.credentialKey.startsWith("/")) {
      ctx.addIssue({
        code: "custom",
        path: ["credentialKey"],
        message: "A parameter key starts with /",
      });
    }
    if (value.credentialKey.trim() && !value.repository.startsWith("https://")) {
      ctx.addIssue({
        code: "custom",
        path: ["credentialKey"],
        message: "A credential can only be used with an https:// repository",
      });
    }

    // railpack takes --build-cmd and --start-cmd but has no install override;
    // the build would fail late, so refuse the combination here.
    if (value.builder === "railpack" && value.installCommand.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["installCommand"],
        message: "railpack has no install override — put it in a railpack.json in the repo",
      });
    }
    if (value.builder !== "dockerfile" && value.dockerfilePath.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["dockerfilePath"],
        message: "Only the dockerfile builder uses a Dockerfile path",
      });
    }
    if (value.dockerfilePath.startsWith("/")) {
      ctx.addIssue({
        code: "custom",
        path: ["dockerfilePath"],
        message: "Must be relative to the repository root",
      });
    }

    if (value.exposure === "proxy") {
      const port = portError(value.containerPort, "Container port");
      if (port) ctx.addIssue({ code: "custom", path: ["containerPort"], message: port });
      if (!value.proxyHostId) {
        ctx.addIssue({
          code: "custom",
          path: ["proxyHostId"],
          message: "Choose the proxy host that serves this deployment",
        });
      }
    }

    if (value.exposure === "port") {
      const host = portError(value.hostPort, "Host port");
      if (host) ctx.addIssue({ code: "custom", path: ["hostPort"], message: host });
      const container = portError(value.containerPort, "Container port");
      if (container) {
        ctx.addIssue({ code: "custom", path: ["containerPort"], message: container });
      }
    }

    if (value.healthPath.trim()) {
      if (!value.healthPath.startsWith("/")) {
        ctx.addIssue({
          code: "custom",
          path: ["healthPath"],
          message: "A health path starts with /",
        });
      }
      if (value.exposure === "internal") {
        ctx.addIssue({
          code: "custom",
          path: ["healthPath"],
          message: "A health check needs a container port to probe",
        });
      }
    }

    if (value.memoryLimitMb.trim()) {
      const mb = Number(value.memoryLimitMb);
      if (!Number.isInteger(mb) || mb < 16) {
        ctx.addIssue({
          code: "custom",
          path: ["memoryLimitMb"],
          message: "Memory limit must be at least 16 MB",
        });
      }
    }

    const retained = Number(value.retainedReleases);
    if (!Number.isInteger(retained) || retained < 1 || retained > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["retainedReleases"],
        message: "Keep between 1 and 100 releases",
      });
    }

    const seen = new Set<string>();
    value.env.forEach((row, i) => {
      if (!row.name.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["env", i, "name"],
          message: "Name is required",
        });
      } else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(row.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["env", i, "name"],
          message: "Letters, digits and underscore only, not starting with a digit",
        });
      } else if (seen.has(row.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["env", i, "name"],
          message: `${row.name} is listed twice`,
        });
      }
      seen.add(row.name);

      if (row.source === "value" && row.value.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["env", i, "value"],
          message: "A value is required",
        });
      }
      if (row.source === "parameter" && !row.parameterKey.startsWith("/")) {
        ctx.addIssue({
          code: "custom",
          path: ["env", i, "parameterKey"],
          message: "A parameter key starts with /",
        });
      }
    });

    const paths = new Set<string>();
    value.volumes.forEach((row, i) => {
      if (!row.containerPath.startsWith("/") || row.containerPath === "/") {
        ctx.addIssue({
          code: "custom",
          path: ["volumes", i, "containerPath"],
          message: "An absolute path below /",
        });
      } else if (paths.has(row.containerPath)) {
        ctx.addIssue({
          code: "custom",
          path: ["volumes", i, "containerPath"],
          message: "Mounted twice",
        });
      }
      paths.add(row.containerPath);

      if (row.volumeName.trim() && !/^[a-zA-Z0-9._-]+$/.test(row.volumeName)) {
        ctx.addIssue({
          code: "custom",
          path: ["volumes", i, "volumeName"],
          message: "Letters, digits, dot, dash and underscore only",
        });
      }
    });
  });

export function defaultDeploymentValues(): DeploymentFormValues {
  return {
    name: "",
    exposure: "proxy",
    containerPort: "3000",
    proxyHostId: "",
    hostPort: "",
    healthPath: "",
    memoryLimitMb: "",
    retainedReleases: "5",
    repository: "",
    gitRef: "main",
    subdirectory: "",
    credentialKey: "",
    builder: "railpack",
    dockerfilePath: "",
    installCommand: "",
    buildCommand: "",
    startCommand: "",
    env: [],
    volumes: [],
  };
}

export function toFormValues(deployment: Deployment): DeploymentFormValues {
  const defaults = defaultDeploymentValues();
  const source = deployment.source;

  const exposure: Exposure =
    deployment.ports.length > 0 ? "port" : deployment.proxy_host_id ? "proxy" : "internal";

  return {
    ...defaults,
    name: deployment.name,
    exposure,
    containerPort: deployment.container_port ? String(deployment.container_port) : "",
    proxyHostId: deployment.proxy_host_id ?? "",
    hostPort: deployment.ports[0] ? String(deployment.ports[0].host_port) : "",
    healthPath: deployment.health_path ?? "",
    memoryLimitMb: deployment.memory_limit_mb ? String(deployment.memory_limit_mb) : "",
    retainedReleases: String(deployment.retained_releases),
    repository: source?.repository ?? "",
    gitRef: source?.git_ref ?? "main",
    subdirectory: source?.subdirectory ?? "",
    credentialKey: source?.credential_key ?? "",
    builder: source?.builder ?? "railpack",
    dockerfilePath: source?.dockerfile_path ?? "",
    installCommand: source?.install_command ?? "",
    buildCommand: source?.build_command ?? "",
    startCommand: source?.start_command ?? "",
    env: deployment.env.map((env) => ({
      name: env.name,
      scope: env.scope,
      source: env.parameter_key ? ("parameter" as const) : ("value" as const),
      value: env.value ?? "",
      parameterKey: env.parameter_key ?? "",
    })),
    volumes: deployment.volumes.map((volume) => ({
      containerPath: volume.container_path,
      volumeName: volume.volume_name,
      readOnly: volume.read_only,
    })),
  };
}

export type DeploymentInput = {
  name: string;
  container_port: number | null;
  memory_limit_mb: number | null;
  cpu_shares: number | null;
  health_path: string | null;
  health_timeout_seconds: number | null;
  proxy_host_id: string | null;
  retained_releases: number | null;
  source: {
    repository: string;
    git_ref: string;
    subdirectory: string | null;
    credential_key: string | null;
    builder: Builder;
    dockerfile_path: string | null;
    install_command: string | null;
    build_command: string | null;
    start_command: string | null;
  } | null;
  env: {
    name: string;
    scope: EnvScope;
    value: string | null;
    parameter_key: string | null;
  }[];
  volumes: {
    container_path: string;
    volume_name: string | null;
    read_only: boolean;
  }[];
  ports: { host_port: number; protocol: "tcp" | "udp"; exposed: boolean }[];
};

function trimmed(value: string): string | null {
  const text = value.trim();
  return text.length > 0 ? text : null;
}

export function toInput(value: DeploymentFormValues): DeploymentInput {
  const usesContainerPort = value.exposure !== "internal";

  return {
    name: value.name.trim().toLowerCase(),
    container_port: usesContainerPort ? Number(value.containerPort) : null,
    memory_limit_mb: value.memoryLimitMb.trim() ? Number(value.memoryLimitMb) : null,
    cpu_shares: null,
    health_path: usesContainerPort ? trimmed(value.healthPath) : null,
    health_timeout_seconds: null,
    proxy_host_id: value.exposure === "proxy" ? trimmed(value.proxyHostId) : null,
    retained_releases: Number(value.retainedReleases),
    source: {
      repository: value.repository.trim(),
      git_ref: value.gitRef.trim(),
      subdirectory: trimmed(value.subdirectory),
      credential_key: trimmed(value.credentialKey),
      builder: value.builder,
      dockerfile_path:
        value.builder === "dockerfile" ? trimmed(value.dockerfilePath) : null,
      install_command: value.builder === "railpack" ? null : trimmed(value.installCommand),
      build_command: trimmed(value.buildCommand),
      start_command: trimmed(value.startCommand),
    },
    env: value.env.map((row) => ({
      name: row.name.trim(),
      scope: row.scope,
      value: row.source === "value" ? row.value : null,
      parameter_key: row.source === "parameter" ? row.parameterKey.trim() : null,
    })),
    volumes: value.volumes.map((row) => ({
      container_path: row.containerPath.trim(),
      volume_name: trimmed(row.volumeName),
      read_only: row.readOnly,
    })),
    ports:
      value.exposure === "port"
        ? [{ host_port: Number(value.hostPort), protocol: "tcp" as const, exposed: true }]
        : [],
  };
}
