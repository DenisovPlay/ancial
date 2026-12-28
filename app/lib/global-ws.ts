import { AncialAPI } from './api-v2';
import { WS_BASE } from '../config';
import { getAuthToken } from './cache-helpers';
import { cache } from './cache.ts';

export type NetStatusState = 'hidden' | 'reconnecting';

type WsPayload = {
  community_id?: number | string;
  type?: string;
  event?: string;
  user_id?: number | string;
  sender_id?: number | string;
  dialog_id?: number | string;
  dialog_hash?: string;
  data?: WsPayloadData | null;
  [key: string]: unknown;
};

type WsPayloadData = {
  sender_id?: number | string;
  dialog_id?: number | string;
  dialog_hash?: string;
  [key: string]: unknown;
};

type PresenceListener = (userId: number, payload: WsPayload) => void;
type DialogListener = (payload?: unknown) => void;
type NetStatusListener = () => void;
type PresenceStoreListener = () => void;

export interface GlobalWSClient {
  init: () => void;
  isConnected: () => boolean;
  isReady: () => boolean;
  send: (payload: Record<string, unknown>) => void;
  subscribeDialog: (dialogId: number | string) => void;
  unsubscribeDialog: (dialogId: number | string) => void;
  subscribePost: (postId: number | string) => void;
  unsubscribePost: (postId: number | string) => void;
  subscribePresence: (userIds: Array<number | string>) => void;
  addPresenceListener: (userId: number | string, listener: PresenceListener) => void;
  removePresenceListener: (userId: number | string, listener: PresenceListener) => void;
  addGlobalPresenceListener: (listener: PresenceListener) => void;
  removeGlobalPresenceListener: (listener: PresenceListener) => void;
  getPresencePayload: (userId: number | string) => WsPayload | null;
  subscribePresenceStore: (listener: PresenceStoreListener) => () => void;
  addDialogListener: (eventName: string, listener: DialogListener) => void;
  removeDialogListener: (eventName: string, listener: DialogListener) => void;
  clearDialogListeners: () => void;
  reconnect: () => void;
  getNetStatus: () => NetStatusState;
  subscribeNetStatus: (listener: NetStatusListener) => () => void;
}

declare global {
  interface Window {
    GlobalWS?: GlobalWSClient;
  }
}

const MIN_TOKEN_LENGTH = 5;
const HEARTBEAT_INTERVAL_MS = 120_000;
const PING_INTERVAL_MS = 15_000;
const WATCHDOG_INTERVAL_MS = 5_000;
const PONG_TIMEOUT_MS = 45_000;
const MAX_PRESENCE_PAYLOADS = 1000;

let ws: WebSocket | null = null;
let token = '';
let isAuthed = false;
let authSent = false;
let reconnectAttempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let lastPongAt = 0;
let hasConnectedOnce = false;
let netStatus: NetStatusState = 'hidden';
let suppressCloseHandling = false;

const presenceListeners = new Map<number, Set<PresenceListener>>();
const globalPresenceListeners = new Set<PresenceListener>();
const eventListeners = new Map<string, Set<DialogListener>>();
const pendingSubscriptions = new Set<number>();
/** Подписки на посты со счётчиком (лента и модалка комментариев могут держать один пост). */
const pendingPostSubscriptions = new Map<number, number>();
const pendingPresence = new Set<number>();
const presencePayloads = new Map<number, WsPayload>();
const netStatusListeners = new Set<NetStatusListener>();
const presenceStoreListeners = new Set<PresenceStoreListener>();

function normalizeUserId(value: number | string) {
  const nextValue = Number.parseInt(String(value), 10);
  return Number.isFinite(nextValue) && nextValue > 0 ? nextValue : 0;
}

function getToken(): string {
  return getAuthToken();
}

function hasBrowserWebSocket() {
  return typeof window !== 'undefined' && 'WebSocket' in window;
}

function resolveWebSocketUrl() {
  return WS_BASE;
}

