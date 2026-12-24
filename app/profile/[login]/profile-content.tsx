'use client';
import { coerceToFinite as toNumber } from '../../lib/convert';

import AppImage from '../../components/app-image';
import Link from "@/app/components/app-link";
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
  ProfileAvatar,
  PlaylistMiniCard,
  ProfileMediaButton,
  ProfileSkeleton,
  RelationGridModal,
  type RelationItem,
  type RelationPageLoader,
  type GroupPreview,
  type UserPreview,
  UserMiniCard,
} from '../../components/profile-ui';
import PostsRenderer, {
  type PostData,
} from '../../components/posts-renderer';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLoadMoreObserver } from '../../hooks/use-load-more-observer';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import { applyBookmarkResult } from '../../lib/post-bookmark';
import { applyVoteResult } from '../../lib/post-vote';
import {
  cn,
  } from '../../feed/editor-shared';
import { uploadImage } from '../../lib/upload';
import AccountName from '../../components/account-name';
import FeedPostSkeleton from '../../feed/feed-post-skeleton';
import { usePresence, usePresences, type UserPresence } from '../../lib/presence';
import PresenceActivity, { PresenceCoverBadge } from '../../components/presence-activity';
import Icon from '../../components/svg-icon';
import { DropdownIconActions } from '../../components/dropdown-icon-actions';
import { Dropdown, DropdownItem } from '../../components/navigation';
import { setLocalBlockState, useUserBlockAction, type BlockKind } from '../../lib/user-blocks';
import { apiUrl } from '../../lib/api-url';
import ErrorState, { UnavailablePageState } from '../../components/error-state';
import ProfileQrButton, { PROFILE_SMALL_ACTION_CLASS } from './profile-qr-button';
import ProfileAchievements from './profile-achievements';
import { readGameAchievements, type GameAchievement } from '../../apps/game-achievements-model';
import ProfileInfoChips from '../../components/profile-info-chips';
import type { ProfileInfo } from '../../lib/profile-fields';

type Id = string | number;

interface UserFriendButton {
  action?: string | null;
  relation_id?: Id | null;
  status?: string | number | null;
  target_id?: Id | null;
}

interface UserPageData {
  active?: boolean | number | string | null;
  cover?: string | null;
  description?: string | null;
  fname?: string | null;
  friend_button?: UserFriendButton | null;
  friends?: UserPreview[] | null;
  groups?: GroupPreview[] | null;
  playlists?: Array<{ id: Id; img?: string | null; name?: string | null }> | null;
  playlists_total?: number | null;
  achievements?: unknown;
  id: Id;
  img?: string | null;
  is_owner?: boolean | number | string | null;
  lname?: string | null;
  login?: string | null;
  online?: boolean | number | string | null;
  presence?: UserPresence | null;
  subscribers?: UserPreview[] | null;
  /** Общее число; в friends/subscribers/groups — только превью (первые 12). */
  friends_total?: number | null;
  /** Чёрный список: ваше отношение к человеку и заблокировал ли он вас. */
  block_state?: BlockKind | null;
  blocked_by_user?: boolean | null;
  subscribers_total?: number | null;
  groups_total?: number | null;
  verify?: boolean | number | string | null;
  /** День рождения, город, работа, языки, интересы — уже отфильтровано сервером по видимости. */
  info?: ProfileInfo | null;
  full_data?: {
    friend_status?: UserFriendButton | null;
    friends?: UserPreview[] | null;
    subscribers?: UserPreview[] | null;
    groups?: GroupPreview[] | null;
    friends_count?: number;
    subscribers_count?: number;
    groups_count?: number;
  };
}

