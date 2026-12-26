'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';

import SocialIcon from '../../../components/social-icon';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { sanitizeUserHtml } from '../../../lib/sanitize-html';
import {
  detectSocialPlatform,
  formatSocialTag,
  MAX_SOCIAL_LINKS,
  normalizeSocialUrl,
  SOCIAL_PLATFORM_META,
  type SocialLink,
} from '../../../lib/social-links';
import { communityErrorText } from '../lib/community-error';
import { Button, TextArea, TextInput } from './community-ui';

type Props = {
  communityId: number;
  description: string;
  link: string;
  name: string;
  socials?: SocialLink[];
  onSaved: (nextLink: string) => Promise<void>;
};

function sanitizeLink(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
}

export default function CommunitySettingsEditor({ communityId, description, link, name, socials: initialSocials = [], onSaved }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const socialInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({ desk: description, name, slnk: link });
  const [socials, setSocials] = useState<SocialLink[]>(initialSocials);
  const [newValue, setNewValue] = useState('');
  const [saving, setSaving] = useState(false);

  const detectedPlatform = detectSocialPlatform(newValue) ?? 'website';
  const valid = form.name.trim() !== '' && form.slnk.trim() !== '';
  const socialsChanged = JSON.stringify(socials) !== JSON.stringify(initialSocials) || newValue.trim() !== '';
  const dirty = form.desk !== description || form.name !== name || form.slnk !== link || socialsChanged;

  const appendSocial = (list: SocialLink[], raw: string): { next: SocialLink[]; ok: boolean } => {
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
  };

  const handleAddSocial = () => {
    if (!newValue.trim() || socials.length >= MAX_SOCIAL_LINKS) return;
    const { next, ok } = appendSocial(socials, newValue);
    if (!ok) {
      showNote({ content: lang?.community_socials_invalid || 'Укажите корректную ссылку', type: 'error', time: 4 });
      return;
    }
    setSocials(next);
    setNewValue('');
    socialInputRef.current?.focus();
  };

  const handleRemoveSocial = (index: number) => {
    setSocials((current) => current.filter((_, i) => i !== index));
  };

  const save = async () => {
    if (saving || !valid || !dirty) return;
    let nextSocials = socials;
    if (newValue.trim()) {
      const appended = appendSocial(socials, newValue);
      if (!appended.ok) {
        showNote({ content: lang?.community_socials_invalid || 'Укажите корректную ссылку', type: 'error', time: 4 });
        return;
      }
      nextSocials = appended.next;
      setSocials(nextSocials);
      setNewValue('');
    }
    setSaving(true);
    try {
      await AncialAPI.updateGroupInfo({
        gid: communityId,
        ...form,
        socials: JSON.stringify(nextSocials),
      });
      showNote({ content: lang?.community_saved || '', type: 'success', time: 4 });
      await onSaved(form.slnk);
    } catch (error) {
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-0.5" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="mb-1 flex items-center gap-3 rounded-3xl border border-amber-400/30 bg-amber-500/15 p-3 text-sm text-amber-300">
        <Icon name="IC-warning" className="h-8 w-8 shrink-0 fill-amber-400" />
        <div className="min-w-0" dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(lang?.editgroupWARN || '') }} />
      </div>
      <TextInput label={lang?.linktogroup} prefix="zypo.cc/$" value={form.slnk} onChange={(event) => setForm((current) => ({ ...current, slnk: sanitizeLink(event.target.value) }))} />
      <TextInput label={lang?.groupname} maxLength={80} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
      <TextArea label={lang?.groupdesc} maxLength={1000} value={form.desk} onChange={(event) => setForm((current) => ({ ...current, desk: event.target.value }))} />

      <div className="relative z-10 flex w-full flex-col">
        <label htmlFor="community-socials-input" className="relative z-20 pl-4 text-zinc-400">
          {lang?.community_socials || 'Ссылки и соцсети'}
        </label>
        <div
          onClick={() => socialInputRef.current?.focus()}
          className="relative z-10 -mt-3 flex min-h-12 w-full cursor-text flex-wrap items-center gap-1.5 rounded-3xl border border-zinc-600/30 bg-zinc-800/90 p-1.5"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {socials.map((item, index) => (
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
                    handleRemoveSocial(index);
                  }}
                  className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition-[background-color,color,scale,transform] duration-300 hover:bg-red-500/20 hover:text-red-400 active:scale-95"
                >
                  <Icon name="IC-times" className="h-3.5 w-3.5 fill-current" />
                </button>
              </m.span>
            ))}
          </AnimatePresence>

          {socials.length < MAX_SOCIAL_LINKS ? (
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
                ref={socialInputRef}
                id="community-socials-input"
                type="text"
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddSocial();
                  } else if (event.key === 'Backspace' && newValue === '' && socials.length > 0) {
                    handleRemoveSocial(socials.length - 1);
                  }
                }}
                placeholder={socials.length === 0 ? 'vk.com/..., t.me/..., youtube.com/...' : (lang?.community_socials_add || 'Добавить ссылку')}
                className="h-8 min-w-0 flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
              />
              {newValue.trim() ? (
                <button
                  type="button"
                  aria-label={lang?.community_socials_add || 'Добавить ссылку'}
                  data-tip={lang?.community_socials_add || 'Добавить ссылку'}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleAddSocial();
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

      <Button type="submit" className="mt-3" disabled={saving || !valid || !dirty}>{lang?.apply}</Button>
    </form>
  );
}
