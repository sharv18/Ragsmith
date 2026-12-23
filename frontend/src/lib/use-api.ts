import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/** GET `path`; `reload` refetches. Stale responses for an earlier path are ignored. */
export function useApi<T>(path: string) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>({ path });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    api<T>(path).then(
      (data) => current && setResult({ path, data }),
      (error: Error) => current && setResult({ path, error: error.message }),
    );
    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fresh = result.path === path ? result : { data: undefined, error: undefined };
  return { data: fresh.data, error: fresh.error, reload };
}