function emitNetStatus() {
  netStatusListeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('[GlobalWS] Net status listener failed', error);
    }
  });
}

function setNetStatus(nextStatus: NetStatusState) {
  if (netStatus === nextStatus) return;
  netStatus = nextStatus;
  emitNetStatus();
}

function emitPresenceStoreUpdate() {
  presenceStoreListeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('[GlobalWS] Presence store listener failed', error);
    }
  });
}

function notifyEvent(eventName: string, payload?: unknown) {
  if (typeof window !== 'undefined') {
    if (eventName === 'message:new') {
      const data = ((payload as WsPayload)?.data ?? payload) as WsPayloadData;
      const currentUserId = Number(cache.get<{ id?: number | string }>('user_profile', { category: 'profile' })?.id || 0);
      const senderId = Number(data?.sender_id || 0);
      const msgDialogId = Number(data?.dialog_id || (payload as WsPayload)?.dialog_id || 0);
      const msgDialogHash = String(data?.dialog_hash || (payload as WsPayload)?.dialog_hash || '');

      const activeDialogId = Number(window.__activeDialogId || 0);
      const activeDialogHash = String(window.__activeDialogHash || '');

      const isCurrentActive =
        (activeDialogId > 0 && msgDialogId > 0 && activeDialogId === msgDialogId) ||
        (activeDialogHash !== '' && msgDialogHash !== '' && activeDialogHash === msgDialogHash);

      // Увеличиваем счетчик сообщений в навигации, только если:
      // 1. Сообщение отправлено кем-то другим
      // 2. Этот диалог в данный момент НЕ открыт у пользователя
      if ((!senderId || senderId !== currentUserId) && !isCurrentActive) {
        window.dispatchEvent(
          new CustomEvent('ancial:unread_update', {
            detail: { type: 'messages', delta: 1, payload }
          })
        );
      }
    } else if (eventName === 'notification:new') {
      const data = ((payload as WsPayload)?.data ?? payload) as Record<string, unknown> | undefined;
      const replacesId = Number(data?.replaces_id ?? 0);
      // Если новое событие заменило уже существующую непрочитанную строку (группировка),
      // число непрочитанных строк не растёт.
      if (!replacesId) {
        window.dispatchEvent(
          new CustomEvent('ancial:unread_update', {
            detail: { type: 'notifications', delta: 1, payload }
          })
        );
      }
    } else if (eventName === 'notification:read') {
      const data = ((payload as WsPayload)?.data ?? payload) as Record<string, unknown> | undefined;
      if (data?.all === true || data?.cleared === true) {
        window.dispatchEvent(
          new CustomEvent('ancial:unread_update', {
            detail: { type: 'clear_notifications', payload }
          })
        );
      } else {
        const count = Number(data?.count ?? (Number(data?.id ?? 0) > 0 ? 1 : 0));
        if (count > 0) {
          window.dispatchEvent(
            new CustomEvent('ancial:unread_update', {
              detail: { type: 'notifications', delta: -count, payload }
            })
          );
        }
      }
    }
  }

  const listeners = eventListeners.get(eventName);
  if (!listeners?.size) return;

  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch (error) {
      console.error(`[GlobalWS] "${eventName}" listener failed`, error);
    }
  });
}

function getPresenceUserId(payload: WsPayload) {
  const data = payload.data && typeof payload.data === 'object' ? payload.data : null;
  const userId =
    payload.user_id ??
    (data && 'user_id' in data ? (data.user_id as number | string | undefined) : undefined) ??
    0;

  return normalizeUserId(userId);
}

function isPresenceEventName(eventName: string) {
  return (
    eventName === 'user:presence' ||
    eventName === 'presence' ||
    eventName === 'presence:update' ||
    eventName === 'presence:state'
  );
}

function stopReconnect() {
  if (!reconnectTimer) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
}

function stopHealth() {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }

  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function doHeartbeat() {
  void AncialAPI.request('/info/Ping.php', {
    method: 'POST',
    keepalive: true,
  }).catch(() => { });
}

