import { useCallback, useEffect, useRef, useState } from "react";
import { deleteParameter, getParameter, listParameters, putParameter } from "@/api";
import type { ParametersState } from "@/components/parameters-card";
import type { SaveInput } from "@/components/parameter-sheet";
import { useConnection } from "@/hooks/use-connection";
import { toAgentFailure } from "@/lib/agent-error";

export function useParameters() {
  const { status, activeId } = useConnection();
  const [state, setState] = useState<ParametersState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;

    try {
      const parameters = await listParameters();
      if (generation.current === mine) setState({ status: "ready", parameters });
    } catch (err: unknown) {
      if (generation.current === mine) setState(toAgentFailure(err));
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
  }, [load, status.state, activeId]);

  const read = useCallback(async (key: string, decrypt: boolean) => {
    const detail = await getParameter(key, decrypt);
    return detail.value;
  }, []);

  const save = useCallback(
    async (input: SaveInput) => {
      await putParameter(input.key, input.value, input.encrypted);
      await load();
    },
    [load],
  );

  const remove = useCallback(
    async (key: string) => {
      await deleteParameter(key);
      await load();
    },
    [load],
  );

  return { state, refreshing, refresh, read, save, remove };
}
