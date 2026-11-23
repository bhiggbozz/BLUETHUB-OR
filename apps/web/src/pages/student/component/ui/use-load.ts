import { useCallback, useEffect, useState } from "react";

export interface LoadState<T> {
  data: T | null;
  loading: boolean;
  error: boolean;
  reload: () => void;
}

/**
 * Minimal fetch-on-mount state for dashboard panels. Errors are surfaced as
 * `error: true` (never replaced with placeholder numbers) so each panel can
 * show an honest "couldn't load" state with a retry.
 *
 * `fetcher` must be referentially stable (declare it at module level).
 */
export function useLoad<T>(fetcher: () => Promise<T | null>): LoadState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, nonce]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(false);
    setNonce((n) => n + 1);
  }, []);

  return { data, loading, error, reload };
}
