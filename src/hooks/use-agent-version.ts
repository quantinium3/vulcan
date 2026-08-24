import { useCallback, useEffect, useState } from "react";
import { getAgentVersion } from "@/api";
import { useConnection } from "@/hooks/use-connection";

export function useAgentVersion() {
  const { status, activeId } = useConnection();
  const [version, setVersion] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    getAgentVersion()
      .then((result) => {
        if (!cancelled) setVersion(result.version);
      })
      .catch(() => {
        if (!cancelled) setVersion(null);
      });

    return () => {
      cancelled = true;
    };
  }, [status.state, activeId, nonce]);

  return { version, refresh };
}
