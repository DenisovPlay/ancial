'use client';
import { coerceToFinite as toNumber } from '../lib/convert';

import { usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { memo, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCopyToClipboard } from '../hooks/use-copy-to-clipboard';
import { cn } from '../lib/cn';
import { cache } from '../lib/cache';
import { useMentionNavigation } from '../hooks/use-mention-navigation';
import { useSanitizedHtml } from '../lib/use-sanitized-html';
import { getOriginalImageSrc } from '../lib/optimized-image-src';
import { ensureCarouselScrollDelegation, scrollCarousel } from './carousel-delegation';

import { type ImageViewerSlide } from './image-viewer-modal';
import { DropdownIconActions } from './dropdown-icon-actions';
import { Dropdown, DropdownItem } from './navigation';
import { useIsUserHidden, useUserBlockAction } from '../lib/user-blocks';
import { useAuth } from '../context/AuthContext';
import { topicKey, topicLabel } from '../lib/post-topics';
import { useNotification } from '../context/NotificationContext';
import YandexRtb, { YANDEX_RTB_ENABLED } from './yandex-rtb';
import Link from "@/app/components/app-link";
import TrackPreview from '../messages/components/track-preview';
import PostWidgetPoll, { type PollWidgetData } from './post-widget-poll';
import PostWidgetQuote, { type QuoteWidgetData } from './post-widget-quote';
import { parsePostContentToHtml } from './post-parser';

const ImageViewerModal = dynamic(() => import('./image-viewer-modal'), { ssr: false });
const DonateModal = dynamic(() => import('../wallet/components/donate-modal').then((mod) => mod.DonateModal), { ssr: false });
const ShareModal = dynamic(() => import('./share-modal'), { ssr: false });
const BookmarkFoldersModal = dynamic(
  () => import('./bookmark-folders').then((mod) => mod.BookmarkFoldersModal),
  { ssr: false },
);
const PostSeriesEditorModal = dynamic(
  () => import('../feed/post/[id]/post-series').then((mod) => mod.PostSeriesEditorModal),
  { ssr: false },
);
const PostSeriesModal = dynamic(
  () => import('../feed/post/[id]/post-series').then((mod) => mod.PostSeriesModal),
  { ssr: false },
);
import { SITE_URL } from '../config';
import { formatRelativeTime } from '../lib/time';
import { detectTextLanguage, htmlToPlainText, translatePostText, translateToLang } from '../lib/translate';



import AccountName from './account-name';
import AppImage from './app-image';
import Icon from './svg-icon';
import { VOTE_ROW_TEXT, VOTE_BUTTON, VOTE_ICON, VOTE_SCORE, VOTE_NEXT_ACTION } from './vote-control-layout';
import { useAppearanceMotion } from '../lib/use-appearance';

type Id = string | number;
type VoteDirection = 'up' | 'down';
type UserVoteState = VoteDirection | null;

export interface PostAuthor {
  id: Id;
  img: string;
  name: string;
  slnk?: string | null;
  type: string;
  username?: string | null;
  verify?: boolean | number | string | null;
}

export type PostImage = ImageViewerSlide;

export type PostWidget =
  | PollWidgetData
  | QuoteWidgetData
  | { type: 'music'; track_id: number | string };

export interface PostSeriesSummary {
  id: number;
  title: string;
  description?: string | null;
  position: number;
  total: number;
}

export interface PostData {
  author: PostAuthor;
  bookmarked_amount?: number | string | null;
  can_edit?: boolean | number | string | null;
  /** Можно ли закрепить/открепить (своя страница или право в сообществе) и закреплён ли пост. */
  can_pin?: boolean | number | string | null;
  is_pinned?: boolean | number | string | null;
  comments_count?: number | string | null;
  content?: string | null;
  id: Id;
  images?: PostImage[] | null;
  is_bookmarked?: boolean | number | string | null;
  is_long_content?: boolean | number | string | null;
  rating?: number | string | null;
  date?: string | null;
  series?: PostSeriesSummary | null;
  tags?: string | null;
  time_elapsed?: string | null;
  title?: string | null;
  user_vote_down?: string | null;
  user_vote_up?: string | null;
  widgets?: PostWidget[] | null;
  youtube_video_id?: string | null;
}


export interface PostCardLang {
  adultContentWarning: string;
  bookmarked: string;
  delete: string;
  edit: string;
  less: string;
  more: string;
  report: string;
  share: string;
  tobookmarks: string;
  translate: string;
}

export interface PostCardProps {
  currentUserId?: Id | null;
  hideComments?: boolean;
  lang?: Partial<PostCardLang>;
  noCollapse?: boolean;
  onBookmark?: (post: PostData, nextValue: boolean) => void;
  onComment?: (post: PostData) => void;
  onDelete?: (post: PostData) => void;
  onDonate?: (post: PostData) => void;
  onEdit?: (post: PostData) => void;
  onManageSeries?: (post: PostData) => void;
  onNavigate?: (href: string, post: PostData) => void;
  onPin?: (post: PostData, nextValue: boolean) => void;
  onReport?: (post: PostData) => void;
  onVote?: (post: PostData, direction: VoteDirection) => void;
  post: PostData;
  renderIndex?: number;
  shareBaseUrl?: string;
}

export interface PostsRendererProps
  extends Omit<PostCardProps, 'post' | 'renderIndex'> {
  className?: string;
  posts: PostData[];
}

const DEFAULT_LANG: PostCardLang = {
  adultContentWarning: 'Изображение может содержать контент 18+',
  bookmarked: 'В закладках',
  delete: 'Удалить',
  edit: 'Редактировать',
  less: 'Свернуть',
  more: 'Показать больше',
  report: 'Пожаловаться',
  share: 'Поделиться',
  tobookmarks: 'В закладки',
  translate: 'Перевести',
};

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function getInitialVote(post: PostData): UserVoteState {
  if (post.user_vote_up === 'voted') return 'up';
  if (post.user_vote_down === 'voted') return 'down';
  return null;
}

function isLegacyCallable(value: unknown): value is (...args: unknown[]) => unknown {
  return typeof value === 'function';
}

function callLegacy(name: string, ...args: unknown[]) {
  if (typeof window === 'undefined') return false;
  const maybeFn = (window as unknown as Record<string, unknown>)[name];
  if (!isLegacyCallable(maybeFn)) return false;
  maybeFn(...args);
  return true;
}

function getShareUrl(post: PostData, shareBaseUrl: string) {
  const normalized = shareBaseUrl.endsWith('/') ? shareBaseUrl : `${shareBaseUrl}/`;
  return `${normalized}${post.id}`;
}

function ImageTile({
  blur,
  image,
  onClick,
  single = false,
}: {
  blur?: boolean;
  image: PostImage;
  onClick: () => void;
  /** Одиночная картинка — на всю ширину поста в своих пропорциях (высота до 24/32rem); в карусели — единая высота слайда. */
  single?: boolean;
}) {
  // Пропорции известны только после загрузки: до неё держим 4:3, потом кадр подгоняется точно (без полос и обрезки).
  const [ratio, setRatio] = useState<number | null>(null);
  const aspect = ratio ?? 4 / 3;
  return (
    <button
      type="button"
      onClick={onClick}
      style={single ? { aspectRatio: aspect, width: `min(100%, calc(var(--single-h) * ${aspect}))` } : undefined}
      className={cn(
        'block max-w-full cursor-pointer overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800 shadow focus:outline-none focus:ring-0 active:scale-95 duration-300',
        single && '[--single-h:24rem] md:[--single-h:32rem]',
        blur && 'blur-lg',
      )}
      aria-label="Open image"
    >
      <AppImage
        width={1200}
        height={900}
        sizes="(max-width: 768px) 100vw, 1200px"
        src={image.url}
        alt=""
        draggable={false}
        onLoad={single ? (event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
        } : undefined}
        className={cn('block object-contain', single ? 'h-full w-full' : 'carousel-slide-img w-auto max-w-full')}
      />
    </button>
  );
}

function ExpandablePostContent({
  content,
  postId,
  onClick,
  strings,
  initiallyOverflowing,
  noCollapse,
}: {
  content: string;
  postId: Id;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  strings: Record<string, string>;
  initiallyOverflowing?: boolean;
  noCollapse?: boolean;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  useMentionNavigation(contentRef);
  // Инициализация из бэкенда — благодаря этому SSR сразу рендерит сжатый пост
  const [isOverflowing, setIsOverflowing] = useState(initiallyOverflowing ?? false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [animate, setAnimate] = useState(false);
  // «Интерфейс → Анимации → Плавное раскрытие».
  const expandMotion = useAppearanceMotion().expand;

  useLayoutEffect(() => {
    if (noCollapse) return;
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      // Не заставляем браузер раскладывать пропущенные cv-auto поддеревья.
      // При появлении текста ResizeObserver повторит измерение.
      if (el.checkVisibility?.({ contentVisibilityAuto: true }) === false) return;
      const fullHeight = el.scrollHeight;
      const MAX_HEIGHT = 260;
      // Сворачиваем только по-настоящему длинные посты: карусель с подписью (~450px) прятать за
      // «Больше» бессмысленно — скрытая часть должна быть хотя бы ещё одним свёрнутым блоком.
      setIsOverflowing(fullHeight > MAX_HEIGHT * 2);
    };

    measure();

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [content, noCollapse]);

  useEffect(() => {
    // Анимация включается только когда пост не свёрнут — сеттлер здесь источник правды.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!noCollapse) setAnimate(true);
  }, [noCollapse]);

  useEffect(() => {
    ensureCarouselScrollDelegation();
  }, []);

  const postHtml = useMemo(() => parsePostContentToHtml(content), [content]);
  const parsedHtmlProps = useSanitizedHtml(postHtml, true, 'navigation');

  if (noCollapse) {
    return (
      <div
        ref={contentRef}
        id={`textblock${postId}`}
        style={{ userSelect: 'text' }}
        className="-mx-3 px-3 w-[calc(100%+1.5rem)] text-base lg:text-lg text-zinc-200 font-medium break-words relative post-content-container my-1"
        dangerouslySetInnerHTML={parsedHtmlProps}
        onClick={onClick}
      />
    );
  }

  return (
    <div className="relative flex flex-col w-full my-1">
      <div
        ref={contentRef}
        id={`textblock${postId}`}
        style={{
          maxHeight: !isExpanded && isOverflowing ? '260px' : '3000px',
          userSelect: 'text',
        }}
        className={cn(
          '-mx-3 px-3 -my-1 py-1 w-[calc(100%+1.5rem)] text-base lg:text-lg text-zinc-200 font-medium break-words overflow-hidden relative post-content-container',
          animate && expandMotion && 'transition-[max-height] duration-500 ease-in-out',
        )}
        dangerouslySetInnerHTML={parsedHtmlProps}
        onClick={onClick}
      />

      {!isExpanded && isOverflowing && (
        <div className="absolute bottom-0 -left-3 -right-3 h-16 bg-gradient-to-t from-zinc-900 via-zinc-900/80 to-transparent pointer-events-none z-10" />
      )}

      {isOverflowing && (
        <button
          type="button"
          id={`moretext${postId}`}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="text-center text-purple-400 hover:text-purple-300 font-semibold cursor-pointer transition-colors ease-[ease] duration-200 py-1.5 mt-1 z-20 flex items-center justify-center gap-1 self-center text-sm"
        >
          <span>{isExpanded ? strings.less : strings.more}</span>
          <Icon name="IC-chevron-down" className={cn('w-4 h-4 fill-current transition-transform duration-300', isExpanded && 'rotate-180')} />
        </button>
      )}
    </div>
  );
}

export function PostCard({
  currentUserId,
  hideComments,
  lang,
  noCollapse,
  onBookmark,
  onComment,
  onDelete,
  onDonate,
  onEdit,
  onManageSeries,
  onNavigate,
  onPin,
  onReport,
  onVote,
  post,
  renderIndex,
  shareBaseUrl,
}: PostCardProps) {
  return (
    <PostCardInner
      currentUserId={currentUserId}
      hideComments={hideComments}
      lang={lang}
      noCollapse={noCollapse}
      onBookmark={onBookmark}
      onComment={onComment}
      onDelete={onDelete}
      onDonate={onDonate}
      onEdit={onEdit}
      onManageSeries={onManageSeries}
      onNavigate={onNavigate}
      onPin={onPin}
      onReport={onReport}
      onVote={onVote}
      post={post}
      renderIndex={renderIndex}
      shareBaseUrl={shareBaseUrl}
    />
  );
}

const PostCardInner = memo(function PostCardInner({
  currentUserId = null,
  hideComments = false,
  lang,
  onBookmark,
  onComment,
  onDelete,
  onDonate,
  onEdit,
  onManageSeries,
  onNavigate,
  onPin,
  onReport,
  onVote,
  post,
  renderIndex = 1,
  shareBaseUrl = `${SITE_URL}/feed/post`,
  noCollapse = false,
}: PostCardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { lang: authLang } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();
  const blockUser = useUserBlockAction();
  const isUserAuthor = post.author.type === 'user' || String(post.author.type) === '1';
  const canBlockAuthor = isUserAuthor && Boolean(currentUserId) && String(post.author.id) !== String(currentUserId);
  const authorHidden = useIsUserHidden(isUserAuthor ? post.author.id : 0);
  const canEdit = flag(post.can_edit);
  const isPinned = flag(post.is_pinned);
  const canPin = Boolean(onPin) && flag(post.can_pin);
  const initialBookmarked = flag(post.is_bookmarked);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [bookmarkedAmount, setBookmarkedAmount] = useState(() => toNumber(post.bookmarked_amount));
  const [isBookmarked, setIsBookmarked] = useState(initialBookmarked);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [seriesViewOpen, setSeriesViewOpen] = useState(false);
  const bookmarkHoldTimerRef = useRef<number | null>(null);
  const bookmarkHeldRef = useRef(false);
  const seriesPost = useMemo(
    () => ({
      id: Number(post.id),
      title: post.title ?? null,
      excerpt: post.content ? htmlToPlainText(post.content).slice(0, 120) : null,
      image: post.images?.[0]?.url ?? null,
      image_blur: Boolean(post.images?.[0]?.blur),
      images_count: post.images?.length ?? 0,
    }),
    [post.id, post.title, post.content, post.images],
  );
  const [rating, setRating] = useState(() => toNumber(post.rating));
  const [userVote, setUserVote] = useState<UserVoteState>(() => getInitialVote(post));
  const [closingImageIndex, setClosingImageIndex] = useState<number | null>(null);
  const closingImageTimerRef = useRef<number | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [shareMounted, setShareMounted] = useState(false);
  if (isShareOpen && !shareMounted) setShareMounted(true);
  const [customImages, setCustomImages] = useState<ImageViewerSlide[]>([]);
  // Миниатюры вложений, уже загруженные в ленте: просмотрщик показывает их, пока грузится оригинал.
  const [attachmentPreviews, setAttachmentPreviews] = useState<string[]>([]);
  const [isTranslated, setIsTranslated] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState<string | null>(null);
  const [translatedContent, setTranslatedContent] = useState<string | null>(null);

  // Синхронизация локального (оптимистичного) состояния с обновлёнными props.post
  // БЕЗ remount: раньше карточка пересоздавалась по key=syncKey при каждом лайке/комменте,
  // что закрывало просмотрщик картинок и сбрасывало скролл. Паттерн React
  // «adjusting state when props change»: сравнение на рендере + сеттлер.
  const [syncedPost, setSyncedPost] = useState(post);
  if (post !== syncedPost) {
    setSyncedPost(post);
    setBookmarkedAmount(toNumber(post.bookmarked_amount));
    setIsBookmarked(flag(post.is_bookmarked));
    setRating(toNumber(post.rating));
    setUserVote(getInitialVote(post));
    // Текст поста сменился (например, после редактирования) — старый перевод больше не актуален.
    setIsTranslated(false);
    setTranslatedTitle(null);
    setTranslatedContent(null);
  }

  const interfaceLang = authLang?.langname || 'ru';
  const detectedPostLang = useMemo(
    () => detectTextLanguage(`${post.title || ''} ${post.content || ''}`),
    [post.title, post.content],
  );
  const showTranslateButton = detectedPostLang !== null && detectedPostLang !== interfaceLang;

  const handleToggleTranslate = async () => {
    if (isTranslating) return;

    if (isTranslated) {
      setIsTranslated(false);
      return;
    }

    if (translatedTitle !== null || translatedContent !== null) {
      setIsTranslated(true);
      return;
    }

    setIsTranslating(true);
    try {
      const [nextTitle, nextContent] = await Promise.all([
        post.title ? translateToLang(htmlToPlainText(post.title), interfaceLang) : Promise.resolve(null),
        post.content ? translatePostText(htmlToPlainText(post.content), interfaceLang) : Promise.resolve(null),
      ]);
      setTranslatedTitle(nextTitle);
      setTranslatedContent(nextContent);
      setIsTranslated(true);
    } catch (error) {
      console.error('Translate failed', error);
      showNote({
        content: authLang?.translate_failed || 'Не удалось перевести пост',
        type: 'error',
        time: 4,
      });
    } finally {
      setIsTranslating(false);
    }
  };

  const displayTitle = isTranslated && translatedTitle !== null ? translatedTitle : post.title;
  const displayContent = isTranslated && translatedContent !== null ? translatedContent : post.content;


  const strings = { ...DEFAULT_LANG, ...lang };
  const images = post.images ?? [];
  useEffect(() => {
    if (images.length >= 2) ensureCarouselScrollDelegation();
  }, [images.length]);
  const activeImages = useMemo<ImageViewerSlide[]>(
    () => (customImages.length > 0 ? customImages : images.map((image, index) => ({ ...image, previewUrl: attachmentPreviews[index] }))),
    [attachmentPreviews, customImages, images],
  );
  const hasBlurredImages = images.some((image) => flag(image.blur));
  const showAd = renderIndex !== undefined && renderIndex >= 0 && (renderIndex + 1) % 5 === 0;
  const authorHref =
    post.author.type === 'user'
      ? `/@${post.author.username ?? ''}`
      : `/$${post.author.slnk ?? ''}`;
  const shareUrl = getShareUrl(post, shareBaseUrl);
  const isOwnUser = String(post.author.id) === String(currentUserId ?? '');
  const voteUpClass = userVote === 'up' ? 'fill-green-500 text-green-500 animate-vote-up' : '';
  const voteDownClass = userVote === 'down' ? 'fill-red-500 text-red-500 animate-vote-down' : '';

  function handleCloseImage() {
    if (selectedImageIndex !== null) {
      setClosingImageIndex(selectedImageIndex);
    }
    setSelectedImageIndex(null);

    if (closingImageTimerRef.current !== null) {
      window.clearTimeout(closingImageTimerRef.current);
    }

    closingImageTimerRef.current = window.setTimeout(() => {
      setClosingImageIndex(null);
      setCustomImages([]);
      closingImageTimerRef.current = null;
    }, 300);
  }

  const closeImageFromKeyboard = useEffectEvent(handleCloseImage);
  useEffect(() => {
    if (selectedImageIndex === null) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeImageFromKeyboard();
        return;
      }

      if (activeImages.length <= 1) return;
      if (event.key === 'ArrowRight') {
        setSelectedImageIndex((current) =>
          current === null ? 0 : (current + 1) % activeImages.length,
        );
      }
      if (event.key === 'ArrowLeft') {
        setSelectedImageIndex((current) =>
          current === null ? 0 : (current - 1 + activeImages.length) % activeImages.length,
        );
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeImages.length, selectedImageIndex]);

  useEffect(() => {
    return () => {
      if (closingImageTimerRef.current !== null) {
        window.clearTimeout(closingImageTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const postEl = document.getElementById(`postdiv${post.id}`);
    if (!postEl) return;

    let isDragging = false;
    let startX = 0;
    let scrollLeft = 0;
    let activeContainer: HTMLElement | null = null;
    let hasMoved = false;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const container = target.closest('.overflow-x-auto') as HTMLElement;
      if (!container || container.querySelector('table')) return;

      isDragging = true;
      window.addEventListener('mouseup', handleMouseUpOrLeave);
      window.addEventListener('mousemove', handleMouseMove);
      activeContainer = container;
      startX = e.pageX - container.offsetLeft;
      scrollLeft = container.scrollLeft;
      hasMoved = false;

      container.style.scrollSnapType = 'none';
      container.style.scrollBehavior = 'auto';
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !activeContainer) return;
      e.preventDefault();
      const x = e.pageX - activeContainer.offsetLeft;
      const walk = (x - startX) * 1.5;
      activeContainer.scrollLeft = scrollLeft - walk;
      if (Math.abs(walk) > 5) {
        hasMoved = true;
      }
    };

    const handleMouseUpOrLeave = (e: MouseEvent) => {
      if (!isDragging || !activeContainer) return;

      activeContainer.style.scrollSnapType = '';
      activeContainer.style.scrollBehavior = '';

      isDragging = false;
      window.removeEventListener('mouseup', handleMouseUpOrLeave);
      window.removeEventListener('mousemove', handleMouseMove);
      activeContainer = null;
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (hasMoved) {
        e.stopPropagation();
        e.preventDefault();
        hasMoved = false;
      }
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName.toLowerCase() === 'img') {
        e.preventDefault();
      }
    };

    postEl.addEventListener('mousedown', handleMouseDown);
    postEl.addEventListener('click', handleClickCapture, true);
    postEl.addEventListener('dragstart', handleDragStart);

    return () => {
      postEl.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUpOrLeave);
      postEl.removeEventListener('click', handleClickCapture, true);
      postEl.removeEventListener('dragstart', handleDragStart);
    };
  }, [post.id]);

  const navigateTo = (href: string) => {
    onNavigate?.(href, post);
    if (onNavigate) return;
    if (callLegacy('topage', href)) return;
    router.push(href);
  };

  // Страница самого поста: ссылка на неё с карточки не нужна. Пост открывает только клик по заголовку.
  const postHref = `/feed/post/${encodeURIComponent(String(post.id))}`;
  const isPostPage = pathname === postHref || pathname === `${postHref}/`;

  const handleVote = (direction: VoteDirection) => {
    if (onVote) {
      onVote(post, direction);
      return;
    }

    if (direction === 'up') {
      if (userVote === 'up') return;

      if (userVote === 'down') {
        setUserVote(null);
        setRating((current) => current + 1);
      } else {
        setUserVote('up');
        setRating((current) => current + 1);
      }
    } else {
      if (userVote === 'down') return;

      if (userVote === 'up') {
        setUserVote(null);
        setRating((current) => current - 1);
      } else {
        setUserVote('down');
        setRating((current) => current - 1);
      }
    }

    callLegacy('vote', String(post.id), direction);
  };

  const handleBookmark = () => {
    if (onBookmark) {
      onBookmark(post, !isBookmarked);
      return;
    }

    const nextValue = !isBookmarked;
    setIsBookmarked(nextValue);
    setBookmarkedAmount((current) => Math.max(0, current + (nextValue ? 1 : -1)));
    callLegacy('bookmark', post.id);
  };

  const handlePin = () => {
    onPin?.(post, !isPinned);
  };

  const handleDonate = () => {
    onDonate?.(post);
  };

  const handleEdit = () => {
    onEdit?.(post);
    if (onEdit) return;
    navigateTo(`/feed/edit?id=${post.id}`);
  };

  const handleDelete = () => {
    onDelete?.(post);
    if (!onDelete) {
      callLegacy('del_post_modal', post.id, post.author.id);
    }
  };

  const handleComment = () => {
    onComment?.(post);
    if (!onComment) {
      callLegacy('show_comments', post.id);
    }
  };

  const handleReport = () => {
    onReport?.(post);
    if (!onReport) {
      callLegacy('open_report_moda', post.id, 2);
    }
  };

  const handleShare = () => {
    setIsShareOpen(true);
  };

  const handleOpenImage = (index: number) => {
    if (closingImageTimerRef.current !== null) {
      window.clearTimeout(closingImageTimerRef.current);
      closingImageTimerRef.current = null;
    }
    setClosingImageIndex(null);
    const thumbs = document.querySelectorAll<HTMLImageElement>(`#postdiv${post.id} button[aria-label="Open image"] img`);
    setAttachmentPreviews(Array.from(thumbs, (thumb) => thumb.currentSrc || thumb.src));
    setSelectedImageIndex(index);
  };

  const activeImageIndex = selectedImageIndex ?? closingImageIndex;
  const selectedImage = activeImageIndex === null ? null : activeImages[activeImageIndex];

  const handlePrevImage = () => {
    setSelectedImageIndex((current) =>
      current === null ? 0 : (current - 1 + activeImages.length) % activeImages.length,
    );
  };

  const handleNextImage = () => {
    setSelectedImageIndex((current) =>
      current === null ? 0 : (current + 1) % activeImages.length,
    );
  };

  const handlePostContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;

    // Telegram-style спойлер: клик снимает блюр
    const spoilerEl = target.closest('.ancial-spoiler') as HTMLElement | null;
    if (spoilerEl && !spoilerEl.classList.contains('revealed')) {
      spoilerEl.classList.add('revealed');
      return;
    }

    // Стикеры: копируем шорткод в буфер обмена, не открывая просмотрщик фото
    const stickerWrapper = target.closest('.inline-sticker-wrapper') as HTMLElement | null;
    if (stickerWrapper) {
      e.stopPropagation();
      const code = stickerWrapper.getAttribute('data-sticker');
      const textToCopy = code ? `:${code}:` : stickerWrapper.querySelector('img')?.getAttribute('data-clipboard-text');
      if (textToCopy && typeof navigator !== 'undefined' && navigator.clipboard) {
        void copyToClipboard(textToCopy);
        showNote({
          content: authLang?.copied || 'Скопировано',
          type: 'success',
          time: 2,
        });
      }
      return;
    }

    if (target.tagName.toLowerCase() === 'img') {
      const imgEl = target as HTMLImageElement;

      const isPostImage = (img: HTMLImageElement) => {
        if (img.closest('.inline-sticker-wrapper') || img.closest('[data-sticker]') || img.hasAttribute('data-clipboard-text')) {
          return false;
        }
        const src = img.src || '';
        if (
          src.includes('/stickers/') ||
          src.includes('betterttv.net') ||
          src.includes('7tv.app') ||
          src.includes('/api/7tv/') ||
          src.includes('/api/V2/7tv/')
        ) {
          return false;
        }
        return img.classList.contains('object-cover') || img.classList.contains('object-contain');
      };

      if (!isPostImage(imgEl)) return;

      const container = document.getElementById(`textblock${post.id}`);
      if (container) {
        const allImgs = Array.from(container.getElementsByTagName('img')).filter(isPostImage);
        const clickedIndex = allImgs.indexOf(imgEl);
        if (clickedIndex !== -1) {
          // В ленте картинки идут через оптимизатор — в просмотрщик отдаём оригиналы.
          const inlineSlides = allImgs.map(img => ({ url: getOriginalImageSrc(img.src), previewUrl: img.currentSrc || img.src }));
          setCustomImages(inlineSlides);
          setSelectedImageIndex(clickedIndex);
        }
      }
    }
  };

  // Автора только что добавили в чёрный список или игнор — пост пропадает сразу.
  if (authorHidden) return null;

  return (
    <>
      <div
        id={`postdiv${post.id}`}
        className="cv-auto p-3 transition ease-[ease] duration-300 rounded-3xl border border-zinc-600/30 bg-zinc-900 flex flex-col gap-3 w-full shadow text-zinc-100"
      >
        <div className="text-sm lg:text-base text-zinc-400 font-medium flex items-center gap-1.5 min-w-0">
          <Link
            href={authorHref}
            className="active:scale-95 transition-transform ease-[ease] duration-300 w-10 h-10 rounded-3xl shadow cursor-pointer shrink-0 overflow-hidden"
            aria-label={post.author.name}
          >
            <AppImage width={40} height={40} src={post.author.img} fallbackSrc="/img/placeholders/user.png" alt="" className="block h-full w-full object-cover" />
          </Link>

          <div className="flex flex-col min-w-0 shrink">
            <Link
              href={authorHref}
              className="cursor-pointer text-zinc-200 hover:text-zinc-100 active:scale-95 transition-[color,scale,transform] ease-[ease] duration-300 font-medium flex items-center gap-1.5 text-left min-w-0"
            >
              <AccountName user={post.author} nameClassName="font-medium" />
            </Link>
            <span className="flex items-center gap-1.5 text-zinc-400 text-xs lg:text-sm">
              {isPinned ? (
                <span className="flex items-center gap-1 text-purple-300" data-tip={authLang?.post_pinned || 'Закреплено'}>
                  <Icon name="IC-pin" className="h-3.5 w-3.5 fill-current" />
                  {authLang?.post_pinned || 'Закреплено'}
                  <span aria-hidden className="text-zinc-600">·</span>
                </span>
              ) : null}
              {formatRelativeTime(post.date || post.time_elapsed, authLang, post.time_elapsed || '')}
            </span>
          </div>

          <div className="flex-grow flex items-center gap-1.5">
            {post.author.type === 'user' && !isOwnUser && (
              <button
                type="button"
                onClick={handleDonate}
                className="h-10 w-10 cursor-pointer border border-zinc-600/30 flex items-center justify-center gap-3 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-700 hover:bg-zinc-800 rounded-full shadow shrink-0"
              >
                <Icon name="IC-donate" className="h-7 w-7 fill-white" />
              </button>
            )}
            {showTranslateButton && (
              <button
                type="button"
                onClick={handleToggleTranslate}
                disabled={isTranslating}
                aria-label={isTranslated ? (authLang?.show_original_text || 'Показать оригинал') : strings.translate}
                className={cn(
                  'h-10 min-w-10 cursor-pointer border border-zinc-600/30 flex items-center justify-center duration-300 active:scale-95 rounded-full shadow shrink-0',
                  isTranslated ? 'bg-purple-700 hover:bg-purple-600 pl-1 pr-2' : 'bg-zinc-700 hover:bg-zinc-800',
                  isTranslating && 'opacity-70 cursor-wait active:scale-100',
                )}
              >
                {isTranslating ? (
                  <span className="h-7 w-7 flex items-center justify-center shrink-0">
                    <Icon name="IC-loader" className="h-5 w-5 animate-spin fill-white" />
                  </span>
                ) : (
                  <Icon name="IC-globe" className="h-7 w-7 fill-white shrink-0" />
                )}
                <span
                  className={cn(
                    'text-sm font-semibold text-white whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin-left] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                    isTranslated ? 'max-w-32 opacity-100 ml-1' : 'max-w-0 opacity-0 ml-0',
                  )}
                >
                  {authLang?.translated || 'Переведено'}
                </span>
              </button>
            )}
          </div>

          <Dropdown
            triggerSize="sm"
            triggerIcon="IC-more"
            triggerAriaLabel="Post actions"
            position="bottom"
            align="end"
            menuClassName="!w-56 !mt-0 z-[90]"
          >
            {canEdit && (
              <div className="grid w-full grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-label={strings.edit}
                  data-tip={strings.edit}
                  onClick={handleEdit}
                  className="flex h-10 w-full cursor-pointer items-center justify-center rounded-3xl border border-transparent bg-zinc-700/0 text-white transition-[background-color,border-color,box-shadow,scale,transform] ease-[ease] duration-150 hover:border-zinc-600/30 hover:bg-zinc-700/95 hover:shadow active:scale-95"
                >
                  <Icon name="IC-edit" className="h-6 w-6 fill-white" />
                </button>
                <button
                  type="button"
                  aria-label={strings.delete}
                  data-tip={strings.delete}
                  onClick={handleDelete}
                  className="flex h-10 w-full cursor-pointer items-center justify-center rounded-3xl border border-transparent bg-zinc-700/0 text-white transition-[background-color,border-color,box-shadow,scale,transform] ease-[ease] duration-150 hover:border-zinc-600/30 hover:bg-zinc-700/95 hover:shadow active:scale-95"
                >
                  <Icon name="IC-times" className="h-6 w-6 fill-white" />
                </button>
              </div>
            )}
            {canEdit ? (
              <DropdownItem
                onClick={() => {
                  if (onManageSeries) {
                    onManageSeries(post);
                  } else {
                    setSeriesOpen(true);
                  }
                }}
                icon="IC-list-ol"
              >
                {authLang?.series_manage || 'Управление серией'}
              </DropdownItem>
            ) : null}
            {canPin ? (
              <DropdownItem onClick={handlePin} icon="IC-pin">
                {isPinned ? (authLang?.post_unpin || 'Открепить') : (authLang?.post_pin || 'Закрепить')}
              </DropdownItem>
            ) : null}
            {currentUserId ? (
              <DropdownItem
                onClick={() => setFoldersOpen(true)}
                icon={isBookmarked ? 'IC-bookmark-filled' : 'IC-bookmark'}
                iconClassName={isBookmarked ? 'fill-amber-500' : undefined}
              >
                {authLang?.bookmark_folders || 'Коллекции закладок'}
              </DropdownItem>
            ) : (
              <DropdownItem
                onClick={handleBookmark}
                icon={isBookmarked ? 'IC-bookmark-filled' : 'IC-bookmark'}
                iconClassName={isBookmarked ? 'fill-amber-500' : undefined}
              >
                {isBookmarked ? strings.bookmarked : strings.tobookmarks}
              </DropdownItem>
            )}
            <DropdownItem onClick={handleReport} icon="IC-report">
              {strings.report}
            </DropdownItem>
            <DropdownItem onClick={handleShare} icon="IC-share">
              {strings.share}
            </DropdownItem>
            {canBlockAuthor ? (
              <DropdownIconActions actions={[
                { key: 'ignore', icon: 'IC-eye-off', label: authLang?.ignore_user || 'Игнорировать', onClick: () => void blockUser('ignore', post.author.id) },
                { key: 'block', icon: 'IC-block', label: authLang?.block_user || 'В чёрный список', onClick: () => void blockUser('block', post.author.id, post.author.name) },
              ]} />
            ) : null}
          </Dropdown>
        </div>

        {displayTitle && (isPostPage ? (
          <div
            id={`titleblock${post.id}`}
            className="text-lg lg:text-xl text-zinc-100 font-bold"
            dangerouslySetInnerHTML={{ __html: displayTitle ?? '' }}
          />
        ) : (
          <Link
            id={`titleblock${post.id}`}
            href={postHref}
            onClick={() => {
              cache.set(`single_post_v1:${String(post.id)}`, post, {
                category: 'feed',
                subcategory: 'posts',
                ttl: 10 * 60 * 1000,
              });
            }}
            className="block text-lg lg:text-xl text-zinc-100 font-bold hover:text-zinc-300 transition-[color,font-size,line-height] ease-[ease] duration-300 cursor-pointer"
            dangerouslySetInnerHTML={{ __html: displayTitle ?? '' }}
          />
        ))}

        {displayContent && (
          <ExpandablePostContent
            content={displayContent}
            postId={post.id}
            onClick={handlePostContentClick}
            strings={strings}
            initiallyOverflowing={isTranslated ? false : flag(post.is_long_content)}
            noCollapse={noCollapse}
          />
        )}

        {images.length > 0 && (
          <>
            {images.length === 1 && (
              <div>
                <ImageTile single image={images[0]} blur={flag(images[0].blur)} onClick={() => handleOpenImage(0)} />
              </div>
            )}

            {images.length >= 2 && (
              <div className="-mx-3">
                <div className="relative group/carousel" data-start="">
                  <button
                    type="button"
                    aria-label="Назад"
                    onClick={(e) => {
                      e.stopPropagation();
                      const container = e.currentTarget.parentElement?.querySelector<HTMLElement>('.carousel-track');
                      if (container) scrollCarousel(container, -1);
                    }}
                    className="carousel-arrow carousel-arrow-prev glass-panel"
                  >
                    <Icon name="IC-chevron-left-bold" className="w-6 h-6 fill-white" />
                  </button>
                  <button
                    type="button"
                    aria-label="Вперёд"
                    onClick={(e) => {
                      e.stopPropagation();
                      const container = e.currentTarget.parentElement?.querySelector<HTMLElement>('.carousel-track');
                      if (container) scrollCarousel(container, 1);
                    }}
                    className="carousel-arrow carousel-arrow-next glass-panel"
                  >
                    <Icon name="IC-chevron-right-bold" className="w-6 h-6 fill-white" />
                  </button>

                  <div className="carousel-track">
                    {images.map((image, index) => (
                      <div key={`${post.id}-image-${index}`} className="carousel-slide snap-start">
                        <ImageTile image={image} blur={flag(image.blur)} onClick={() => handleOpenImage(index)} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {hasBlurredImages && (
              <div className="text-purple-400 bg-purple-500/25 rounded-3xl p-1.5 flex w-full text-xs lg:text-sm">
                {strings.adultContentWarning}
              </div>
            )}
          </>
        )}

        {post.youtube_video_id && (
          <iframe
            className="w-full h-48 sm:h-54 md:h-64 lg:h-96 rounded-3xl shadow"
            src={`https://www.youtube.com/embed/${post.youtube_video_id}`}
            loading="lazy"
            title="YouTube video player"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        )}

        {((post.widgets && post.widgets.length > 0) || post.series) && (
          <div className="flex flex-col gap-3 w-full">
            {post.widgets?.map((widget, i) => {
              if (widget.type === 'music') {
                return <TrackPreview key={`w-music-${i}`} trackId={widget.track_id} className="w-full !max-w-none bg-zinc-800/40 border-zinc-600/30" />;
              }
              if (widget.type === 'poll') {
                return (
                  <PostWidgetPoll
                    key={`w-poll-${i}`}
                    postId={Number(post.id)}
                    type="poll"
                    question={widget.question}
                    options={widget.options}
                    votes={widget.votes}
                    total_votes={widget.total_votes}
                    user_vote_option={widget.user_vote_option}
                  />
                );
              }
              if (widget.type === 'quote') {
                return (
                  <PostWidgetQuote
                    key={`w-quote-${i}`}
                    type="quote"
                    post_id={widget.post_id}
                    quote_data={widget.quote_data}
                  />
                );
              }
              return null;
            })}

            {post.series ? (
              <button
                type="button"
                onClick={() => setSeriesViewOpen(true)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/50 px-3 py-2 text-left transition-[background-color,scale,transform] duration-300 hover:bg-zinc-800 active:scale-[0.99]"
              >
                <Icon name="IC-library" className="h-5 w-5 shrink-0 fill-purple-400" />
                <div className="flex min-w-0 flex-1 items-baseline gap-3 overflow-hidden">
                  <span className="max-w-[45%] shrink-0 truncate text-sm font-semibold text-white">{post.series.title}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-zinc-400">
                    {post.series.description || `${post.series.position} / ${post.series.total}`}
                  </span>
                </div>
                <Icon name="IC-chevron-right" className="h-4 w-4 shrink-0 fill-zinc-400" />
              </button>
            ) : null}
          </div>
        )}

        <div className={cn(VOTE_ROW_TEXT, 'flex items-center')}>
          <div className="flex-grow flex items-center fill-zinc-400">
            <button
              type="button"
              id={`vtu${post.id}`}
              onClick={() => handleVote('up')}
              className={VOTE_BUTTON}
              aria-label="Vote up"
            >
              <Icon name="IC-vote-up" className={cn(
                  VOTE_ICON, 'hover:fill-green-500 cursor-pointer',
                  voteUpClass,
                )} />
            </button>
            <span key={`rat-${rating}`} className={cn(VOTE_SCORE, 'inline-block animate-micro-pop')} id={`rat${post.id}`}>{rating}</span>
            <button
              type="button"
              id={`vtd${post.id}`}
              onClick={() => handleVote('down')}
              className={VOTE_BUTTON}
              aria-label="Vote down"
            >
              <Icon name="IC-chevron-down" className={cn(
                  VOTE_ICON, 'hover:fill-red-500 cursor-pointer',
                  voteDownClass,
                )} />
            </button>

            {!hideComments && (
              <>
                <button
                  type="button"
                  onClick={handleComment}
                  className={cn(VOTE_NEXT_ACTION, 'inline-flex items-center gap-1 duration-300 hover:fill-white hover:text-white active:scale-95')}
                  aria-label="Comments"
                >
                  <Icon name="IC-comments" className="w-6 h-6 cursor-pointer inline" />
                  {Number(post.comments_count) > 0 && (
                    <span>{post.comments_count}</span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                if (bookmarkHeldRef.current) {
                  bookmarkHeldRef.current = false;
                  return;
                }
                handleBookmark();
              }}
              onContextMenu={(event) => {
                if (!currentUserId) return;
                event.preventDefault();
                setFoldersOpen(true);
              }}
              onPointerDown={(event) => {
                if (!currentUserId || event.pointerType === 'mouse') return;
                bookmarkHeldRef.current = false;
                if (bookmarkHoldTimerRef.current) window.clearTimeout(bookmarkHoldTimerRef.current);
                bookmarkHoldTimerRef.current = window.setTimeout(() => {
                  bookmarkHeldRef.current = true;
                  setFoldersOpen(true);
                }, 450);
              }}
              onPointerUp={() => {
                if (bookmarkHoldTimerRef.current) {
                  window.clearTimeout(bookmarkHoldTimerRef.current);
                  bookmarkHoldTimerRef.current = null;
                }
              }}
              onPointerCancel={() => {
                if (bookmarkHoldTimerRef.current) {
                  window.clearTimeout(bookmarkHoldTimerRef.current);
                  bookmarkHoldTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (bookmarkHoldTimerRef.current) {
                  window.clearTimeout(bookmarkHoldTimerRef.current);
                  bookmarkHoldTimerRef.current = null;
                }
              }}
              data-tip={isBookmarked ? strings.bookmarked : strings.tobookmarks}
              className="ml-3 inline-flex items-center gap-1 active:scale-95 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-white"
              aria-label={isBookmarked ? strings.bookmarked : strings.tobookmarks}
            >
              <Icon key={isBookmarked ? 'bm-on' : 'bm-off'} name={isBookmarked ? 'IC-bookmark-filled' : 'IC-bookmark'} className={cn(
                  'w-6 h-6 cursor-pointer inline duration-300',
                  isBookmarked
                    ? 'fill-amber-500 hover:fill-amber-600 animate-micro-pop'
                    : 'fill-zinc-400 hover:fill-white',
                )} />
              {bookmarkedAmount > 0 && (
                <span>{bookmarkedAmount}</span>
              )}
            </button>

          </div>

          {post.tags && post.tags !== 'null' && post.tags !== '' && (
            <button
              type="button"
              onClick={() => navigateTo(`/feed?topic=${encodeURIComponent(topicKey(post.tags) ?? post.tags ?? '')}`)}
              className="bg-zinc-800/80 text-zinc-200 border border-zinc-600/30 rounded-3xl px-2 py-1 text-sm font-medium shadow transition-[background-color,scale,transform] ease-[ease] duration-300 cursor-pointer active:scale-95 hover:bg-zinc-700"
            >
              {topicLabel(post.tags, authLang)}
            </button>
          )}
        </div>
      </div>

      {YANDEX_RTB_ENABLED && showAd && (
        <div className="w-full overflow-hidden md:rounded-3xl border border-transparent md:border-zinc-600/30">
          <YandexRtb />
        </div>
      )}

      {selectedImage && (
        <ImageViewerModal
          activeImageIndex={activeImageIndex}
          images={activeImages}
          isOpen={selectedImageIndex !== null}
          onClose={handleCloseImage}
          onPrev={handlePrevImage}
          onNext={handleNextImage}
        />
      )}

      {foldersOpen ? (
        <BookmarkFoldersModal postId={post.id} onClose={() => setFoldersOpen(false)} onAssigned={(result) => {
          setIsBookmarked(result.bookmarked);
          setBookmarkedAmount(result.bookmarked_amount);
        }} />
      ) : null}

      {seriesViewOpen && post.series ? (
        <PostSeriesModal
          postId={Number(post.id)}
          seriesId={post.series.id}
          initialTitle={post.series.title}
          canEdit={canEdit}
          onClose={() => setSeriesViewOpen(false)}
          onEdit={() => {
            setSeriesViewOpen(false);
            if (onManageSeries) {
              onManageSeries(post);
            } else {
              setSeriesOpen(true);
            }
          }}
        />
      ) : null}

      {seriesOpen ? (
        <PostSeriesEditorModal
          post={seriesPost}
          onClose={() => setSeriesOpen(false)}
          onSaved={() => setSeriesOpen(false)}
        />
      ) : null}

      {shareMounted ? (
        <ShareModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          shareUrl={shareUrl}
          title={lang?.share || strings.share}
          copyLabel={lang?.share || strings.share}
          replyPostId={Number(post.id)}
          replyPostPreview={{
            authorName: post.author.name,
            authorImg: post.author.img,
            contentSnippet: htmlToPlainText(post.content).slice(0, 120),
            firstImage: images[0]?.url,
          }}
        />
      ) : null}
    </>
  );
});

function PostsRenderer({
  className,
  currentUserId,
  hideComments,
  lang,
  onBookmark,
  onComment,
  onDelete,
  onDonate,
  onEdit,
  onManageSeries,
  onNavigate,
  onPin,
  onReport,
  onVote,
  posts,

  shareBaseUrl,
}: PostsRendererProps) {
  const [donatePost, setDonatePost] = useState<PostData | null>(null);
  const [donateMounted, setDonateMounted] = useState(false);
  if (donatePost && !donateMounted) setDonateMounted(true);

  if (!posts.length) return null;

  const handleDonatePost = onDonate ?? setDonatePost;

  return (
    <>
      <div className={cn('flex flex-col gap-3 w-full', className)}>
        {posts.map((post, index) => (
          <PostCard
            key={post.id}
            post={post}
            renderIndex={index + 1}
            currentUserId={currentUserId}
            hideComments={hideComments}
            lang={lang}
            onBookmark={onBookmark}
            onComment={onComment}
            onDelete={onDelete}
            onDonate={handleDonatePost}
            onEdit={onEdit}
            onManageSeries={onManageSeries}
            onNavigate={onNavigate}
            onPin={onPin}
            onReport={onReport}
            onVote={onVote}
            shareBaseUrl={shareBaseUrl}

          />
        ))}
      </div>

      {donateMounted ? (
        <DonateModal
          isOpen={!!donatePost}
          onClose={() => setDonatePost(null)}
          recipientUsername={donatePost?.author.username || undefined}
          recipientName={donatePost?.author.name}
          recipientImg={donatePost?.author.img}
        />
      ) : null}
    </>
  );
}

export default memo(PostsRenderer);
