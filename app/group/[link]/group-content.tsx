'use client';

import { handleEmailRequirement } from '../../lib/email-confirmation';
import { coerceToFinite as toNumber } from '../../lib/convert';

import AppImage from '../../components/app-image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import DeletePostModal from '../../components/delete-post-modal';
import ReportModal from '../../components/report-modal';
import { buildPostReportReasons } from '../../lib/report-reasons';
import ShareModal from '../../components/share-modal';
import { CommentsModal, type FeedComment } from '../../components/comments-modal';
import { type CommentSubmitOptions } from '../../components/comment-composer';
import { useComments } from '../../hooks/use-comments';
import { usePostsRealtime } from '../../hooks/use-posts-realtime';
import {
  EmptyIllustration,
  GroupMiniCard,
  PeopleSection,
  ProfileMediaButton,
  RelationGridModal,
  type UserPreview,
  UserMiniCard,
} from '../../components/profile-ui';
import PostsRenderer, {
  type PostCardLang,
  type PostData,
} from '../../components/posts-renderer';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useCopyToClipboard } from '../../hooks/use-copy-to-clipboard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useDragScroll } from '../../hooks/useDragScroll';
import { useLoadMoreObserver } from '../../hooks/use-load-more-observer';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import { applyBookmarkResult } from '../../lib/post-bookmark';
import { applyVoteResult } from '../../lib/post-vote';
import {
  cn,
  } from '../../feed/editor-shared';
import { uploadImage } from '../../lib/upload';
import FeedPostSkeleton from '../../feed/feed-post-skeleton';
import CommunityChannelShell from './components/community-channel-shell';
import CommunityAboutChips from './components/community-about-chips';
import CommunityManageModal from './components/community-manage-modal';
import type { SocialLink } from '../../lib/social-links';
import { useCommunityStructure } from './hooks/use-community-structure';
import { visibleManagementTabs } from './lib/community-types';
import Icon from '../../components/svg-icon';
import { apiUrl } from '../../lib/api-url';
import ErrorState, { UnavailablePageState } from '../../components/error-state';

type Id = string | number;

interface OfficialGroupPreview {
  id: Id;
  img?: string | null;
  name?: string | null;
  slnk?: string | null;
}

interface GroupPageData {
  cover?: string | null;
  created_at?: string | null;
  creator?: Id | null;
  description?: string | null;
  id: Id;
  img?: string | null;
  is_creator?: boolean | number | string | null;
  is_community_member?: boolean | number | string | null;
  is_subscribed?: boolean | number | string | null;
  name?: string | null;
  official_groups?: OfficialGroupPreview[] | null;
  slnk?: string | null;
  socials?: SocialLink[] | null;
  status?: boolean | number | string | null;
  subscribers?: UserPreview[] | null;
  verify?: boolean | number | string | null;
}

interface GroupPageResponse {
  blocked?: boolean;
  data?: GroupPageData;
  error?: string;
  success?: boolean;
}

interface FeedResponse {
  has_more?: boolean;
  last_id?: Id;
  posts?: PostData[];
}

interface ReportTarget {
  id: Id;
  type: number;
}

interface GroupProfileCacheEntry {
  currentLastId: Id;
  groupData: GroupPageData;
  hasMorePages: boolean;
  posts: PostData[];
}

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function getGroupProfileCacheKey(
  link: string,
  userId: string | null | undefined,
  isAuthenticated: boolean,
) {
  const normalizedLink = link.trim().toLowerCase() || '__unknown__';
  const viewer = isAuthenticated ? `user-${userId ?? 'auth'}` : 'guest';
  return `group_profile_cache:${viewer}:${normalizedLink}`;
}

function readGroupProfileCache(key: string): GroupProfileCacheEntry | null {
  const parsed = cache.get<GroupProfileCacheEntry>(key, { category: 'groups', subcategory: 'profile' });
  if (!parsed || !parsed.groupData || !Array.isArray(parsed.posts)) return null;

  return {
    currentLastId: parsed.currentLastId ?? 0,
    groupData: parsed.groupData,
    hasMorePages: typeof parsed.hasMorePages === 'boolean' ? parsed.hasMorePages : true,
    posts: parsed.posts,
  };
}

function writeGroupProfileCache(key: string, value: GroupProfileCacheEntry) {
  cache.set(key, value, { category: 'groups', subcategory: 'profile' });
}

function clearGroupProfileCache(key: string) {
  cache.remove(key, { category: 'groups', subcategory: 'profile' });
}

// Local helpers removed

