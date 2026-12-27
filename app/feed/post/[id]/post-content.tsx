'use client';

import { handleEmailRequirement } from '../../../lib/email-confirmation';
import { coerceToFinite as toNumber } from '../../../lib/convert';

import { goBackOr } from '../../../lib/go-back';
import { clearFeedSnapshots } from '../../feed-snapshot';
import { useFeedHeaderBack } from '../../feed-header-shell';
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { useRouter } from 'next/navigation';

import CommentCard, { type CommentCardData } from '../../../components/comment-card';
import CommentComposer, { type CommentSubmitOptions } from '../../../components/comment-composer';
import CommentSortSelect from '../../../components/comment-sort-select';
import { useComments } from '../../../hooks/use-comments';
import { usePostsRealtime } from '../../../hooks/use-posts-realtime';
import { useLoadMoreObserver } from '../../../hooks/use-load-more-observer';
import { CommentsEmptyState } from '../../../components/comments-modal';
import DeletePostModal from '../../../components/delete-post-modal';
import ReportModal from '../../../components/report-modal';
import { buildPostReportReasons } from '../../../lib/report-reasons';
import ShareModal from '../../../components/share-modal';
import { PostCard, type PostCardLang, type PostData } from '../../../components/posts-renderer';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { useCopyToClipboard } from '../../../hooks/use-copy-to-clipboard';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache';
import { applyBookmarkResult } from '../../../lib/post-bookmark';
import { applyVoteResult } from '../../../lib/post-vote';
import FeedPostSkeleton from '../../feed-post-skeleton';
import { SkeletonRows } from '../../../components/skeletons';
import ErrorState from '../../../components/error-state';
import { decodeHtmlEntities } from '../../../seo';

type Id = string | number;

interface SinglePostResponse {
  data?: PostData;
  error?: string;
  success?: boolean;
}

type FeedComment = CommentCardData;

interface ReportTarget {
  id: Id;
  type: number;
}