function stopHeartbeat() {
  if (!heartbeatTimer) return;
  clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

function startHeartbeat() {
  stopHeartbeat();
  doHeartbeat();
  heartbeatTimer = setInterval(doHeartbeat, HEARTBEAT_INTERVAL_MS);
}

function sendRaw(payload: Record<string, unknown>) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;

  try {
    ws.send(JSON.stringify(payload));
  } catch (error) {
    console.error('[GlobalWS] Failed to send payload', error);
  }
}

function startHealth() {
  stopHealth();
  lastPongAt = Date.now();

  pingTimer = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      sendRaw({ type: 'ping' });
    }
  }, PING_INTERVAL_MS);

  watchdogTimer = setInterval(() => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (Date.now() - lastPongAt <= PONG_TIMEOUT_MS) return;

    try {
      ws.close();
    } catch {
      // ignore close failures
    }
  }, WATCHDOG_INTERVAL_MS);
}

function scheduleReconnect() {
  if (reconnectTimer) return;

  reconnectAttempt += 1;
  const delay = Math.min(15_000, 500 + reconnectAttempt * 800);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

function closeSocket(options?: { suppressReconnect?: boolean }) {
  stopReconnect();
  stopHealth();
  stopHeartbeat();

  if (!ws) return;

  suppressCloseHandling = Boolean(options?.suppressReconnect);

  try {
    ws.close();
  } catch {
    suppressCloseHandling = false;
  }
}

function handlePresenceEvent(payload: WsPayload) {
  const userId = getPresenceUserId(payload);
  if (!userId) return;

  presencePayloads.delete(userId);
  presencePayloads.set(userId, payload);
  if (presencePayloads.size > MAX_PRESENCE_PAYLOADS) {
    const oldest = presencePayloads.keys().next().value;
    if (oldest !== undefined) presencePayloads.delete(oldest);
  }
  emitPresenceStoreUpdate();

  presenceListeners.get(userId)?.forEach((listener) => {
    try {
      listener(userId, payload);
    } catch (error) {
      console.error('[GlobalWS] Presence listener failed', error);
    }
  });

  globalPresenceListeners.forEach((listener) => {
    try {
      listener(userId, payload);
    } catch (error) {
      console.error('[GlobalWS] Global presence listener failed', error);
    }
  });
}

function isDocumentVisible() {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
}

let visibilitySyncBound = false;

function ensureVisibilitySync() {
  if (visibilitySyncBound || typeof document === 'undefined') return;
  visibilitySyncBound = true;
  document.addEventListener('visibilitychange', () => {
    if (isAuthed) {
      sendRaw({ type: 'client:visibility', visible: isDocumentVisible() });
    }
  });
}

function flushPendingSubscriptions() {
  const visible = isDocumentVisible();
  sendRaw({ type: 'client:visibility', visible });

  pendingSubscriptions.forEach((dialogId) => {
    sendRaw({ type: 'subscribe', dialog_id: dialogId, visible });
  });

  pendingPostSubscriptions.forEach((_count, postId) => {
    sendRaw({ type: 'subscribe_post', post_id: postId });
  });

  if (pendingPresence.size > 0) {
    sendRaw({
      type: 'presence:subscribe',
      user_ids: Array.from(pendingPresence),
    });
  }
}

function handleMessage(payload: WsPayload) {
  lastPongAt = Date.now();

  switch (payload.type) {
    case 'hello': {
      if (!authSent && !isAuthed && token.length >= MIN_TOKEN_LENGTH) {
        authSent = true;
        sendRaw({ type: 'auth', token });
      }
      return;
    }
    case 'pong':
      return;
    case 'auth_ok':
      isAuthed = true;
      if (hasConnectedOnce) {
        setNetStatus('hidden');
      } else {
        hasConnectedOnce = true;
      }
      flushPendingSubscriptions();
      startHeartbeat();
      notifyEvent('auth_ok');
      return;
    case 'auth_error':
      isAuthed = false;
      authSent = false;
      return;
    case 'error':
      if (payload.code && payload.code !== 'not_authed') {
        notifyEvent('ws:error', payload);
        return;
      }
      isAuthed = false;
      authSent = false;
      try {
        ws?.close();
      } catch {
        // ignore close failures
      }
      return;
    case 'subscribed':
      notifyEvent('subscribed', payload);
      return;
    case 'call:signal':
      notifyEvent('call:signal', { data: payload });
      return;
    case 'presence':
    case 'presence:update':
    case 'presence:state':
      handlePresenceEvent(payload);
      return;
    case 'event':
      if (isPresenceEventName(String(payload.event ?? ''))) {
        handlePresenceEvent(payload);
        return;
      }

      if (payload.event) {
        notifyEvent(payload.event, payload);
      }
      return;
    default:
      return;
  }
}

function connect() {
  if (!hasBrowserWebSocket()) {
    return;
  }

  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  token = getToken();
  if (token.length < MIN_TOKEN_LENGTH) {
    return;
  }

  const socketUrl = resolveWebSocketUrl();
  if (!socketUrl) {
    return;
  }

  isAuthed = false;
  authSent = false;

  try {
    ws = new WebSocket(socketUrl);
  } catch (error) {
    console.error('[GlobalWS] Failed to create socket', error);
    scheduleReconnect();
    return;
  }

  ws.onopen = () => {
    reconnectAttempt = 0;
    stopReconnect();
    startHealth();
  };

  ws.onmessage = (event) => {
    let payload: WsPayload | null = null;

    try {
      payload = JSON.parse(event.data) as WsPayload;
    } catch {
      return;
    }

    if (payload && typeof payload === 'object') {
      handleMessage(payload);
    }
  };

  ws.onerror = (err) => {
    console.error('[GlobalWS] Socket error event:', err);
  };

  ws.onclose = (event) => {
    ws = null;
    isAuthed = false;
    authSent = false;
    stopHealth();
    stopHeartbeat();

    const shouldSuppress = suppressCloseHandling;
    suppressCloseHandling = false;

    if (!shouldSuppress) {
      const hasToken = getToken().length >= MIN_TOKEN_LENGTH;

      if (hasConnectedOnce && hasToken) {
        setNetStatus('reconnecting');
      }

      notifyEvent('ws:close');

      if (hasToken) {
        scheduleReconnect();
      }
    }
  };
}

export const globalWS: GlobalWSClient = {
  init() {
    ensureVisibilitySync();
    const nextToken = getToken();

    if (nextToken.length < MIN_TOKEN_LENGTH || !hasBrowserWebSocket()) {
      token = nextToken;
      closeSocket({ suppressReconnect: true });
      ws = null;
      isAuthed = false;
      authSent = false;
      setNetStatus('hidden');
      return;
    }

    if (token && token !== nextToken) {
      token = nextToken;
      pendingSubscriptions.clear();
      pendingPostSubscriptions.clear();
      pendingPresence.clear();
      presencePayloads.clear();
      emitPresenceStoreUpdate();
      presenceListeners.clear();
      globalPresenceListeners.clear();
      isAuthed = false;
      authSent = false;
      setNetStatus('hidden');
      closeSocket({ suppressReconnect: true });
      ws = null;
      connect();
      return;
    }

    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    connect();
  },

  isConnected() {
    return Boolean(ws) && ws?.readyState === WebSocket.OPEN;
  },

  isReady() {
    return isAuthed;
  },

  send(payload) {
    sendRaw(payload);
  },

  subscribeDialog(dialogId) {
    const normalizedId = normalizeUserId(dialogId);
    if (!normalizedId) return;

    ensureVisibilitySync();
    pendingSubscriptions.add(normalizedId);
    if (isAuthed) {
      sendRaw({ type: 'subscribe', dialog_id: normalizedId, visible: isDocumentVisible() });
    }
  },

  unsubscribeDialog(dialogId) {
    const normalizedId = normalizeUserId(dialogId);
    if (!normalizedId) return;

    pendingSubscriptions.delete(normalizedId);
    if (isAuthed) {
      sendRaw({ type: 'unsubscribe', dialog_id: normalizedId });
    }
  },

  subscribePost(postId) {
    const normalizedId = normalizeUserId(postId);
    if (!normalizedId) return;
    const count = pendingPostSubscriptions.get(normalizedId) ?? 0;
    pendingPostSubscriptions.set(normalizedId, count + 1);
    if (count === 0 && isAuthed) {
      sendRaw({ type: 'subscribe_post', post_id: normalizedId });
    }
  },

  unsubscribePost(postId) {
    const normalizedId = normalizeUserId(postId);
    if (!normalizedId) return;
    const count = pendingPostSubscriptions.get(normalizedId) ?? 0;
    if (count > 1) {
      pendingPostSubscriptions.set(normalizedId, count - 1);
      return;
    }
    pendingPostSubscriptions.delete(normalizedId);
    if (count === 1 && isAuthed) {
      sendRaw({ type: 'unsubscribe_post', post_id: normalizedId });
    }
  },

  subscribePresence(userIds) {
    const normalizedIds = userIds
      .map((userId) => normalizeUserId(userId))
      .filter(Boolean);

    if (!normalizedIds.length) return;

    normalizedIds.forEach((userId) => {
      pendingPresence.add(userId);
    });

    if (isAuthed) {
      sendRaw({ type: 'presence:subscribe', user_ids: normalizedIds });
    }
  },

  addPresenceListener(userId, listener) {
    const normalizedId = normalizeUserId(userId);
    if (!normalizedId) return;

    if (!presenceListeners.has(normalizedId)) {
      presenceListeners.set(normalizedId, new Set());
    }

    presenceListeners.get(normalizedId)?.add(listener);

    const cachedPayload = presencePayloads.get(normalizedId);
    if (!cachedPayload) return;

    queueMicrotask(() => {
      try {
        listener(normalizedId, cachedPayload);
      } catch (error) {
        console.error('[GlobalWS] Presence listener replay failed', error);
      }
    });
  },

  removePresenceListener(userId, listener) {
    const normalizedId = normalizeUserId(userId);
    const listeners = presenceListeners.get(normalizedId);
    if (!listeners) return;

    listeners.delete(listener);
    if (listeners.size === 0) {
      presenceListeners.delete(normalizedId);
    }
  },

  addGlobalPresenceListener(listener) {
    globalPresenceListeners.add(listener);
  },

  removeGlobalPresenceListener(listener) {
    globalPresenceListeners.delete(listener);
  },

  getPresencePayload(userId) {
    const normalizedId = normalizeUserId(userId);
    if (!normalizedId) return null;
    return presencePayloads.get(normalizedId) ?? null;
  },

  subscribePresenceStore(listener) {
    presenceStoreListeners.add(listener);
    return () => {
      presenceStoreListeners.delete(listener);
    };
  },

  addDialogListener(eventName, listener) {
    if (!eventName) return;

    if (!eventListeners.has(eventName)) {
      eventListeners.set(eventName, new Set());
    }

    eventListeners.get(eventName)?.add(listener);
  },

  removeDialogListener(eventName, listener) {
    if (!eventName) return;
    const listeners = eventListeners.get(eventName);
    if (!listeners) return;

    listeners.delete(listener);
    if (listeners.size === 0) {
      eventListeners.delete(eventName);
    }
  },

  clearDialogListeners() {
    eventListeners.clear();
  },

  reconnect() {
    closeSocket();
  },

  getNetStatus() {
    return netStatus;
  },

  subscribeNetStatus(listener) {
    netStatusListeners.add(listener);
    return () => {
      netStatusListeners.delete(listener);
    };
  },
};
