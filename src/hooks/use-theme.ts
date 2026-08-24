import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "vulcan-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

const listeners = new Set<() => void>();
let theme: Theme = readStored();

function readStored(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    /* storage unavailable */
  }
  return "dark";
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function resolve(value: Theme): ResolvedTheme {
  return value === "system" ? systemTheme() : value;
}

function apply() {
  document.documentElement.classList.toggle("dark", resolve(theme) === "dark");
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTheme(next: Theme) {
  theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage unavailable */
  }
  apply();
  emit();
}

export function toggleTheme() {
  setTheme(resolve(theme) === "dark" ? "light" : "dark");
}

window.matchMedia(DARK_QUERY).addEventListener("change", () => {
  if (theme === "system") {
    apply();
    emit();
  }
});

apply();

export function useTheme() {
  const current = useSyncExternalStore(
    subscribe,
    () => theme,
    () => theme,
  );

  return {
    theme: current,
    resolvedTheme: resolve(current),
    setTheme,
    toggleTheme,
  };
}
