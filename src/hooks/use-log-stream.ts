import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { cancelLogStream } from "@/api";
import { LOG_STREAM_EVENT, type LogStreamEvent } from "@/types";

export type Frame = { event: string; data: string };

type Options = {
  /** Called for every SSE frame, in order. */
  onFrame: (frame: Frame) => void;
  /** Called when the stream ends, with whatever stderr said. */
  onClosed?: (reason: string | null) => void;
};

/**
 * Owns one agent SSE connection. The agent replays the backlog and then holds
 * the connection open for live lines, so this subscribes once and never polls.
 */
export function useLogStream({ onFrame, onClosed }: Options) {
  const [streamId, setStreamId] = useState<string | null>(null);
  const idRef = useRef<string | null>(null);

  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  useEffect(() => {
    const unlisten = listen<LogStreamEvent>(LOG_STREAM_EVENT, ({ payload }) => {
      if (payload.stream_id !== idRef.current) return;

      if (payload.kind === "Frame") {
        onFrameRef.current({ event: payload.event, data: payload.data });
      } else {
        idRef.current = null;
        setStreamId(null);
        onClosedRef.current?.(payload.reason);
      }
    });

    return () => {
      unlisten.then((off) => off()).catch(() => {});
    };
  }, []);

  const stop = useCallback(async () => {
    const current = idRef.current;
    idRef.current = null;
    setStreamId(null);
    if (current) await cancelLogStream(current).catch(() => {});
  }, []);

  const start = useCallback(
    async (open: (streamId: string) => Promise<void>) => {
      const current = idRef.current;
      if (current) await cancelLogStream(current).catch(() => {});

      const id = crypto.randomUUID();
      idRef.current = id;
      setStreamId(id);
      await open(id);
    },
    [],
  );

  useEffect(() => {
    return () => {
      const current = idRef.current;
      idRef.current = null;
      if (current) cancelLogStream(current).catch(() => {});
    };
  }, []);

  return { streamId, running: streamId !== null, start, stop };
}
