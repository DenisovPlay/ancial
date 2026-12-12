'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { AncialAPI, getApiMessage } from './api-v2';
import { cache } from './cache.ts';

export type BlockKind = 'block' | 'ignore';
export type BlockAction = BlockKind | 'remove';

/**
 * Скрытые в этой вкладке люди (заблокировали/игнорируете только что) — чтобы посты и комментарии
 * пропадали сразу, без перезагрузки. После перезагрузки их и так не отдаёт сервер.
 */
const states = new Map<number, BlockKind>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Подтверждение блокировки: модалка в layout ждёт промис. */
type ConfirmRequest = { userId: number; name?: string; resolve: (ok: boolean) => void };
let confirmRequest: ConfirmRequest | null = null;
const confirmListeners = new Set<() => void>();
export function subscribeBlockConfirm(listener: () => void) {
  confirmListeners.add(listener);
  return () => confirmListeners.delete(listener);
}
export function getBlockConfirm() {
  return confirmRequest;
}
export function resolveBlockConfirm(ok: boolean) {
  const request = confirmRequest;
  confirmRequest = null;
  confirmListeners.forEach((listener) => listener());
  request?.resolve(ok);
}
function askBlockConfirm(userId: number, name?: string) {
  confirmRequest?.resolve(false);
  return new Promise<boolean>((resolve) => {
    confirmRequest = { userId, name, resolve };
    confirmListeners.forEach((listener) => listener());
  });
}

export function setLocalBlockState(userId: number, state: BlockKind | null) {
  if (!userId) return;
  if (state) states.set(userId, state);
  else states.delete(userId);
  emit();
}

export function getLocalBlockState(userId: number | string | null | undefined): BlockKind | null {
  return states.get(Number(userId) || 0) ?? null;
}

/** true — посты и комментарии этого человека скрыть. */
export function useIsUserHidden(userId: number | string | null | undefined) {
  const id = Number(userId) || 0;
  useSyncExternalStore(subscribe, () => version, () => 0);
  return id > 0 && states.has(id);
}

/** Действие «в чёрный список / игнорировать / убрать» с уведомлением о результате. */
export function useUserBlockAction() {
  const { lang } = useAuth();
  const { showNote } = useNotification();

  return useCallback(async (action: BlockAction, userId: number | string, name?: string): Promise<boolean> => {
    const id = Number(userId) || 0;
    if (!id) return false;
    if (action === 'block' && !(await askBlockConfirm(id, name))) return false;
    try {
      await AncialAPI.setUserBlock(action, id);
      setLocalBlockState(id, action === 'remove' ? null : action);
      // Список в настройках — перечитать при следующем открытии.
      cache.remove('blocks', { category: 'profile', subcategory: 'blocks' });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('ancial:user-block', { detail: { userId: id, state: action === 'remove' ? null : action } }));
      const text = action === 'block'
        ? lang?.block_done || 'Пользователь в чёрном списке'
        : action === 'ignore'
          ? lang?.ignore_done || 'Посты и комментарии скрыты'
          : lang?.block_removed || 'Ограничение снято';
      showNote({ content: text, type: 'success', time: 3 });
      return true;
    } catch (error) {
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, lang?.somethingwrong || 'Что-то пошло не так'),
        type: 'error',
        time: 4,
      });
      return false;
    }
  }, [lang, showNote]);
}
