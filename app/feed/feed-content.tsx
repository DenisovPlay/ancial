'use client';

import { handleEmailRequirement } from '../lib/email-confirmation';
import { coerceToFinite as toNumber } from '../lib/convert';

import Link from "@/app/components/app-link";
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import Modal from '../components/modal';
import { EmptyIllustration } from '../components/profile-ui';
import { buildPostReportReasons } from '../lib/report-reasons';
import type { FeedComment } from '../components/comments-modal';
import { type CommentSubmitOptions } from '../components/comment-composer';
import { useComments } from '../hooks/use-comments';
import { usePostsRealtime } from '../hooks/use-posts-realtime';
import { topicKey, topicLabel } from '../lib/post-topics';
import PostsRenderer, {
  type PostCardLang,
  type PostData,
} from '../components/posts-renderer';
import { useStableCallbacks } from '../lib/use-stable-callbacks';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDragScroll } from '../hooks/useDragScroll';
import { useLoadMoreObserver } from '../hooks/use-load-more-observer';
import { useFeedHeaderAside, useFeedHeaderBadge } from './feed-header-shell';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { getEntryKey, isRestoreNavigation } from '../lib/entry-nav';
import { getFeedSnapshot, saveFeedSnapshot } from './feed-snapshot';
import { formatNewPostsCount } from './new-posts';
import { useNewPostsPeek } from './use-new-posts';
import { applyBookmarkResult } from '../lib/post-bookmark';
import { applyVoteResult } from '../lib/post-vote';
import { cn } from '../lib/cn';
import FeedPostSkeleton from './feed-post-skeleton';
import Icon from '../components/svg-icon';
import ErrorState from '../components/error-state';
import { BookmarkFolderBar, BOOKMARK_FOLDERS_CHANGED } from '../components/bookmark-folders';

const CommentsModal = dynamic(() => import('../components/comments-modal').then((module) => module.CommentsModal), { ssr: false });
const DeletePostModal = dynamic(() => import('../components/delete-post-modal'), { ssr: false });
const ReportModal = dynamic(() => import('../components/report-modal'), { ssr: false });

type Id = string | number;

interface FeedResponse {
  has_more?: boolean;
  last_id?: Id;
  posts?: PostData[];
}

interface ReportTarget {
  id: Id;
  type: number;
}

interface TopicConfig {
  icon: string;
  label: string;
  value: string;
}

interface FeedCacheEntry {
  currentLastId: Id;
  hasMorePages: boolean;
  posts: PostData[];
}

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function getFeedCacheKey(
  topic: string | null,
  userId: string | null | undefined,
  isAuthenticated: boolean,
) {
  const scope = topic === null ? '__my__' : topic;
  const viewer = isAuthenticated ? `user-${userId ?? 'auth'}` : 'guest';
  return `feed_cache:${viewer}:${scope}`;
}

function readFeedCache(key: string): FeedCacheEntry | null {
  const parsed = cache.get<FeedCacheEntry>(key, { category: 'feed', subcategory: 'posts' });
  if (!parsed || !Array.isArray(parsed.posts)) return null;

  return {
    currentLastId: parsed.currentLastId ?? 0,
    hasMorePages: typeof parsed.hasMorePages === 'boolean' ? parsed.hasMorePages : true,
    posts: parsed.posts,
  };
}

function writeFeedCache(key: string, value: FeedCacheEntry) {
  cache.set(key, value, { category: 'feed', subcategory: 'posts', ttl: 5 * 60 * 1000 });
}

// Removed local api helpers

function TopicButton({
  active,
  className,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  className?: string;
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <div onClick={onClick} className={cn('w-max flex-none lg:flex-grow rounded-full', className)}>
      <div
        data-topic-active={active ? 'true' : 'false'}
        className={cn(
          'w-full relative flex rounded-full p-2 duration-300 cursor-pointer jusitfy-center items-center shadow gap-1.5 active:scale-95 border border-zinc-600/30',
          active
            ? 'bg-zinc-200 text-zinc-800 fill-zinc-800'
            : 'bg-zinc-900 hover:bg-zinc-200 text-zinc-200 hover:text-zinc-800 fill-zinc-200 hover:fill-zinc-800',
        )}
      >
        <Icon name={icon} className="w-8 h-8" />
        <span className="text-lg font-bold">{label}</span>
      </div>
    </div>
  );
}

function MobileTopicCard({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer rounded-3xl bg-gradient-to-br from-zinc-800 to-zinc-700 transition-[opacity,scale,transform] ease-[ease] duration-300 shadow active:scale-95 border border-zinc-600/30"
    >
      <div
        className={cn(
          'h-24 p-3 w-full flex items-center justify-start rounded-3xl duration-300 relative overflow-hidden',
          active ? 'bg-zinc-600' : 'bg-zinc-800/0 hover:bg-zinc-800',
        )}
      >
        <span className="text-2xl text-zinc-300 z-20">{label}</span>
        <Icon name={icon} className="w-16 h-16 opacity-50 absolute -bottom-3 -right-3 fill-white" />
      </div>
    </button>
  );
}

