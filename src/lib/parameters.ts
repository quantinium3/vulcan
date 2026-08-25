import type { ParameterSummary } from "@/types";

export type ParameterGroup = {
  prefix: string;
  parameters: ParameterSummary[];
};

export function leafOf(key: string): string {
  const cut = key.lastIndexOf("/");
  return cut < 0 ? key : key.slice(cut + 1);
}

export function prefixOf(key: string): string {
  const cut = key.lastIndexOf("/");
  return cut <= 0 ? "/" : key.slice(0, cut);
}

export function groupByPrefix(parameters: ParameterSummary[]): ParameterGroup[] {
  const groups = new Map<string, ParameterSummary[]>();

  for (const parameter of parameters) {
    const prefix = prefixOf(parameter.key);
    const bucket = groups.get(prefix);
    if (bucket) bucket.push(parameter);
    else groups.set(prefix, [parameter]);
  }

  return [...groups.entries()]
    .map(([prefix, entries]) => ({
      prefix,
      parameters: [...entries].sort((a, b) => a.key.localeCompare(b.key)),
    }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));
}

export function matchesSearch(parameter: ParameterSummary, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (needle.length === 0) return true;
  return parameter.key.toLowerCase().includes(needle);
}
