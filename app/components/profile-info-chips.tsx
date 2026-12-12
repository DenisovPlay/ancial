'use client';

import Link from 'next/link';

import { useAuth } from '../context/AuthContext';
import { getCountryName } from '../lib/countries';
import { formatBirthday, interestIcon, interestLabel, languageLabel, type ProfileInfo } from '../lib/profile-fields';
import { cn } from '../lib/cn';
import { useDragScroll } from '../hooks/useDragScroll';
import Icon from './svg-icon';

const CHIP = 'flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-2.5 py-1 text-sm font-medium text-zinc-200 shadow';

/** Информация о себе в профиле: одна строка чипов без подписей + ряд интересов. Пустое не выводится. */
export default function ProfileInfoChips({ info, className }: { info?: ProfileInfo | null; className?: string }) {
  const { lang } = useAuth();
  const interestsRef = useDragScroll({ speed: 2 });
  if (!info) return null;

  const locale = lang?.langname || 'ru';
  const location = [info.city, info.country ? getCountryName(info.country, locale) || info.country : '']
    .filter((part) => part && String(part).trim())
    .join(', ');
  const languages = (info.languages ?? []).map((code) => languageLabel(code, lang)).join(', ');
  const interests = info.interests ?? [];
  const hasFacts = Boolean(info.birthday || location || info.work || languages);

  if (!hasFacts && interests.length === 0) return null;

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-1.5', className)}>
      {hasFacts ? (
        <div className="flex flex-wrap gap-1.5">
          {info.birthday ? (
            <span className={cn(CHIP, info.birthday.is_today && 'border-purple-500/60 bg-purple-600/30')}>
              <Icon name="IC-cake" className={cn('h-4 w-4', info.birthday.is_today ? 'fill-purple-300' : 'fill-zinc-300')} />
              {formatBirthday(info.birthday, lang)}
            </span>
          ) : null}
          {location ? (
            <span className={CHIP}>
              <Icon name="IC-location" className="h-4 w-4 fill-zinc-300" />
              {location}
            </span>
          ) : null}
          {info.work ? (
            <span className={cn(CHIP, 'max-w-full')}>
              <Icon name="IC-briefcase" className="h-4 w-4 shrink-0 fill-zinc-300" />
              <span className="truncate">{info.work}</span>
            </span>
          ) : null}
          {languages ? (
            <span className={CHIP}>
              <Icon name="IC-globe" className="h-4 w-4 fill-zinc-300" />
              {languages}
            </span>
          ) : null}
        </div>
      ) : null}

      {interests.length > 0 ? (
        <div ref={interestsRef} className="drag-scroll viewport flex w-full flex-nowrap overflow-x-auto">
          <div className="flex shrink-0 flex-row flex-nowrap gap-1.5">
            {interests.map((key) => (
              <Link
                key={key}
                href={`/friends?interest=${encodeURIComponent(key)}`}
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
  );
}
