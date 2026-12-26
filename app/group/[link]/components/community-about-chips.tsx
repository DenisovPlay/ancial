'use client';

import { useState } from 'react';

import Modal from '../../../components/modal';
import SocialIcon from '../../../components/social-icon';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { cn } from '../../../lib/cn';
import { IS_NATIVE_APP } from '../../../lib/platform';
import { formatCalendarDate } from '../../../lib/profile-fields';
import { formatSocialTag, SOCIAL_PLATFORM_META, type SocialLink } from '../../../lib/social-links';

const SOCIAL_PILL = 'flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 shadow transition-[background-color,color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 cursor-pointer';

/**
 * Компактная строка «О сообществе» в шапке (как ProfileInfoChips у профилей):
 * первые ссылки на соцсети с иконкой и коротким тегом + «Подробнее» с модалкой.
 */
export default function CommunityAboutChips({
  createdAt,
  description,
  socials,
  className,
}: {
  createdAt?: string | null;
  description?: string | null;
  socials?: SocialLink[] | null;
  className?: string;
}) {
  const { lang } = useAuth();
  const [open, setOpen] = useState(false);

  const items = Array.isArray(socials) ? socials : [];
  const formattedDate = formatCalendarDate(createdAt, lang);
  const trimmedDesc = (description ?? '').trim();

  if (!formattedDate && items.length === 0) return null;

  const previewSocials = items.slice(0, 3);

  const handleLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (!IS_NATIVE_APP) return;
    event.preventDefault();
    void import('../../../lib/native-browser').then(({ openExternalUrl }) => openExternalUrl(url));
  };

  return (
    <>
      <div className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-400 md:text-sm', className)}>
        {previewSocials.map((item) => {
          const tag = formatSocialTag(item);
          const meta = SOCIAL_PLATFORM_META[item.platform];
          return (
            <a
              key={`${item.platform}:${item.url}`}
              href={IS_NATIVE_APP ? item.url : `/redirect?link=${encodeURIComponent(item.url)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => handleLinkClick(event, item.url)}
              data-tip={meta?.label}
              className="flex min-w-0 items-center gap-1 whitespace-nowrap text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-white active:scale-95"
            >
              <SocialIcon platform={item.platform} />
              <span className="max-w-36 truncate">{tag}</span>
            </a>
          );
        })}

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-white active:scale-95"
        >
          {lang?.profile_about_more || 'Подробнее'}
          <Icon name="IC-chevron-right" className="h-4 w-4 shrink-0 fill-current" />
        </button>
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title={lang?.community_about || 'О сообществе'}>
        <div className="flex flex-col gap-3">
          {trimmedDesc ? (
            <div className="rounded-3xl border border-zinc-600/30 bg-zinc-800/50 p-3">
              <span className="block text-xs text-zinc-500">{lang?.description || 'Описание'}</span>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-zinc-100">{trimmedDesc}</p>
            </div>
          ) : null}

          {formattedDate ? (
            <div className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/50">
              <div className="flex items-center gap-3 p-3">
                <Icon name="IC-clock" className="h-6 w-6 shrink-0 fill-zinc-400" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-xs text-zinc-500">{lang?.community_created_at || 'Дата создания'}</span>
                  <span className="break-words text-zinc-100">{formattedDate}</span>
                </span>
              </div>
            </div>
          ) : null}

          {items.length > 0 ? (
            <div className="flex flex-col gap-3">
              <span className="pl-1 text-sm text-zinc-500">{lang?.community_socials || 'Ссылки и соцсети'}</span>
              <div className="flex flex-wrap gap-3">
                {items.map((item) => {
                  const tag = formatSocialTag(item);
                  const meta = SOCIAL_PLATFORM_META[item.platform];
                  return (
                    <a
                      key={`${item.platform}:${item.url}`}
                      href={IS_NATIVE_APP ? item.url : `/redirect?link=${encodeURIComponent(item.url)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => handleLinkClick(event, item.url)}
                      data-tip={meta?.label}
                      className={SOCIAL_PILL}
                    >
                      <SocialIcon platform={item.platform} className="h-4 w-4" />
                      <span className="max-w-48 truncate">{tag}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
