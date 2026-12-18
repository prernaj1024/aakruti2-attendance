"use client";

import { useCallback, useEffect, useState } from "react";
import type { Messages } from "@aakruti/i18n";
import { api } from "./api-client";
import { errorMessage } from "./errors";

/**
 * Loads `/api/v1{path}` and reloads whenever the path changes. A null path
 * waits (nothing to load yet). `reload()` fetches again after a change.
 */
export function useApiData<T>(t: Messages, path: string | null, debounceMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setLoading(false);
    }
  }, [path, t]);

  useEffect(() => {
    const id = setTimeout(() => void load(), debounceMs);
    return () => clearTimeout(id);
  }, [load, debounceMs]);

  return { data, error, loading, reload: load, setData };
}
