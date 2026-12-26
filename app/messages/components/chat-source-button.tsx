'use client';

import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';

export default function ChatSourceButton({ messageId, onOpenMessage }: {
  messageId: number;
  onOpenMessage: (id: number) => void;
}) {
  const { lang } = useAuth();
  const label = lang?.chat_open_source_message || 'Перейти к сообщению';
  if (!Number.isSafeInteger(messageId) || messageId <= 0) return null;

  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={() => onOpenMessage(messageId)}
      className={cn(
        'glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.6] hover:[--glass-alpha:1]',
        'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-white',
      )}
    >
      <Icon name="IC-chats" className="h-5 w-5 fill-zinc-100" />
    </button>
  );
}
