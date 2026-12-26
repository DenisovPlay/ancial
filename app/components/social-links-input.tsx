'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import {
  detectSocialPlatform,
  formatSocialTag,
  MAX_SOCIAL_LINKS,
  normalizeSocialUrl,
  SOCIAL_PLATFORM_META,
  type SocialLink,
} from '../lib/social-links';
import SocialIcon from './social-icon';
import Icon from './svg-icon';

export function appendSocialLink(list: SocialLink[], raw: string): { next: SocialLink[]; ok: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { next: list, ok: true };
  const platform = detectSocialPlatform(trimmed) ?? 'website';
  const url = normalizeSocialUrl(platform, trimmed);
  if (!url) return { next: list, ok: false };
  const key = `${platform}|${url.toLowerCase()}`;
  if (list.some((item) => `${item.platform}|${item.url.toLowerCase()}` === key)) {
    return { next: list, ok: true };
  }
  if (list.length >= MAX_SOCIAL_LINKS) return { next: list, ok: true };
  return { next: [...list, { platform, url }], ok: true };
}

export default function SocialLinksInput({
  id = 'socials-input',
  label,
  value,
  onChange,
  draft,
  onDraftChange,
}: {
  id?: string;
  label?: string;
  value: SocialLink[];
  onChange: (next: SocialLink[]) => void;
  /** Опциональный контролируемый черновик поля (если родителю нужно учитывать его в dirty/save). */
  draft?: string;
  onDraftChange?: (next: string) => void;
}) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localDraft, setLocalDraft] = useState('');

  const newValue = draft !== undefined ? draft : localDraft;
  const setNewValue = (next: string) => {
    if (onDraftChange) onDraftChange(next);
    else setLocalDraft(next);
  };

  const detectedPlatform = detectSocialPlatform(newValue) ?? 'website';

  const handleAdd = (refocus = true) => {
    if (!newValue.trim() || value.length >= MAX_SOCIAL_LINKS) return;
    const { next, ok } = appendSocialLink(value, newValue);
    if (!ok) {
      showNote({ content: lang?.community_socials_invalid || 'Укажите корректную ссылку', type: 'error', time: 4 });
      return;
    }
    onChange(next);
    setNewValue('');
    if (refocus) inputRef.current?.focus();
  };

  const handleRemove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="relative z-10 flex w-full flex-col">
      <label htmlFor={id} className="relative z-20 pl-4 text-zinc-400">
        {label || lang?.community_socials || 'Ссылки и соцсети'}
      </label>
      <div
        onClick={() => inputRef.current?.focus()}
        className="relative z-10 -mt-3 flex min-h-12 w-full cursor-text flex-wrap items-center gap-1.5 rounded-3xl border border-zinc-600/30 bg-zinc-800/90 p-1.5"
      >
        <AnimatePresence initial={false} mode="popLayout">
          {value.map((item, index) => (
            <m.span
              key={`${item.platform}:${item.url}`}
              layout
              initial={{ opacity: 0, scale: 0.6, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.6, filter: 'blur(4px)' }}
              transition={{ type: 'spring', stiffness: 500, damping: 32, mass: 0.6 }}
              data-tip={SOCIAL_PLATFORM_META[item.platform]?.label}
              className="flex items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-700/80 py-1 pl-2 pr-1 text-sm font-medium text-white shadow"
            >
              <SocialIcon platform={item.platform} className="h-4 w-4" />
              <span className="max-w-40 truncate">{formatSocialTag(item)}</span>
              <button
                type="button"
                aria-label={lang?.delete || 'Удалить'}
                onClick={(event) => {
                  event.stopPropagation();
                  handleRemove(index);
                }}
                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition-[background-color,color,scale,transform] duration-300 hover:bg-red-500/20 hover:text-red-400 active:scale-95"
              >
                <Icon name="IC-times" className="h-3.5 w-3.5 fill-current" />
              </button>
            </m.span>
          ))}
        </AnimatePresence>

        {value.length < MAX_SOCIAL_LINKS ? (
          <div className="flex min-w-44 flex-1 items-center gap-1.5 pl-1.5 pr-0.5">
            {newValue.trim() ? (
              <span
                key={detectedPlatform}
                data-tip={SOCIAL_PLATFORM_META[detectedPlatform]?.label}
                className="flex shrink-0 items-center animate-micro-pop"
              >
                <SocialIcon platform={detectedPlatform} className="h-4 w-4" />
              </span>
            ) : null}
            <input
              ref={inputRef}
              id={id}
              type="text"
              value={newValue}
              onChange={(event) => setNewValue(event.target.value)}
              onBlur={() => {
                if (newValue.trim()) handleAdd(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleAdd(true);
                } else if (event.key === 'Backspace' && newValue === '' && value.length > 0) {
                  handleRemove(value.length - 1);
                }
              }}
              placeholder={value.length === 0 ? 'vk.com/..., t.me/..., youtube.com/...' : (lang?.community_socials_add || 'Добавить ссылку')}
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
            />
            {newValue.trim() ? (
              <button
                type="button"
                aria-label={lang?.community_socials_add || 'Добавить ссылку'}
                data-tip={lang?.community_socials_add || 'Добавить ссылку'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  handleAdd(true);
                }}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-purple-600 text-white transition-[background-color,scale,transform] duration-300 hover:bg-purple-500 active:scale-95"
              >
                <Icon name="IC-plus" className="h-4 w-4 fill-current" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
