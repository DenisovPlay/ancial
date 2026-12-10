'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import AppImage from './app-image';
import Modal from './modal';
import { useAuth } from '../context/AuthContext';
import { useLoadMoreObserver } from '../hooks/use-load-more-observer';
import type { CommentReveal } from '../hooks/use-comments';
import CommentCard from './comment-card';
import CommentComposer, { type CommentSubmitOptions } from './comment-composer';
import CommentSortSelect, { type CommentSort } from './comment-sort-select';

export interface FeedComment {
  content: string;
  date: string;
  id: string | number;
  img?: string | null;
  img_h?: number | null;
  img_w?: number | null;
  is_own_comment?: boolean | number | string | null;
  parent_id?: number | null;
  reply_to?: { id: number; name: string; preview: string; username: string } | null;
  user: {
    img: string;
    is_verified?: boolean | number | string | null;
    name: string;
    username: string;
  };
}

export interface CommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  comments: FeedComment[];
  isLoading: boolean;
  isAuthenticated: boolean;
  commentInput: string;
  onCommentInputChange: (value: string) => void;
  /** Вернуть false при ошибке — текст и фото останутся в форме. */
  onSubmit: (options: CommentSubmitOptions) => Promise<boolean | void> | boolean | void;
  sort: CommentSort;
  onSortChange: (sort: CommentSort) => void;
  /** Постраничная подгрузка по скроллу. */
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  /** Раскрыть ветку и прокрутить к ответу (после отправки ответа). */
  reveal?: CommentReveal | null;
  onDelete: (comment: FeedComment) => void;
  onReport: (comment: FeedComment) => void;
  onNavigateToUser: (username: string) => void;
  /** Ответ на комментарий: выбранный комментарий, выбор и сброс. Без onReply кнопки «Ответить» нет. */
  replyTo?: FeedComment | null;
  onReply?: (comment: FeedComment) => void;
  onCancelReply?: () => void;
  deleteLabel: string;
  reportLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  writeCommentPlaceholder: string;
}

export function CommentsModal({
  isOpen,
  onClose,
  comments,
  isLoading,
  isAuthenticated,
  commentInput,
  onCommentInputChange,
  onSubmit,
  onDelete,
  onReport,
  onNavigateToUser,
  sort,
  onSortChange,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  reveal = null,
  replyTo,
  onReply,
  onCancelReply,
  deleteLabel,
  reportLabel,
  emptyTitle,
  emptyDescription,
  writeCommentPlaceholder,
}: CommentsModalProps) {
  const router = useRouter();
  const { lang } = useAuth();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useLoadMoreObserver(sentinelRef, () => {
    if (hasMore && !isLoadingMore && !isLoading) onLoadMore?.();
  }, [hasMore, isLoadingMore, isLoading, comments.length, isOpen]);

  const handleReply = onReply && isAuthenticated
    ? (comment: FeedComment) => {
        onReply(comment);
        inputRef.current?.focus();
      }
    : undefined;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={lang?.comments_title || 'Комментарии'}
      width="lg"
      headerAction={<CommentSortSelect value={sort} onChange={onSortChange} />}
    >
      <div className="flex flex-col gap-3 relative">
        {isAuthenticated ? (
          <div className="sticky top-0 z-40">
            <CommentComposer
              inputRef={inputRef}
              value={commentInput}
              onChange={onCommentInputChange}
              onSubmit={onSubmit}
              placeholder={writeCommentPlaceholder}
              replyToName={replyTo?.user.name}
              onCancelReply={onCancelReply}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          {isLoading ? (
            <>
              {[0, 1, 2].map((index) => <CommentSkeleton key={index} />)}
            </>
          ) : comments.length > 0 ? (
            comments.map((comment) => (
              <CommentCard
                key={comment.id}
                comment={comment}
                reveal={reveal}
                deleteLabel={deleteLabel}
                reportLabel={reportLabel}
                replyLabel={lang?.comment_reply_btn || 'Ответить'}
                onDelete={onDelete}
                onReport={onReport}
                onReply={handleReply}
                onLinkNavigate={(href) => {
                  onClose();
                  router.push(href);
                }}
                onNavigateToUser={onNavigateToUser}
              />
            ))
          ) : (
            <CommentsEmptyState title={emptyTitle} description={emptyDescription} />
          )}
          {isLoadingMore ? <CommentSkeleton /> : null}
          <div ref={sentinelRef} aria-hidden className="-mt-3 h-px" />
        </div>
      </div>
    </Modal>
  );
}

/** Скелетон карточки комментария (аватар, имя, время, две строки текста). */
function CommentSkeleton() {
  return (
    <div aria-hidden className="flex animate-pulse flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 shrink-0 rounded-full bg-zinc-800" />
        <div className="flex flex-col gap-1.5">
          <div className="h-4 w-32 rounded-full bg-zinc-800" />
          <div className="h-3 w-16 rounded-full bg-zinc-800" />
        </div>
      </div>
      <div className="h-4 w-3/4 rounded-full bg-zinc-800" />
    </div>
  );
}

export function CommentsEmptyState({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <div className="text-center w-full flex flex-col gap-0.5 justify-center items-center">
      <AppImage skeleton={false}
        src="/img/load-placeholders/nothingfound.webp"
        alt="No comments"
        width={224}
        height={224}
        className="h-56 w-auto"
      />
      <span className="text-base text-zinc-100 w-full text-center font-black">{title}</span>
      <span className="text-sm text-zinc-300 w-full text-center font-medium">{description}</span>
    </div>
  );
}
