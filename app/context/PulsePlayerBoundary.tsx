'use client';

import { useLivePathname as usePathname } from '../lib/use-live-pathname';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { isPlayerDisabledPath } from '../lib/player-routes';
import { IS_NATIVE_APP } from '../lib/platform';
import { useAuth } from './AuthContext';
import { PulsePlayerContext, type PulsePlayerContextValue } from './PulsePlayerContext';
import { createPulseRuntimeBridge } from './pulse-runtime-bridge';

type PulseEngine = typeof import('./PulsePlayerEngine').PulsePlayerEngine;
const pulseSection = /^\/(?:pulse|creators\/pulse)(?:\/|$)/;

function ActivePulseBoundary({ children, pathname }: { children: ReactNode; pathname: string | null }) {
  const { isAuthenticated } = useAuth();
  const [Engine, setEngine] = useState<PulseEngine | null>(null);
  const [live, setLive] = useState<PulsePlayerContextValue>();
  const loading = useRef<Promise<unknown> | null>(null);
  const active = useRef(true);
  const [requests, request] = useState(0);
  const [bridge] = useState(() => createPulseRuntimeBridge(() => {
    request((count) => count + 1);
    return true;
  }, console.error));

  useEffect(() => {
    active.current = true;
    bridge.activate();
    return () => {
      active.current = false;
      bridge.deactivate();
    };
  }, [bridge]);

  // Keep device sync for signed-in users and native startup. Other guest pages
  // request the engine only when a route or interaction actually needs it.
  const eager = isAuthenticated || IS_NATIVE_APP || pulseSection.test(pathname ?? '');
  useEffect(() => {
    if ((!eager && requests === 0) || loading.current) return;
    loading.current = import('./PulsePlayerEngine').then(({ PulsePlayerEngine }) => {
      if (active.current) setEngine(() => PulsePlayerEngine);
    }).catch((error: unknown) => {
      loading.current = null;
      bridge.settle();
      console.error('Failed to load Pulse player', error);
    });
  }, [bridge, eager, requests]);

  useEffect(() => {
    if (live) bridge.settle(live);
  }, [bridge, live]);

  const context = useMemo(() => ({ live, pending: bridge.pending }), [bridge, live]);
  return (
    <PulsePlayerContext.Provider value={context}>
      {children}
      {Engine ? <Engine publish={setLive} /> : null}
    </PulsePlayerContext.Provider>
  );
}

/** Keep a single engine across normal navigation; retain the existing shutdown on cinema/pay/redirect. */
export default function PulsePlayerBoundary({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isPlayerDisabledPath(pathname)) return <>{children}</>;
  return <ActivePulseBoundary pathname={pathname}>{children}</ActivePulseBoundary>;
}
