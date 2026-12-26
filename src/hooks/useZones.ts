import { useCallback, useEffect, useState } from "react";
import { ApiError, errorMessage, useApi } from "../api";
import { zoneSchema, type Zone } from "../types/zone";

const schema = zoneSchema.array();
async function readZones(response: Response) {
  const zones = schema.parse(await response.json());
  return { zones, tag: response.headers.get("etag") };
}

export function useZones(locked = false) {
  const { request } = useApi();
  const [data, setData] = useState<Awaited<
    ReturnType<typeof readZones>
  > | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (locked || data) return;
    const abort = new AbortController();
    request("/zones", {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
    })
      .then(readZones)
      .then((result) => {
        if (!abort.signal.aborted) {
          setData(result);
          setError("");
        }
      })
      .catch((err) => {
        if (!abort.signal.aborted) setError(errorMessage(err));
      });
    return () => abort.abort();
  }, [revision, request, locked, data]);
  const reload = useCallback(() => {
    setData(null);
    setConflict(false);
    setError("");
    refresh((v) => v + 1);
  }, []);
  async function save(next: Zone[]) {
    if (!data || saving) return false;
    setSaving(true);
    const signal = AbortSignal.timeout(10000);
    try {
      const result = await request("/zones", {
        method: "PUT",
        signal,
        body: JSON.stringify(next),
        headers: {
          "Content-Type": "application/json",
          ...(data.tag ? { "If-Match": data.tag } : {}),
        },
      });
      setData(await readZones(result));
      setError("");
      return true;
    } catch (err) {
      setConflict(err instanceof ApiError && err.status === 412);
      setError(
        signal.aborted
          ? "The server took too long to confirm the save. Your draft is still here. Retry to check for changes."
          : errorMessage(err),
      );
      return false;
    } finally {
      setSaving(false);
    }
  }
  return {
    zones: data?.zones ?? [],
    loaded: data !== null,
    version: data?.tag,
    conflict,
    error,
    saving,
    save,
    reload,
    clearError: () => setError(""),
  };
}