export default function FeedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { showNote } = useNotification();

  // Тема в URL — ключ (games); старые ссылки с названием (?topic=Игры) тоже работают.
  const rawTopic = searchParams.get('topic');
  const showGuestDefault = !authLoading && !isAuthenticated && !rawTopic;
  const topic = rawTopic ? (topicKey(rawTopic) ?? rawTopic) : showGuestDefault ? 'all' : null;
  const folderParam = topic === 'bookmarked' ? Number(searchParams.get('folder')) : 0;
  const bookmarkFolder = Number.isSafeInteger(folderParam) && folderParam > 0 ? folderParam : 0;
  const feedScope = bookmarkFolder ? `bookmarked:${bookmarkFolder}` : topic;

  useEffect(() => {
    if (!showGuestDefault) return;
    const url = new URL(window.location.href);
    if (url.pathname.replace(/\/$/, '') !== '/feed' || url.searchParams.get('topic')) return;
    // Меняем только видимый адрес. Лента уже отображает «Все», новый RSC-запрос ей не нужен.
    url.searchParams.set('topic', 'all');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, [showGuestDefault]);
  const topicButtonsRef = useDragScroll({ speed: 2 });
  const leftGradRef = useRef<HTMLDivElement | null>(null);
  const rightGradRef = useRef<HTMLDivElement | null>(null);
  const topicBarRef = useRef<HTMLDivElement | null>(null);
  const postsLineRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadPostsRef = useRef<
    (
      lastId: Id,
      append?: boolean,
      options?: {
        preserveExisting?: boolean;
      },
    ) => Promise<void>
  >(async () => { });
  const currentLastIdRef = useRef<Id>(0);
  const hasMorePagesRef = useRef(true);
  const isBusyRef = useRef(false);
  const activeTopicRef = useRef<string | null>(feedScope);

  const [posts, setPosts] = useState<PostData[]>([]);
  usePostsRealtime(posts, setPosts);
  const [currentLastId, setCurrentLastId] = useState<Id>(0);
  const [hasMorePages, setHasMorePages] = useState(true);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [isTopicsModalOpen, setIsTopicsModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isCommentsModalOpen, setIsCommentsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const [activeCommentsPost, setActiveCommentsPost] = useState<PostData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostData | null>(null);

  useEffect(() => {
    currentLastIdRef.current = currentLastId;
  }, [currentLastId]);

  useEffect(() => {
    hasMorePagesRef.current = hasMorePages;
  }, [hasMorePages]);

  useEffect(() => {
    isBusyRef.current = isInitialLoading || isLoadingMore;
  }, [isInitialLoading, isLoadingMore]);

  useEffect(() => {
    activeTopicRef.current = feedScope;
  }, [feedScope]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const strings = useMemo(() => {
    const fb = {
      all: 'Все',
      bookmarkadded: 'Добавлено в закладки',
      bookmarked: 'В закладках',
      bookmarkremoved: 'Удалено из закладок',
      bookmarks: 'Закладки',
      candidimage: 'Откровенное изображение',
      delete: 'Удалить',
      deletepost: 'Удалить пост',
      emptycomments: 'Комментариев пока нет',
      emptycommentsdesc: 'Будьте первым, кто что-то напишет.',
      feed: 'Лента',
      films: 'Фильмы',
      food: 'Еда',
      games: 'Игры',
      humor: 'Юмор',
      investment: 'Инвестиции',
      it: 'IT',
      langname: 'en',
      less: 'Скрыть',
      logintoreact: 'Войдите, чтобы взаимодействовать с публикациями',
      more: 'Подробнее',
      music: 'Музыка',
      my: 'Моё',
      nomoreposts: 'Больше постов нет',
      noposts: 'Постов пока нет',
      nopostsdesc: 'Попробуйте выбрать другой топик или зайдите позже.',
      no: 'Нет',
      photo: 'Фото',
      post: 'Пост',
      postcomments: 'Комментарии',
      prohibitedgood: 'Запрещённый товар',
      propertyrights: 'Нарушение интеллектуальных прав',
      reallywantdeletepost: 'Вы действительно хотите удалить пост?',
      report: 'Пожаловаться',
      scam: 'Обман',
      science: 'Наука',
      share: 'Поделиться',
      somethingwrong: 'Что-то пошло не так',
      spam: 'Спам',
      sport: 'Спорт',
      tbookmark: 'В закладки',
      tourism: 'Туризм',
      violence: 'Насилие и вражда',
      writecomment: 'Напишите комментарий',
      yes: 'Да',
      news: 'Новости',
    };
    return {
      all: lang?.all || fb.all,
      bookmarkadded: lang?.bookmarkadded || fb.bookmarkadded,
      bookmarked: lang?.bookmarked || fb.bookmarked,
      bookmarkremoved: lang?.bookmarkremoved || fb.bookmarkremoved,
      bookmarks: lang?.bookmarks || fb.bookmarks,
      candidimage: lang?.candidimage || fb.candidimage,
      delete: lang?.delete || fb.delete,
      deletepost: lang?.deletepost || fb.deletepost,
      emptycomments: lang?.emptycomments || fb.emptycomments,
      emptycommentsdesc: lang?.emptycommentsdesc || fb.emptycommentsdesc,
      feed: lang?.feed || fb.feed,
      films: lang?.films || fb.films,
      food: lang?.food || fb.food,
      games: lang?.games || fb.games,
      humor: lang?.humor || fb.humor,
      investment: lang?.investment || fb.investment,
      it: lang?.it || fb.it,
      langname: lang?.langname || fb.langname,
      less: lang?.less || fb.less,
      logintoreact: lang?.logintoreact || fb.logintoreact,
      more: lang?.more || fb.more,
      music: lang?.music || fb.music,
      my: lang?.my || fb.my,
      news: lang?.news || fb.news,
      no: lang?.no || fb.no,
      nomoreposts: lang?.nomoreposts || fb.nomoreposts,
      noposts: lang?.noposts || fb.noposts,
      nopostsdesc: lang?.nopostsdesc || fb.nopostsdesc,
      photo: lang?.photo || fb.photo,
      post: lang?.post || fb.post,
      postcomments: lang?.postcomments || fb.postcomments,
      prohibitedgood: lang?.prohibitedgood || fb.prohibitedgood,
      propertyrights: lang?.propertyrights || fb.propertyrights,
      reallywantdeletepost: lang?.reallywantdeletepost || fb.reallywantdeletepost,
      report: lang?.report || fb.report,
      scam: lang?.scam || fb.scam,
      science: lang?.science || fb.science,
      share: lang?.share || fb.share,
      somethingwrong: lang?.somethingwrong || fb.somethingwrong,
      spam: lang?.spam || fb.spam,
      sport: lang?.sport || fb.sport,
      tbookmark: lang?.tobookmarks || fb.tbookmark,
      tourism: lang?.tourism || fb.tourism,
      violence: lang?.violence || fb.violence,
      writecomment: lang?.writecomment || fb.writecomment,
      yes: lang?.yes || fb.yes,
    };
  }, [lang]);

  const postCardLang = useMemo<Partial<PostCardLang>>(() => ({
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
  }), [lang, strings]);

  const topicOptions: TopicConfig[] = [
    { value: 'it', label: strings.it, icon: 'IC-it' },
    { value: 'investment', label: strings.investment, icon: 'IC-invest' },
    { value: 'games', label: strings.games, icon: 'IC-games' },
    { value: 'news', label: strings.news, icon: 'IC-news' },
    { value: 'photo', label: strings.photo, icon: 'IC-photos' },
    { value: 'music', label: strings.music, icon: 'IC-music' },
    { value: 'films', label: strings.films, icon: 'IC-cinema' },
    { value: 'humor', label: strings.humor, icon: 'IC-emoji' },
    { value: 'science', label: strings.science, icon: 'IC-science' },
    { value: 'tourism', label: strings.tourism, icon: 'IC-tour' },
    { value: 'sport', label: strings.sport, icon: 'IC-sport' },
    { value: 'food', label: strings.food, icon: 'IC-food' },
  ];

  const openTopic = (nextTopic: string | null) => {
    if (nextTopic === null) {
      router.push('/feed');
      return;
    }

    router.push(`/feed?topic=${encodeURIComponent(nextTopic)}`);
  };

  const headerBadge = useMemo(() => {
    if (topic && topic !== 'all' && topic !== 'bookmarked') {
      return (
        <span key={topic} className="rounded-full border border-zinc-600/30 bg-purple-600 px-3 py-1 text-sm font-medium text-white shadow">
          {topicLabel(topic, lang)}
        </span>
      );
    }
    if (topic === 'bookmarked') {
      return (
        <span key="bookmarked" className="rounded-full border border-zinc-600/30 bg-purple-600 px-3 py-1 text-sm font-medium text-white shadow">
          {strings.bookmarks}
        </span>
      );
    }
    return null;
  }, [lang, strings.bookmarks, topic]);
  useFeedHeaderBadge(headerBadge);

  const lastNonBookmarkTopicRef = useRef<string | null>(topic && topic !== 'bookmarked' ? topic : null);
  useEffect(() => {
    if (topic !== 'bookmarked') {
      lastNonBookmarkTopicRef.current = topic;
    }
  }, [topic]);

  const headerAside = useMemo(() => {
    if (!isAuthenticated) return null;
    const isBookmarked = topic === 'bookmarked';
    return (
      <button
        type="button"
        aria-pressed={isBookmarked}
        onClick={() => {
          if (isBookmarked) {
            const prev = lastNonBookmarkTopicRef.current;
            router.push(prev ? `/feed?topic=${encodeURIComponent(prev)}` : '/feed');
          } else {
            router.push('/feed?topic=bookmarked');
          }
        }}
        aria-label={strings.bookmarks}
        className={cn(
          'group flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 transition-[background-color,border-color,scale,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-95',
          isBookmarked
            ? 'bg-purple-500 hover:bg-purple-600'
            : 'hover:bg-zinc-700/50',
        )}
      >
        <Icon name="IC-bookmark" className={cn('h-6 w-6 fill-white transition-[fill] duration-300 group-hover:fill-zinc-300', isBookmarked && 'hidden')} />
        <Icon name="IC-bookmark-filled" className={cn('h-6 w-6 fill-white transition-[fill] duration-300 group-hover:fill-zinc-300', !isBookmarked && 'hidden')} />
      </button>
    );
  }, [isAuthenticated, router, strings.bookmarks, topic]);
  useFeedHeaderAside(headerAside);

  const applyVoteState = (post: PostData, direction: 'up' | 'down') => {
    setPosts((currentPosts) =>
      currentPosts.map((currentPost) =>
        String(currentPost.id) === String(post.id)
          ? applyVoteResult(currentPost, direction)
          : currentPost,
      ),
    );
  };

  const incrementCommentsCount = (postId: Id, delta: number) => {
    setPosts((currentPosts) =>
      currentPosts.map((currentPost) =>
        String(currentPost.id) === String(postId)
          ? {
            ...currentPost,
            comments_count: Math.max(
              0,
              toNumber(currentPost.comments_count) + delta,
            ),
          }
          : currentPost,
      ),
    );
  };

  const commentsList = useComments<FeedComment>((error) => {
    console.error('Failed to load comments', error);
    showNote({
      content: strings.somethingwrong,
      type: 'error',
      time: 5,
    });
  });
  const { comments, load: loadComments } = commentsList;
  const isCommentsLoading = commentsList.isLoading;

  const loadPosts = async (
    lastId: Id,
    append = false,
    options?: {
      preserveExisting?: boolean;
    },
  ) => {
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    const requestedScope = feedScope;
    const cacheKey = getFeedCacheKey(requestedScope, user?.id, isAuthenticated);

    const preserveExisting = !append && Boolean(options?.preserveExisting);
    setErrorMessage('');
    if (append) {
      setIsLoadingMore(true);
    } else {

      setIsInitialLoading(!preserveExisting);
      if (!preserveExisting) {
        setPosts([]);
        setHasMorePages(true);
        setCurrentLastId(0);
        currentLastIdRef.current = 0;
        hasMorePagesRef.current = true;
      }
    }

    try {
      const response = await AncialAPI.getFeed<FeedResponse>(
        topic ?? undefined,
        lastId,
        undefined,
        undefined,
        { signal: controller.signal },
        bookmarkFolder || undefined,
      );

      if (controller.signal.aborted || requestedScope !== activeTopicRef.current) {
        return;
      }

      const nextPosts = Array.isArray(response.posts) ? response.posts : [];

      if (nextPosts.length > 0) {
        const nextLastId = response.last_id ?? lastId;

        const nextHasMorePages = Boolean(response.has_more);
        // В кэш — только первая страница: при возврате лента всё равно заново грузит первую
        // страницу, а переписывать в localStorage всё накопленное на каждой подгрузке — это
        // синхронная запись сотен КБ, от которой подтормаживает прокрутка.
        if (!append) {
          writeFeedCache(cacheKey, {
            currentLastId: nextLastId,
            hasMorePages: nextHasMorePages,
            posts: nextPosts,
          });
        }
        setPosts((currentPosts) => (append ? [...currentPosts, ...nextPosts] : nextPosts));
        setCurrentLastId(nextLastId);
        currentLastIdRef.current = nextLastId;
        setHasMorePages(nextHasMorePages);
        hasMorePagesRef.current = nextHasMorePages;
      } else {
        if (!append) {
          setPosts([]);
          writeFeedCache(cacheKey, {
            currentLastId: 0,
            hasMorePages: false,
            posts: [],
          });
        }

        setHasMorePages(false);
        hasMorePagesRef.current = false;
      }
    } catch (error) {
      if (
        error instanceof DOMException &&
        error.name === 'AbortError'
      ) {
        return;
      }

      console.error('Failed to load feed', error);
      if (!append && !preserveExisting) {
        setErrorMessage(strings.somethingwrong);
      }
    } finally {
      if (!controller.signal.aborted && requestedScope === activeTopicRef.current) {
        setIsInitialLoading(false);
        setIsLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    loadPostsRef.current = loadPosts;
  });

  // Плашка «Новые посты»: появились, пока мы сидим на месте. Считаем от самого свежего показанного поста.
  const newestPostId = useMemo(() => posts.reduce((max, post) => Math.max(max, toNumber(post.id)), 0), [posts]);
  const newPostsCount = useNewPostsPeek(topic, newestPostId, !authLoading && !isInitialLoading && !errorMessage);
  const showNewPosts = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadPostsRef.current(0, false, { preserveExisting: true });
  };

  // Снимок ленты под текущую запись истории — для «Назад» из поста (см. feed-snapshot).
  useEffect(() => {
    if (posts.length === 0) return;
    saveFeedSnapshot(getEntryKey(), {
      cacheKey: getFeedCacheKey(feedScope, user?.id, isAuthenticated),
      currentLastId,
      hasMorePages,
      posts,
    });
  }, [posts, currentLastId, hasMorePages, feedScope, user?.id, isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;

    const cacheKey = getFeedCacheKey(feedScope, user?.id, isAuthenticated);

    // «Назад/Вперёд»: лента поднимается из снимка со всеми подгруженными постами, без запроса
    // и без прокрутки вверх — позицию возвращает scroll-restore.
    if (isRestoreNavigation()) {
      const snapshot = getFeedSnapshot<PostData>(getEntryKey(), cacheKey);
      if (snapshot) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- снимок в памяти, сеттлеры здесь источник правды
        setErrorMessage('');
        setPosts(snapshot.posts);
        setCurrentLastId(snapshot.currentLastId);
        setHasMorePages(snapshot.hasMorePages);
        currentLastIdRef.current = snapshot.currentLastId;
        hasMorePagesRef.current = snapshot.hasMorePages;
        setIsInitialLoading(false);
        return;
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    const cached = readFeedCache(cacheKey);

    if (cached) {
      // SWR: мгновенная гидратация ленты из кэша до фоновой перезаливки — сеттлеры здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErrorMessage('');
      setPosts(cached.posts);
      setCurrentLastId(cached.currentLastId);
      setHasMorePages(cached.hasMorePages);
      currentLastIdRef.current = cached.currentLastId;
      hasMorePagesRef.current = cached.hasMorePages;
      setIsInitialLoading(false);
      void loadPostsRef.current(0, false, { preserveExisting: true });
      return;
    }

    void loadPostsRef.current(0);
  }, [authLoading, isAuthenticated, feedScope, user?.id]);

  useEffect(() => {
    if (topic !== 'bookmarked' || !isAuthenticated) return;
    const refresh = () => { void loadPostsRef.current(0, false, { preserveExisting: true }); };
    window.addEventListener(BOOKMARK_FOLDERS_CHANGED, refresh);
    return () => window.removeEventListener(BOOKMARK_FOLDERS_CHANGED, refresh);
  }, [isAuthenticated, topic]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = topicButtonsRef.current;
      const activeButton = container?.querySelector<HTMLElement>('[data-topic-active="true"]');

      if (!container || !activeButton) return;

      const scrollLeft =
        activeButton.offsetLeft - container.offsetWidth / 2 + activeButton.offsetWidth / 2;

      container.scrollTo({
        left: scrollLeft,
        behavior: 'smooth',
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [isAuthenticated, lang, topic, topicButtonsRef]);

  useEffect(() => {
    const el = topicButtonsRef.current;
    if (!el) return;

    const isCardUnderTopicBar = (): boolean => {
      const topicBar = topicBarRef.current;
      const postsLine = postsLineRef.current;
      if (!topicBar || !postsLine) return false;

      // На телефоне обе подложки скрыты. Карточки идут по вертикали без перекрытий.
      if (!leftGradRef.current?.getClientRects().length) return false;
      const cards = postsLine.querySelectorAll<HTMLElement>('[id^="postdiv"], .loading-skeleton');
      const topicRect = topicBar.getBoundingClientRect();
      let low = 0;
      let high = cards.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        const rect = cards[mid].getBoundingClientRect();
        if (rect.bottom <= topicRect.top) low = mid + 1;
        else if (rect.top >= topicRect.bottom) high = mid;
        else return true;
      }
      return false;
    };

    const updateGradients = () => {
      const isBlocked = isCardUnderTopicBar();
      const canScrollLeft = !isBlocked && el.scrollLeft > 4;
      const canScrollRight = !isBlocked && el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      if (leftGradRef.current) {
        leftGradRef.current.style.opacity = canScrollLeft ? '1' : '0';
      }
      if (rightGradRef.current) {
        rightGradRef.current.style.opacity = canScrollRight ? '1' : '0';
      }
    };

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateGradients();
      });
    };

    updateGradients();

    el.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    ro?.observe(el);
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(scheduleUpdate) : null;
    mo?.observe(el, { childList: true, subtree: true });

    const postsEl = postsLineRef.current;
    const postsMo = typeof MutationObserver !== 'undefined' && postsEl
      ? new MutationObserver(scheduleUpdate)
      : null;
    if (postsEl && postsMo) {
      postsMo.observe(postsEl, { childList: true, subtree: true });
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      el.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      ro?.disconnect();
      mo?.disconnect();
      postsMo?.disconnect();
    };
  }, [topicButtonsRef]);

  useLoadMoreObserver(loadMoreRef, () => {
    if (!hasMorePagesRef.current || isBusyRef.current) return;
    void loadPostsRef.current(currentLastIdRef.current, true);
  }, [posts.length, feedScope]);

  const handleBookmark = async (post: PostData, nextValue: boolean) => {
    try {
      const response = (await AncialAPI.postAction('bookmark', { pid: post.id })) as { message: string, action: string };

      showNote({
        content: getApiMessage(response.message, lang),
        html: true,
        type: 'success',
        time: 5,
      });

      if (topic === 'bookmarked' && response.action === 'removed') {
        setPosts((current) => current.filter((item) => String(item.id) !== String(post.id)));
        window.dispatchEvent(new Event(BOOKMARK_FOLDERS_CHANGED));
      } else setPosts((currentPosts) =>
        currentPosts.map((currentPost) =>
          String(currentPost.id) === String(post.id)
            ? applyBookmarkResult(currentPost, response.action, nextValue)
            : currentPost,
        ),
      );
    } catch (error) {
      console.error('Bookmark failed', error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const handleVote = async (post: PostData, direction: 'up' | 'down') => {
    try {
      const response = (await AncialAPI.votePost(post.id, direction)) as { status: string };

      if (response.status === 'nlog') {
        showNote({
          content: strings.logintoreact,
          type: 'success',
          time: 5,
        });
        return;
      }

      applyVoteState(post, direction);
    } catch (error) {
      console.error('Vote failed', error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const openReportModal = (id: Id, type: number) => {
    setReportTarget({ id, type });
    setIsReportModalOpen(true);
  };

  const openCommentsModal = (post: PostData) => {
    setActiveCommentsPost(post);
    commentsList.reset();
    setReplyTo(null);
    setIsCommentsModalOpen(true);
    void loadComments(post.id);
  };

  const postActions = useStableCallbacks({
    onBookmark: handleBookmark,
    onComment: openCommentsModal,
    onDelete: (post: PostData) => {
      setDeleteTarget(post);
      setIsDeleteModalOpen(true);
    },
    onNavigate: (href: string) => router.push(href),
    onReport: (post: PostData) => openReportModal(post.id, 2),
    onVote: handleVote,
  });

  const handleCreateComment = async (options?: CommentSubmitOptions): Promise<boolean> => {
    if (!activeCommentsPost) return false;
    const text = (options?.text ?? '').trim();
    if (!text && !options?.mediaUrl) return false;
    const postId = activeCommentsPost.id;
    const reply = replyTo;
    setReplyTo(null);
    try {
      await commentsList.create(postId, text, reply, options);
      incrementCommentsCount(postId, 1);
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
    const postId = activeCommentsPost?.id;
    try {
      // Корневой удаляется вместе с ответами — счётчик уменьшаем на всё удалённое.
      const deleted = await commentsList.remove(comment);
      showNote({
        content: lang?.deleted || 'Удалено',
        type: 'success',
        time: 5,
      });
      if (postId) incrementCommentsCount(postId, -deleted);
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
    if (!reportTarget) return;

    const currentTarget = reportTarget;
    setIsReportModalOpen(false);

    try {
      const response = (await AncialAPI.reportAction({ id: currentTarget.id, type: currentTarget.type, comment: reason })) as { message: string };

      showNote({
        content: getApiMessage(response.message, lang, lang?.report_sent || 'Жалоба отправлена'),
        html: true,
        type: 'success',
        time: 5,
      });
    } catch (error) {
      console.error('Report failed', error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const handleDeletePost = async () => {
    if (!deleteTarget) return;

    const currentTarget = deleteTarget;
    setIsDeleteModalOpen(false);

    try {
      const response = (await AncialAPI.deletePost(currentTarget.id)) as { message: string };

      showNote({
        content: getApiMessage(response.message, lang, lang?.post_deleted || 'Пост удален'),
        html: true,
        type: 'success',
        time: 5,
      });

      setPosts((currentPosts) =>
        currentPosts.filter((currentPost) => String(currentPost.id) !== String(currentTarget.id)),
      );
    } catch (error) {
      console.error('Delete post failed', error);
      showNote({
        content: lang?.errorhappend || 'Произошла ошибка =(',
        type: 'error',
        time: 10,
      });
    }
  };

  return (
    <div className="flex flex-col jusitify-center items-center gap-3">
      <div
        ref={topicBarRef}
        className="relative max-w-3xl w-full flex items-center justify-center sticky top-0 bg-gradient-to-b from-black via-black/90 to-transparent z-[25]"
      >
        <div
          ref={leftGradRef}
          className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 hidden w-16 bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity duration-300 lg:block"
        />
        <div
          ref={rightGradRef}
          className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 hidden w-16 bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity duration-300 lg:block"
        />
        {newPostsCount > 0 ? (
          <button
            type="button"
            onClick={showNewPosts}
            aria-live="polite"
            className="glass-panel [--glass-tint:var(--color-purple-600)] [--glass-alpha:0.45] [--glass-sat:2] absolute left-1/2 top-full z-30 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-600/30 px-4 py-2 text-sm font-semibold text-white shadow transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 hover:[--glass-tint:var(--color-purple-500)] hover:[--glass-alpha:0.75] active:scale-95"
          >
            <Icon name="IC-chevron-down" className="h-5 w-5 rotate-180 fill-white" />
            {lang?.feed_new_posts || 'Новые посты'} · {formatNewPostsCount(newPostsCount)}
          </button>
        ) : null}
        <div
          id="topic-buttons"
          ref={topicButtonsRef}
          className="drag-scroll overflow-x-auto p-3 md:px-0 flex flex-nowrap viewport rounded-b-xl transition-[padding] ease-[ease] duration-300 w-full"
        >
          <div className="flex flex-row flex-nowrap gap-3 flex-shrink-0">
            {topic === 'bookmarked' && isAuthenticated ? (
              <BookmarkFolderBar
                activeId={bookmarkFolder}
                onSelect={(id) => {
                  const params = new URLSearchParams({ topic: 'bookmarked' });
                  if (id) params.set('folder', String(id));
                  router.push(`/feed?${params}`);
                }}
              />
            ) : (
              <>
                {isAuthenticated && (
                  <Link
                    href="/feed/create"
                    className="w-max flex-none lg:flex-grow rounded-full block"
                  >
                    <div className="w-full relative flex rounded-full px-3 py-2 shadow border border-purple-500 bg-zinc-900 text-white fill-white hover:bg-purple-600 hover:text-white hover:fill-white transition-[background-color,color,fill,scale,transform] ease-[ease] duration-300 cursor-pointer justify-center items-center gap-1.5 active:scale-95">
                      <Icon name="IC-plus" className="w-8 h-8" />
                      <span className="text-lg font-bold">{strings.post}</span>
                    </div>
                  </Link>
                )}

            {isAuthenticated && (
              <TopicButton
                active={topic === null}
                icon="IC-friends"
                label={strings.my}
                onClick={() => openTopic(null)}
              />
            )}

            <TopicButton
              active={topic === 'all'}
              icon="IC-all"
              label={strings.all}
              onClick={() => openTopic('all')}
            />

            <TopicButton
              active={topic === 'it'}
              icon="IC-it"
              label={strings.it}
              onClick={() => openTopic('it')}
            />

            <TopicButton
              active={topic === 'investment'}
              icon="IC-invest"
              label={strings.investment}
              onClick={() => openTopic('investment')}
            />

            <TopicButton
              active={topic === 'games'}
              className="hidden sm:flex"
              icon="IC-games"
              label={strings.games}
              onClick={() => openTopic('games')}
            />

            <TopicButton
              active={topic === 'news'}
              className="hidden sm:flex"
              icon="IC-news"
              label={strings.news}
              onClick={() => openTopic('news')}
            />

            <TopicButton
              active={topic === 'photo'}
              className="hidden sm:flex"
              icon="IC-photos"
              label={strings.photo}
              onClick={() => openTopic('photo')}
            />

            <TopicButton
              active={topic === 'music'}
              className="hidden sm:flex"
              icon="IC-music"
              label={strings.music}
              onClick={() => openTopic('music')}
            />

            <TopicButton
              active={topic === 'films'}
              className="hidden sm:flex"
              icon="IC-cinema"
              label={strings.films}
              onClick={() => openTopic('films')}
            />

            <TopicButton
              active={topic === 'humor'}
              className="hidden sm:flex"
              icon="IC-emoji"
              label={strings.humor}
              onClick={() => openTopic('humor')}
            />

            <TopicButton
              active={topic === 'science'}
              className="hidden sm:flex"
              icon="IC-science"
              label={strings.science}
              onClick={() => openTopic('science')}
            />

            <TopicButton
              active={topic === 'tourism'}
              className="hidden sm:flex"
              icon="IC-tour"
              label={strings.tourism}
              onClick={() => openTopic('tourism')}
            />

            <TopicButton
              active={topic === 'sport'}
              className="hidden sm:flex"
              icon="IC-sport"
              label={strings.sport}
              onClick={() => openTopic('sport')}
            />

            <TopicButton
              active={topic === 'food'}
              className="hidden sm:flex"
              icon="IC-food"
              label={strings.food}
              onClick={() => openTopic('food')}
            />

            <div
              onClick={() => setIsTopicsModalOpen(true)}
              className="sm:hidden w-max flex-grow rounded-full shadow"
            >
              <div className="w-full h-full relative flex rounded-full p-2 transition-[background-color,color,fill,scale,transform] ease-[ease] duration-300 cursor-pointer jusitfy-center items-center gap-1.5 active:scale-95 bg-zinc-900 hover:bg-zinc-200 text-zinc-200 fill-zinc-200 hover:text-zinc-800 hover:fill-zinc-800 border border-zinc-600/30">
                <Icon name="IC-morebars" className="w-8 h-8" />
                <span className="text-lg font-bold">{strings.more}</span>
              </div>
            </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="w-full flex flex-col gap-3 justify-center items-center -mt-3">
        <div ref={postsLineRef} className="max-w-3xl w-full flex flex-col gap-3" id="ugpostsline">
          {isInitialLoading ? (
            <>
              <FeedPostSkeleton />
              <FeedPostSkeleton />
              <FeedPostSkeleton />
            </>
          ) : errorMessage ? (
            <ErrorState title={errorMessage} onRetry={() => void loadPostsRef.current?.(0, false)} />
          ) : posts.length > 0 ? (
            <PostsRenderer
              currentUserId={user?.id ?? null}
              lang={postCardLang}
              {...postActions}
              posts={posts}
            />
          ) : (
            <EmptyIllustration title={strings.noposts} description={strings.nopostsdesc} />
          )}
        </div>

        {isLoadingMore && (
          <div id="load-more-indicator" className="text-center py-6 pt-0 w-full max-w-3xl flex flex-col gap-3">
            <FeedPostSkeleton />
            <FeedPostSkeleton />
          </div>
        )}

        {!isInitialLoading && !isLoadingMore && posts.length > 0 && !hasMorePages && (
          <div id="load-more-indicator" className="text-center w-full max-w-3xl px-3 md:px-0">
            <div className="border border-zinc-600/30 w-full text-center text-zinc-400 py-6 bg-zinc-900 rounded-3xl">
              {strings.nomoreposts}
            </div>
          </div>
        )}

        <div ref={loadMoreRef} className="h-1 w-full max-w-3xl"></div>
      </div>

      <Modal
        isOpen={isTopicsModalOpen}
        onClose={() => setIsTopicsModalOpen(false)}
        title={strings.more}
        width="md"
      >
        <div className="grid grid-cols-2 gap-3 w-full max-h-96 viewport">
          {topicOptions.map((option) => (
            <MobileTopicCard
              key={option.value}
              active={topic === option.value}
              icon={option.icon}
              label={option.label}
              onClick={() => {
                setIsTopicsModalOpen(false);
                openTopic(option.value);
              }}
            />
          ))}
          <div className="w-full h-[1px]"></div>
        </div>
      </Modal>

      {reportTarget ? (
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          onReport={(reason) => void handleReport(reason)}
          reasons={buildPostReportReasons(strings)}
          title={strings.report}
        />
      ) : null}

      {activeCommentsPost ? (
        <CommentsModal
          isOpen={isCommentsModalOpen}
          onClose={() => setIsCommentsModalOpen(false)}
          title={strings.postcomments}
          comments={comments}
          isLoading={isCommentsLoading}
          isAuthenticated={isAuthenticated}
          resetKey={activeCommentsPost.id}
          replyTo={replyTo}
          onReply={setReplyTo}
          onCancelReply={() => setReplyTo(null)}
          onSubmit={handleCreateComment}
          sort={commentsList.sort}
          onSortChange={commentsList.changeSort}
          hasMore={commentsList.hasMore}
          isLoadingMore={commentsList.isLoadingMore}
          onLoadMore={() => void commentsList.loadMore()}
          reveal={commentsList.revealTarget}
          onDelete={handleDeleteComment}
          onReport={(targetComment) => openReportModal(targetComment.id, 4)}
          onNavigateToUser={(username) => {
            setIsCommentsModalOpen(false);
            router.push(`/@${username}`);
          }}
          deleteLabel={strings.delete}
          reportLabel={strings.report}
          emptyTitle={strings.emptycomments}
          emptyDescription={strings.emptycommentsdesc}
          writeCommentPlaceholder={strings.writecomment}
        />
      ) : null}

      {deleteTarget ? (
        <DeletePostModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={() => void handleDeletePost()}
          strings={strings}
        />
      ) : null}
    </div>
  );
}