interface UserPageResponse {
  data?: UserPageData;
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

interface UserProfileCacheEntry {
  currentLastId: Id;
  hasMorePages: boolean;
  posts: PostData[];
  userData: UserPageData;
}

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function getUserProfileCacheKey(
  login: string,
  userId: string | null | undefined,
  isAuthenticated: boolean,
) {
  const normalizedLogin = login.trim().toLowerCase() || '__unknown__';
  const viewer = isAuthenticated ? `user-${userId ?? 'auth'}` : 'guest';
  return `user_profile_cache:${viewer}:${normalizedLogin}`;
}

function withoutProfileAchievements(data: UserPageData): UserPageData {
  // Visibility can be revoked; cached/offline profiles must not replay old achievements.
  if (!Object.hasOwn(data, 'achievements')) return data;
  const safe = { ...data };
  delete safe.achievements;
  return safe;
}

function readUserProfileCache(key: string): UserProfileCacheEntry | null {
  const parsed = cache.get<UserProfileCacheEntry>(key, { category: 'profile', subcategory: 'profile_data' });
  if (!parsed || !parsed.userData || !Array.isArray(parsed.posts)) return null;

  return {
    currentLastId: parsed.currentLastId ?? 0,
    hasMorePages: typeof parsed.hasMorePages === 'boolean' ? parsed.hasMorePages : true,
    posts: parsed.posts,
    userData: withoutProfileAchievements(parsed.userData),
  };
}

// Keep it valid for 5 minutes
function writeUserProfileCache(key: string, value: UserProfileCacheEntry) {
  cache.set(key, { ...value, userData: withoutProfileAchievements(value.userData) }, { category: 'profile', subcategory: 'profile_data', ttl: 5 * 60 * 1000 });
}

function clearUserProfileCache(key: string) {
  cache.remove(key, { category: 'profile', subcategory: 'profile_data' });
}



export default function UserProfileContent({ login }: { login: string }) {
  const router = useRouter();
  const { checkAuth, isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const { showNote } = useNotification();

  const abortRef = useRef<AbortController | null>(null);
  const currentLastIdRef = useRef<Id>(0);
  const hasMorePagesRef = useRef(true);
  const profileIdRef = useRef<Id | null>(null);
  const loadPostsRef = useRef<
    (
      profileId: Id,
      lastId: Id,
      append?: boolean,
      options?: { preserveExisting?: boolean },
    ) => Promise<void>
  >(async () => { });
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserPageData | null>(null);
  const profileAchievementFetch = useRef(0);
  const [profileAchievements, setProfileAchievements] = useState<{ cacheKey: string; profileId: Id; values: GameAchievement[] } | null>(null);
  const [posts, setPosts] = useState<PostData[]>([]);
  usePostsRealtime(posts, setPosts);
  const [postsLoading, setPostsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMorePages, setHasMorePages] = useState(true);
  const [commentInput, setCommentInput] = useState('');
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const activeCommentsPostRef = useRef<PostData | null>(null);
  const [isCommentsModalOpen, setIsCommentsModalOpen] = useState(false);
  const reportTargetRef = useRef<ReportTarget | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const deleteTargetRef = useRef<PostData | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  // Выбор файла сразу из системного окна, без промежуточных модалок (как отправка фото в чатах).
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  const [isSubscribersModalOpen, setIsSubscribersModalOpen] = useState(false);
  const [isGroupsModalOpen, setIsGroupsModalOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [blockStateOverride, setBlockStateOverride] = useState<{ id: Id; state: BlockKind | null } | null>(null);
  const blockUser = useUserBlockAction();
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);

  const profileCacheKey = useMemo(
    () => getUserProfileCacheKey(login, user?.id, isAuthenticated),
    [isAuthenticated, login, user?.id],
  );
  const profileDocumentTitle = useMemo(() => {
    if (!userData) return null;

    const handle = userData.login?.trim() || login;
    const name = `${userData.fname || ''} ${userData.lname || ''}`.trim();
    return name ? `${name} (@${handle})` : `@${handle}`;
  }, [login, userData]);

  useDocumentTitle(profileDocumentTitle);

  const strings = useMemo(() => {
    const fallback = {
      accept: 'Принять',
      add: 'Добавить',
      adult_content_warning: 'Изображение может содержать контент 18+',
      blockedaccdesc: 'Аккаунт заблокирован',
      bookmarkadded: 'Добавлено в закладки',
      bookmarked: 'В закладках',
      bookmarkremoved: 'Удалено из закладок',
      candidimage: 'Откровенное изображение',
      cancel: 'Отменить',
      copylink: 'Скопировать ссылку',
      delete: 'Удалить',
      deletepost: 'Удалить пост',
      dialogblocked: 'Диалог заблокирован',
      dialogcreated: 'Диалог создан',
      edit: 'Редактировать',
      emptycomments: 'Комментариев пока нет',
      emptycommentsdesc: 'Будьте первым, кто что-то напишет.',
      errorhappend: 'Произошла ошибка =(',
      friends: 'Друзья',
      groups: 'Сообщества',
      home: 'Home',
      langname: 'en',
      less: 'Скрыть',
      linkcopied: 'Ссылка скопирована',
      loading: 'Загрузка...',
      logintoreact: 'Войдите, чтобы взаимодействовать с публикациями',
      more: 'Подробнее',
      no: 'Нет',
      noposts: 'Постов пока нет',
      nopostsdesc: 'У этого пользователя пока нет публикаций.',
      pagenotfound: 'Пользователь не найден',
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
      successProfileUpdate: 'Это успех! Все готово, проверяйте!',
      tbookmark: 'В закладки',
      updateprofilecover: 'Обновить обложку профиля',
      updateprofilepicture: 'Обновить фото профиля',
      uploadphoto: 'Выберите изображение',
      violence: 'Насилие и вражда',
      writecomment: 'Напишите комментарий',
      writetouser: 'Написать',
      yes: 'Да',
      translate: 'Перевести',
    };

    return {
      accept: lang?.accept || fallback.accept,
      add: lang?.add || fallback.add,
      adult_content_warning: lang?.adult_content_warning || fallback.adult_content_warning,
      blockedaccdesc: lang?.blockedaccdesc || fallback.blockedaccdesc,
      bookmarkadded: lang?.bookmarkadded || fallback.bookmarkadded,
      bookmarked: lang?.bookmarked || fallback.bookmarked,
      bookmarkremoved: lang?.bookmarkremoved || fallback.bookmarkremoved,
      candidimage: lang?.candidimage || fallback.candidimage,
      cancel: lang?.cancel || fallback.cancel,
      copylink: lang?.copylink || fallback.copylink,
      delete: lang?.delete || fallback.delete,
      deletepost: lang?.deletepost || fallback.deletepost,
      dialogblocked: lang?.dialogblocked || fallback.dialogblocked,
      dialogcreated: lang?.dialogcreated || fallback.dialogcreated,
      edit: lang?.edit || fallback.edit,
      emptycomments: lang?.emptycomments || fallback.emptycomments,
      emptycommentsdesc: lang?.emptycommentsdesc || fallback.emptycommentsdesc,
      errorhappend: lang?.errorhappend || fallback.errorhappend,
      friends: lang?.friends || fallback.friends,
      groups: lang?.groups || fallback.groups,
      home: lang?.Home || lang?.home || fallback.home,
      langname: lang?.langname || fallback.langname,
      less: lang?.less || fallback.less,
      linkcopied: lang?.linkcopied || fallback.linkcopied,
      loading: lang?.['loading...'] || fallback.loading,
      logintoreact: lang?.logintoreact || fallback.logintoreact,
      more: lang?.more || fallback.more,
      no: lang?.no || fallback.no,
      noposts: lang?.noposts || fallback.noposts,
      nopostsdesc: lang?.nopostsdesc || fallback.nopostsdesc,
      pagenotfound: lang?.pagenotfound || fallback.pagenotfound,
      postcomments: lang?.postcomments || fallback.postcomments,
      prohibitedgood: lang?.prohibitedgood || fallback.prohibitedgood,
      propertyrights: lang?.propertyrights || fallback.propertyrights,
      reallywantdeletepost: lang?.reallywantdeletepost || fallback.reallywantdeletepost,
      report: lang?.report || fallback.report,
      scam: lang?.scam || fallback.scam,
      share: lang?.share || fallback.share,
      somethingwrong: lang?.somethingwrong || fallback.somethingwrong,
      spam: lang?.spam || fallback.spam,
      subscribers: lang?.subscribers || fallback.subscribers,
      successProfileUpdate: lang?.successProfileUpdate || fallback.successProfileUpdate,
      tbookmark: lang?.tobookmarks || fallback.tbookmark,
      updateprofilecover: lang?.updateprofilecover || fallback.updateprofilecover,
      updateprofilepicture: lang?.updateprofilepicture || fallback.updateprofilepicture,
      uploadphoto: lang?.photo || fallback.uploadphoto,
      violence: lang?.violence || fallback.violence,
      writecomment: lang?.writecomment || fallback.writecomment,
      writetouser: lang?.writetouser || fallback.writetouser,
      yes: lang?.yes || fallback.yes,
      translate: lang?.translate || fallback.translate,
    };
  }, [lang]);

  const blockState: BlockKind | null = blockStateOverride && String(blockStateOverride.id) === String(userData?.id)
    ? blockStateOverride.state
    : (userData?.block_state ?? null);
  const blockedByUser = Boolean(userData?.blocked_by_user);
  const runBlock = async (action: BlockKind | 'remove') => {
    if (!userData?.id) return;
    if (await blockUser(action, userData.id, `${userData.fname || ''} ${userData.lname || ''}`.trim())) {
      const next = action === 'remove' ? null : action;
      setBlockStateOverride({ id: userData.id, state: next });
      // Профиль не скрываем: человек остаётся на экране с плашкой и «Разблокировать».
      setLocalBlockState(Number(userData.id), null);
      if (next === 'block') {
        setUserData((current) => (current ? { ...current, friend_button: null } : current));
        setPosts([]);
      } else if (action === 'remove') {
        // Снова видим посты и кнопки дружбы — перечитываем профиль.
        void loadProfile({ preserveExisting: true });
      }
    }
  };

  const mappedFriends = userData?.full_data?.friends || userData?.friends;
  const mappedSubscribers = userData?.full_data?.subscribers || userData?.subscribers;
  const mappedGroups = userData?.full_data?.groups || userData?.groups;

  // Живой статус (WS-сигнал → Status.php); до первой загрузки — presence из ответа профиля.
  const livePresence = usePresence(userData?.id);
  const profilePresence = livePresence ?? userData?.presence;
  // Статусы тех, кого видно в виджетах «Друзья» и «Подписчики» (по 6), — для обложки играющего трека.
  const peoplePresences = usePresences([
    ...(mappedFriends || []).slice(0, 6),
    ...(mappedSubscribers || []).slice(0, 6),
  ].map((person) => person.id));
  // Статусы для модалки друзей/подписчиков — только для того, что в ней сейчас показано.
  const [modalPeople, setModalPeople] = useState<RelationItem[]>([]);
  const modalPresences = usePresences(
    isFriendsModalOpen || isSubscribersModalOpen ? modalPeople.map((person) => person.id) : [],
  );
  // Полные списки — с сервера постранично и с поиском (в ответе профиля только превью).
  const relationsLoader = useCallback((type: 'friends' | 'subscribers' | 'groups'): RelationPageLoader => (
    async (query, offset) => {
      const profileId = userData?.id;
      if (!profileId) return { items: [], hasMore: false };
      const page = await AncialAPI.getProfileRelations<{ items?: RelationItem[]; has_more?: boolean }>(profileId, type, { query, offset, limit: 40 });
      return { items: page?.items ?? [], hasMore: Boolean(page?.has_more) };
    }
  ), [userData?.id]);
  const loadFriendsPage = useMemo(() => relationsLoader('friends'), [relationsLoader]);
  const loadSubscribersPage = useMemo(() => relationsLoader('subscribers'), [relationsLoader]);
  const loadGroupsPage = useMemo(() => relationsLoader('groups'), [relationsLoader]);
  const renderModalPresenceBadge = (person: UserPreview) => (
    <PresenceCoverBadge presence={modalPresences[Number(person.id)]} className="absolute bottom-0 left-0" />
  );

  const hasFriends = Boolean(mappedFriends?.length);
  const hasSubscribers = Boolean(mappedSubscribers?.length);
  const hasGroups = Boolean(mappedGroups?.length);
  const userPlaylists = userData?.playlists ?? [];
  const hasPlaylists = userPlaylists.length > 0;
  const visibleAchievements = !authLoading && !blockedByUser && blockState !== 'block'
    && profileAchievements?.cacheKey === profileCacheKey && profileAchievements.profileId === userData?.id
    ? profileAchievements.values : [];
  const hasAchievements = visibleAchievements.length > 0;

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

  const loadProfile = useCallback(
    async (options?: { preserveExisting?: boolean }) => {
      const preserveExisting = options?.preserveExisting ?? false;
      const achievementRequest = ++profileAchievementFetch.current;
      setProfileAchievements(null);

      if (!preserveExisting) {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await AncialAPI.getUserPage<UserPageData>(login);

        if (!response) {
          clearUserProfileCache(profileCacheKey);
          setUserData(null);
          profileIdRef.current = null;
          setError(strings.pagenotfound);
          setPosts([]);
          setPostsLoading(false);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
          return;
        }

        if (String(response.active ?? 1) === '0') {
          clearUserProfileCache(profileCacheKey);
          setUserData(null);
          profileIdRef.current = null;
          setError(strings.blockedaccdesc);
          setPosts([]);
          setPostsLoading(false);
          currentLastIdRef.current = 0;
          setHasMorePages(false);
          hasMorePagesRef.current = false;
          return;
        }

        setUserData(withoutProfileAchievements(response));
        if (achievementRequest === profileAchievementFetch.current && !response.blocked_by_user && response.block_state !== 'block') {
          setProfileAchievements({ cacheKey: profileCacheKey, profileId: response.id, values: readGameAchievements(response.achievements) });
        }
        profileIdRef.current = response.id;
        setError(null);

        if (!preserveExisting) {
          setPosts([]);
          currentLastIdRef.current = 0;
          setHasMorePages(true);
          hasMorePagesRef.current = true;
          setPostsLoading(true);
        }

        void loadPostsRef.current(response.id, 0, false, { preserveExisting });
      } catch (nextError) {
        const notFound = nextError instanceof Error && nextError.message === 'pagenotfound';
        if (!notFound) console.error('Failed to load profile', nextError);

        if (notFound || !preserveExisting) {
          if (notFound) clearUserProfileCache(profileCacheKey);
          setUserData(null);
          profileIdRef.current = null;
          setError(notFound ? strings.pagenotfound : strings.somethingwrong);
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
    [login, profileCacheKey, strings.blockedaccdesc, strings.pagenotfound, strings.somethingwrong],
  );

  const loadPosts = useCallback(
    async (
      profileId: Id,
      lastId: Id,
      append = false,
      options?: { preserveExisting?: boolean },
    ) => {
      if (!profileId) return;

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
          profileId,
          1,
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

        console.error('Failed to load user posts', nextError);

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

    const cached = readUserProfileCache(profileCacheKey);
    if (cached) {
      // Гидратация из кэша профиля при монтировании — синхронный сеттлер здесь
      // и есть источник правды, альтернативы без каскада нет.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(null);
      setUserData(cached.userData);
      profileIdRef.current = cached.userData.id;
      setPosts(cached.posts);
      setPostsLoading(false);
      currentLastIdRef.current = cached.currentLastId;
      setHasMorePages(cached.hasMorePages);
      hasMorePagesRef.current = cached.hasMorePages;
      setLoading(false);
      void loadProfile({ preserveExisting: true });
      return;
    }

    void loadProfile();

    return () => {
      abortRef.current?.abort();
    };
  }, [authLoading, loadProfile, profileCacheKey]);

  useEffect(() => {
    if (loading || postsLoading || !userData) return;

    writeUserProfileCache(profileCacheKey, {
      currentLastId: currentLastIdRef.current,
      hasMorePages,
      posts,
      userData,
    });
  }, [hasMorePages, loading, posts, postsLoading, profileCacheKey, userData]);

  useLoadMoreObserver(loadMoreRef, () => {
    if (!hasMorePagesRef.current || postsLoading || isLoadingMore) return;
    if (!profileIdRef.current) return;
    void loadPostsRef.current(profileIdRef.current, currentLastIdRef.current, true);
  }, [isLoadingMore, posts.length, postsLoading, userData?.id]);

  const handlePin = async (post: PostData, nextValue: boolean) => {
    try {
      await AncialAPI.pinPost(post.id, nextValue);
      showNote({
        content: nextValue ? (lang?.post_pinned_note || 'Пост закреплён') : (lang?.post_unpinned_note || 'Пост откреплён'),
        type: 'success',
        time: 3,
      });
      // Закреплённые идут первыми — перечитываем первую порцию ленты.
      void loadPostsRef.current(profileIdRef.current ?? 0, 0, false, { preserveExisting: true });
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
      const response = await AncialAPI.postAction<{ action?: string; message?: string }>('bookmark', { pid: post.id });
      const text = response.message || '';

      showNote({
        content: getApiMessage(text, lang, lang?.bookmarkadded || strings.bookmarkadded),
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
      const response = await AncialAPI.votePost<{ status?: string }>(post.id, direction);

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
    setCommentInput('');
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
    const text = commentInput.trim();
    if (!text && !options?.mediaUrl) return false;
    const postId = activeCommentsPostRef.current.id;
    const reply = replyTo;
    // Сразу очищаем поле: комментарий появится в списке до ответа сервера.
    setCommentInput('');
    setReplyTo(null);
    try {
      await commentsList.create(postId, text, reply, options);
      incrementCommentsCount(postId, 1);
      return true;
    } catch (nextError) {
      console.error('Create comment failed', nextError);
      setCommentInput(text);
      setReplyTo(reply);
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
      const response = (await AncialAPI.reportAction({ id: currentTarget.id, type: currentTarget.type, comment: reason })) as { message?: string };
      const text = response.message || '';

      showNote({
        content: getApiMessage(text, lang, lang?.reportsended || 'Жалоба отправлена'),
        html: true,
        type: 'success',
        time: 5,
      });
    } catch (nextError) {
      console.error('Report failed', nextError);
      showNote({
        content: strings.somethingwrong,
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
      const response = await AncialAPI.postAction<{ message?: string }>('delete', { pid: currentTarget.id, gid: currentTarget.author.id });
      const text = response.message || '';

      showNote({
        content: getApiMessage(text, lang, lang?.deleted || 'Удалено'),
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
        content: strings.errorhappend,
        type: 'error',
        time: 10,
      });
    }
  };



  const handleFriendButtonClick = async () => {
    const friendButton = userData?.friend_button;
    if (!friendButton) return;

    let actionToCall = '';
    let targetId: string | number | undefined;

    if (friendButton.action === 'delete' || friendButton.action === 'cancel') {
      actionToCall = 'delete';
      targetId = friendButton.relation_id!;
    } else if (friendButton.action === 'accept') {
      actionToCall = 'add';
      targetId = friendButton.relation_id!;
    } else if (friendButton.action === 'add') {
      actionToCall = 'create';
      targetId = friendButton.target_id!;
    }

    if (!actionToCall || !targetId) return;

    try {
      const response = await AncialAPI.friendAction<{ message?: string }>(actionToCall as 'add' | 'delete' | 'create', targetId);
      const text = response.message || '';

      showNote({
        content: getApiMessage(text, lang, lang?.done || 'Готово'),
        html: true,
        type: 'success',
        time: 5,
      });

      await loadProfile();
    } catch (nextError) {
      console.error('Friend action failed', nextError);
      showNote({
        content: strings.errorhappend,
        type: 'error',
        time: 5,
      });
    }
  };

  const handleCreateDialog = async () => {
    if (!userData) return;

    try {
      const response = await AncialAPI.createDialog<{ hash?: string; message?: string }>(userData.id);

      if (response.hash) {
        router.push(`/messages/${response.hash}`);
      } else if (response.message) {
        showNote({
          content: getApiMessage(response.message, lang),
          type: 'error',
          time: 5,
        });
      }
    } catch (nextError) {
      console.error('Create dialog failed', nextError);
      showNote({
        content: getApiMessage(nextError instanceof Error ? nextError.message : null, lang, strings.errorhappend),
        type: 'error',
        time: 5,
      });
    }
  };

  const updateProfileMedia = async (field: 'cover' | 'img', file: File | null) => {
    if (!file) return;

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
        targetType: 'user',
      });

      const response = await AncialAPI.updateProfileMedia<{ message?: string }>(field, uploadedUrl);
      const message = response.message || strings.successProfileUpdate;

      showNote({
        content: getApiMessage(message, lang, strings.successProfileUpdate),
        html: true,
        type: 'success',
        time: 5,
      });

      await checkAuth();
      await loadProfile();
    } catch (nextError) {
      console.error('Profile media update failed', nextError);
      showNote({
        content: strings.errorhappend,
        type: 'error',
        time: 5,
      });
    } finally {
      setUploading(false);
    }
  };

  const friendButtonConfig = useMemo(() => {
    const button = userData?.full_data?.friend_status || userData?.friend_button;
    if (!button) return null;

    const isAddAction = button.action === 'add' || button.action === 'accept';

    return {
      colorClassName: isAddAction ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600',
      icon:
        button.action === 'add' || button.action === 'accept' ? (
          <Icon name="IC-plus" className="w-6 h-6 inline fill-white mr-2" />
        ) : (
          <Icon name="IC-times" className="w-6 h-6 inline fill-white mr-2" />
        ),
      label:
        button.action === 'accept'
          ? strings.accept
          : button.action === 'add'
            ? strings.add
            : toNumber(button.status) === 1
              ? strings.delete
              : strings.cancel,
    };
  }, [strings.accept, strings.add, strings.cancel, strings.delete, userData?.friend_button, userData?.full_data?.friend_status]);

  const currentCover = userData?.cover || '/img/placeholders/cover.png';
  const currentAvatar = userData?.img || '/img/placeholders/user.png';

  return (
    <div className={cn('flex justify-center items-center', !error && 'md:pb-3')}>
      {loading ? (
        <ProfileSkeleton />
      ) : error === strings.pagenotfound || error === strings.blockedaccdesc ? (
        <UnavailablePageState homeLabel={strings.home} blocked={error === strings.blockedaccdesc} />
      ) : error ? (
        <ErrorState variant="page" title={error} actionHref="/" actionLabel={strings.home} />
      ) : userData ? (
        <div className="flex flex-col gap-3 items-center flex-grow w-full max-w-screen-2xl">
          <span className="sticky top-0 z-[40] -mb-3 w-full truncate bg-gradient-to-b from-black via-black/90 to-transparent px-3 py-3 text-3xl font-extralight md:static md:mb-0 md:bg-none md:px-0 md:pb-0">
            @{userData.login}
          </span>

          <div
            className={cn(
              'border border-zinc-600/30 md:border-b bg-zinc-900 md:rounded-3xl flex flex-col w-full md:shadow duration-300 rounded-t-3xl',
              hasFriends || hasSubscribers || hasGroups || hasPlaylists || hasAchievements
                ? 'border-b-0'
                : 'rounded-b-3xl',
            )}
          >
            <div className="relative group flex">
              {isAuthenticated && flag(userData.is_owner) ? (
                <ProfileMediaButton
                  loading={isUploadingCover}
                  className="absolute top-3 right-3 h-8 w-8 lg:opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300 z-[20]"
                  onClick={() => coverInputRef.current?.click()}
                />
              ) : null}

              <div
                className="h-32 w-full max-w-screen-2xl object-cover lg:h-48 blur-lg rounded-3xl rounded-b-none bg-cover bg-center"
                style={{ backgroundImage: `url('${apiUrl(currentCover)}')` }}
              />
              <AppImage
                width={1536}
                height={192}
                sizes="(max-width: 1536px) 100vw, 1536px"
                src={currentCover}
                alt=""
                className="h-32 w-full max-w-screen-2xl object-cover lg:h-48 absolute rounded-3xl rounded-b-none"
              />
            </div>

            <div className="p-3 flex flex-col md:flex-row gap-3">
              <div className="flex gap-3 items-center md:items-start flex-grow min-w-0">
                <div className="group relative shrink-0 md:-mt-12">
                  {flag(userData.is_owner) ? (
                    <ProfileMediaButton
                      loading={isUploadingPhoto}
                      className="absolute -top-3 -right-3 w-8 h-8 lg:opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300 z-[20]"
                      onClick={() => photoInputRef.current?.click()}
                    />
                  ) : null}

                  <ProfileAvatar
                    image={currentAvatar}
                    isOnline={flag(userData.online)}
                    sizeClassName="h-16 w-16 md:h-24 md:w-24"
                  />

                  {/* Активность — снизу слева: не прижимается к имени и описанию справа и не пересекается с кнопкой смены аватарки. */}
                  <div className="absolute -bottom-1.5 -left-1.5 z-[20]">
                    <PresenceActivity presence={profilePresence} userId={flag(userData.is_owner) ? undefined : userData.id} />
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 flex-col md:pt-0.5">
                  <AccountName
                    user={userData}
                    className="text-xl font-bold text-zinc-100"
                    nameClassName="text-xl font-bold text-zinc-100"
                  />
                  {/* Короткое описание и строка «о себе» — в одну строку на ПК; длинное или на телефоне — переносится. */}
                  <div className="flex min-w-0 flex-col gap-1 md:flex-row md:flex-wrap md:items-center md:gap-x-3">
                    {userData.description?.trim() ? (
                      <span className="whitespace-pre-line break-words text-xs text-zinc-300 md:text-sm">
                        {userData.description}
                      </span>
                    ) : null}
                    <ProfileInfoChips info={userData.info} />
                  </div>
                </div>
              </div>

              <div className="flex w-full md:w-auto flex-row gap-3 items-center shrink-0 empty:hidden">
                {isAuthenticated && user && friendButtonConfig && !blockedByUser && blockState !== 'block' ? (
                  <button
                    type="button"
                    onClick={() => void handleFriendButtonClick()}
                    className={cn(
                      'border border-zinc-600/30 flex items-center justify-center px-3 py-1 duration-300 active:scale-95 rounded-3xl min-w-0 flex-1 md:flex-none md:w-auto cursor-pointer whitespace-nowrap',
                      friendButtonConfig.colorClassName,
                    )}
                  >
                    {friendButtonConfig.icon}
                    {friendButtonConfig.label}
                  </button>
                ) : null}

                {isAuthenticated &&
                  user &&
                  !blockedByUser &&
                  blockState !== 'block' &&
                  !flag(userData.is_owner) &&
                  String(userData.id) !== String(user?.id) ? (
                  <button
                    type="button"
                    onClick={() => void handleCreateDialog()}
                    className="border border-zinc-600/30 flex items-center justify-center px-3 py-1 bg-zinc-700 hover:bg-zinc-700/70 transition-[background-color,scale,transform,width] ease-[ease] duration-300 active:scale-95 rounded-3xl min-w-0 flex-1 md:flex-none md:w-auto cursor-pointer whitespace-nowrap"
                  >
                    <Icon name="IC-comments" className="inline w-6 h-6 fill-white mr-2" />
                    <span>{strings.writetouser}</span>
                  </button>
                ) : null}

                {isAuthenticated && user && !flag(userData.is_owner) && String(userData.id) !== String(user?.id) && !blockedByUser && blockState !== 'block' ? (
                  <Dropdown
                    open={isProfileMenuOpen}
                    onOpenChange={setIsProfileMenuOpen}
                    renderTrigger={false}
                    wrapperClassName="shrink-0"
                    customTrigger={(
                      <button
                        type="button"
                        aria-label="Profile actions"
                        onClick={() => setIsProfileMenuOpen((value) => !value)}
                        className={PROFILE_SMALL_ACTION_CLASS}
                      >
                        <Icon name="IC-more" className="h-6 w-6 fill-white" />
                      </button>
                    )}
                    position="bottom"
                    align="end"
                    menuClassName="min-w-56 !mt-2 z-[90]"
                  >
                    <DropdownItem
                      icon="IC-report"
                      onClick={() => {
                        reportTargetRef.current = { id: userData.id, type: 1 };
                        setIsReportModalOpen(true);
                      }}
                    >
                      {strings.report}
                    </DropdownItem>
                    {/* Это меню только для незаблокированных (заблокированным — «⋯» в плашке). */}
                    <DropdownIconActions actions={[
                      {
                        key: 'ignore',
                        icon: 'IC-eye-off',
                        label: blockState === 'ignore' ? (lang?.unignore_user || 'Не игнорировать') : (lang?.ignore_user || 'Игнорировать'),
                        onClick: () => void runBlock(blockState === 'ignore' ? 'remove' : 'ignore'),
                      },
                      { key: 'block', icon: 'IC-block', label: lang?.block_user || 'В чёрный список', onClick: () => void runBlock('block') },
                    ]} />
                  </Dropdown>
                ) : null}

                {isAuthenticated && flag(userData.is_owner) ? (
                  <>
                    <Link
                      href="/settings/account"
                      className="border border-zinc-600/30 flex items-center justify-center px-3 py-1 bg-purple-500 hover:bg-purple-600 transition-[background-color,scale,transform,width] ease-[ease] duration-300 active:scale-95 rounded-3xl flex-1 md:flex-none md:w-auto cursor-pointer text-white"
                    >
                      <Icon name="IC-edit" className="w-6 h-6 fill-white inline mr-2" />
                      <span>{strings.edit}</span>
                    </Link>
                    <ProfileQrButton key={userData.login || login} login={userData.login || login} />
                  </>
                ) : null}
              </div>
            </div>
              {blockedByUser || blockState ? (
                <div className="mx-3 mb-3 flex items-center gap-3 rounded-2xl border border-zinc-600/30 bg-zinc-800/60 px-3 py-2 text-sm text-zinc-300">
                  <Icon name={blockState === 'ignore' && !blockedByUser ? 'IC-eye-off' : 'IC-block'} className="h-5 w-5 shrink-0 fill-zinc-400" />
                  <span className="flex-grow">
                    {blockedByUser
                      ? (lang?.blocked_by_user || 'Пользователь ограничил доступ к своей странице')
                      : blockState === 'block'
                        ? (lang?.you_blocked_user || 'Вы добавили пользователя в чёрный список')
                        : (lang?.you_ignore_user || 'Вы игнорируете пользователя: его посты и комментарии скрыты')}
                  </span>
                  {blockState ? (
                    <button
                      type="button"
                      onClick={() => void runBlock('remove')}
                      className="shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-zinc-600/30 bg-zinc-700 px-3 py-1 text-sm transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95"
                    >
                      {blockState === 'block' ? (lang?.unblock_user || 'Разблокировать') : (lang?.unignore_user || 'Не игнорировать')}
                    </button>
                  ) : null}
                  {/* Заблокирован (вами или вас) — кнопок дружбы нет, поэтому «⋯» с жалобой здесь, в плашке. */}
                  {isAuthenticated && user && (blockedByUser || blockState === 'block') ? (
                    <Dropdown
                      open={isProfileMenuOpen}
                      onOpenChange={setIsProfileMenuOpen}
                      renderTrigger={false}
                      wrapperClassName="shrink-0"
                      customTrigger={(
                        <button
                          type="button"
                          aria-label="Profile actions"
                          onClick={() => setIsProfileMenuOpen((value) => !value)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-700 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95"
                        >
                          <Icon name="IC-more" className="h-6 w-6 fill-white" />
                        </button>
                      )}
                      position="bottom"
                      align="end"
                      menuClassName="min-w-48 !mt-2 z-[90]"
                    >
                      <DropdownItem
                        icon="IC-report"
                        onClick={() => {
                          reportTargetRef.current = { id: userData.id, type: 1 };
                          setIsReportModalOpen(true);
                        }}
                      >
                        {strings.report}
                      </DropdownItem>
                    </Dropdown>
                  ) : null}
                </div>
              ) : null}
          </div>



          <div className="flex flex-col-reverse md:flex-row gap-3 flex-grow w-full">
            <div className="flex flex-grow min-w-0 w-full flex-col gap-3">
              <div
                id={`postsuser${userData.id}`}
                className="flex-grow flex flex-col gap-3 w-full min-w-0"
              >
                {postsLoading && posts.length === 0 ? (
                  <FeedPostSkeleton />
                ) : posts.length > 0 ? (
                  <PostsRenderer
                    currentUserId={user?.id ?? null}
                    lang={{
                      adultContentWarning: strings.adult_content_warning,
                      bookmarked: strings.bookmarked,
                      delete: strings.delete,
                      edit: strings.edit,
                      less: strings.less,
                      more: strings.more,
                      report: strings.report,
                      share: strings.share,
                      tobookmarks: strings.tbookmark,
                      translate: strings.translate,
                    }}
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
                  <EmptyIllustration
                    title={strings.noposts}
                    description={strings.nopostsdesc}
                  />
                )}
              </div>

              {hasMorePages ? <div ref={loadMoreRef} className="h-4 w-full" /> : null}

              {isLoadingMore ? <FeedPostSkeleton /> : null}
            </div>

            <div className="flex flex-col md:gap-3 md:w-80 lg:w-96 shrink-0 -mt-3 md:mt-0 rounded-b-3xl md:rounded-b-none overflow-hidden">
              {hasFriends ? (
                <PeopleSection
                  borderClassName={cn(
                    hasSubscribers || hasGroups || hasPlaylists || hasAchievements ? 'border-x' : 'border-x border-b rounded-b-3xl',
                  )}
                  onOpen={() => setIsFriendsModalOpen(true)}
                  title={strings.friends}
                >
                  {(mappedFriends || []).slice(0, 6).map((friend) => (
                    <UserMiniCard
                      key={String(friend.id)}
                      image={friend.img || '/img/placeholders/user.png'}
                      badge={<PresenceCoverBadge presence={peoplePresences[Number(friend.id)]} className="absolute bottom-0 left-0" />}
                      isOnline={flag(friend.online)}
                      label={friend.fname || friend.name || ''}
                      onClick={() => navigateToUser(friend.username || friend.login)}
                    />
                  ))}
                </PeopleSection>
              ) : null}

              {hasSubscribers ? (
                <PeopleSection
                  borderClassName={cn(
                    hasGroups || hasPlaylists || hasAchievements ? 'border-x' : 'border-x border-b rounded-b-3xl',
                  )}
                  onOpen={() => setIsSubscribersModalOpen(true)}
                  title={strings.subscribers}
                >
                  {(mappedSubscribers || []).slice(0, 6).map((subscriber) => (
                    <UserMiniCard
                      key={String(subscriber.id)}
                      image={subscriber.img || '/img/placeholders/user.png'}
                      badge={<PresenceCoverBadge presence={peoplePresences[Number(subscriber.id)]} className="absolute bottom-0 left-0" />}
                      isOnline={flag(subscriber.online)}
                      label={subscriber.fname || subscriber.name || ''}
                      onClick={() => navigateToUser(subscriber.username || subscriber.login)}
                    />
                  ))}
                </PeopleSection>
              ) : null}

              {hasGroups ? (
                <PeopleSection
                  borderClassName={hasPlaylists || hasAchievements ? 'border-x' : 'border-x border-b rounded-b-3xl'}
                  onOpen={() => setIsGroupsModalOpen(true)}
                  title={strings.groups}
                >
                  {(mappedGroups || []).slice(0, 6).map((group) => (
                    <GroupMiniCard
                      key={String(group.id)}
                      image={group.img || '/img/placeholders/group.png'}
                      label={group.name || ''}
                      onClick={() => navigateToGroup(group.slnk)}
                    />
                  ))}
                </PeopleSection>
              ) : null}

              {hasPlaylists ? (
                <PeopleSection
                  borderClassName={hasAchievements ? 'border-x' : 'border-x border-b rounded-b-3xl'}
                  onOpen={() => router.push(`/pulse/user/${encodeURIComponent(userData?.login || login)}`)}
                  title={lang?.pulse_user_playlists || 'Плейлисты'}
                >
                  {userPlaylists.slice(0, 6).map((playlist) => (
                    <PlaylistMiniCard
                      key={String(playlist.id)}
                      image={playlist.img || '/img/pulse/track.png'}
                      label={playlist.name || ''}
                      onClick={() => router.push(`/pulse/playlist/${playlist.id}`)}
                    />
                  ))}
                </PeopleSection>
              ) : null}

              {hasAchievements ? <ProfileAchievements key={profileCacheKey} achievements={visibleAchievements} /> : null}
            </div>
          </div>

          <div className="lg:hidden">
            <br />
            <br />
            <br />
          </div>
        </div>
      ) : null}

      <RelationGridModal
        emptyText={lang?.no_friends || "Нет друзей..."}
        isOpen={isFriendsModalOpen}
        items={mappedFriends || []}
        loadPage={loadFriendsPage}
        onVisibleItemsChange={setModalPeople}
        notFoundText={lang?.search_not_found || 'Ничего не найдено'}
        renderBadge={renderModalPresenceBadge}
        searchPlaceholder={lang?.search || 'Поиск...'}
        onClose={() => setIsFriendsModalOpen(false)}
        onOpen={(value) => {
          setIsFriendsModalOpen(false);
          navigateToUser((value as UserPreview).username || (value as UserPreview).login);
        }}
        title={strings.friends}
        type="users"
      />

      <RelationGridModal
        emptyText={lang?.no_subscribers || "Нет подписчиков..."}
        isOpen={isSubscribersModalOpen}
        items={mappedSubscribers || []}
        loadPage={loadSubscribersPage}
        onVisibleItemsChange={setModalPeople}
        notFoundText={lang?.search_not_found || 'Ничего не найдено'}
        renderBadge={renderModalPresenceBadge}
        searchPlaceholder={lang?.search || 'Поиск...'}
        onClose={() => setIsSubscribersModalOpen(false)}
        onOpen={(value) => {
          setIsSubscribersModalOpen(false);
          navigateToUser((value as UserPreview).username || (value as UserPreview).login);
        }}
        title={strings.subscribers}
        type="users"
      />

      <RelationGridModal
        emptyText={lang?.no_groups || "Нет групп..."}
        isOpen={isGroupsModalOpen}
        items={mappedGroups || []}
        loadPage={loadGroupsPage}
        notFoundText={lang?.search_not_found || 'Ничего не найдено'}
        searchPlaceholder={lang?.search || 'Поиск...'}
        onClose={() => setIsGroupsModalOpen(false)}
        onOpen={(value) => {
          setIsGroupsModalOpen(false);
          navigateToGroup((value as GroupPreview).slnk);
        }}
        title={strings.groups}
        type="groups"
      />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        hidden
        disabled={isUploadingPhoto}
        onChange={(event) => {
          void updateProfileMedia('img', event.target.files?.[0] || null);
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
          void updateProfileMedia('cover', event.target.files?.[0] || null);
          event.currentTarget.value = '';
        }}
      />

      <CommentsModal
        isOpen={isCommentsModalOpen}
        onClose={() => setIsCommentsModalOpen(false)}
        title={strings.postcomments}
        comments={comments}
        isLoading={isCommentsLoading}
        isAuthenticated={isAuthenticated}
        commentInput={commentInput}
        onCommentInputChange={setCommentInput}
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
        onCopied={() => {
          showNote({
            content: strings.linkcopied,
            type: 'success',
            time: 5,
          });
        }}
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
