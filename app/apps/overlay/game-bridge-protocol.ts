import type { GameAccessScope } from '../../lib/api-v2';

export type GameDataAction = 'identity' | 'auth.code' | 'achievements.list' | 'achievements.earn';
export type BridgeRequest =
  | { id: string; action: 'request-access'; scopes: GameAccessScope[] }
  | { id: string; action: GameDataAction; scope: GameAccessScope; arguments: Record<string, unknown> };

export function readBridgeRequestId(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id } = raw as Record<string, unknown>;
  return typeof id === 'string' && /^[A-Za-z0-9._-]{1,48}$/.test(id) ? id : null;
}

export function parseBridgeRequest(raw: unknown, enabledScopes: readonly GameAccessScope[]): BridgeRequest | null {
  const id = readBridgeRequestId(raw);
  if (!id) return null;
  const request = raw as Record<string, unknown>;
  const action = request.action;
  if (action === 'request-access') {
    const enabled = new Set(enabledScopes);
    if (!Array.isArray(request.scopes) || !request.scopes.length || request.scopes.length > 3
      || request.scopes.some((scope) => (scope !== 'player_id' && scope !== 'player_login' && scope !== 'achievements') || !enabled.has(scope))
      || !enabled.has('player_id')) return null;
    return { id, action, scopes: [...new Set<GameAccessScope>(['player_id', ...request.scopes])] };
  }
  if (action === 'identity' && enabledScopes.includes('player_id')) return { id, action, scope: 'player_id', arguments: {} };
  if (action === 'auth.code' && enabledScopes.includes('player_login') && typeof request.challenge === 'string'
    && /^[A-Za-z0-9_-]{43}$/.test(request.challenge)) {
    return { id, action, scope: 'player_login', arguments: { challenge: request.challenge } };
  }
  if (action === 'achievements.list' && enabledScopes.includes('achievements')) {
    return { id, action, scope: 'achievements', arguments: {} };
  }
  if (action === 'achievements.earn' && enabledScopes.includes('achievements') && typeof request.key === 'string'
    && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(request.key)) {
    return { id, action, scope: 'achievements', arguments: { key: request.key } };
  }
  return null;
}

export function acceptsBridgeEnvelope(event: Pick<MessageEvent, 'source' | 'origin' | 'data'>, frame: Window | null,
  firstPartyOrigin: string, marker: string): event is typeof event & { data: Record<string, unknown> } {
  if (!frame || event.source !== frame || event.origin !== firstPartyOrigin || !event.data || typeof event.data !== 'object') return false;
  return event.data.zypoBridge === 1 && event.data.marker === marker;
}

export function gameBridgeSupported(pageOrigin: string, gameOrigin: string, launchUrl: string): boolean {
  if (!/^https:\/\/(www\.)?zypo\.cc$/.test(pageOrigin)) return false;
  try {
    const launch = new URL(launchUrl);
    const origin = new URL(gameOrigin);
    if (launch.origin !== gameOrigin || origin.origin !== gameOrigin || origin.protocol !== 'https:' || origin.port) return false;
    return !['zypo.cc', 'ancial.ru', 'zeniflow.ru'].some((host) => origin.hostname === host || origin.hostname.endsWith('.' + host));
  } catch { return false; }
}
