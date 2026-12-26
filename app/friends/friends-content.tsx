"use client";

import ZippyEmptyState from '../components/zippy-empty-state';
import React, { memo, useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { m } from 'framer-motion';
import { useRouter, useSearchParams } from 'next/navigation';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import Link from "@/app/components/app-link";
import YandexRtb from '../components/yandex-rtb';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { getPresenceText, isPresenceOnline, usePresences } from '../lib/presence';
import { useDragScroll } from '../hooks/useDragScroll';
import { cn } from '../lib/cn';
import { listFilterTabClass } from '../lib/list-filter-tab';
import { INTEREST_KEYS, LANGUAGE_KEYS, interestIcon, interestLabel, languageLabel } from '../lib/profile-fields';
import Modal from '../components/modal';
import { SectionListHeader } from '../components/section-list-header';
import CountrySelect from '../components/country-select';
import PillsInput from '../components/pills-input';
import SelectDropdown from '../components/select-dropdown';

/** Фильтры поиска людей — живут в URL (/friends?gender=female&age_from=18…). */
const FILTER_KEYS = ['interest', 'gender', 'age_from', 'age_to', 'country', 'city', 'lang'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Record<FilterKey, string>;
const EMPTY_FILTERS: Filters = { interest: '', gender: '', age_from: '', age_to: '', country: '', city: '', lang: '' };

function readFilters(params: URLSearchParams): Filters {
  const out = { ...EMPTY_FILTERS };
  FILTER_KEYS.forEach((key) => {
    out[key] = (params.get(key) || '').trim();
  });
  out.interest = out.interest.split(',').filter((k) => INTEREST_KEYS.includes(k)).join(',');
  return out;
}

function friendsUrl(query: string, filters: Filters) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  FILTER_KEYS.forEach((key) => {
    if (filters[key]) params.set(key, filters[key]);
  });
  const qs = params.toString();
  return qs ? `/friends?${qs}` : '/friends';
}

const PILL = 'relative flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30';
const FIELD = 'bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600 text-white';
const LABEL = 'relative text-zinc-400 pl-4 z-20';

/** Модалка фильтров поиска людей. */
function FiltersModal({ initial, isOpen, onApply, onClose }: { initial: Filters; isOpen: boolean; onApply: (next: Filters) => void; onClose: () => void }) {
  const { lang } = useAuth();
  const [draft, setDraft] = useState<Filters>(initial);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isOpen) setDraft(initial);
  }, [initial, isOpen]);
  const set = (key: FilterKey, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const interests = draft.interest ? draft.interest.split(',') : [];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={lang?.filters || 'Фильтры'} width="md">
      <div className="flex flex-col gap-0.5">
        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col">
            <span className={LABEL}>{lang?.gender || 'Пол'}</span>
            <SelectDropdown
              value={draft.gender}
              onChange={(next) => set('gender', next)}
              placeholder={lang?.filter_any || 'Любой'}
              options={[
                { value: 'male', label: lang?.gender_male || 'Мужской' },
                { value: 'female', label: lang?.gender_female || 'Женский' },
              ]}
            />
          </div>
          <div className="flex flex-col">
            <span className={LABEL}>{lang?.age_from || 'Возраст от'}</span>
            <div className={PILL}>
              <input type="number" inputMode="numeric" min={13} max={120} value={draft.age_from} onChange={(e) => set('age_from', e.target.value)} className={FIELD} />
            </div>
          </div>
          <div className="flex flex-col">
            <span className={LABEL}>{lang?.age_to || 'до'}</span>
            <div className={PILL}>
              <input type="number" inputMode="numeric" min={13} max={120} value={draft.age_to} onChange={(e) => set('age_to', e.target.value)} className={FIELD} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col">
            <span className={LABEL}>{lang?.country || 'Страна'}</span>
            <CountrySelect value={draft.country} onChange={(code) => set('country', code)} placeholder={lang?.filter_any_country || 'Любая'} />
          </div>
          <div className="flex flex-col">
            <span className={LABEL}>{lang?.city || 'Город'}</span>
            <div className={PILL}>
              <input type="text" autoComplete="off" value={draft.city} onChange={(e) => set('city', e.target.value)} className={FIELD} />
            </div>
          </div>
        </div>

        <div className="flex flex-col">
          <span className={LABEL}>{lang?.language_label || 'Язык'}</span>
          <SelectDropdown
            value={draft.lang}
            onChange={(next) => set('lang', next)}
            placeholder={lang?.filter_any || 'Любой'}
            options={LANGUAGE_KEYS.map((code) => ({ value: code, label: languageLabel(code, lang) }))}
          />
        </div>

        <div className="flex flex-col">
          <PillsInput
            id="filter-interests"
            label={lang?.interests || 'Интересы'}
            value={interests}
            onChange={(next) => set('interest', next.join(','))}
            options={INTEREST_KEYS.map((key) => ({ key, label: interestLabel(key, lang), icon: interestIcon(key) }))}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onApply(EMPTY_FILTERS)}
            className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-lg text-zinc-100 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
          >
            {lang?.filter_reset || 'Сбросить'}
          </button>
          <button
            type="button"
            onClick={() => onApply(draft)}
            className="cursor-pointer rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2 text-lg text-zinc-100 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-800 active:scale-95"
          >
            {lang?.filter_apply || 'Показать'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface Friend {
  id: string | number;
  relation_id?: string | number;
  is_request?: boolean;
  is_outgoing?: boolean;
  login?: string;
  username?: string;
  name?: string;
  fname?: string;
  lname?: string;
  img?: string;
  verify?: string | number;
  online?: boolean;
  isOnline?: boolean;
  status?: number;
  isPending?: boolean;
  is_incoming?: boolean;
  isIncoming?: boolean;
  friendId?: string | number;
  isCurrentUser?: boolean;
  /** Общие друзья (вкладка «Возможно, знакомы») */
  mutual?: number;
}

type FriendsTab = 'all' | 'requests' | 'suggestions';
const TABS: Array<{ id: FriendsTab; key: string; fallback: string }> = [
  { id: 'all', key: 'friends_tab_all', fallback: 'Все' },
  { id: 'requests', key: 'friends_tab_requests', fallback: 'Заявки' },
  { id: 'suggestions', key: 'friends_tab_suggestions', fallback: 'Возможные' },
];

import AccountName from '../components/account-name';
import { PresenceCoverBadge } from '../components/presence-activity';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { SkeletonPage, SkeletonRows } from '../components/skeletons';

const ICON_BTN = 'h-10 w-10 border border-transparent hover:border-zinc-600/30 flex items-center justify-center p-1.5 hover:bg-zinc-700/50 transition-colors ease-[ease] duration-300 rounded-3xl cursor-pointer';

function profileHref(friend: Friend) {
  return `/@${friend.username || friend.login || friend.id}`;
}

/** Строка человека: аватар, имя, подпись и кнопки справа. */
const FriendRow = memo(function FriendRow({
  actions,
  fallbackName,
  friend,
  isSelf,
  presence,
  selfLabel,
  subtitle,
}: {
  actions?: React.ReactNode;
  fallbackName: string;
  friend: Friend;
  isSelf: boolean;
  presence: ReturnType<typeof usePresences>[number] | undefined;
  selfLabel: string;
  subtitle?: React.ReactNode;
}) {
  const isOnline = isPresenceOnline(presence) || friend.online || friend.isOnline;
  return (
    <div id={`friend_${friend.id}`} className="group relative flex items-center justify-between hover:bg-zinc-800 transition-[background-color,border-radius,scale,transform] ease-[ease] duration-300 cursor-pointer active:scale-95 active:rounded-3xl">
      {isSelf && (
        <div className="pointer-events-none absolute inset-x-0 w-[50%] h-[50%] left-[25%] bottom-[0%] friends-self-glow blur-3xl rounded-full bg-gradient-to-t from-lime-500/20 to-transparent z-[-1]"></div>
      )}
      <Link
        href={profileHref(friend)}
        className="flex min-w-0 flex-grow items-center gap-3 self-stretch p-3 cursor-pointer"
      >
        <span className="flex-shrink-0 relative">
          <AppImage
            width={64}
            height={64}
            src={friend.img || '/img/placeholders/user.png'}
            fallbackSrc="/img/placeholders/user.png"
            alt=""
            className={`block shadow w-16 h-16 rounded-full shrink-0 object-cover border ${isOnline ? 'border-lime-500' : 'border-transparent'}`}
          />
          <PresenceCoverBadge presence={presence} className="absolute bottom-0 left-0" />
        </span>
        <span className="flex-grow flex flex-col justify-center overflow-hidden min-w-0">
          <AccountName
            user={friend}
            fallback={fallbackName}
            className="text-zinc-200 lg:text-lg font-medium"
            nameClassName="text-zinc-200 lg:text-lg font-medium truncate"
          />
          {isSelf ? (
            <div className="flex items-center gap-1 text-sm font-medium text-lime-500">
              <Icon name="IC-point-avatar" className="h-4 w-4 shrink-0 fill-lime-500" />
              {selfLabel}
            </div>
          ) : subtitle}
        </span>
      </Link>
      {actions ? <div className="relative z-10 flex shrink-0 items-center gap-1.5 pr-3">{actions}</div> : null}
    </div>
  );
});

/** Друзья в сети лентой аватарок (как истории): вкладка «Все». */
const OnlineNow = memo(function OnlineNow({ friends, presences }: { friends: Friend[]; presences: ReturnType<typeof usePresences> }) {
  const scrollRef = useDragScroll({ speed: 2 });
  return (
    <div className="flex w-full flex-col">
      <div ref={scrollRef} className="drag-scroll viewport flex w-full flex-nowrap overflow-x-auto px-3 md:px-0">
        <div className="flex flex-shrink-0 flex-row flex-nowrap gap-3">
          {friends.map((friend) => (
            <Link key={friend.id} href={profileHref(friend)} className="group flex w-16 shrink-0 cursor-pointer flex-col items-center gap-0.5 transition-transform ease-[ease] duration-300 active:scale-95">
              <span className="relative">
                <AppImage
                  width={64}
                  height={64}
                  src={friend.img || '/img/placeholders/user.png'}
                  fallbackSrc="/img/placeholders/user.png"
                  alt=""
                  className="block h-16 w-16 rounded-full border border-lime-500 object-cover shadow"
                />
                <PresenceCoverBadge presence={presences[Number(friend.id)]} className="absolute bottom-0 left-0" />
              </span>
              <span className="w-16 truncate text-center text-sm text-zinc-300">{friend.fname || (friend.name || '').split(' ')[0] || friend.username}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
});

/** Шапка поиска друзей: держит текст инпута локально, чтобы ввод не перерисовывал весь список. */
const FriendsSearchHeader = memo(function FriendsSearchHeader({
  activeFilters,
  filtersLabel,
  initialQuery,
  isSearch,
  onOpenFilters,
  onResetSearch,
  onSubmitSearch,
  placeholder,
  title,
}: {
  activeFilters: number;
  filtersLabel: string;
  initialQuery: string;
  isSearch: boolean;
  onOpenFilters: () => void;
  onResetSearch: () => void;
  onSubmitSearch: (query: string) => void;
  placeholder: string;
  title: string;
}) {
  const [input, setInput] = useState(initialQuery);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInput(initialQuery);
  }, [initialQuery]);

  return (
    <SectionListHeader
      title={title}
      isSearch={isSearch}
      onResetSearch={() => {
        setInput('');
        onResetSearch();
      }}
      query={input}
      onQueryChange={setInput}
      onSubmitSearch={(e) => {
        e.preventDefault();
        onSubmitSearch(input);
      }}
      placeholder={placeholder}
      trailingActions={
        <button
          type="button"
          aria-label={filtersLabel}
          onClick={onOpenFilters}
          className={cn(
            'glass-panel [--glass-sat:2] relative cursor-pointer shrink-0 h-12 w-12 flex items-center justify-center border border-zinc-600/30 active:scale-95 transition-[var(--glass-filter-transition,backdrop-filter),background-color,border-color,scale,transform] ease-[ease] duration-300 rounded-full',
            activeFilters > 0
              ? '[--glass-tint:var(--color-purple-600)] [--glass-alpha:0.4] border-purple-500/60 hover:[--glass-tint:var(--color-purple-500)] hover:[--glass-alpha:0.6]'
              : '[--glass-alpha:0.2] hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1]',
          )}
        >
          <Icon name="IC-filter" className="inline w-7 h-7 fill-white" />
          {activeFilters > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-purple-500 px-1 text-[11px] font-semibold leading-none text-white shadow">{activeFilters}</span>
          ) : null}
        </button>
      }
    />
  );
});

function ListSkeleton() {
  return (
    <div className="w-full flex flex-col">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-3 p-3">
          <div className="w-16 h-16 rounded-full shrink-0 bg-zinc-800 animate-pulse"></div>
          <div className="flex-grow flex flex-col justify-center gap-3">
            <div className="h-4 w-32 bg-zinc-800 rounded-full animate-pulse"></div>
          </div>
          <div className="flex gap-1.5 shrink-0">
            <div className="w-10 h-10 rounded-full bg-zinc-800 animate-pulse"></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyBlock({ description, title }: { description?: string; title?: string }) {
  return (
    <ZippyEmptyState
      image="/img/zippy/zippy-nofriends.webp"
      title={title}
      description={description}
    />
  );
}

// Отдельный компонент для контента, чтобы использовать useSearchParams безопасно
function FriendsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const { showNote } = useNotification();
  const tabsRef = useDragScroll({ speed: 2 });

  const rawTab = searchParams.get('tab');
  const tab: FriendsTab = rawTab === 'requests' || rawTab === 'suggestions' ? rawTab : 'all';

  const [friends, setFriends] = useState<Friend[]>([]);
  const [suggestions, setSuggestions] = useState<Friend[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  // Фильтр «люди с интересом» (из URL: /friends?interest=music) — работает и вместе с поиском по имени.
  const filtersKey = FILTER_KEYS.map((key) => searchParams.get(key) || '').join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const filters = useMemo(() => readFilters(new URLSearchParams(searchParams.toString())), [filtersKey]);
  const activeFilters = FILTER_KEYS.filter((key) => filters[key]).length;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isSearch = Boolean(searchQuery || activeFilters > 0);

  const accepted = useMemo(() => friends.filter((friend) => !(friend.status === 0 || friend.isPending || friend.is_request)), [friends]);
  const incoming = useMemo(() => friends.filter((friend) => (friend.status === 0 || friend.isPending || friend.is_request) && (friend.is_incoming || friend.isIncoming)), [friends]);
  const outgoing = useMemo(() => friends.filter((friend) => (friend.status === 0 || friend.isPending || friend.is_request) && !(friend.is_incoming || friend.isIncoming)), [friends]);

  // Статусы с учётом приватности каждого человека; онлайн-друзья поднимаются выше (в поиске порядок не трогаем).
  const presences = usePresences([...friends, ...(suggestions ?? [])].map((friend) => friend.id));
  const sortedAccepted = useMemo(() => {
    if (isSearch) return accepted;
    return [...accepted].sort((a, b) =>
      Number(isPresenceOnline(presences[Number(b.id)])) - Number(isPresenceOnline(presences[Number(a.id)])),
    );
  }, [accepted, presences, isSearch]);
  const onlineFriends = useMemo(
    () => accepted.filter((friend) => isPresenceOnline(presences[Number(friend.id)]) || friend.online || friend.isOnline),
    [accepted, presences],
  );

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?backurl=/friends');
    }
  }, [isAuthenticated, authLoading, router]);

  const goTab = (next: FriendsTab) => router.replace(next === 'all' ? '/friends' : `/friends?tab=${next}`);

  // Обновляем query в роутере при сабмите
  const handleSearch = useCallback((nextQuery: string) => {
    router.push(friendsUrl(nextQuery, filters));
    setSearchQuery(nextQuery);
  }, [router, filters]);

  const handleResetSearch = useCallback(() => {
    router.push('/friends');
  }, [router]);

  const handleOpenFilters = useCallback(() => {
    setFiltersOpen(true);
  }, []);

  // Синхронизируем стейт если сменился URL
  useEffect(() => {
    const q = searchParams.get('q') || '';
    // URL → стейт: источник правды здесь, синхронного сеттлера без каскада нет.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchQuery(q);
  }, [searchParams]);

  const fetchFriends = useCallback(async () => {
    try {
      if (!isSearch) {
        const parsed = cache.get<Friend[]>('friends_cache', { category: 'friends', subcategory: 'list' });
        if (parsed) {
          setFriends(parsed);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }
      } else {
        setIsLoading(true);
      }

      const response = await AncialAPI.socialAction<Friend[] | { friends?: Friend[]; data?: Friend[] }>('friends', searchQuery, filters);
      const fetchedFriends = Array.isArray(response) ? response : (response?.friends || response?.data || []);

      setFriends(fetchedFriends);

      if (!isSearch && fetchedFriends.length > 0) {
        cache.set('friends_cache', fetchedFriends, { category: 'friends', subcategory: 'list' });
      }

    } catch (error) {
      console.error('Error fetching friends:', error);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, filters, isSearch]);

  useEffect(() => {
    if (isAuthenticated) {
      // Легаси mount-загрузка друзей: сеттлеры внутри после await.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchFriends();
    }
  }, [isAuthenticated, fetchFriends]);

  // «Возможно, знакомы» грузим при первом открытии вкладки.
  useEffect(() => {
    if (!isAuthenticated || tab !== 'suggestions' || suggestions !== null) return;
    let cancelled = false;
    AncialAPI.socialAction<{ suggestions?: Friend[] }>('suggestions')
      .then((response) => {
        if (!cancelled) setSuggestions(Array.isArray(response?.suggestions) ? response.suggestions : []);
      })
      .catch((error: unknown) => {
        console.error('Error fetching suggestions:', error);
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, suggestions, tab]);

  const handleCreateDialog = async (userId: string) => {
    try {
      const response = await AncialAPI.createDialog<{ hash?: string, message?: string }>(userId);

      if (response.hash) {
        router.push(`/messages/${response.hash}`);
      } else if (response.message) {
        showNote({ content: getApiMessage(response.message, lang), type: 'info', time: 5 });
      }
    } catch (e) {
      console.error(e);
      showNote({ content: getApiMessage(e instanceof Error ? e.message : null, lang, lang?.errorhappend || 'Произошла ошибка'), type: 'error', time: 5 });
    }
  };

  const handleAction = async (action: 'add' | 'delete', id: string) => {
    try {
      await AncialAPI.friendAction<{ message?: string }>(action, id);
      void fetchFriends();
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddSuggestion = async (friend: Friend) => {
    try {
      const response = await AncialAPI.friendAction<{ message?: string }>('add', String(friend.id));
      setSuggestions((current) => (current ?? []).filter((item) => item.id !== friend.id));
      showNote({ content: getApiMessage(response?.message, lang, lang?.friends_request_sent || 'Заявка отправлена'), type: 'success', time: 3 });
      void fetchFriends();
    } catch (e) {
      console.error(e);
      showNote({ content: getApiMessage(e instanceof Error ? e.message : null, lang, lang?.errorhappend || 'Произошла ошибка'), type: 'error', time: 5 });
    }
  };

  if (authLoading || (!isAuthenticated && !authLoading)) {
    // Загрузка авторизации: индикатор по центру страницы.
    return <SkeletonPage narrow><SkeletonRows rows={8} mediaClassName="h-14 w-14" /></SkeletonPage>;
  }

  const fallbackName = lang?.anonymous || 'Аноним';
  const selfLabel = lang?.friends_your_account || 'А это ты';
  const subtitleOf = (friend: Friend) => {
    const presence = presences[Number(friend.id)];
    // Только реальная активность: «не в сети»/«в сети» и так видно по рамке аватарки.
    return isPresenceOnline(presence) && presence?.activity_type !== 'none'
      ? <span className="truncate text-sm text-zinc-400">{getPresenceText(presence, lang)}</span>
      : null;
  };
  const dialogButton = (friend: Friend) => (
    <div onClick={() => handleCreateDialog(String(friend.id))} className={ICON_BTN}>
      <Icon name="IC-chats" className="inline w-6 h-6 fill-white" />
    </div>
  );

  const renderPeople = (people: Friend[], render: (friend: Friend) => React.ReactNode) =>
    people.map((friend, i) => (
      <React.Fragment key={friend.id || i}>
        {(i + 1) % 6 === 0 && <YandexRtb className="" />}
        {render(friend)}
      </React.Fragment>
    ));

  const requestsCount = incoming.length;

  return (
    <div className="flex flex-col justify-center items-center py-3 w-full">
      <FiltersModal
        initial={filters}
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFiltersOpen(false);
          router.push(friendsUrl(searchQuery, next));
        }}
      />

      <FriendsSearchHeader
        title={lang?.friends || 'Друзья'}
        isSearch={isSearch}
        initialQuery={searchQuery}
        onResetSearch={handleResetSearch}
        onSubmitSearch={handleSearch}
        placeholder={lang?.friends_search || 'Поиск друзей...'}
        activeFilters={activeFilters}
        filtersLabel={lang?.filters || 'Фильтры'}
        onOpenFilters={handleOpenFilters}
      />


      {/* Друзья в сети — над вкладками и на любой вкладке (в поиске не нужны) */}
      {!isSearch && !isLoading && onlineFriends.length > 0 ? (
        <div className="w-full max-w-3xl pb-3">
          <OnlineNow friends={onlineFriends} presences={presences} />
        </div>
      ) : null}

      {!isSearch ? (
        <div ref={tabsRef} role="tablist" aria-label={lang?.friends} className="drag-scroll viewport flex w-full max-w-3xl flex-nowrap overflow-x-auto px-3 pb-0 md:pb-3 lg:px-0">
          <div className="flex flex-shrink-0 flex-row flex-nowrap gap-3">
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goTab(item.id)}
                  className={cn(
                    listFilterTabClass(active),
                    'relative overflow-hidden',
                    active && '!bg-transparent',
                  )}
                >
                  {active ? (
                    <m.span
                      layoutId="friends-active-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-white"
                    />
                  ) : null}
                  <span className="relative z-10 inline-flex items-center gap-2">
                    {lang?.[item.key] || item.fallback}
                    {item.id === 'requests' && requestsCount > 0 ? (
                      <span key={`req-${requestsCount}`} className="rounded-full bg-purple-500 px-1.5 text-sm font-semibold leading-5 text-white animate-badge-pop">{requestsCount}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex w-full max-w-3xl flex-col gap-3">
        <div className="flex flex-col overflow-hidden border border-transparent md:border-zinc-600/30 md:bg-zinc-900 md:rounded-3xl md:shadow w-full transition-[background-color,border-color,border-radius,box-shadow] ease-[ease] duration-300">
          {isSearch ? (
            isLoading ? <ListSkeleton /> : friends.length === 0 ? (
              <EmptyBlock title={lang?.nofriends} description={lang?.nosfriendsdesc} />
            ) : renderPeople(friends, (friend) => (
              <FriendRow
                friend={friend}
                presence={presences[Number(friend.id)]}
                isSelf={friend.id === user?.id}
                fallbackName={fallbackName}
                selfLabel={selfLabel}
                subtitle={subtitleOf(friend)}
              />
            ))
          ) : tab === 'all' ? (
            isLoading ? <ListSkeleton /> : sortedAccepted.length === 0 ? (
              <EmptyBlock title={lang?.nofriends} description={lang?.nosfriendsdesc} />
            ) : renderPeople(sortedAccepted, (friend) => (
              <FriendRow
                friend={friend}
                presence={presences[Number(friend.id)]}
                isSelf={friend.id === user?.id}
                fallbackName={fallbackName}
                selfLabel={selfLabel}
                subtitle={subtitleOf(friend)}
                actions={dialogButton(friend)}
              />
            ))
          ) : tab === 'requests' ? (
            isLoading ? <ListSkeleton /> : incoming.length + outgoing.length === 0 ? (
              <EmptyBlock title={lang?.friends_no_requests || 'Заявок нет'} description={lang?.friends_no_requests_desc || 'Входящие и исходящие заявки в друзья появятся здесь'} />
            ) : (
              <>
                {incoming.length > 0 ? (
                  <>
                    <span className="px-3 pt-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">{lang?.friends_requests_incoming || 'Входящие'}</span>
                    {renderPeople(incoming, (friend) => (
                      <FriendRow
                        friend={friend}
                        presence={presences[Number(friend.id)]}
                        isSelf={false}
                        fallbackName={fallbackName}
                        selfLabel={selfLabel}
                        actions={(
                          <>
                            <div onClick={() => handleAction('add', String(friend.id))} className={ICON_BTN}><Icon name="IC-plus" className="inline w-6 h-6 fill-white" /></div>
                            <div onClick={() => handleAction('delete', String(friend.id))} className={ICON_BTN}><Icon name="IC-times" className="inline w-6 h-6 fill-white" /></div>
                          </>
                        )}
                      />
                    ))}
                  </>
                ) : null}
                {outgoing.length > 0 ? (
                  <>
                    <span className="px-3 pt-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">{lang?.friends_requests_outgoing || 'Исходящие'}</span>
                    {renderPeople(outgoing, (friend) => (
                      <FriendRow
                        friend={friend}
                        presence={presences[Number(friend.id)]}
                        isSelf={false}
                        fallbackName={fallbackName}
                        selfLabel={selfLabel}
                        actions={<div onClick={() => handleAction('delete', String(friend.id))} className={ICON_BTN}><Icon name="IC-times" className="inline w-6 h-6 fill-white" /></div>}
                      />
                    ))}
                  </>
                ) : null}
              </>
            )
          ) : suggestions === null ? (
            <ListSkeleton />
          ) : suggestions.length === 0 ? (
            <EmptyBlock title={lang?.friends_no_suggestions || 'Пока некого предложить'} description={lang?.friends_no_suggestions_desc || 'Добавьте друзей — здесь появятся их знакомые'} />
          ) : renderPeople(suggestions, (friend) => (
            <FriendRow
              friend={friend}
              presence={presences[Number(friend.id)]}
              isSelf={false}
              fallbackName={fallbackName}
              selfLabel={selfLabel}
              subtitle={friend.mutual ? <span className="truncate text-sm text-zinc-400">{`${lang?.friends_mutual || 'Общих друзей'}: ${friend.mutual}`}</span> : null}
              actions={<div onClick={() => void handleAddSuggestion(friend)} className={ICON_BTN}><Icon name="IC-plus" className="inline w-6 h-6 fill-white" /></div>}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function FriendsPage() {
  return (
    <Suspense fallback={
      <div className="w-full max-w-3xl mx-auto flex flex-col md:mt-3 border border-transparent md:border-zinc-600/30 md:bg-zinc-900 md:rounded-3xl">
        <ListSkeleton />
      </div>
    }>
      <FriendsContent />
    </Suspense>
  );
}
