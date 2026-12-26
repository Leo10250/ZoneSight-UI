import { useEffect, useState } from "react";
import type { ZodType } from "zod";
import { useApi, errorMessage } from "../api";

export function useResource<T>(path: string, schema: ZodType<T>) {
  const { request } = useApi();
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request(path, { signal: controller.signal })
      .then((r) => r.json())
      .then((value) => {
        if (!controller.signal.aborted)
          setResult({ path, data: schema.parse(value) });
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setResult({ path, error: errorMessage(err) });
      });
    return () => controller.abort();
  }, [path, schema, revision, request]);
  function reload() {
    setResult(undefined);
    refresh((n) => n + 1);
  }
  return { ...(result?.path === path ? result : {}), reload };
}
