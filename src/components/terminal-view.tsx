import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { closeShell, openShell, resizeShell, writeShell } from "@/api";
import { useTheme } from "@/hooks/use-theme";
import { agentErrorMessage } from "@/lib/agent-error";
import { TERMINAL_EVENT, type TerminalEvent } from "@/types";
import "@xterm/xterm/css/xterm.css";

export type SessionState =
  | { status: "opening" }
  | { status: "open" }
  | { status: "closed"; exitCode: number | null }
  | { status: "error"; error: string };

type Props = {
  sessionId: string;
  onStateChange: (state: SessionState) => void;
  reopenNonce: number;
};

const DARK = {
  background: "#0f0f0f",
  foreground: "#ededed",
  cursor: "#ededed",
  selectionBackground: "#333333",
  black: "#0f0f0f",
  brightBlack: "#777777",
  white: "#bbbbbb",
  brightWhite: "#ededed",
};

const LIGHT = {
  background: "#ffffff",
  foreground: "#1a1a1a",
  cursor: "#1a1a1a",
  selectionBackground: "#d4d4d4",
  black: "#1a1a1a",
  brightBlack: "#888888",
  white: "#555555",
  brightWhite: "#1a1a1a",
};

function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decode(data: string): Uint8Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function TerminalView({ sessionId, onStateChange, reopenNonce }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const { resolvedTheme } = useTheme();
  const [ready, setReady] = useState(false);

  // Keep the latest callback without making it a dependency of the session
  // effect — re-running that would tear down the shell on every render.
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      fontFamily:
        '"Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 13,
      cursorBlink: true,
      convertEol: false,
      scrollback: 10000,
      allowProposedApi: true,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();
    termRef.current = term;
    setReady(true);

    let disposed = false;
    let opened = false;

    const unlisten = listen<TerminalEvent>(TERMINAL_EVENT, ({ payload }) => {
      if (payload.session_id !== sessionId) return;

      if (payload.kind === "Output") {
        term.write(decode(payload.data));
      } else {
        onStateChangeRef.current({ status: "closed", exitCode: payload.exit_code });
        term.write("\r\n\x1b[2m[session closed]\x1b[0m\r\n");
      }
    });

    const input = term.onData((data) => {
      writeShell(sessionId, encode(data)).catch(() => {});
    });

    const observer = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        /* the host is not laid out yet */
      }
      if (opened) {
        resizeShell(sessionId, term.cols, term.rows).catch(() => {});
      }
    });
    observer.observe(host);

    onStateChangeRef.current({ status: "opening" });
    openShell(sessionId, term.cols, term.rows)
      .then(() => {
        if (disposed) return;
        opened = true;
        onStateChangeRef.current({ status: "open" });
        term.focus();
      })
      .catch((err: unknown) => {
        if (disposed) return;
        const error = agentErrorMessage(err);
        onStateChangeRef.current({ status: "error", error });
        term.write(`\r\n\x1b[31m${error}\x1b[0m\r\n`);
      });

    return () => {
      disposed = true;
      observer.disconnect();
      input.dispose();
      unlisten.then((off) => off()).catch(() => {});
      closeShell(sessionId).catch(() => {});
      term.dispose();
      termRef.current = null;
      setReady(false);
    };
  }, [sessionId, reopenNonce]);

  useEffect(() => {
    if (!ready || !termRef.current) return;
    termRef.current.options.theme = resolvedTheme === "dark" ? DARK : LIGHT;
  }, [resolvedTheme, ready]);

  return <div ref={hostRef} className="h-full w-full" />;
}
