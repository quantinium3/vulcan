import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { runBuild } from "@/api";
import { agentErrorMessage } from "@/lib/agent-error";
import { BUILD_OUTPUT_EVENT, type BuildOutputEvent, type Chunk } from "@/types";

export type BuildState =
  | { status: "idle" }
  | { status: "running"; step: string }
  | { status: "finished"; tag: string; deploying: boolean }
  | { status: "failed"; error: string };

export function useBuild() {
  const [state, setState] = useState<BuildState>({ status: "idle" });
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const runId = useRef<string | null>(null);

  useEffect(() => {
    const unlisten = listen<BuildOutputEvent>(BUILD_OUTPUT_EVENT, ({ payload }) => {
      if (payload.run_id !== runId.current) return;

      switch (payload.kind) {
        case "Step":
          setState({ status: "running", step: payload.name });
          setChunks((current) => [
            ...current,
            { stream: "out", text: `\n=== ${payload.name} ===\n` },
          ]);
          break;
        case "Stdout":
          setChunks((current) => [...current, { stream: "out", text: payload.data }]);
          break;
        case "Stderr":
          setChunks((current) => [...current, { stream: "err", text: payload.data }]);
          break;
        case "Finished":
          setState({ status: "finished", tag: payload.tag, deploying: payload.deploying });
          break;
        case "Failed":
          setState({ status: "failed", error: payload.error });
          break;
      }
    });

    return () => {
      unlisten.then((off) => off()).catch(() => {});
    };
  }, []);

  const start = useCallback(async (deploymentId: string, deploy: boolean) => {
    const id = crypto.randomUUID();
    runId.current = id;
    setChunks([]);
    setState({ status: "running", step: "Starting" });

    try {
      await runBuild(id, deploymentId, deploy);
    } catch (err: unknown) {
      // The Failed event usually arrives first and carries the better message.
      setState((current) =>
        current.status === "failed"
          ? current
          : { status: "failed", error: agentErrorMessage(err) },
      );
    }
  }, []);

  const reset = useCallback(() => {
    runId.current = null;
    setChunks([]);
    setState({ status: "idle" });
  }, []);

  return { state, chunks, start, reset };
}
