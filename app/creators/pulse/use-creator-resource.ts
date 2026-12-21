'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';

type Result<T> = { scope: string; state: 'ready'; data: T } | { scope: string; state: 'error' };

/** A successful empty response is distinct from a failed request. Ignore late replies after account changes or retries. */
export function useCreatorResource<T>(request: () => Promise<T>) {
  const { isAuthenticated, user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const scope = isAuthenticated ? JSON.stringify([user?.id, attempt]) : null;
  const [result, setResult] = useState<Result<T>>();
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (scope === null) return;
    let active = true;
    void request()
      .then((data) => { if (active) setResult({ scope, state: 'ready', data }); })
      .catch(() => { if (active) setResult({ scope, state: 'error' }); });
    return () => { active = false; };
  }, [request, scope]);

  const current = result?.scope === scope ? result : undefined;
  return {
    data: current?.state === 'ready' ? current.data : null,
    failed: current?.state === 'error',
    loading: scope !== null && !current,
    reload,
  };
}
