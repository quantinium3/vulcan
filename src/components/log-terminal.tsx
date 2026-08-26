import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { useTheme } from "@/hooks/use-theme";
import "@xterm/xterm/css/xterm.css";

export type LogTerminalHandle = {
  writeLine: (text: string) => void;
  notice: (text: string) => void;
  clear: () => void;
};

type Props = {
  ref?: Ref<LogTerminalHandle>;
};

const DARK = { background: "#0f0f0f", foreground: "#ededed" };
const LIGHT = { background: "#ffffff", foreground: "#1a1a1a" };

/**
 * A read-only log pane backed by xterm. Container output is raw bytes from
 * someone else's process and is full of ANSI escapes — a <pre> would print
 * them as garbage, and this renders them as the colours they are.
 */
export function LogTerminal({ ref }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const { resolvedTheme } = useTheme();

  useImperativeHandle(ref, () => ({
    writeLine: (text: string) => termRef.current?.writeln(text),
    notice: (text: string) => termRef.current?.writeln(`\x1b[2m── ${text} ──\x1b[0m`),
    clear: () => termRef.current?.clear(),
  }));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      fontFamily: '"Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 12,
      scrollback: 20000,
      disableStdin: true,
      cursorStyle: "bar",
      cursorInactiveStyle: "none",
      convertEol: true,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();
    termRef.current = term;

    const observer = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        /* not laid out yet */
      }
    });
    observer.observe(host);

    return () => {
      observer.disconnect();
      term.dispose();
      termRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!termRef.current) return;
    termRef.current.options.theme = resolvedTheme === "dark" ? DARK : LIGHT;
  }, [resolvedTheme]);

  return <div ref={hostRef} className="h-full w-full" />;
}