function htmlToPlainText(value: string | null | undefined) {
  return decodeHtmlEntities(
    (value ?? '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength).trim()}...`;
}

function getPostDocumentTitle(post: PostData | null, lang: Record<string, string> | null) {
  if (!post) return null;

  const title = htmlToPlainText(post.title);
  if (title) return title;

  const content = htmlToPlainText(post.content);
  if (content) return truncateText(content, 60);

  const authorName = post.author?.name?.trim();
  return authorName ? `${lang?.post || 'Пост'} ${lang?.from || 'от'} ${authorName}` : (lang?.post || 'Пост');
}

// Removed local api helpers


const SINGLE_POST_CACHE_TTL = 10 * 60 * 1000;
const singlePostCacheKey = (id: Id) => `single_post_v1:${String(id)}`;

export default function SinglePostContent({ postId }: { postId: string }) {
  const router = useRouter();
  const { lang, isAuthenticated, user } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const commentsSectionRef = useRef<HTMLDivElement | null>(null);

  const [post, setPost] = useState<PostData | null>(
    () => cache.get<PostData>(singlePostCacheKey(postId), { category: 'feed', subcategory: 'posts', allowStale: true }),
  );
  // Живой рейтинг и число комментариев (как в ленте): пост — список из одного элемента.
  const realtimePosts = useMemo(() => (post ? [post] : []), [post]);
  const setRealtimePosts = useCallback((action: SetStateAction<PostData[]>) => {
    setPost((current) => {
      if (!current) return current;
      const next = typeof action === 'function' ? action([current]) : action;
      const updated = next[0] ?? current;
      cache.set(singlePostCacheKey(updated.id), updated, { category: 'feed', subcategory: 'posts', ttl: SINGLE_POST_CACHE_TTL });
      return updated;
    });
  }, []);
  usePostsRealtime(realtimePosts, setRealtimePosts);
  const [loading, setLoading] = useState(() => post === null);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const reportTargetRef = useRef<ReportTarget | null>(null);
  const deleteTargetRef = useRef<PostData | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const strings = useMemo(() => {
    const fb = {
      bookmarkadded: 'Добавлено в закладки',
      bookmarked: 'В закладках',
      bookmarkremoved: 'Удалено из закладок',
      candidimage: 'Откровенное изображение',
      copylink: 'Скопировать ссылку',
      delete: 'Удалить',
      deletepost: 'Удалить пост',
      emptycomments: 'Комментариев пока нет',
      emptycommentsdesc: 'Будьте первым, кто что-то напишет.',
      langname: 'en',
      less: 'Скрыть',
      linkcopied: 'Ссылка скопирована',
      logintoreact: 'Войдите, чтобы взаимодействовать с публикациями',
      more: 'Подробнее',
      no: 'Нет',
      post: 'Пост',
      postcomments: 'Комментарии',
      postnotfound: 'Запись не найдена',
      prohibitedgood: 'Запрещённый товар',
      propertyrights: 'Нарушение интеллектуальных прав',
      reallywantdeletepost: 'Вы действительно хотите удалить пост?',
      report: 'Пожаловаться',
      scam: 'Обман',
      share: 'Поделиться',
      somethingwrong: 'Что-то пошло не так',
      spam: 'Спам',
      tbookmark: 'В закладки',
      violence: 'Насилие и вражда',
      writecomment: 'Напишите комментарий',
      yes: 'Да',
    };
    return {
      bookmarkadded: lang?.bookmarkadded || fb.bookmarkadded,
      bookmarked: lang?.bookmarked || fb.bookmarked,
      bookmarkremoved: lang?.bookmarkremoved || fb.bookmarkremoved,
      candidimage: lang?.candidimage || fb.candidimage,
      copylink: lang?.copylink || fb.copylink,
      delete: lang?.delete || fb.delete,
      deletepost: lang?.deletepost || fb.deletepost,
      emptycomments: lang?.emptycomments || fb.emptycomments,
      emptycommentsdesc: lang?.emptycommentsdesc || fb.emptycommentsdesc,
      langname: lang?.langname || fb.langname,
      less: lang?.less || fb.less,
      linkcopied: lang?.linkcopied || fb.linkcopied,
      logintoreact: lang?.logintoreact || fb.logintoreact,
      more: lang?.more || fb.more,
      no: lang?.no || fb.no,
      post: lang?.post || fb.post,
      postcomments: lang?.postcomments || fb.postcomments,
      postnotfound: lang?.postnotfound || fb.postnotfound,
      prohibitedgood: lang?.prohibitedgood || fb.prohibitedgood,
      propertyrights: lang?.propertyrights || fb.propertyrights,
      reallywantdeletepost: lang?.reallywantdeletepost || fb.reallywantdeletepost,
      report: lang?.report || fb.report,
      scam: lang?.scam || fb.scam,
      share: lang?.share || fb.share,
      somethingwrong: lang?.somethingwrong || fb.somethingwrong,
      spam: lang?.spam || fb.spam,
      tbookmark: lang?.tobookmarks || fb.tbookmark,
      violence: lang?.violence || fb.violence,
      writecomment: lang?.writecomment || fb.writecomment,
      yes: lang?.yes || fb.yes,
    };
  }, [lang]);

  const postCardLang: Partial<PostCardLang> = {
    adultContentWarning:
      lang?.adult_content_warning || 'Изображение может содержать контент 18+',
    bookmarked: strings.bookmarked,
    delete: strings.delete,
    edit: lang?.edit || 'Редактировать',
    less: strings.less,
    more: strings.more,
    report: strings.report,
    share: strings.share,
    tobookmarks: strings.tbookmark,
    translate: lang?.translate || 'Перевести',
  };
  const postDocumentTitle = useMemo(() => getPostDocumentTitle(post, lang), [post, lang]);

  useDocumentTitle(postDocumentTitle);

  const commentsList = useComments<FeedComment>((nextError) => {
    console.error('Failed to load comments', nextError);
    showNote({
      content: strings.somethingwrong,
      type: 'error',
      time: 5,
    });
  });
  const { comments, load: loadComments, replaceAll: replaceComments } = commentsList;
  const isCommentsLoading = commentsList.isLoading;
  const commentsSentinelRef = useRef<HTMLDivElement | null>(null);

  useLoadMoreObserver(commentsSentinelRef, () => {
    if (commentsList.hasMore && !commentsList.isLoadingMore && !commentsList.isLoading) void commentsList.loadMore();
  }, [commentsList.hasMore, commentsList.isLoadingMore, commentsList.isLoading, comments.length]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const key = singlePostCacheKey(postId);
    const cached = cache.get<PostData>(key, { category: 'feed', subcategory: 'posts', allowStale: true });

    // Комментарии грузим параллельно с постом — без последовательного waterfall.
    void loadComments(postId);

    void Promise.resolve()
      .then(() => {
        if (signal.aborted) return;
        if (cached) {
          setPost(cached);
          setLoading(false);
        } else {
          setPost(null);
          setLoading(true);
        }
        setError(null);
        return AncialAPI.getPost<PostData>(postId, { signal });
      })
      .then((data) => {
        if (signal.aborted) return;

        if (data) {
          setPost(data);
          cache.set(key, data, { category: 'feed', subcategory: 'posts', ttl: SINGLE_POST_CACHE_TTL });
          return;
        }
        cache.remove(key, { category: 'feed', subcategory: 'posts' });
        setPost(null);
        setError(strings.postnotfound);
      })
      .catch((nextError: unknown) => {
        if (signal.aborted) return;
        console.error('Error loading post:', nextError);
        // Офлайн или временный сбой: если пост уже показан из кэша — не затираем его экраном ошибки.
        if (!cached) {
          setError(strings.somethingwrong);
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadComments, postId, strings.postnotfound, strings.somethingwrong]);

  const updatePost = (updater: (currentPost: PostData) => PostData) => {
    setPost((currentPost) => {
      if (!currentPost) return currentPost;
      const next = updater(currentPost);
      cache.set(singlePostCacheKey(next.id), next, { category: 'feed', subcategory: 'posts', ttl: SINGLE_POST_CACHE_TTL });
      return next;
    });
  };

  const handleBookmark = async (targetPost: PostData, nextValue: boolean) => {
    try {
      const response = (await AncialAPI.postAction('bookmark', { pid: targetPost.id })) as { message: string, action: string };

      showNote({
        content: getApiMessage(response.message, lang),
        html: true,
        type: 'success',
        time: 5,
      });

      updatePost((currentPost) =>
        String(currentPost.id) === String(targetPost.id)
          ? applyBookmarkResult(currentPost, response.action, nextValue)
          : currentPost,
      );
    } catch (nextError) {
      console.error('Bookmark failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const handleVote = async (targetPost: PostData, direction: 'up' | 'down') => {
    try {
      const response = (await AncialAPI.votePost(targetPost.id, direction)) as { status: string };

      if (response.status === 'nlog') {
        showNote({
          content: strings.logintoreact,
          type: 'success',
          time: 5,
        });
        return;
      }

      updatePost((currentPost) =>
        String(currentPost.id) === String(targetPost.id)
          ? applyVoteResult(currentPost, direction)
          : currentPost,
      );
    } catch (nextError) {
      console.error('Vote failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const scrollToComments = () => {
    commentsSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });

    if (isAuthenticated) {
      window.setTimeout(() => {
        commentInputRef.current?.focus();
      }, 250);
    }
  };

  // Переход из уведомления (/feed/post/ID?comment=ID): прокручиваем к комментарию и подсвечиваем его.
  const focusedCommentRef = useRef<string | null>(null);
  const extraCommentsLoadedRef = useRef(false);
  const locatedRef = useRef(false);
  const { reveal: revealComment } = commentsList;
  const commentHighlightRef = useRef<(() => void) | null>(null);
  const highlightComment = useCallback((element: HTMLElement) => {
    commentHighlightRef.current?.();
    element.classList.add('ring-2', 'ring-purple-500');
    const remove = () => {
      element.classList.remove('ring-2', 'ring-purple-500');
      commentHighlightRef.current = null;
    };
    const timer = window.setTimeout(remove, 3500);
    commentHighlightRef.current = () => {
      window.clearTimeout(timer);
      remove();
    };
  }, []);
  useEffect(() => () => commentHighlightRef.current?.(), []);
  useEffect(() => {
    if (isCommentsLoading || comments.length === 0) return;
    const target = new URLSearchParams(window.location.search).get('comment');
    if (!target || focusedCommentRef.current === target) return;
    const element = document.getElementById(`comment${target}`);
    if (element) {
      focusedCommentRef.current = target;
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      highlightComment(element);
      return;
    }
    if (locatedRef.current) return;
    locatedRef.current = true;
    // Вложенный ответ — раскрываем ветку корня (карточка сама прокрутит и подсветит ответ).
    // Корневой комментарий дальше первой страницы — один раз подгружаем побольше.
    void AncialAPI.locateComment(target)
      .then((info) => {
        const rootId = info?.parent_id ?? null;
        if (rootId && document.getElementById(`comment${rootId}`)) {
          focusedCommentRef.current = target;
          revealComment(rootId, target);
          return;
        }
        if (!extraCommentsLoadedRef.current && post) {
          extraCommentsLoadedRef.current = true;
          return AncialAPI.getComments<FeedComment[]>(post.id, 200, commentsList.sort).then((list) => {
            replaceComments(Array.isArray(list) ? list : []);
            if (rootId) {
              focusedCommentRef.current = target;
              revealComment(rootId, target);
            } else {
              locatedRef.current = false;
            }
          });
        }
        return undefined;
      })
      .catch(() => null);
  }, [comments, isCommentsLoading, post, replaceComments, revealComment, commentsList.sort, highlightComment]);

  const handleReply = (comment: FeedComment) => {
    setReplyTo(comment);
    commentInputRef.current?.focus();
    commentInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleCreateComment = async (options?: CommentSubmitOptions): Promise<boolean> => {
    if (!post) return false;
    const text = (options?.text ?? '').trim();
    if (!text && !options?.mediaUrl) return false;
    const postId = post.id;
    const reply = replyTo;
    setReplyTo(null);
    try {
      await commentsList.create(postId, text, reply, options);
      updatePost((currentPost) => ({ ...currentPost, comments_count: Math.max(0, toNumber(currentPost.comments_count) + (1)) }));
      return true;
    } catch (nextError) {
      setReplyTo(reply);
      if (handleEmailRequirement(nextError)) return false;
      console.error('Create comment failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
      return false;
    }
  };

  const handleDeleteComment = async (comment: FeedComment): Promise<boolean> => {
    const postId = post?.id;
    try {
      // Корневой удаляется вместе с ответами — счётчик уменьшаем на всё удалённое.
      const deleted = await commentsList.remove(comment);
      showNote({
        content: lang?.deleted || 'Удалено',
        type: 'success',
        time: 5,
      });
      if (postId) updatePost((currentPost) => ({ ...currentPost, comments_count: Math.max(0, toNumber(currentPost.comments_count) + (-deleted)) }));
      return true;
    } catch (nextError) {
      console.error('Delete comment failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
      return false;
    }
  };

  const handleReport = async (reason: string) => {
    if (!reportTargetRef.current) return;

    const currentTarget = reportTargetRef.current;
    setIsReportModalOpen(false);

    try {
      const response = (await AncialAPI.reportAction({ id: currentTarget.id, type: currentTarget.type, comment: reason })) as { message: string };

      showNote({
        content: getApiMessage(response.message, lang, lang?.report_sent || 'Жалоба отправлена'),
        html: true,
        type: 'success',
        time: 5,
      });
    } catch (nextError) {
      console.error('Report failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const handleDeletePost = async () => {
    if (!deleteTargetRef.current) return;

    const currentTarget = deleteTargetRef.current;
    setIsDeleteModalOpen(false);

    try {
      const response = (await AncialAPI.deletePost(currentTarget.id)) as { message: string };

      showNote({
        content: getApiMessage(response.message, lang, lang?.post_deleted || 'Пост удален'),
        html: true,
        type: 'success',
        time: 5,
      });

      cache.remove(singlePostCacheKey(currentTarget.id), { category: 'feed', subcategory: 'posts' });
      clearFeedSnapshots();
      router.push('/feed');
    } catch (nextError) {
      console.error('Delete post failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 10,
      });
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;

    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      showNote({
        content: strings.linkcopied,
        type: 'success',
        time: 5,
      });
    } else {
      showNote({
        content: strings.somethingwrong,
        type: 'error',
        time: 5,
      });
    }
  };

  useFeedHeaderBack(() => goBackOr(router, '/feed'));

  return (
    <div className="flex flex-col jusitify-center items-center gap-3 pt-3 pb-64">
      <div className="w-full flex flex-col gap-3 justify-center items-center">
        <div className="max-w-3xl w-full flex flex-col gap-3">
          {loading && <FeedPostSkeleton />}

          {!loading && error && <ErrorState title={error} actionHref="/feed" actionLabel={lang?.back || 'Назад'} />}

          {!loading && !error && post && (
            <>
              <PostCard
                currentUserId={user?.id ?? null}
                hideComments={true}
                noCollapse={true}
                lang={postCardLang}
                onBookmark={handleBookmark}
                onComment={scrollToComments}
                onDelete={(targetPost) => {
                  deleteTargetRef.current = targetPost;
                  setIsDeleteModalOpen(true);
                }}
                onEdit={(targetPost) => router.push(`/feed/edit?id=${targetPost.id}&from=post`)}
                onNavigate={(href) => router.push(href)}
                onReport={(targetPost) => {
                  reportTargetRef.current = { id: targetPost.id, type: 2 };
                  setIsReportModalOpen(true);
                }}
                onVote={handleVote}
                post={post}
                renderIndex={1}
              />

              <div
                ref={commentsSectionRef}
                className="bg-zinc-900 rounded-3xl border border-zinc-600/30 p-3 text-zinc-100"
              >
                <div className="flex items-center gap-3 mb-3">
                  <span className="min-w-0 truncate text-xl font-bold">
                    {lang?.comments_title || 'Комментарии'}{' '}
                    <span className="font-normal text-base text-zinc-400">{`(${toNumber(post.comments_count)})`}</span>
                  </span>
                  <div className="ml-auto shrink-0">
                    <CommentSortSelect value={commentsList.sort} onChange={commentsList.changeSort} />
                  </div>
                </div>

                {isAuthenticated && (
                  <CommentComposer
                    variant="solid"
                    inputRef={commentInputRef}
                    resetKey={post.id}
                    onSubmit={handleCreateComment}
                    placeholder={strings.writecomment}
                    replyToName={replyTo?.user.name}
                    onCancelReply={() => setReplyTo(null)}
                  />
                )}

                <div id="comments-container" className="flex flex-col gap-3">
                  {isCommentsLoading ? (
                    <SkeletonRows rows={3} />
                  ) : comments.length > 0 ? (
                    comments.map((comment) => (
                      <CommentCard
                        key={comment.id}
                        comment={comment}
                        reveal={commentsList.revealTarget}
                        deleteLabel={strings.delete}
                        reportLabel={strings.report}
                        onDelete={handleDeleteComment}
                        onNavigateToUser={(username) => router.push(`/@${username}`)}
                        onReply={isAuthenticated ? handleReply : undefined}
                        replyLabel={lang?.comment_reply_btn || 'Ответить'}
                        onReport={(targetComment) => {
                          reportTargetRef.current = { id: targetComment.id, type: 4 };
                          setIsReportModalOpen(true);
                        }}
                      />
                    ))
                  ) : (
                    <CommentsEmptyState
                      title={strings.emptycomments}
                      description={strings.emptycommentsdesc}
                    />
                  )}
                  {commentsList.isLoadingMore ? <SkeletonRows rows={1} /> : null}
                  <div ref={commentsSentinelRef} aria-hidden className="-mt-3 h-px" />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onReport={(reason) => void handleReport(reason)}
        reasons={buildPostReportReasons(strings)}
        title={strings.report}
      />

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title={strings.share}
        shareUrl={shareUrl}
        copyLabel={strings.copylink}
        onCopyFailed={() => {
          showNote({
            content: strings.somethingwrong,
            type: 'error',
            time: 5,
          });
        }}
      />

      <DeletePostModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => void handleDeletePost()}
        strings={strings}
      />
    </div>
  );
}
