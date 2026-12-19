'use client';

import dynamic from 'next/dynamic';
import { useState, useSyncExternalStore } from 'react';

import { useAuth } from '../context/AuthContext';
import { getBlockConfirm, resolveBlockConfirm, subscribeBlockConfirm } from '../lib/user-blocks';
import Icon from './svg-icon';

const Modal = dynamic(() => import('./modal'), { ssr: false });

/** Подтверждение «В чёрный список» — одна на всё приложение (в layout). */
export default function BlockConfirmModal() {
  const { lang } = useAuth();
  const request = useSyncExternalStore(subscribeBlockConfirm, getBlockConfirm, () => null);
  const [mounted, setMounted] = useState(false);
  if (request && !mounted) {
    setMounted(true);
  }
  if (!mounted) return null;

  return (
    <Modal isOpen={Boolean(request)} onClose={() => resolveBlockConfirm(false)} title={lang?.block_confirm_title || 'Добавить в чёрный список?'}>
      <div className="flex flex-col gap-3">
        <span className="text-zinc-300">
          {(lang?.block_confirm_text || 'Вы не будете видеть друг друга, а {name} удалится из друзей.')
            .split('{name}')
            .flatMap((part, index) => (index === 0 ? [part] : [<b key={index} className="text-zinc-100">{request?.name || ''}</b>, part]))}
        </span>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => resolveBlockConfirm(false)}
            className="h-10 cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-700 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95"
          >
            {lang?.cancel || 'Отмена'}
          </button>
          <button
            type="button"
            onClick={() => resolveBlockConfirm(true)}
            className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-zinc-700 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95"
          >
            <Icon name="IC-block" className="h-5 w-5 fill-white" />
            {lang?.block_user || 'В чёрный список'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
