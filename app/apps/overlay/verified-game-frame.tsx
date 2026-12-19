'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI, AncialAPIError, type GameAccessScope } from '../../lib/api-v2';
import type { PublishedGameBridge } from '../../creators/creator-games-api';
import { acceptsBridgeEnvelope, parseBridgeRequest, readBridgeRequestId } from './game-bridge-protocol';
import GameAccess from './game-access';
import { gameOverlayFrameClass } from './game-overlay-frame';

type PendingAccess = {
  id: string;
  epoch: number;
  instance: string;
  requested: GameAccessScope[];
  existing: GameAccessScope[];
};

function newMarker(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export default function VerifiedGameFrame({
  gameId, title, url, bridge,
}: {
  gameId: number;
  title: string;
  url: string;
  bridge: PublishedGameBridge;
}) {
  const { isAuthenticated } = useAuth();
  const [marker] = useState(newMarker);
  const [prompt, setPrompt] = useState<PendingAccess | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const epoch = useRef(0);
  const instance = useRef<string | null>(null);
  const promptRequest = useRef(false);
  const rate = useRef({ since: 0, count: 0 });
  const activeRequests = useRef(new Set<string>());

  function initFrame(target?: Window | null, frameInstance?: string) {
    target?.postMessage({ zypoBridge: 1, marker, instance: frameInstance, kind: 'init' }, window.location.origin);
  }

  function reply(frameInstance: string, currentEpoch: number, id: string, result?: unknown, error?: string) {
    if (instance.current !== frameInstance || epoch.current !== currentEpoch) return;
    frame.current?.contentWindow?.postMessage({
      zypoBridge: 1, marker, instance: frameInstance, kind: 'result', epoch: currentEpoch, id, result, error,
    }, window.location.origin);
  }

  const process = useEffectEvent(async (event: MessageEvent) => {
    if (!acceptsBridgeEnvelope(event, frame.current?.contentWindow ?? null, window.location.origin, marker)) return;
    const message = event.data;
    const windowAtRequest = frame.current?.contentWindow;
    const frameInstance = message.instance;
    if (typeof frameInstance !== 'string' || !/^[a-f0-9]{32}$/.test(frameInstance)) return;
    if (message.kind === 'ready') {
      if (instance.current !== frameInstance) {
        instance.current = frameInstance;
        epoch.current = 0;
        activeRequests.current.clear();
        setPrompt(null);
      }
      initFrame(windowAtRequest, frameInstance);
      return;
    }
    if (instance.current !== frameInstance) return;
    const currentEpoch = message.epoch;
    if (typeof currentEpoch !== 'number' || !Number.isSafeInteger(currentEpoch) || currentEpoch < 1) return;
    if (message.kind === 'reset' && currentEpoch > epoch.current) {
      epoch.current = currentEpoch;
      activeRequests.current.clear();
      setPrompt(null);
      return;
    }
    if (message.kind !== 'request' || currentEpoch !== epoch.current) return;
    const id = readBridgeRequestId(message.request);
    if (!id) return;
    const now = Date.now();
    if (now - rate.current.since > 10_000) rate.current = { since: now, count: 0 };
    if (++rate.current.count > 30 || activeRequests.current.size >= 2) {
      reply(frameInstance, currentEpoch, id, undefined, 'rate_limited');
      return;
    }
    const request = parseBridgeRequest(message.request, bridge.scopes);
    if (!request) {
      reply(frameInstance, currentEpoch, id, undefined, 'unsupported_request');
      return;
    }
    if (!isAuthenticated) {
      reply(frameInstance, currentEpoch, request.id, undefined, 'not_authenticated');
      return;
    }
    const key = `${frameInstance}:${currentEpoch}:${request.id}`;
    if (activeRequests.current.has(key)) return;
    activeRequests.current.add(key);
    try {
      if (request.action === 'request-access') {
        const enabled = new Set(bridge.scopes);
        const existing = (await AncialAPI.gameAccess(gameId)).scopes.filter(scope => enabled.has(scope));
        if (frame.current?.contentWindow !== windowAtRequest || epoch.current !== currentEpoch || instance.current !== frameInstance) return;
        const granted = new Set(existing);
        if (request.scopes.every(scope => granted.has(scope))) {
          reply(frameInstance, currentEpoch, request.id, { scopes: existing });
        } else if (promptRequest.current) {
          reply(frameInstance, currentEpoch, request.id, undefined, 'permission_prompt_already_shown');
        } else {
          // One prompt per top-level game view, even if the embedded app reloads
          // after a denial. An explicit revisit can request permission again.
          promptRequest.current = true;
          setPrompt({ id: request.id, epoch: currentEpoch, instance: frameInstance, requested: request.scopes, existing });
        }
        return;
      }
      const result = await AncialAPI.request<unknown>('/apps/GameData.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ ...request.arguments, action: request.action, app_id: gameId, launch_url: url }),
      });
      if (frame.current?.contentWindow === windowAtRequest) reply(frameInstance, currentEpoch, request.id, result);
    } catch (error) {
      const status = error instanceof AncialAPIError ? error.status : 0;
      const code = status === 401 ? 'not_authenticated' : status === 403 ? 'permission_denied'
        : status === 409 ? 'conflict' : status === 429 ? 'rate_limited' : 'unavailable';
      if (frame.current?.contentWindow === windowAtRequest) reply(frameInstance, currentEpoch, request.id, undefined, code);
    } finally {
      activeRequests.current.delete(key);
    }
  });

  useEffect(() => {
    const listener = (event: MessageEvent) => { void process(event); };
    window.addEventListener('message', listener);
    return () => { window.removeEventListener('message', listener); };
  }, []);

  return <>
    <iframe ref={frame} title={title} src={`/api/V2/apps/GameBridgeFrame.php?id=${gameId}#${marker}`}
      onLoad={() => initFrame(frame.current?.contentWindow)}
      sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" allowFullScreen
      className={gameOverlayFrameClass} />
    {prompt ? <GameAccess key={`${prompt.epoch}:${prompt.id}`} gameId={gameId} gameTitle={title} siteUrl={url}
      requestedScopes={prompt.requested} existingScopes={prompt.existing}
      onDismiss={(scopes) => {
        setPrompt(null);
        if (scopes) reply(prompt.instance, prompt.epoch, prompt.id, { scopes });
        else reply(prompt.instance, prompt.epoch, prompt.id, undefined, 'permission_denied');
      }} /> : null}
  </>;
}
