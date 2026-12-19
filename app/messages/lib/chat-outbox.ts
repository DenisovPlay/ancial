import type { DialogMessage } from './messages-shared';

export type ChatSendPayload = {
  client_token: string;
  di_id: number;
  message: string;
  media_ids?: number[];
  reply_to?: number;
};

export type QueuedChatSend = {
  payload: ChatSendPayload;
  optimistic: DialogMessage;
  phase: 'sending' | 'failed';
};

type ChatOutbox = Record<string, QueuedChatSend>;

export function allocateChatSendIdentity(previousId: number) {
  const id = Math.max(Date.now(), previousId + 1);
  const token = globalThis.crypto?.randomUUID?.() ?? `m${id.toString(36)}_${Math.random().toString(36).slice(2)}`.padEnd(24, '0');
  return { id, token, timestamp: new Date(id).toISOString() };
}

const storageKey = (userId: number) => `zypo.chat-outbox.v1:${userId}`;

export function readChatOutbox(session: Pick<Storage, 'getItem'>, userId: number): ChatOutbox {
  try {
    const queue: unknown = JSON.parse(session.getItem(storageKey(userId)) ?? '[]');
    if (!Array.isArray(queue)) return {};
    return Object.fromEntries(queue.flatMap((entry: Partial<QueuedChatSend> | null) => {
      const payload = entry?.payload;
      const optimistic = entry?.optimistic;
      if (!payload || !optimistic || !/^[A-Za-z0-9_-]{16,64}$/.test(payload.client_token) ||
        optimistic.client_token !== payload.client_token || typeof payload.message !== 'string' ||
        !(payload.di_id > 0) || Number(optimistic.sender_id) !== userId) return [];
      // A request from the previous page might have reached the server. Don't retry automatically.
      return [[payload.client_token, { payload, optimistic, phase: 'failed' }]];
    }));
  } catch {
    return {};
  }
}

export function writeChatOutbox(session: Pick<Storage, 'setItem' | 'removeItem'>, userId: number, entries: ChatOutbox) {
  try {
    const local = Object.values(entries).filter(entry => Number(entry.optimistic.sender_id) === userId);
    if (local.length) session.setItem(storageKey(userId), JSON.stringify(local));
    else session.removeItem(storageKey(userId));
  } catch {
    // Private browsing or a full quota: keep pending sends in memory for this page.
  }
}
