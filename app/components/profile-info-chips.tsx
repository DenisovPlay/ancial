'use client';

import Link from "@/app/components/app-link";
import { useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { getCountryName } from '../lib/countries';
import { formatBirthday, formatCalendarDate, interestIcon, interestLabel, languageLabel, type ProfileInfo } from '../lib/profile-fields';
import { formatSocialTag, SOCIAL_PLATFORM_META } from '../lib/social-links';
import { cn } from '../lib/cn';
import Modal from './modal';
import SocialIcon from './social-icon';
import Icon from './svg-icon';

const CHIP = 'flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-2.5 py-1 text-sm font-medium text-zinc-200 shadow';

/**
 * Основное о человеке в шапке профиля — одна компактная строка (день рождения, город, работа)
 * и «Подробнее». Языки и интересы — только в модалке «О профиле».
 */
export default function ProfileInfoChips({ info, className }: { info?: ProfileInfo | null; className?: string }) {
  const { lang } = useAuth();
  const [open, setOpen] = useState(false);
  if (!info) return null;

  const locale = lang?.langname || 'ru';
  const location = [info.city, info.country ? getCountryName(info.country, locale) || info.country : '']
    .filter((part) => part && String(part).trim())
    .join(', ');
  const languages = (info.languages ?? []).map((code) => languageLabel(code, lang)).join(', ');
  const interests = info.interests ?? [];
  const socials = info.socials ?? [];
  const birthday = info.birthday ? formatBirthday(info.birthday, lang) : '';
  const registeredAt = formatCalendarDate(info.registered_at, lang);
  const hasMain = Boolean(birthday || location || info.work);
  const hasMore = Boolean(languages || interests.length || socials.length || registeredAt);
  if (!hasMain && !hasMore) return null;

  const rows: Array<{ icon: string; label: string; value: string; accent?: boolean; modalOnly?: boolean }> = [
    birthday ? { icon: 'IC-cake', label: lang?.birthday || 'День рождения', value: birthday, accent: info.birthday?.is_today } : null,
    location ? { icon: 'IC-location', label: lang?.profile_location || 'Город и страна', value: location } : null,
    info.work ? { icon: 'IC-briefcase', label: lang?.work_study || 'Работа / учёба', value: info.work } : null,
    languages ? { icon: 'IC-globe', label: lang?.languages || 'Языки', value: languages, modalOnly: true } : null,
    registeredAt ? { icon: 'IC-clock', label: lang?.profile_registered_at || 'Дата регистрации', value: registeredAt, modalOnly: true } : null,
  ].filter((row) => row !== null);

  return (
    <>
      <div className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-400 md:text-sm', className)}>
        {rows.filter((row) => !row.modalOnly).map((row) => (
          <span key={row.icon} className={cn('flex min-w-0 items-center gap-1 whitespace-nowrap', row.accent && 'text-purple-300')}>
            <Icon name={row.icon} className={cn('h-4 w-4 shrink-0', row.accent ? 'fill-purple-300' : 'fill-zinc-500')} />
            <span className="truncate">{row.value}</span>
          </span>
        ))}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-white active:scale-95"
        >
          {lang?.profile_about_more || 'Подробнее'}
          <Icon name="IC-chevron-right" className="h-4 w-4 shrink-0 fill-current" />
        </button>
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title={lang?.profile_about || 'О профиле'}>
        <div className="flex flex-col gap-3">
          {rows.length > 0 ? (
            <div className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/50">
              {rows.map((row) => (
                <div key={row.icon} className="flex items-center gap-3 border-b border-zinc-600/30 p-3 last:border-b-0">
                  <Icon name={row.icon} className={cn('h-6 w-6 shrink-0', row.accent ? 'fill-purple-300' : 'fill-zinc-400')} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs text-zinc-500">{row.label}</span>
                    <span className="break-words text-zinc-100">{row.value}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {socials.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="pl-1 text-sm text-zinc-500">{lang?.community_socials || 'Ссылки и соцсети'}</span>
              <div className="flex flex-wrap gap-1.5">
                {socials.map((item) => {
                  const meta = SOCIAL_PLATFORM_META[item.platform];
                  return (
                    <a
                      key={`${item.platform}:${item.url}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-tip={meta?.label || item.url}
                      className={cn(CHIP, 'cursor-pointer duration-300 hover:bg-zinc-700 hover:text-white active:scale-95')}
                    >
                      <SocialIcon platform={item.platform} className="h-4 w-4" />
                      <span className="max-w-48 truncate">{formatSocialTag(item)}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}

          {interests.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="pl-1 text-sm text-zinc-500">{lang?.interests || 'Интересы'}</span>
              <div className="flex flex-wrap gap-1.5">
                {interests.map((key) => (
                  <Link
                    key={key}
                    href={`/friends?interest=${encodeURIComponent(key)}`}
                    onClick={() => setOpen(false)}
                    className={cn(CHIP, 'cursor-pointer duration-300 hover:bg-zinc-700 active:scale-95')}
                  >
                    <Icon name={interestIcon(key)} className="h-4 w-4 fill-zinc-300" />
                    {interestLabel(key, lang)}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
