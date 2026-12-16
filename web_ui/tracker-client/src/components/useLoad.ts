import { useEffect, useState } from 'react';

type Load<T> = { data: T; loading: boolean; error: Error | null };

/** Runs load whenever deps change; a newer request cancels the older one. */
export function useLoad<T>(initial: T, load: (signal: AbortSignal) => Promise<T> | null, deps: unknown[]): Load<T> {
  const [state, setState] = useState<Load<T>>({ data: initial, loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    const request = load(controller.signal);
    if (!request) {
      setState({ data: initial, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    request.then(
      (data) => setState({ data, loading: false, error: null }),
      (e: Error) => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error: e }));
      },
    );
    return () => controller.abort();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
