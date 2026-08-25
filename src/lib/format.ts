const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const decimals = value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${UNITS[unit]}`;
}

export function formatPercent(fraction: number): string {
  if (!Number.isFinite(fraction)) return "—";
  return `${Math.round(fraction * 100)}%`;
}

export function formatTimestamp(sqliteUtc: string): string {
  const parsed = new Date(`${sqliteUtc.replace(" ", "T")}Z`);
  if (Number.isNaN(parsed.getTime())) return sqliteUtc;
  return parsed.toLocaleString();
}

export function formatUnixSeconds(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—";
  const parsed = new Date(seconds * 1000);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString();
}
