export const RANGES = [
  { id: "1h", label: "1h", seconds: 60 * 60 },
  { id: "6h", label: "6h", seconds: 6 * 60 * 60 },
  { id: "24h", label: "24h", seconds: 24 * 60 * 60 },
  { id: "7d", label: "7d", seconds: 7 * 24 * 60 * 60 },
] as const;

export type RangeId = (typeof RANGES)[number]["id"];

export function rangeSeconds(id: RangeId): number {
  return RANGES.find((range) => range.id === id)?.seconds ?? RANGES[0].seconds;
}

const RATE_UNITS = ["B/s", "KiB/s", "MiB/s", "GiB/s", "TiB/s"];

export function formatRate(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "0 B/s";

  let value = bytesPerSecond;
  let unit = 0;
  while (value >= 1024 && unit < RATE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const decimals = value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${RATE_UNITS[unit]}`;
}

export function formatCpu(percent: number): string {
  if (!Number.isFinite(percent)) return "—";
  return `${percent.toFixed(percent >= 10 ? 0 : 1)}%`;
}

export function formatLoad(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

export function formatClock(ts: number, range: RangeId): string {
  const at = new Date(ts * 1000);
  if (Number.isNaN(at.getTime())) return "—";

  if (range === "7d" || range === "24h") {
    return at.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function formatAge(ts: number): string {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - ts);

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 60 * 60) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 24 * 60 * 60) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / (24 * 3600))}d ago`;
}

export function usedFraction(total: number, available: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, (total - available) / total));
}

export function last<T>(items: T[]): T | undefined {
  return items.length > 0 ? items[items.length - 1] : undefined;
}

const COMPACT_UNITS = ["", "K", "M", "G", "T", "P"];

export function formatCompactBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0";

  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < COMPACT_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const decimals = value >= 10 || unit === 0 ? 0 : 1;
  return `${value.toFixed(decimals)}${COMPACT_UNITS[unit]}`;
}

export function formatWholePercent(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return `${Math.round(value)}%`;
}
