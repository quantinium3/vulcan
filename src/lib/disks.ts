import type { Disk } from "@/types";

const PSEUDO_FILE_SYSTEMS = new Set([
  "overlay",
  "squashfs",
  "tmpfs",
  "devtmpfs",
  "ramfs",
  "aufs",
]);

function depth(mountPoint: string): number {
  return mountPoint.split("/").filter(Boolean).length;
}

function shallower(a: Disk, b: Disk): Disk {
  const byDepth = depth(a.mount_point) - depth(b.mount_point);
  if (byDepth !== 0) return byDepth < 0 ? a : b;
  return a.mount_point.length <= b.mount_point.length ? a : b;
}

export function realDisks(disks: Disk[]): Disk[] {
  const candidates = disks.filter((disk) => !PSEUDO_FILE_SYSTEMS.has(disk.file_system));

  const byDevice = new Map<string, Disk>();
  for (const disk of candidates) {
    const existing = byDevice.get(disk.name);
    byDevice.set(disk.name, existing ? shallower(existing, disk) : disk);
  }

  const deduped = [...byDevice.values()].sort((a, b) =>
    a.mount_point.localeCompare(b.mount_point),
  );

  return deduped.length > 0 ? deduped : disks;
}

export function dedupeFilesystems<T extends { mount_point: string }>(
  series: T[],
  disks: Disk[] | null,
): T[] {
  if (!disks || disks.length === 0) return series;

  const keep = new Set(realDisks(disks).map((disk) => disk.mount_point));
  const filtered = series.filter((entry) => keep.has(entry.mount_point));

  return filtered.length > 0 ? filtered : series;
}
