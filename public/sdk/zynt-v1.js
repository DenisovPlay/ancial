/* ZYNT Game SDK v1. Load and initialize in the game document before window.load. */
(function (root) {
  'use strict';

  const origins = new Set(['https://zypo.cc', 'https://www.zypo.cc']);
  const capabilities = new Set(['player_id', 'player_login', 'achievements']);
  const standardTimeout = 9000;
  const consentTimeout = 120000;
  const maxPending = 2;

  class ZyntError extends Error {
    constructor(code) {
      super(code);
      this.name = 'ZyntError';
      this.code = code;
    }
  }

  function createClient({ onConnected, onDisconnected } = {}) {
    let port = null;
    let connected = false;
    let destroyed = false;
    let handshakeTimer;
    let sequence = 0;
    const pending = new Map();
    const waiting = new Set();
    const canConnect = root.parent !== root && typeof root.MessageChannel === 'function';

    const fail = code => Promise.reject(new ZyntError(code));

    function drop(code) {
      root.clearTimeout(handshakeTimer);
      if (port) {
        port.onmessage = port.onmessageerror = null;
        port.close();
        port = null;
      }
      const wasConnected = connected;
      connected = false;
      for (const task of pending.values()) {
        root.clearTimeout(task.timer);
        task.reject(new ZyntError(code));
      }
      pending.clear();
      for (const task of waiting) {
        root.clearTimeout(task.timer);
        task.reject(new ZyntError(code));
      }
      waiting.clear();
      if (wasConnected) onDisconnected?.(code);
    }

    function onReady(event) {
      if (destroyed || port || event.source !== root.parent || !origins.has(event.origin)
          || event.data?.zypoGame !== 1 || event.data.kind !== 'ready') return;
      let channel;
      try {
        channel = new root.MessageChannel();
        const activePort = channel.port1;
        port = activePort;
        port.onmessage = ({ data }) => {
          if (port !== activePort || data?.zypoGame !== 1) return;
          if (!connected && data.kind === 'connected') {
            root.clearTimeout(handshakeTimer);
            connected = true;
            for (const task of waiting) {
              root.clearTimeout(task.timer);
              task.resolve();
            }
            waiting.clear();
            onConnected?.();
            return;
          }
          if (!connected || data.kind !== 'result' || typeof data.id !== 'string') return;
          const task = pending.get(data.id);
          if (!task) return;
          pending.delete(data.id);
          root.clearTimeout(task.timer);
          if (typeof data.error === 'string' && data.error) task.reject(new ZyntError(data.error));
          else task.resolve(data.result);
        };
        port.onmessageerror = () => { if (port === activePort) drop('unavailable'); };
        handshakeTimer = root.setTimeout(() => drop('unavailable'), standardTimeout);
        root.parent.postMessage({ zypoGame: 1, kind: 'connect' }, event.origin, [channel.port2]);
      } catch {
        channel?.port2.close();
        drop('unavailable');
      }
    }

    if (canConnect) root.addEventListener('message', onReady);

    function waitForConnection(timeoutMs = standardTimeout) {
      if (connected) return Promise.resolve();
      if (destroyed || !canConnect) return fail('unavailable');
      if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000) return fail('invalid_params');
      return new Promise((resolve, reject) => {
        const task = { resolve, reject, timer: root.setTimeout(() => {
          waiting.delete(task);
          reject(new ZyntError('unavailable'));
        }, timeoutMs) };
        waiting.add(task);
      });
    }

    function request(action, fields, timeout = standardTimeout) {
      if (!connected || !port) return fail('unavailable');
      if (pending.size >= maxPending) return fail('rate_limited');
      const id = 'zynt-' + ++sequence;
      return new Promise((resolve, reject) => {
        const timer = root.setTimeout(() => {
          pending.delete(id);
          reject(new ZyntError('timeout'));
        }, timeout);
        pending.set(id, { resolve, reject, timer });
        try {
          port.postMessage({ ...fields, zypoGame: 1, kind: 'request', action, id });
        } catch {
          pending.delete(id);
          root.clearTimeout(timer);
          reject(new ZyntError('unavailable'));
        }
      });
    }

    return Object.freeze({
      get connected() { return connected; },
      waitForConnection,
      requestAccess(scopes) {
        if (!Array.isArray(scopes) || scopes.length < 1 || scopes.length > 3
            || !Array.from(scopes).every(scope => capabilities.has(scope))) return fail('invalid_params');
        return request('request-access', { scopes: [...new Set(scopes)] }, consentTimeout);
      },
      getIdentity() { return request('identity'); },
      requestLoginCode(challenge) {
        if (typeof challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return fail('invalid_params');
        return request('auth.code', { challenge });
      },
      listAchievements() { return request('achievements.list'); },
      earnAchievement(key) {
        if (typeof key !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(key)) return fail('invalid_params');
        return request('achievements.earn', { key });
      },
      disconnect() {
        if (destroyed) return;
        destroyed = true;
        root.removeEventListener('message', onReady);
        drop('unavailable');
      },
    });
  }

  root.ZYNT = Object.freeze({ createClient, version: 1 });
})(window);