function GroupSkeleton() {
  return (
    <div className="flex flex-col gap-3 items-center flex-grow w-screen md:max-w-screen-2xl">
      <div className="w-full px-3">
        <div className="animate-pulse bg-zinc-700 h-8 w-48 rounded-full mt-3"></div>
      </div>
      <div className="bg-zinc-900 border border-zinc-600/30 rounded-3xl flex flex-col w-full md:shadow transition-[box-shadow] ease-[ease] duration-300">
        <div className="animate-pulse bg-zinc-700 h-32 lg:h-48 w-full rounded-t-3xl"></div>
        <div className="p-3 flex flex-col md:flex-row gap-3">
          <div className="flex gap-3 items-center flex-grow">
            <div className="animate-pulse bg-zinc-700 w-16 h-16 md:w-24 md:h-24 rounded-full"></div>
            <div className="flex flex-col gap-3">
              <div className="animate-pulse bg-zinc-700 h-6 w-32 rounded-full"></div>
              <div className="animate-pulse bg-zinc-700 h-4 w-48 rounded-full"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GroupProfileContent({ link }: { link: string }) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();

  const abortRef = useRef<AbortController | null>(null);
  const currentLastIdRef = useRef<Id>(0);
  const hasMorePagesRef = useRef(true);
  const groupIdRef = useRef<Id | null>(null);
  const loadPostsRef = useRef<
    (
      groupId: Id,
      lastId: Id,
      append?: boolean,
      options?: { preserveExisting?: boolean },
    ) => Promise<void>
  >(async () => { });
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [groupData, setGroupData] = useState<GroupPageData | null>(null);
  const [posts, setPosts] = useState<PostData[]>([]);
  usePostsRealtime(posts, setPosts);
  const [postsLoading, setPostsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMorePages, setHasMorePages] = useState(true);
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const activeCommentsPostRef = useRef<PostData | null>(null);
  const [isCommentsModalOpen, setIsCommentsModalOpen] = useState(false);
  const reportTargetRef = useRef<ReportTarget | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const deleteTargetRef = useRef<PostData | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isSubscribersModalOpen, setIsSubscribersModalOpen] = useState(false);
  // Выбор файла сразу из системного окна, без промежуточных модалок (как отправка фото в чатах).
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [openCommunityManageKey, setOpenCommunityManageKey] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const communityId = toNumber(groupData?.id);
  const { failed: communityStructureFailed, refreshStructure, structure: communityStructure } = useCommunityStructure(communityId);

  const officialGroupsScrollRef = useDragScroll({ speed: 2 });

  const groupCacheKey = useMemo(
    () => getGroupProfileCacheKey(link, user?.id, isAuthenticated),
    [isAuthenticated, link, user?.id],
  );
  const communityManageKey = `${groupCacheKey}:${communityId}`;
  const groupDocumentTitle = useMemo(() => {
    if (!groupData) return null;

    const handle = groupData.slnk?.trim() || link;
    const name = groupData.name?.trim();
    return name ? `${name} ($${handle})` : `$${handle}`;
  }, [groupData, link]);

  useDocumentTitle(groupDocumentTitle);

  const strings = useMemo(() => {
    const fb = {
      adult_content_warning: 'Изображение может содержать контент 18+',
      apply: 'Применить',
      bookmarked: 'В закладках',
      bookmarkadded: 'Добавлено в закладки',
      bookmarkremoved: 'Удалено из закладок',
      candidimage: 'Откровенное изображение',
      copylink: 'Скопировать ссылку',
      delete: 'Удалить',
      deletepost: 'Удалить пост',
      edit: 'Редактировать',
      editgroup: 'Редактировать сообщество',
      editgroupWARN: 'Будьте внимательны при изменении ссылки сообщества.',
      emptycomments: 'Комментариев пока нет',
      emptycommentsdesc: 'Будьте первым, кто что-то напишет.',
      errorhappend: 'Произошла ошибка =(',
      follow: 'Подписаться',
      groupdesc: 'Описание сообщества',
      groupname: 'Название сообщества',
      groupnotfound: 'Сообщество не найдено',
      home: 'Home',
      langname: 'en',
      less: 'Скрыть',
      linkcopied: 'Ссылка скопирована',
      linktogroup: 'Ссылка на сообщество',
      loading: 'Загрузка...',
      logintoreact: 'Войдите, чтобы взаимодействовать с публикациями',
      more: 'Подробнее',
      no: 'Нет',
      nomoreposts: 'Больше постов нет',
      noposts: 'Постов нет',
      nopostsdesc: 'Пока что здесь пусто...',
      nosubscribersgr: 'Пока здесь нет подписчиков',
      officialgroups: 'Официальные сообщества',
      postcomments: 'Комментарии',
      prohibitedgood: 'Запрещённый товар',
      propertyrights: 'Нарушение интеллектуальных прав',
      reallywantdeletepost: 'Вы действительно хотите удалить пост?',
      report: 'Пожаловаться',
      scam: 'Обман',
      share: 'Поделиться',
      somethingwrong: 'Что-то пошло не так',
      spam: 'Спам',
      subscribers: 'Подписчики',
      community_chats: 'Чаты сообщества',
      community_chat_open: 'Открыть',
      community_chat_join: 'Вступить',
      community_chat_request: 'Подать заявку',
      community_chat_requested: 'Заявка отправлена',
      community_chat_members: 'участников',
      community_chat_voice: 'Групповые звонки',
      successGroupUpdate: 'Это успех! Все готово, проверяйте!',
      tobookmarks: 'В закладки',
      translate: 'Перевести',
      unfollow: 'Отписаться',
      updateprofilecover: 'Обновить обложку профиля',
      updateprofilepicture: 'Обновить фото профиля',
      violence: 'Насилие и вражда',
      writecomment: 'Напишите комментарий',
      yes: 'Да',
    };
    return {
      adult_content_warning: lang?.adult_content_warning || fb.adult_content_warning,
      apply: lang?.apply || fb.apply,
      bookmarked: lang?.bookmarked || fb.bookmarked,
      bookmarkadded: lang?.bookmarkadded || fb.bookmarkadded,
      bookmarkremoved: lang?.bookmarkremoved || fb.bookmarkremoved,
      candidimage: lang?.candidimage || fb.candidimage,
      copylink: lang?.copylink || fb.copylink,
      delete: lang?.delete || fb.delete,
      deletepost: lang?.deletepost || fb.deletepost,
      edit: lang?.edit || fb.edit,
      editgroup: lang?.editgroup || fb.editgroup,
      editgroupWARN: lang?.editgroupWARN || fb.editgroupWARN,
      emptycomments: lang?.emptycomments || fb.emptycomments,
      emptycommentsdesc: lang?.emptycommentsdesc || fb.emptycommentsdesc,
      errorhappend: lang?.errorhappend || fb.errorhappend,
      follow: lang?.follow || fb.follow,
      groupdesc: lang?.groupdesc || fb.groupdesc,
      groupname: lang?.groupname || fb.groupname,
      groupnotfound: lang?.pagenotfound || fb.groupnotfound,
      home: lang?.Home || lang?.home || fb.home,
      langname: lang?.langname || fb.langname,
      less: lang?.less || fb.less,
      linkcopied: lang?.linkcopied || fb.linkcopied,
      linktogroup: lang?.linktogroup || fb.linktogroup,
      loading: lang?.['loading...'] || fb.loading,
      logintoreact: lang?.logintoreact || fb.logintoreact,
      more: lang?.more || fb.more,
      no: lang?.no || fb.no,
      nomoreposts: lang?.nomoreposts || fb.nomoreposts,
      noposts: lang?.noposts || fb.noposts,
      nopostsdesc: lang?.nopostsdesc || fb.nopostsdesc,
      nosubscribersgr: lang?.nosubscribersgr || fb.nosubscribersgr,
      officialgroups: lang?.officialgroups || fb.officialgroups,
      postcomments: lang?.postcomments || fb.postcomments,
      prohibitedgood: lang?.prohibitedgood || fb.prohibitedgood,
      propertyrights: lang?.propertyrights || fb.propertyrights,
      reallywantdeletepost: lang?.reallywantdeletepost || fb.reallywantdeletepost,
      report: lang?.report || fb.report,
      scam: lang?.scam || fb.scam,
      share: lang?.share || fb.share,
      somethingwrong: lang?.somethingwrong || fb.somethingwrong,
      spam: lang?.spam || fb.spam,
      subscribers: lang?.subscribers || fb.subscribers,
      community_chats: lang?.community_chats || fb.community_chats,
      community_chat_open: lang?.community_chat_open || fb.community_chat_open,
      community_chat_join: lang?.community_chat_join || fb.community_chat_join,
      community_chat_request: lang?.community_chat_request || fb.community_chat_request,
      community_chat_requested: lang?.community_chat_requested || fb.community_chat_requested,
      community_chat_members: lang?.community_chat_members || fb.community_chat_members,
      community_chat_voice: lang?.community_chat_voice || fb.community_chat_voice,
      successGroupUpdate: fb.successGroupUpdate,
      tobookmarks: lang?.tobookmarks || fb.tobookmarks,
      translate: lang?.translate || fb.translate,
      unfollow: lang?.unfollow || fb.unfollow,
      updateprofilecover: lang?.updateprofilecover || fb.updateprofilecover,
      updateprofilepicture: lang?.updateprofilepicture || fb.updateprofilepicture,
      violence: lang?.violence || fb.violence,
      writecomment: lang?.writecomment || fb.writecomment,
      yes: lang?.yes || fb.yes,
    };
  }, [lang]);

  const postCardLang: Partial<PostCardLang> = {
    adultContentWarning: strings.adult_content_warning,
    bookmarked: strings.bookmarked,
    delete: strings.delete,
    edit: strings.edit,
    less: strings.less,
    more: strings.more,
    report: strings.report,
    share: strings.share,
    tobookmarks: strings.tobookmarks,
    translate: strings.translate,
  };

  const hasSubscribers = Boolean(groupData?.subscribers?.length);
  const hasOfficialGroups = Boolean(groupData?.official_groups?.length);

  const navigateToUser = useCallback(
    (username: string | null | undefined) => {
      if (!username) return;
      router.push(`/@${username}`);
    },
    [router],
  );

  const navigateToGroup = useCallback(
    (slnk: string | null | undefined) => {
      if (!slnk) return;
      router.push(`/$${slnk}`);
    },
    [router],
  );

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

  const updatePost = useCallback((postId: Id, updater: (post: PostData) => PostData) => {
    setPosts((currentPosts) =>
      currentPosts.map((currentPost) =>
        String(currentPost.id) === String(postId) ? updater(currentPost) : currentPost,
      ),
    );
  }, []);

  const loadGroup = useCallback(
    async (options?: { preserveExisting?: boolean }) => {
      const preserveExisting = options?.preserveExisting ?? false;

      if (!preserveExisting) {
        setLoading(true);
      }
      setError(null);
      setBlocked(false);

      try {
        const data = await AncialAPI.getGroupPage<GroupPageData>(link);

        if (!data) {
          clearGroupProfileCache(groupCacheKey);
          setGroupData(null);
          groupIdRef.current = null;
          setBlocked(false);
          setError(strings.groupnotfound);
          setPosts([]);
          setPostsLoading(false);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
          return;
        }

        if (String(data.status ?? 1) === '0') {
          clearGroupProfileCache(groupCacheKey);
          setGroupData(null);
          groupIdRef.current = null;
          setBlocked(true);
          setError(null);
          setPosts([]);
          setPostsLoading(false);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
          return;
        }

        setGroupData(data);
        groupIdRef.current = data.id;
        setBlocked(false);
        setError(null);

        if (!preserveExisting) {
          setPosts([]);
          currentLastIdRef.current = 0;
          setHasMorePages(true);
          hasMorePagesRef.current = true;
          setPostsLoading(true);
        }

        void loadPostsRef.current(data.id, 0, false, { preserveExisting });
      } catch (nextError) {
        const code = nextError instanceof Error ? nextError.message : null;
        const unavailable = code === 'pagenotfound' || code === 'group_blocked';
        if (!unavailable) console.error('Failed to load group', nextError);

        if (unavailable || !preserveExisting) {
          if (unavailable) clearGroupProfileCache(groupCacheKey);
          setGroupData(null);
          groupIdRef.current = null;
          setBlocked(code === 'group_blocked');
          setError(code === 'group_blocked' ? null : unavailable ? strings.groupnotfound : strings.somethingwrong);
          setPosts([]);
          setPostsLoading(false);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
        }
      } finally {
        if (!preserveExisting) {
          setLoading(false);
        }
      }
    },
    [groupCacheKey, link, strings.groupnotfound, strings.somethingwrong],
  );

  const loadPosts = useCallback(
    async (
      groupId: Id,
      lastId: Id,
      append = false,
      options?: { preserveExisting?: boolean },
    ) => {
      if (!groupId) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) {
        setIsLoadingMore(true);
      } else {
        const preserveExisting = options?.preserveExisting ?? false;
        if (!preserveExisting) {
          setPostsLoading(true);
        }
      }

      try {
        const response = await AncialAPI.getFeed<FeedResponse>(
          undefined,
          lastId,
          groupId,
          2,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        const nextPosts = Array.isArray(response.posts) ? response.posts : [];

        if (nextPosts.length > 0) {
          const nextLastId = response.last_id ?? lastId;
          const nextHasMorePages = Boolean(response.has_more);

          setPosts((currentPosts) => (append ? [...currentPosts, ...nextPosts] : nextPosts));
          currentLastIdRef.current = nextLastId;
          setHasMorePages(nextHasMorePages);
          hasMorePagesRef.current = nextHasMorePages;
        } else if (!append) {
          setPosts([]);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
        } else {
          setHasMorePages(false);
          hasMorePagesRef.current = false;
        }
      } catch (nextError) {
        if (nextError instanceof DOMException && nextError.name === 'AbortError') {
          return;
        }

        console.error('Failed to load group posts', nextError);
        if (!append && !options?.preserveExisting) {
          setPosts([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setPostsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    loadPostsRef.current = loadPosts;
  }, [loadPosts]);

  useEffect(() => {
    if (authLoading) return;

    const cached = readGroupProfileCache(groupCacheKey);
    if (cached) {
      // Гидратация из кэша группы при монтировании — синхронный сеттлер здесь
      // и есть источник правды, альтернативы без каскада нет.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(null);
      setBlocked(false);
      setGroupData(cached.groupData);
      groupIdRef.current = cached.groupData.id;
      setPosts(cached.posts);
      setPostsLoading(false);
      currentLastIdRef.current = cached.currentLastId;
      setHasMorePages(cached.hasMorePages);
      hasMorePagesRef.current = cached.hasMorePages;
      setLoading(false);
      void loadGroup({ preserveExisting: true });
      return;
    }

    void loadGroup();

    return () => {
      abortRef.current?.abort();
    };
  }, [authLoading, groupCacheKey, loadGroup]);

  useEffect(() => {
    if (loading || postsLoading || !groupData || error || blocked) return;

    writeGroupProfileCache(groupCacheKey, {
      currentLastId: currentLastIdRef.current,
      groupData,
      hasMorePages,
      posts,
    });
  }, [blocked, error, groupCacheKey, groupData, hasMorePages, loading, posts, postsLoading]);

  useLoadMoreObserver(loadMoreRef, () => {
    if (!hasMorePagesRef.current || postsLoading || isLoadingMore) return;
    if (!groupIdRef.current) return;
    void loadPostsRef.current(groupIdRef.current, currentLastIdRef.current, true);
  }, [isLoadingMore, posts.length, postsLoading, groupData?.id]);

  const handlePin = async (post: PostData, nextValue: boolean) => {
    try {
      await AncialAPI.pinPost(post.id, nextValue);
      showNote({
        content: nextValue ? (lang?.post_pinned_note || 'Пост закреплён') : (lang?.post_unpinned_note || 'Пост откреплён'),
        type: 'success',
        time: 3,
      });
      // Закреплённые идут первыми — перечитываем первую порцию ленты.
      void loadPostsRef.current(groupIdRef.current ?? 0, 0, false, { preserveExisting: true });
    } catch (nextError) {
      console.error('Pin failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const handleBookmark = async (post: PostData, nextValue: boolean) => {
    try {
      const response = (await AncialAPI.postAction('bookmark', { pid: post.id })) as { message: string, action: string };

      showNote({
        content: getApiMessage(response.message, lang),
        html: true,
        type: 'success',
        time: 5,
      });

      updatePost(post.id, (currentPost) => applyBookmarkResult(currentPost, response.action, nextValue));
    } catch (nextError) {
      console.error('Bookmark failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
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

      updatePost(post.id, (currentPost) => applyVoteResult(currentPost, direction));
    } catch (nextError) {
      console.error('Vote failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.somethingwrong),
        type: 'error',
        time: 5,
      });
    }
  };

  const openCommentsModal = (post: PostData) => {
    activeCommentsPostRef.current = post;
    commentsList.reset();
    setReplyTo(null);
    setIsCommentsModalOpen(true);
    void loadComments(post.id);
  };

  const incrementCommentsCount = useCallback((postId: Id, delta: number) => {
    updatePost(postId, (currentPost) => ({
      ...currentPost,
      comments_count: Math.max(0, toNumber(currentPost.comments_count) + delta),
    }));
  }, [updatePost]);

  const handleCreateComment = async (options?: CommentSubmitOptions): Promise<boolean> => {
    if (!activeCommentsPostRef.current) return false;
    const text = (options?.text ?? '').trim();
    if (!text && !options?.mediaUrl) return false;
    const postId = activeCommentsPostRef.current.id;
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
    const postId = activeCommentsPostRef.current?.id;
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

      setPosts((currentPosts) =>
        currentPosts.filter((currentPost) => String(currentPost.id) !== String(currentTarget.id)),
      );

      if (activeCommentsPostRef.current && String(activeCommentsPostRef.current.id) === String(currentTarget.id)) {
        setIsCommentsModalOpen(false);
        activeCommentsPostRef.current = null;
      }
    } catch (nextError) {
      console.error('Delete post failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.errorhappend),
        type: 'error',
        time: 10,
      });
    }
  };

  const handleShareTo = (service: 'vk' | 'tg' | 'x') => {
    if (!shareUrl) return;

    if (service === 'vk') {
      window.open(
        `https://vk.com/share.php?url=${encodeURIComponent(shareUrl)}`,
        'Поделиться',
        'width=800, height=600',
      );
      return;
    }

    if (service === 'tg') {
      window.open(
        `https://telegram.me/share/url?url=${encodeURIComponent(shareUrl)}`,
        'Поделиться',
        'width=800, height=600',
      );
      return;
    }

    window.open(
      `http://twitter.com/share?url=${encodeURIComponent(shareUrl)}`,
      'Поделиться',
      'width=800, height=600',
    );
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

  const handleSubscription = async (action: 'sub' | 'unsub') => {
    if (!groupData) return;

    try {
      const response = (await AncialAPI.groupSubscription(action, groupData.id)) as { message: string };

      showNote({
        content: getApiMessage(response.message, lang, lang?.done || 'Готово'),
        html: true,
        type: 'success',
        time: 5,
      });

      await loadGroup({ preserveExisting: true });
    } catch (nextError) {
      console.error('Subscription action failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.errorhappend),
        type: 'error',
        time: 5,
      });
    }
  };

  const updateGroupMedia = async (field: 'cover' | 'img', file: File | null) => {
    if (!file || !groupData) return;

    const setUploading = field === 'img' ? setIsUploadingPhoto : setIsUploadingCover;
    setUploading(true);

    try {
      showNote({
        content: strings.loading,
        type: 'info',
        time: 5,
      });

      const uploadedUrl = await uploadImage(file, {
        type: field === 'img' ? 'avatar' : 'cover',
        targetType: 'group',
        targetId: groupData.id,
      });

      const response = (await AncialAPI.updateGroupInfo({
        gid: String(groupData.id),
        [field]: uploadedUrl,
      })) as { message: string };

      const message = response.message || strings.successGroupUpdate;

      showNote({
        content: getApiMessage(message, lang, strings.successGroupUpdate),
        html: true,
        type: 'success',
        time: 5,
      });

      await loadGroup({ preserveExisting: true });
    } catch (nextError) {
      console.error('Group media update failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.errorhappend),
        type: 'error',
        time: 5,
      });
    } finally {
      setUploading(false);
    }
  };

  const currentCover = groupData?.cover || '/img/placeholders/cover.png';
  const currentAvatar = groupData?.img || '/img/placeholders/group.png';

  return (
    <div className={cn('flex justify-center items-center', !blocked && !error && 'md:py-3')}>
      {loading ? (
        <GroupSkeleton />
      ) : blocked || error === strings.groupnotfound ? (
        <UnavailablePageState
          homeLabel={strings.home}
          blocked={blocked}
          description={lang?.community_unavailable_description || 'Сообщество не существует или заблокировано.'}
        />
      ) : error ? (
        <ErrorState variant="page" title={error} actionHref="/" actionLabel={strings.home} />
      ) : groupData ? (
        <div className="flex flex-col gap-3 items-center flex-grow w-screen md:max-w-screen-2xl">
          <span className="sticky top-0 z-[40] -mb-3 w-full truncate bg-gradient-to-b from-black via-black/90 to-transparent px-3 py-3 text-3xl font-extralight md:static md:mb-0 md:bg-none md:p-0">
            ${groupData.slnk}
          </span>

          <div className="border border-zinc-600/30 border-b-0 md:border-b bg-zinc-900 md:rounded-3xl flex flex-col w-full md:shadow transition-[border-color,border-radius,box-shadow] ease-[ease] duration-300 rounded-t-3xl">
            <div className="relative group flex">
              {isAuthenticated && flag(groupData.is_creator) ? (
                <ProfileMediaButton
                  loading={isUploadingCover}
                  className="absolute top-3 right-3 h-8 w-8 lg:opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300 z-[20]"
                  onClick={() => coverInputRef.current?.click()}
                />
              ) : null}

              <div
                className="h-32 w-full max-w-screen-2xl lg:h-48 blur-lg rounded-3xl rounded-b-none bg-cover bg-center"
                style={{ backgroundImage: `url('${apiUrl(currentCover)}')` }}
              />
              <AppImage
                width={1536}
                height={192}
                sizes="(max-width: 1536px) 100vw, 1536px"
                src={currentCover}
                alt=""
                className="h-32 w-full max-w-screen-2xl lg:h-48 absolute rounded-3xl rounded-b-none object-cover"
              />
            </div>

            <div className="p-3 flex flex-col md:flex-row gap-3">
              <div className="flex gap-3 items-center md:items-start flex-grow min-w-0">
                <div className="group relative shrink-0 md:-mt-12">
                  {flag(groupData.is_creator) ? (
                    <ProfileMediaButton
                      loading={isUploadingPhoto}
                      className="absolute -top-3 -right-3 w-8 h-8 lg:opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300 z-[20]"
                      onClick={() => photoInputRef.current?.click()}
                    />
                  ) : null}

                  <AppImage
                    width={96}
                    height={96}
                    src={currentAvatar}
                    alt=""
                    className="block shadow transition-[height,width] ease-[ease] duration-300 h-16 w-16 md:h-24 md:w-24 rounded-full object-cover"
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col md:pt-0.5">
                  <span className="text-xl font-bold text-zinc-100 flex items-center gap-1.5">
                    <span className="truncate">{groupData.name}</span>
                    {flag(groupData.verify) ? (
                      <span
                        data-tip={lang?.badge_verify_group || 'Подтверждённое сообщество'}
                        aria-label={lang?.badge_verify_group || 'Подтверждённое сообщество'}
                        role="img"
                        className="inline-flex shrink-0"
                      >
                        <Icon name="IC-verify" className="w-5 h-5 inline fill-blue-500" />
                      </span>
                    ) : null}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1 md:flex-row md:flex-wrap md:items-center md:gap-x-3">
                    {groupData.description?.trim() ? (
                      <span className="whitespace-pre-line break-words text-xs text-zinc-300 md:text-sm">
                        {groupData.description}
                      </span>
                    ) : null}
                    <CommunityAboutChips
                      createdAt={groupData.created_at}
                      description={groupData.description}
                      socials={groupData.socials}
                    />
                  </div>
                </div>
              </div>

              {isAuthenticated ? (
                <div className="flex flex-row gap-3 items-center shrink-0 w-full md:w-auto">
                  {flag(groupData.is_creator) || visibleManagementTabs(communityStructure?.permissions || {}).length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setOpenCommunityManageKey(communityManageKey)}
                      className="border border-zinc-600/30 cursor-pointer flex items-center justify-center px-3 py-1 bg-purple-500 hover:bg-purple-600 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 rounded-3xl flex-1 md:flex-none"
                    >
                      <Icon name="IC-edit" className="w-6 h-6 fill-white inline mr-2" />
                      <span>{strings.edit}</span>
                    </button>
                  ) : null}

                  {!flag(groupData.is_subscribed) ? (
                    <button
                      type="button"
                      onClick={() => void handleSubscription('sub')}
                      className="border border-zinc-600/30 cursor-pointer flex items-center justify-center px-3 py-1 bg-emerald-500 hover:bg-emerald-600 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 rounded-3xl flex-1 md:flex-none"
                    >
                      <Icon name="IC-plus" className="w-6 h-6 inline fill-white mr-2" />
                      <span>{strings.follow}</span>
                    </button>
                  ) : null}

                  {flag(groupData.is_subscribed) ? (
                    <button
                      type="button"
                      onClick={() => void handleSubscription('unsub')}
                      className="border border-zinc-600/30 cursor-pointer flex items-center justify-center px-3 py-1 bg-red-500 hover:bg-red-600 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 rounded-3xl flex-1 md:flex-none"
                    >
                      <Icon name="IC-times" className="w-6 h-6 inline fill-white mr-2" />
                      <span>{strings.unfollow}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col-reverse md:flex-row gap-3 flex-grow w-full">
            <div className="flex flex-grow w-full flex-col gap-3">
              <div
                id={`postsgroup${groupData.id}`}
                className="flex-grow flex flex-col gap-3 w-full"
              >
                {postsLoading && posts.length === 0 ? (
                  <FeedPostSkeleton />
                ) : posts.length > 0 ? (
                  <PostsRenderer
                    currentUserId={user?.id ?? null}
                    lang={postCardLang}
                    onBookmark={handleBookmark}
                    onPin={(post, nextValue) => void handlePin(post, nextValue)}
                    onComment={openCommentsModal}
                    onDelete={(post) => {
                      deleteTargetRef.current = post;
                      setIsDeleteModalOpen(true);
                    }}
                    onEdit={(post) => router.push(`/feed/edit?id=${post.id}`)}
                    onNavigate={(href) => router.push(href)}
                    onReport={(post) => {
                      reportTargetRef.current = { id: post.id, type: 2 };
                      setIsReportModalOpen(true);
                    }}
                    onVote={handleVote}
                    posts={posts}
                  />
                ) : (
                  <EmptyIllustration title={strings.noposts} description={strings.nopostsdesc} />
                )}
              </div>

              {hasMorePages ? <div ref={loadMoreRef} className="h-4 w-full" /> : null}

              {isLoadingMore ? <FeedPostSkeleton /> : null}
            </div>

            <div className="flex flex-col md:gap-3 md:w-80 lg:w-96 shrink-0 -mt-3 md:mt-0 rounded-b-3xl md:rounded-b-none overflow-hidden">
              {isAuthenticated && flag(groupData.is_community_member) ? (
                <CommunityChannelShell
                  failed={communityStructureFailed}
                  structure={communityStructure}
                />
              ) : null}

              {hasSubscribers ? (
                <PeopleSection
                  borderClassName={hasOfficialGroups ? 'border-x' : 'border-x border-b rounded-b-3xl'}
                  onOpen={() => setIsSubscribersModalOpen(true)}
                  title={strings.subscribers}
                >
                  {(groupData.subscribers || []).slice(0, 6).map((subscriber) => (
                    <UserMiniCard
                      key={String(subscriber.id)}
                      image={subscriber.img || '/img/placeholders/user.png'}
                      isOnline={flag(subscriber.online)}
                      label={subscriber.fname || ''}
                      onClick={() => navigateToUser(subscriber.username)}
                    />
                  ))}
                </PeopleSection>
              ) : (
                <div
                  className={cn(
                    'md:rounded-3xl md:border border-zinc-600/30 bg-zinc-900 flex flex-col items-center md:shadow duration-300',
                    hasOfficialGroups ? 'border-x' : 'border-x border-b rounded-3xl',
                  )}
                >
                  <div className="flex justify-start items-start w-full px-3 md:pt-3">
                    <span className="text-zinc-300 text-lg font-thin">{strings.subscribers}</span>
                  </div>
                  <div className="w-full px-3 mb-3">
                    <span className="text-zinc-400 text-xs md:text-sm">{strings.nosubscribersgr}</span>
                  </div>
                </div>
              )}

              {hasOfficialGroups ? (
                <div className="md:rounded-3xl md:border border-zinc-600/30 bg-zinc-900 flex flex-col items-center md:shadow transition-[border-radius,box-shadow] ease-[ease] duration-300 border-x border-b rounded-b-3xl">
                  <div className="flex justify-start items-start w-full px-3 md:pt-3">
                    <span className="text-zinc-300 text-lg font-thin transition ease-[ease] duration-300">
                      {strings.officialgroups}
                    </span>
                  </div>
                  <div ref={officialGroupsScrollRef} className="drag-scroll overflow-x-auto viewport w-full px-3 mb-3 flex flex-nowrap md:rounded-3xl">
                    <div className="flex flex-row flex-nowrap gap-3 justify-center items-center flex-shrink-0">
                      {(groupData.official_groups || []).map((officialGroup) => (
                        <GroupMiniCard
                          key={String(officialGroup.id)}
                          image={officialGroup.img || '/img/placeholders/group.png'}
                          label={officialGroup.name || ''}
                          onClick={() => navigateToGroup(officialGroup.slnk)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="lg:hidden bg-default">
            <br />
            <br />
            <br />
          </div>
        </div>
      ) : null}

      <RelationGridModal
        emptyText="Нет подписчиков..."
        isOpen={isSubscribersModalOpen}
        items={groupData?.subscribers || []}
        notFoundText={lang?.search_not_found || 'Ничего не найдено'}
        searchPlaceholder={lang?.search || 'Поиск...'}
        onClose={() => setIsSubscribersModalOpen(false)}
        onOpen={(value) => {
          setIsSubscribersModalOpen(false);
          navigateToUser('username' in value ? value.username : '');
        }}
        title={strings.subscribers}
        type="users"
      />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        hidden
        disabled={isUploadingPhoto}
        onChange={(event) => {
          void updateGroupMedia('img', event.target.files?.[0] || null);
          event.currentTarget.value = '';
        }}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        hidden
        disabled={isUploadingCover}
        onChange={(event) => {
          void updateGroupMedia('cover', event.target.files?.[0] || null);
          event.currentTarget.value = '';
        }}
      />

      {groupData && isAuthenticated && (flag(groupData.is_creator) || communityStructure || openCommunityManageKey === communityManageKey) ? (
        <CommunityManageModal
          key={communityManageKey}
          communityDescription={groupData.description || ''}
          communityId={toNumber(groupData.id)}
          communityLink={String(groupData.slnk || link)}
          communityName={groupData.name || ''}
          communitySocials={groupData.socials ?? []}
          initialTab="community"
          isOpen={openCommunityManageKey === communityManageKey}
          onClose={() => setOpenCommunityManageKey(null)}
          onCommunitySaved={async (nextLink) => {
            clearGroupProfileCache(groupCacheKey);
            if (nextLink !== String(groupData.slnk || link)) {
              setOpenCommunityManageKey(null);
              router.push(`/$${nextLink}`);
              return;
            }
            await Promise.all([loadGroup({ preserveExisting: true }), refreshStructure()]);
          }}
          onStructureChanged={refreshStructure}
          structure={communityStructure}
          structureFailed={communityStructureFailed}
        />
      ) : null}

      <CommentsModal
        isOpen={isCommentsModalOpen}
        onClose={() => setIsCommentsModalOpen(false)}
        title={strings.postcomments}
        comments={comments}
        isLoading={isCommentsLoading}
        isAuthenticated={isAuthenticated}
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
        onReport={(targetComment) => {
          reportTargetRef.current = { id: targetComment.id, type: 4 };
          setIsReportModalOpen(true);
        }}
        onNavigateToUser={(username) => {
          setIsCommentsModalOpen(false);
          navigateToUser(username);
        }}
        deleteLabel={strings.delete}
        reportLabel={strings.report}
        emptyTitle={strings.emptycomments}
        emptyDescription={strings.emptycommentsdesc}
        writeCommentPlaceholder={strings.writecomment}
      />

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
