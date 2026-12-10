'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../context/AuthContext';
import type { CommentReveal } from '../hooks/use-comments';
import { AncialAPI } from '../lib/api-v2';
import { useSanitizedHtml } from '../lib/use-sanitized-html';
import { formatRelativeTime } from '../lib/time';
import AccountName from './account-name';
import AppImage from './app-image';
import { Dropdown, DropdownItem } from './navigation';
import { parsePostContentToHtml } from './post-parser';
import ImageViewerModal from './image-viewer-modal';
import Icon from './svg-icon';

export interface CommentCardData {
  content: string;
  date: string;
  id: string | number;
  /** Фото комментария (URL) и его размеры. */
  img?: string | null;
  img_h?: number | null;
  img_w?: number | null;
  is_own_comment?: boolean | number | string | null;
  parent_id?: number | null;
  replies_count?: number | null;
  reply_to?: { id: number; name: string; preview: string; username: string } | null;
  user: {
    img: string;
    is_verified?: boolean | number | string | null;
    name: string;
    username: string;
  };
}

function isTrue(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/** Сколько строк показываем, пока длинный комментарий свёрнут. */
const COLLAPSED_LINES = 6;

/**
 * Карточка комментария — одна на модалку комментариев и страницу поста.
 * Действия (ответить / удалить своё / пожаловаться на чужое) собираются в меню «⋯»; если действие одно
 * (чужой комментарий без входа — только жалоба), вместо меню показывается обычная кнопка.
 */
export default function CommentCard<T extends CommentCardData>({
  comment,
  deleteLabel,
  onDelete,
  onLinkNavigate,
  reveal = null,
  nested = false,
  onNavigateToUser,
  onReply,
  onReport,
  replyLabel,
  reportLabel,
}: {
  comment: T;
  deleteLabel: string;
  onDelete: (comment: T) => void;
  /** По умолчанию — router.push; модалка сначала закрывается. */
  onLinkNavigate?: (href: string) => void;
  /** Раскрыть ветку этого комментария и прокрутить к ответу (после ответа / по ссылке). */
  reveal?: CommentReveal | null;
  /** Ответ внутри ветки: компактнее, без своей ветки. */
  nested?: boolean;
  onNavigateToUser: (username: string) => void;
  onReply?: (comment: T) => void;
  onReport: (comment: T) => void;
  replyLabel: string;
  reportLabel: string;
}) {
  const router = useRouter();
  const { lang } = useAuth();
  const contentRef = useRef<HTMLDivElement>(null);
  const commentHtml = useMemo(() => parsePostContentToHtml(comment.content), [comment.content]);
  const commentHtmlProps = useSanitizedHtml(commentHtml, true);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const repliesCount = Number(comment.replies_count) || 0;
  const [repliesOpen, setRepliesOpen] = useState(false);
  const pendingFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!reveal || nested || String(reveal.rootId) !== String(comment.id)) return;
    pendingFocusRef.current = String(reveal.focusId);
    setRepliesOpen(true);
    // Ветка уже открыта — перезагружаем, чтобы новый ответ точно появился.
    setReloadToken((value) => value + 1);
  }, [reveal, nested, comment.id]);
  const [replies, setReplies] = useState<T[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const loadReplies = useCallback(async () => {
    setRepliesLoading(true);
    try {
      const list = await AncialAPI.getComments<T[]>(0, 100, 'old', 0, comment.id);
      setReplies(Array.isArray(list) ? list : []);
    } catch (error) {
      console.error('Failed to load replies', error);
    } finally {
      setRepliesLoading(false);
    }
  }, [comment.id]);

  // Ветка открыта — подгружаем ответы и обновляем, когда их число изменилось (новый ответ / удаление).
  useEffect(() => {
    if (repliesOpen) void loadReplies();
  }, [repliesOpen, repliesCount, reloadToken, loadReplies]);

  // Прокрутка и подсветка ответа, к которому нужно перейти.
  useEffect(() => {
    const focusId = pendingFocusRef.current;
    if (!focusId || !replies.some((reply) => String(reply.id) === focusId)) return;
    pendingFocusRef.current = null;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`comment${focusId}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-purple-500');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-purple-500'), 2500);
    });
  }, [replies]);
  const linkNavigateRef = useRef(onLinkNavigate);
  useEffect(() => {
    linkNavigateRef.current = onLinkNavigate;
  }, [onLinkNavigate]);

  // Обрезка: свёрнутый блок ограничен COLLAPSED_LINES строками; если контент выше — показываем «… Ещё».
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el || expanded) return;
    const check = () => setOverflowing(el.scrollHeight - el.clientHeight > 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [commentHtmlProps, expanded]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      const anchor = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-user], a[data-group]');
      const href = anchor?.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      (linkNavigateRef.current ?? router.push)(href);
    };
    el.addEventListener('click', handler);
    return () => el.removeEventListener('click', handler);
  }, [router]);

  const actions = [
    onReply ? { key: 'reply', icon: 'IC-reply', label: replyLabel, onClick: () => onReply(comment) } : null,
    isTrue(comment.is_own_comment)
      ? { key: 'delete', icon: 'IC-times', label: deleteLabel, onClick: () => onDelete(comment) }
      : { key: 'report', icon: 'IC-report', label: reportLabel, onClick: () => onReport(comment) },
  ].filter((action) => action !== null);

  const card = (
    <div
      id={`comment${comment.id}`}
      className={nested ? 'p-2.5 border border-zinc-600/30 duration-300 rounded-2xl bg-zinc-800/30 flex flex-col w-full' : 'p-3 border border-zinc-600/30 duration-300 rounded-3xl bg-zinc-800/50 flex flex-col w-full shadow'}
    >
      <div className="text-sm lg:text-base text-zinc-200 font-medium flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigateToUser(comment.user.username)}
          className="active:scale-95 duration-300 w-10 h-10 rounded-3xl shadow shrink-0 overflow-hidden cursor-pointer"
          aria-label={comment.user.name}
        >
          <AppImage width={40} height={40} src={comment.user.img} fallbackSrc="/img/placeholders/user.png" alt="" className="block h-full w-full object-cover" />
        </button>

        <div className="flex flex-col flex-grow min-w-0">
          <button
            type="button"
            onClick={() => onNavigateToUser(comment.user.username)}
            className="cursor-pointer hover:text-zinc-100 duration-300 font-medium text-left flex items-center gap-1.5 min-w-0"
          >
            <AccountName user={comment.user} nameClassName="font-medium" />
          </button>
          <span className="text-zinc-300 text-xs">{formatRelativeTime(comment.date, lang, comment.date)}</span>
        </div>

        {actions.length === 1 ? (
          <button
            type="button"
            data-tip={actions[0].label}
            aria-label={actions[0].label}
            onClick={actions[0].onClick}
            className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full cursor-pointer duration-300 active:scale-95 hover:bg-zinc-800/50"
          >
            <Icon name={actions[0].icon} className="w-5 h-5 fill-white" />
          </button>
        ) : (
          <Dropdown
            triggerSize="sm"
            triggerIcon="IC-more"
            triggerAriaLabel="Comment actions"
            position="left"
            align="start"
            triggerClassName="hover:bg-zinc-800/50"
            menuClassName="-mt-8 min-w-44 rounded-2xl"
          >
            {actions.map((action) => (
              <DropdownItem key={action.key} onClick={action.onClick} icon={action.icon} className="p-1 text-sm" iconClassName="w-5 h-5">
                {action.label}
              </DropdownItem>
            ))}
          </Dropdown>
        )}
      </div>

      {comment.reply_to && !(nested && comment.reply_to.id === comment.parent_id) ? (
        <button
          type="button"
          onClick={() => document.getElementById(`comment${comment.reply_to?.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="mt-3 flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-900/60 px-3 py-1.5 text-left duration-300 hover:bg-zinc-900 active:scale-[0.99]"
        >
          <Icon name="IC-reply" className="h-4 w-4 shrink-0 fill-purple-300" />
          <span className="max-w-[40%] shrink-0 truncate text-sm font-semibold text-purple-300">{comment.reply_to.name}</span>
          {comment.reply_to.preview ? <span className="min-w-0 truncate text-sm text-zinc-400">{comment.reply_to.preview}</span> : null}
        </button>
      ) : null}

      {comment.content?.trim() ? (
        <div
          ref={contentRef}
          className="mt-1.5 -mb-1.5 text-base lg:text-lg text-zinc-200 font-medium whitespace-pre-wrap break-words select-text"
          style={expanded ? undefined : {
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: COLLAPSED_LINES,
            overflow: 'hidden',
          }}
          dangerouslySetInnerHTML={commentHtmlProps}
        />
      ) : null}

      {overflowing || expanded ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 w-fit cursor-pointer text-sm font-semibold text-purple-300 duration-300 hover:text-purple-200 active:scale-95"
        >
          {expanded ? (lang?.less || 'Скрыть') : `… ${lang?.comment_more || 'Ещё'}`}
        </button>
      ) : null}

      {comment.img ? (
        <>
          <button
            type="button"
            onClick={() => setViewerOpen(true)}
            className="mt-2 block w-fit max-w-full cursor-zoom-in overflow-hidden rounded-2xl border border-zinc-600/30"
          >
            <AppImage
              width={comment.img_w || 600}
              height={comment.img_h || 400}
              src={comment.img}
              alt=""
              className="block h-auto max-h-96 w-auto max-w-full object-cover"
            />
          </button>
          <ImageViewerModal
            activeImageIndex={viewerOpen ? 0 : null}
            images={[{ url: comment.img }]}
            isOpen={viewerOpen}
            onClose={() => setViewerOpen(false)}
            onNext={() => undefined}
            onPrev={() => undefined}
          />
        </>
      ) : null}

      {!nested && repliesCount > 0 ? (
        <button
          type="button"
          onClick={() => setRepliesOpen((value) => !value)}
          className="mt-2 flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-purple-300 duration-300 hover:text-purple-200 active:scale-95"
        >
          <span className="h-px w-6 bg-purple-300/50" />
          {repliesOpen
            ? (lang?.comment_hide_replies || 'Скрыть ответы')
            : `${lang?.comment_show_replies || 'Показать ответы'} (${repliesCount})`}
        </button>
      ) : null}
    </div>
  );

  if (nested) return card;

  return (
    <div className="flex w-full flex-col">
      {card}
      {repliesOpen ? (
        <div className="ml-5 mt-2 flex flex-col gap-2 border-l-2 border-zinc-700/60 pl-3">
          {repliesLoading && replies.length === 0 ? (
            <div aria-hidden className="h-16 animate-pulse rounded-2xl bg-zinc-800/50" />
          ) : (
            replies.map((reply) => (
              <CommentCard
                key={reply.id}
                nested
                comment={reply}
                deleteLabel={deleteLabel}
                reportLabel={reportLabel}
                replyLabel={replyLabel}
                onDelete={(target) => {
                  onDelete(target);
                  window.setTimeout(() => void loadReplies(), 800);
                }}
                onLinkNavigate={onLinkNavigate}
                onNavigateToUser={onNavigateToUser}
                onReply={onReply}
                onReport={onReport}
              />
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Плашка «Ответ для …» над полем ввода комментария. */
export function ReplyBar({ name, onCancel }: { name: string; onCancel: () => void }) {
  const { lang } = useAuth();
  return (
    <div className="mb-3 flex items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800 p-1.5">
      <span className="min-w-0 flex-1 truncate text-sm text-zinc-300">
        <span className="text-purple-300">{lang?.comment_replying_to || 'Ответ для'}</span> {name}
      </span>
      <button
        type="button"
        aria-label={lang?.comment_reply_cancel || 'Отменить ответ'}
        onClick={onCancel}
        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-zinc-700 active:scale-95 duration-300"
      >
        <Icon name="IC-times" className="h-4 w-4 fill-zinc-300" />
      </button>
    </div>
  );
}
