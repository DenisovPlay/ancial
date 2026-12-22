"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { cache, PERSISTENT_KEYS, resolveKeyInfo, DEFAULT_CACHE_TTL, SETTING_KEY_CACHE_TTL, type AudioAutoSaveMode } from '../../lib/cache';
import { clearAllDrafts } from '../../lib/drafts';
import { m, AnimatePresence, animate } from 'framer-motion';
import { cn } from '../../lib/cn';
import { useAppearanceMotion } from '../../lib/use-appearance';
import Modal from '../../components/modal';
import ConfirmDeleteModal from '../../components/confirm-delete-modal';
import Icon from '../../components/svg-icon';
import SettingSelect from '../../components/setting-select';

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

// Helper for formatting sizes
const formatSize = (bytes: number) => {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const i = Math.min(SIZE_UNITS.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + SIZE_UNITS[i];
};

function formatTweenSize(bytes: number, unitIndex: number, decimals: number): string {
  const scaled = Math.max(0, bytes) / Math.pow(1024, unitIndex);
  const text = decimals === 0 ? String(Math.round(scaled)) : scaled.toFixed(decimals);
  return `${text} ${SIZE_UNITS[unitIndex]}`;
}

function AnimatedSize({
  bytes,
  smooth,
  ignoreZero = false,
}: {
  bytes: number;
  smooth: boolean;
  ignoreZero?: boolean;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef(bytes);
  const [initialText] = useState(() => formatSize(bytes));

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (ignoreZero && bytes <= 0) return;

    if (!smooth || bytes === currentRef.current) {
      currentRef.current = bytes;
      el.textContent = formatSize(bytes);
      return;
    }

    // Фиксируем единицу измерения и число знаков после запятой по большему из двух значений
    // (при очистке 50 МБ → 0 Б не показываем «50000000 Б», а плавно идём 50.0 МБ → 0.0 МБ → 0 Б).
    const unitSource = bytes > 0 ? bytes : currentRef.current;
    const unitIndex = unitSource <= 0 ? 0 : Math.min(SIZE_UNITS.length - 1, Math.floor(Math.log(unitSource) / Math.log(1024)));
    const targetScaled = unitSource / Math.pow(1024, unitIndex);
    const targetRounded = parseFloat(targetScaled.toFixed(2));
    const targetDecimals = (String(targetRounded).split('.')[1] || '').length;
    const tweenDecimals = unitIndex > 0 && targetScaled < 10 && targetDecimals === 0 ? 1 : targetDecimals;

    const controls = animate(currentRef.current, bytes, {
      duration: 0.35,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        const clamped = Math.max(0, latest);
        currentRef.current = clamped;
        el.textContent = formatTweenSize(clamped, unitIndex, tweenDecimals);
      },
      onComplete: () => {
        currentRef.current = bytes;
        el.textContent = formatSize(bytes);
      },
    });

    return () => controls.stop();
  }, [bytes, smooth, ignoreZero]);

  return <span ref={spanRef}>{initialText}</span>;
}

// Donut Chart Component
const DonutChart = ({ segments }: { segments: { color: string; value: number }[] }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = 40;
  const c = 2 * Math.PI * r; // ~251.327

  if (total === 0) {
    return (
      <svg className="w-56 h-56 transform -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={r}
          stroke="#27272a" // zinc-800
          strokeWidth="6"
          fill="transparent"
        />
      </svg>
    );
  }

  const visible = segments.filter((segment) => segment.value !== 0);
  const lengths = visible.map((segment) => (segment.value / total) * c);
  const arcs = visible.map((segment, index) => {
    const strokeLength = lengths[index];
    const strokeOffset = -lengths.slice(0, index).reduce((sum, len) => sum + len, 0);
    return (
      <circle
        key={index}
        cx="50"
        cy="50"
        r={r}
        stroke={segment.color}
        strokeWidth="6"
        fill="transparent"
        strokeDasharray={`${strokeLength} ${c}`}
        strokeDashoffset={strokeOffset}
        className="transition-colors duration-500 ease-out"
      />
    );
  });
  return (
    <svg className="w-56 h-56 transform -rotate-90" viewBox="0 0 100 100">
      <circle
        cx="50"
        cy="50"
        r={r}
        stroke="#18181b" // zinc-900
        strokeWidth="6"
        fill="transparent"
      />
      {arcs}
    </svg>
  );
};

// Cache Loading Skeleton Component
const CacheSkeleton = () => (
  <div className="flex flex-col justify-center items-center gap-6 w-full max-w-3xl animate-pulse px-3 lg:px-0">
    {/* Donut Chart Skeleton */}
    <div className="relative w-56 h-56 flex items-center justify-center">
      <div className="w-56 h-56 rounded-full border-[6px] border-zinc-800/80 flex items-center justify-center">
        <div className="w-36 h-36 rounded-full bg-zinc-900/80 flex flex-col items-center justify-center gap-3 border border-zinc-800/50">
          <div className="h-6 w-24 bg-zinc-800/90 rounded-full"></div>
          <div className="h-3 w-28 bg-zinc-800/60 rounded-full"></div>
        </div>
      </div>
    </div>

    {/* Controls Skeleton */}
    <div className="w-full max-w-sm px-3 flex flex-row items-center gap-3">
      <div className="h-12 grow rounded-full bg-zinc-900/80 border border-zinc-800/80"></div>
      <div className="h-12 w-24 rounded-full bg-zinc-900/60 border border-zinc-800/80"></div>
    </div>

    {/* Categories Skeleton List */}
    <div className="flex flex-col gap-3 w-full">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center justify-between p-3 bg-zinc-900/60 rounded-3xl border border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full bg-zinc-800/90"></div>
            <div className="h-5 w-28 sm:w-36 bg-zinc-800/90 rounded-full"></div>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-4 w-16 bg-zinc-800/70 rounded-full"></div>
            <div className="w-5 h-5 rounded-full bg-zinc-800/50"></div>
          </div>
        </div>
      ))}
    </div>
  </div>
);


export default function CacheSettingsPage() {
  const router = useRouter();
  const { lang, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showNote } = useNotification();

  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [selectedCats, setSelectedCats] = useState<Set<string>>(new Set());
  const [selectedSubs, setSelectedSubs] = useState<Set<string>>(new Set()); // "category:subcategory"
  const [pendingDraftClear, setPendingDraftClear] = useState<ReadonlySet<string> | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const clearingRef = useRef(false);

  const [isTtlModalOpen, setIsTtlModalOpen] = useState(false);
  const [currentTtl, setCurrentTtl] = useState<number>(DEFAULT_CACHE_TTL);
  const [autoSaveMode, setAutoSaveModeState] = useState<AudioAutoSaveMode>(() => cache.audio.getAutoSaveMode());
  const [maxAudioCacheSizeMB, setMaxAudioCacheSizeMB] = useState<number>(() => cache.audio.getMaxCacheSizeMB());
  const [isLoadingCacheData, setIsLoadingCacheData] = useState<boolean>(true);
  const expandMotion = useAppearanceMotion().expand;

  const [cacheData, setCacheData] = useState<{
    totalSize: number;
    categories: Record<
      string,
      {
        size: number;
        keys: string[];
        subcategories: Record<string, { size: number; keys: string[] }>;
      }
    >;
  }>({ totalSize: 0, categories: {} });

  const [downloadedTracks, setDownloadedTracks] = useState<Array<{ id: string; title?: string; artist?: string; size: number; savedAt: number }>>([]);

  // Map category ID to its visual properties & translations
  const categoryMeta = useMemo(() => {
    return {
      feed: { label: lang?.category_feed || 'Лента', color: '#3b82f6' }, // blue
      chats: { label: lang?.category_chats || 'Чаты', color: '#10b981' }, // emerald
      wallet: { label: lang?.category_wallet || 'Кошелёк', color: '#f59e0b' }, // amber
      friends: { label: lang?.category_friends || 'Друзья', color: '#ec4899' }, // pink
      groups: { label: lang?.category_groups || 'Сообщества', color: '#8b5cf6' }, // purple
      profile: { label: lang?.category_profile || 'Профиль', color: '#06b6d4' }, // cyan
      pulse: { label: lang?.category_pulse || 'Pulse', color: '#ef4444' }, // red
      notifications: { label: lang?.category_notifications || 'Уведомления', color: '#eab308' }, // yellow
      drafts: { label: lang?.category_drafts || 'Черновики', color: '#a855f7' }, // violet
      home: { label: lang?.category_home || 'Главная', color: '#71717a' }, // zinc
      apps: { label: lang?.category_apps || 'Игры (Zynt)', color: '#22c55e' }, // green
      cinema: { label: lang?.category_cinema || 'Кино (Frame)', color: '#f43f5e' }, // rose
      users: { label: lang?.category_users || 'Пользователи', color: '#14b8a6' }, // teal
      other: { label: lang?.category_other || 'Другое', color: '#71717a' }, // zinc/grey
    };
  }, [lang]);

  // Subcategory labels (supports both "category:subcategory" scoped keys and plain subcategory keys)
  const subcategoryMeta = useMemo<Record<string, string>>(() => {
    return {
      posts: lang?.subcategory_posts || 'Публикации',
      dialogs: lang?.subcategory_dialogs || 'Диалоги',
      messages: lang?.subcategory_messages || 'История сообщений',
      messages_hash: lang?.subcategory_messages_hash || 'Сообщения (хэш)',
      previews: lang?.subcategory_previews || 'Превью медиа',
      members: lang?.subcategory_chat_members || 'Участники чатов',
      overview: lang?.subcategory_overview || 'Обзор',
      merchants: lang?.subcategory_merchants || 'Панель мерчанта',
      merchant_details: lang?.subcategory_merchant_details || 'Настройки мерчантов',
      accounts: lang?.subcategory_accounts || 'Счета',
      transactions: lang?.subcategory_transactions || 'Транзакции',
      history: lang?.subcategory_history || 'История',
      list: lang?.subcategory_friends_list || 'Список друзей',
      groups_list: lang?.subcategory_groups_list || 'Мои сообщества',
      'groups:profile': lang?.subcategory_group_profiles || 'Профили сообществ',
      profile: lang?.subcategory_group_profiles || 'Профили сообществ',
      profile_data: lang?.subcategory_profile_data || 'Данные профилей',
      profile_info: lang?.subcategory_profile_info || 'Данные аккаунта',
      presence_privacy: lang?.subcategory_presence_privacy || 'Приватность статуса',
      blocks: lang?.subcategory_blocks || 'Чёрный список',
      services: lang?.subcategory_services || 'Подключённые сервисы',
      general: lang?.subcategory_general || 'Общие данные',
      locales: lang?.subcategory_locales || 'Словари перевода',
      weather: lang?.subcategory_weather || 'Погода',
      currency: lang?.subcategory_currency || 'Курсы валют',
      artists: lang?.subcategory_artists || 'Артисты',
      from_pulse: lang?.subcategory_from_pulse || 'Из Pulse',
      listened: lang?.subcategory_listened || 'Прослушано',
      now_listen: lang?.subcategory_now_listen || 'Сейчас слушают',
      we_like: lang?.subcategory_we_like || 'Нам нравится',
      tracks: lang?.subcategory_tracks || 'Треки',
      favorites: lang?.subcategory_favorites || 'Избранное',
      dislikes: lang?.subcategory_dislikes || 'Не интересно',
      wave: lang?.pulse_wave || 'Вейв',
      daily: lang?.pulse_daily_title || 'Для тебя сегодня',
      'pulse:search': lang?.subcategory_pulse_search || 'Поиск в Pulse',
      shelves: lang?.subcategory_pulse_shelves || 'Подборки',
      playlists: lang?.subcategory_playlists || 'Плейлисты',
      artist_playlists: lang?.subcategory_artist_playlists || 'Плейлисты артистов',
      offline_audio: lang?.subcategory_offline_audio || 'Скачанные треки (офлайн)',
      lyrics: lang?.subcategory_lyrics || 'Тексты песен (лирика)',
      pwa_cache: lang?.subcategory_pwa_cache || 'Файлы сайта (офлайн-доступ)',
      images_cache: lang?.subcategory_images_cache || 'Изображения и обложки',
      notifications_list: lang?.subcategory_notifications_list || 'Список уведомлений',
      'notifications:list': lang?.subcategory_notifications_list || 'Список уведомлений',
      twofa: lang?.subcategory_twofa || 'Двухфакторная аутентификация',
      sessions: lang?.subcategory_sessions || 'Активные сессии',
      passkeys: lang?.subcategory_passkeys || 'Passkeys',
      info: lang?.subcategory_user_info || 'Карточки пользователей',
      geo: lang?.subcategory_geo || 'Местоположение',
      dialog: lang?.subcategory_draft_dialog || 'Черновики сообщений',
      post: lang?.subcategory_draft_post || 'Черновики постов',
      // Apps (Zynt)
      home: lang?.subcategory_apps_home || 'Главная страница',
      category: lang?.subcategory_apps_category || 'Игры по категориям',
      search: lang?.subcategory_apps_search || 'Результаты поиска',
      'apps:info': lang?.subcategory_apps_info || 'Карточки игр',
      reviews: lang?.subcategory_apps_reviews || 'Отзывы об игре',
      achievements: lang?.apps_achievements || 'Достижения',
      // Cinema (Frame)
      home_bundle: lang?.subcategory_cinema_home || 'Главная страница',
      updates: lang?.subcategory_cinema_updates || 'Обновления',
      'cinema:search': lang?.subcategory_cinema_search || 'Поиск кино',
      video: lang?.subcategory_cinema_video || 'Фильмы и сериалы',
      'cinema:info': lang?.subcategory_cinema_info || 'Описания и детали',
      similar: lang?.subcategory_cinema_similar || 'Похожие',
      person: lang?.subcategory_cinema_person || 'Актёры и режиссёры',
      translations: lang?.subcategory_cinema_translations || 'Озвучки',
      genres: lang?.subcategory_cinema_genres || 'Жанры',
      'cinema:history': lang?.subcategory_cinema_history || 'История просмотров',
      progress: lang?.subcategory_cinema_progress || 'Прогресс просмотра',
      catalog_movies: lang?.subcategory_cinema_catalog_movies || 'Каталог фильмов',
      catalog_series: lang?.subcategory_cinema_catalog_series || 'Каталог сериалов',
      catalog_cartoons: lang?.subcategory_cinema_catalog_cartoons || 'Каталог мультфильмов',
      catalog_anime: lang?.subcategory_cinema_catalog_anime || 'Каталог аниме',
    };
  }, [lang]);

  const ttlOptions = useMemo(() => [
    { value: 1 * 24 * 60 * 60 * 1000, label: lang?.cache_ttl_1d || '1 день', shortLabel: '1 д.' },
    { value: 3 * 24 * 60 * 60 * 1000, label: lang?.cache_ttl_3d || '3 дня', shortLabel: '3 д.' },
    { value: 7 * 24 * 60 * 60 * 1000, label: lang?.cache_ttl_7d || '7 дней', shortLabel: '7 д.' },
    { value: 14 * 24 * 60 * 60 * 1000, label: lang?.cache_ttl_14d || '14 дней', shortLabel: '14 д.' },
    { value: 30 * 24 * 60 * 60 * 1000, label: lang?.cache_ttl_30d || '30 дней', shortLabel: '30 д.' },
    { value: 0, label: lang?.cache_ttl_inf || 'Бессрочно', shortLabel: '∞' },
  ], [lang]);

  const maxAudioSizeOptions = useMemo(() => [
    { value: 0, label: lang?.cache_size_disabled || 'Выключено', shortLabel: '0 MB' },
    { value: 500, label: '500 MB', shortLabel: '500 MB' },
    { value: 1000, label: '1 GB', shortLabel: '1 GB' },
    { value: 2000, label: '2 GB', shortLabel: '2 GB' },
    { value: 5000, label: '5 GB', shortLabel: '5 GB' },
    { value: -1, label: lang?.cache_size_unlimited || 'Без лимита', shortLabel: '∞' },
  ], [lang]);

  const autoSaveOptions = useMemo<{ value: AudioAutoSaveMode; label: string }[]>(() => [
    { value: 'listened', label: lang?.cache_autosave_listened || 'Прослушиваемые' },
    { value: 'liked', label: lang?.cache_autosave_liked || 'Лайкнутые' },
    { value: 'none', label: lang?.cache_autosave_none || 'Никакие' },
  ], [lang]);

  const autoSaveDescriptions: Record<AudioAutoSaveMode, string> = {
    listened: lang?.cache_autosave_listened_desc || 'Сохранять при запуске',
    liked: lang?.cache_autosave_liked_desc || 'Только лайкнутые треки',
    none: lang?.cache_autosave_none_desc || 'Только вручную',
  };

  const ttlIdx = useMemo(() => {
    const idx = ttlOptions.findIndex((o) => o.value === currentTtl);
    return idx >= 0 ? idx : 2;
  }, [currentTtl, ttlOptions]);

  const maxAudioIdx = useMemo(() => {
    const idx = maxAudioSizeOptions.findIndex((o) => o.value === maxAudioCacheSizeMB);
    return idx >= 0 ? idx : 5;
  }, [maxAudioCacheSizeMB, maxAudioSizeOptions]);

  const loadCacheData = async () => {
    if (typeof window === 'undefined') return;

    // Первый await до любого setState: функция становится асинхронной,
    // сеттлеры ниже выполняются уже вне синхронной фазы эффекта.
    await Promise.resolve();

    let total = 0;
    const cats: typeof cacheData.categories = {};

    // Initialize default categories
    const defaultCategories: string[] = ['feed', 'chats', 'wallet', 'friends', 'groups', 'profile', 'pulse', 'notifications', 'apps', 'cinema', 'drafts', 'other'];
    defaultCategories.forEach((c) => {
      cats[c] = { size: 0, keys: [], subcategories: {} };
    });

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;

      // Skip persistent keys that we don't want to clear
      if (PERSISTENT_KEYS.has(k)) continue;

      const raw = window.localStorage.getItem(k) || '';
      const size = k.length + raw.length;

      const info = resolveKeyInfo(k);
      const categoryId = info.category || 'other';

      // Map dynamic subcategories correctly
      let subcategoryId = info.subcategory || 'general';
      if (categoryId === 'friends' && subcategoryId === 'general') subcategoryId = 'list';
      if (categoryId === 'groups' && subcategoryId === 'list') subcategoryId = 'groups_list';
      if (categoryId === 'notifications' && (subcategoryId === 'general' || subcategoryId === 'list')) subcategoryId = 'notifications_list';

      if (!cats[categoryId]) {
        cats[categoryId] = { size: 0, keys: [], subcategories: {} };
      }

      cats[categoryId].size += size;
      cats[categoryId].keys.push(k);

      if (!cats[categoryId].subcategories[subcategoryId]) {
        cats[categoryId].subcategories[subcategoryId] = { size: 0, keys: [] };
      }
      cats[categoryId].subcategories[subcategoryId].size += size;
      cats[categoryId].subcategories[subcategoryId].keys.push(k);

      total += size;
    }

    // Запускаем подсчёт IndexedDB и Cache Storage параллельно (без лишних последовательных ожиданий).
    const readAudioStats = async () => {
      try {
        return await cache.audio.getDownloadedList();
      } catch (err) {
        console.error('Failed to load audio cache size', err);
        return null;
      }
    };

    const readSwCacheStats = async () => {
      let pwaSize = 0;
      let imagesSize = 0;
      try {
        // В приложении SW кэширует только картинки — пункт PWA там пустой и не показывается.
        if (typeof window !== 'undefined' && 'caches' in window) {
          const cacheKeys = (await window.caches.keys()).filter((key) => key.startsWith('ancial-'));
          await Promise.all(
            cacheKeys.map(async (cacheKey) => {
              try {
                const swCache = await window.caches.open(cacheKey);
                const responses = typeof swCache.matchAll === 'function'
                  ? await swCache.matchAll()
                  : await Promise.all((await swCache.keys()).map((req) => swCache.match(req).catch(() => null)));

                let currentSize = 0;
                for (const res of responses) {
                  if (!res) continue;
                  const len = res.headers.get('content-length');
                  const parsed = len ? parseInt(len, 10) : NaN;
                  currentSize += Number.isFinite(parsed) && parsed > 0 ? parsed : 5120;
                }

                // Имена по префиксу, чтобы не разъезжаться с версиями кэшей в firebase-messaging-sw.js
                if (cacheKey.startsWith('ancial-images-')) {
                  imagesSize += currentSize;
                } else {
                  pwaSize += currentSize;
                }
              } catch (err) {
                console.error('Failed to calculate size for cacheKey', cacheKey, err);
              }
            })
          );
        }
      } catch (err) {
        console.error('Failed to load Service Worker cache size', err);
      }
      return { pwaSize, imagesSize };
    };

    const [audioTracks, { pwaSize, imagesSize }] = await Promise.all([
      readAudioStats(),
      readSwCacheStats(),
    ]);

    if (audioTracks !== null) {
      setDownloadedTracks(audioTracks);
      const audioSize = audioTracks.reduce((acc, t) => acc + t.size, 0);
      if (audioSize > 0) {
        if (!cats['pulse']) {
          cats['pulse'] = { size: 0, keys: [], subcategories: {} };
        }
        cats['pulse'].size += audioSize;
        cats['pulse'].subcategories['offline_audio'] = {
          size: audioSize,
          keys: ['__indexeddb_offline_audio__']
        };
        total += audioSize;
      } else if (cats['pulse'] && cats['pulse'].subcategories['offline_audio']) {
        delete cats['pulse'].subcategories['offline_audio'];
      }
    }

    if (pwaSize > 0) {
      if (!cats['other']) {
        cats['other'] = { size: 0, keys: [], subcategories: {} };
      }
      cats['other'].size += pwaSize;
      cats['other'].subcategories['pwa_cache'] = {
        size: pwaSize,
        keys: ['__sw_pwa_cache__']
      };
      total += pwaSize;
    } else if (cats['other'] && cats['other'].subcategories['pwa_cache']) {
      delete cats['other'].subcategories['pwa_cache'];
    }

    if (imagesSize > 0) {
      if (!cats['other']) {
        cats['other'] = { size: 0, keys: [], subcategories: {} };
      }
      cats['other'].size += imagesSize;
      cats['other'].subcategories['images_cache'] = {
        size: imagesSize,
        keys: ['__sw_images_cache__']
      };
      total += imagesSize;
    } else if (cats['other'] && cats['other'].subcategories['images_cache']) {
      delete cats['other'].subcategories['images_cache'];
    }

    setCacheData({ totalSize: total, categories: cats });

    try {
      const savedTtl = window.localStorage.getItem(SETTING_KEY_CACHE_TTL);
      if (savedTtl) {
        setCurrentTtl(parseInt(savedTtl, 10));
      }
    } catch { } finally {
      setIsLoadingCacheData(false);
    }
  };

  const handleSaveTtl = (ttl: number) => {
    setCurrentTtl(ttl);
    try {
      window.localStorage.setItem(SETTING_KEY_CACHE_TTL, ttl.toString());
    } catch { }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login?backurl=/settings/cache');
      return;
    }
    // Легаси mount-загрузка данных кэша: все setState внутри после await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCacheData();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-загрузка: повторный запуск при пересоздании loadCacheData недопустим
  }, [authLoading, isAuthenticated]);

  // Toggle category expansion
  const toggleExpand = (catId: string) => {
    const next = new Set(expandedCats);
    if (next.has(catId)) {
      next.delete(catId);
    } else {
      next.add(catId);
    }
    setExpandedCats(next);
  };

  // Toggle category selection
  const toggleSelectCat = (catId: string) => {
    const nextCats = new Set(selectedCats);
    const nextSubs = new Set(selectedSubs);
    const catData = cacheData.categories[catId];

    if (!catData) return;

    if (nextCats.has(catId)) {
      nextCats.delete(catId);
      // Remove all its subcategories
      Object.keys(catData.subcategories).forEach((subId) => {
        nextSubs.delete(`${catId}:${subId}`);
      });
    } else {
      nextCats.add(catId);
      // Add all its subcategories
      Object.keys(catData.subcategories).forEach((subId) => {
        nextSubs.add(`${catId}:${subId}`);
      });
    }

    setSelectedCats(nextCats);
    setSelectedSubs(nextSubs);
  };

  // Toggle subcategory selection
  const toggleSelectSub = (catId: string, subId: string) => {
    const nextCats = new Set(selectedCats);
    const nextSubs = new Set(selectedSubs);
    const key = `${catId}:${subId}`;

    if (nextSubs.has(key)) {
      nextSubs.delete(key);
      nextCats.delete(catId);
    } else {
      nextSubs.add(key);
      // Check if all subcategories of this category are now selected
      const catData = cacheData.categories[catId];
      if (catData) {
        const allSubsSelected = Object.keys(catData.subcategories).every((sId) =>
          nextSubs.has(`${catId}:${sId}`)
        );
        if (allSubsSelected) {
          nextCats.add(catId);
        }
      }
    }

    setSelectedCats(nextCats);
    setSelectedSubs(nextSubs);
  };

  const clearSelectedCache = async (selection: ReadonlySet<string>) => {
    const keysToDelete: string[] = [];
    let shouldClearAudio = false;
    let shouldClearPwa = false;
    let shouldClearImages = false;

    Object.keys(cacheData.categories).forEach((catId) => {
      const catData = cacheData.categories[catId];
      if (!catData) return;

      Object.keys(catData.subcategories).forEach((subId) => {
        if (selection.has(`${catId}:${subId}`)) {
          const keys = catData.subcategories[subId].keys;
          if (keys.includes('__indexeddb_offline_audio__')) {
            shouldClearAudio = true;
          }
          if (keys.includes('__sw_pwa_cache__')) {
            shouldClearPwa = true;
          }
          if (keys.includes('__sw_images_cache__')) {
            shouldClearImages = true;
          }
          keysToDelete.push(...keys.filter(k => k !== '__indexeddb_offline_audio__' && k !== '__sw_pwa_cache__' && k !== '__sw_images_cache__'));
        }
      });
    });

    if (keysToDelete.length === 0 && !shouldClearAudio && !shouldClearPwa && !shouldClearImages) return;

    // Черновики стираем целиком: на устройстве, в записях истории и на сервере, иначе синхронизация вернёт их обратно.
    if ([...selection].some((id) => id.startsWith('drafts:'))) {
      await clearAllDrafts();
    }

    keysToDelete.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch (err) {
        console.error('Failed to clear key', k, err);
      }
    });

    if (shouldClearAudio) {
      try {
        await cache.audio.clear();
      } catch (err) {
        console.error('Failed to clear IndexedDB audio cache', err);
      }
    }

    if (shouldClearPwa) {
      try {
        if (typeof window !== 'undefined' && 'caches' in window) {
          const cacheKeys = await window.caches.keys();
          await Promise.all(cacheKeys.map(key => window.caches.delete(key)));
        }
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((reg) => reg.unregister()));
        }
      } catch (err) {
        console.error('Failed to clear Service Worker cache', err);
      }
    }

    if (shouldClearImages) {
      try {
        if (typeof window !== 'undefined' && 'caches' in window) {
          const cacheKeys = await window.caches.keys();
          await Promise.all(
            cacheKeys
              .filter((key) => key.startsWith('ancial-images-'))
              .map((key) => window.caches.delete(key))
          );
        }
      } catch (err) {
        console.error('Failed to clear Service Worker images cache', err);
      }
    }

    setSelectedCats(new Set());
    setSelectedSubs(new Set());
    void loadCacheData();
  };


  const runCacheClear = async (selection: ReadonlySet<string>) => {
    if (clearingRef.current) return;
    clearingRef.current = true;
    setIsClearing(true);
    try {
      await clearSelectedCache(selection);
    } finally {
      clearingRef.current = false;
      setIsClearing(false);
    }
  };

  const handleClear = () => {
    if (clearingRef.current || !selectedSubs.size || pendingDraftClear) return;
    if ([...selectedSubs].some((id) => id.startsWith('drafts:'))) {
      setPendingDraftClear(new Set(selectedSubs));
      return;
    }
    void runCacheClear(selectedSubs);
  };

  const confirmDraftClear = () => {
    if (!pendingDraftClear) return;
    setPendingDraftClear(null);
    void runCacheClear(pendingDraftClear);
  };

  const handleSelectAutoSaveMode = (mode: AudioAutoSaveMode) => {
    cache.audio.setAutoSaveMode(mode);
    setAutoSaveModeState(mode);
  };

  const handleSelectMaxAudioCacheSize = (sizeMB: number) => {
    cache.audio.setMaxCacheSizeMB(sizeMB);
    setMaxAudioCacheSizeMB(sizeMB);
    void loadCacheData();
  };

  // Compute selected size
  const selectedSize = useMemo(() => {
    let size = 0;
    Object.keys(cacheData.categories).forEach((catId) => {
      const catData = cacheData.categories[catId];
      if (!catData) return;

      Object.keys(catData.subcategories).forEach((subId) => {
        if (selectedSubs.has(`${catId}:${subId}`)) {
          size += catData.subcategories[subId].size;
        }
      });
    });
    return size;
  }, [cacheData, selectedSubs]);

  // Construct chart segments
  const chartSegments = useMemo(() => {
    return Object.keys(cacheData.categories)
      .map((catId) => {
        const meta = (categoryMeta as Record<string, { label?: string; color?: string }>)[catId] || { color: '#71717a' };
        const val = cacheData.categories[catId]?.size || 0;
        return { color: meta.color ?? '#71717a', value: val };
      })
      .filter((s) => s.value > 0);
  }, [cacheData, categoryMeta]);

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-purple-400/25 md:from-transparent via-transparent to-transparent">
      {/* Sticky Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent" style={{ zIndex: 99 }}>
        <div className="w-full max-w-3xl flex items-center justify-between gap-3">
          <Link href="/settings" className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer">
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.cache_settings || 'Память'}
          </Link>
          <button
            onClick={() => setIsTtlModalOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-zinc-800/50 hover:bg-zinc-700/50 transition-[background-color,border-color,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer text-zinc-300 border border-zinc-600/30"
          >
            <Icon name="IC-gear-material" className="w-6 h-6 fill-current" />
          </button>
        </div>
      </div>

      {authLoading || isLoadingCacheData ? (
        <CacheSkeleton />
      ) : (
        <>
          {/* Donut Chart */}
      <div className="flex flex-col items-center justify-center gap-3 w-full max-w-3xl">
        <div className="relative w-56 h-56 flex items-center justify-center">
          <DonutChart segments={chartSegments} />
          <div className="absolute flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold text-white leading-none tabular-nums">
              <AnimatedSize bytes={cacheData.totalSize} smooth={expandMotion} />
            </span>
            <span className="text-[10px] text-zinc-400 font-medium uppercase tracking-wider mt-1">{lang?.cache_usage || 'Использование памяти'}</span>
          </div>
        </div>

        {/* Clear Button - placed under the circle, visible always */}
        {(() => {
          const nonEmptyCats = Object.keys(cacheData.categories).filter((catId) => cacheData.categories[catId].size > 0);
          const areAllSelected = nonEmptyCats.length > 0 && nonEmptyCats.every((catId) => selectedCats.has(catId));

          return (
            <div className="w-full max-w-sm px-3 flex flex-row items-center gap-3">
              <button
                type="button"
                onClick={handleClear}
                disabled={selectedSize === 0 || isClearing}
                className={cn(
                  'h-12 grow border border-zinc-600/30 w-full rounded-full font-semibold shadow-xl flex items-center justify-center overflow-hidden transition-[background-color,color,opacity,transform,box-shadow] duration-300 active:scale-95',
                  selectedSize > 0 && !isClearing
                    ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-900/20 cursor-pointer'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed shadow-none opacity-50',
                )}
              >
                <span>{lang?.clear || 'Очистить'}</span>
                <AnimatePresence initial={false}>
                  {selectedSize > 0 && (
                    <m.span
                      key="selected-size"
                      initial={expandMotion ? { width: 0, opacity: 0, marginLeft: 0 } : false}
                      animate={{ width: 'auto', opacity: 1, marginLeft: 6 }}
                      exit={expandMotion ? { width: 0, opacity: 0, marginLeft: 0 } : undefined}
                      transition={{ duration: 0.22, ease: 'easeInOut' }}
                      className="font-mono tabular-nums text-purple-200 text-sm whitespace-nowrap overflow-hidden"
                    >
                      (<AnimatedSize bytes={selectedSize} smooth={expandMotion} ignoreZero />)
                    </m.span>
                  )}
                </AnimatePresence>
              </button>

              {nonEmptyCats.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCats = new Set<string>();
                    const nextSubs = new Set<string>();

                    if (!areAllSelected) {
                      nonEmptyCats.forEach((catId) => {
                        nextCats.add(catId);
                        Object.keys(cacheData.categories[catId].subcategories).forEach((subId) => {
                          nextSubs.add(`${catId}:${subId}`);
                        });
                      });
                    }

                    setSelectedCats(nextCats);
                    setSelectedSubs(nextSubs);
                  }}
                  className={cn(
                    'h-12 min-w-24 shrink-0 overflow-hidden text-sm font-medium cursor-pointer active:scale-95 transition-[background-color,color,transform] duration-300 px-4 py-2 rounded-full border border-zinc-600/30 flex items-center justify-center',
                    areAllSelected
                      ? 'bg-purple-500/15 text-purple-300 hover:bg-purple-500/25'
                      : 'bg-zinc-800/40 text-purple-400 hover:text-purple-300 hover:bg-zinc-800/70',
                  )}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <m.span
                      key={areAllSelected ? 'deselect' : 'select'}
                      initial={expandMotion ? { opacity: 0, y: 6 } : false}
                      animate={{ opacity: 1, y: 0 }}
                      exit={expandMotion ? { opacity: 0, y: -6 } : undefined}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                    >
                      {areAllSelected
                        ? (lang?.cache_deselect_all || 'Снять')
                        : (lang?.cache_select_all || 'Всё')}
                    </m.span>
                  </AnimatePresence>
                </button>
              )}
            </div>
          );
        })()}
      </div>

      {/* Category List */}
      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        {Object.keys(cacheData.categories).every(catId => cacheData.categories[catId].size === 0) ? (
          <div className="text-zinc-500 text-center py-10">
            {lang?.cache_empty || 'Кэш пуст'}
          </div>
        ) : (
          Object.keys(cacheData.categories)
            .filter((catId) => cacheData.categories[catId].size > 0)
            .map((catId) => {
              const meta = (categoryMeta as Record<string, { label?: string; color?: string }>)[catId] || { label: catId, color: '#71717a' };
              const catData = cacheData.categories[catId];
              const isExpanded = expandedCats.has(catId);
              const isSelected = selectedCats.has(catId);
              const subKeys = Object.keys(catData.subcategories).filter(subId => catData.subcategories[subId].size > 0);

              return (
                <div key={catId} className="flex flex-col bg-zinc-900/60 rounded-3xl border border-zinc-800/80 overflow-hidden transition-colors duration-300">
                  {/* Category Header */}
                  <div className="flex items-center justify-between p-3 gap-3 select-none hover:bg-zinc-800/40 transition-colors ease-[ease] duration-300">
                    <div className="flex items-center gap-3 flex-1">
                      {/* Checkbox merged with colored circle */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectCat(catId);
                        }}
                        className="w-5 h-5 rounded-full border-2 flex items-center justify-center cursor-pointer transition-[background-color,border-color,scale,transform] duration-300 active:scale-95"
                        style={{
                          borderColor: meta.color,
                          backgroundColor: isSelected ? meta.color : 'transparent'
                        }}
                      >
                        {isSelected && (
                          <Icon name="IC-check-material" className="w-3 h-3 fill-black" />
                        )}
                      </div>

                      {/* Expandable trigger (label + space + size + chevron) */}
                      <div
                        onClick={() => toggleExpand(catId)}
                        className="flex-1 flex items-center justify-between cursor-pointer"
                      >
                        <span className="text-white font-medium text-lg">{meta.label}</span>

                        <div className="flex items-center gap-3">
                          <span className="text-zinc-400 font-mono text-sm">{formatSize(catData.size)}</span>
                          {subKeys.length > 0 && (
                            <div className="p-1 hover:bg-zinc-800/50 rounded-full transition-colors ease-[ease] duration-300">
                              <Icon name="IC-chevron-down" className={`w-6 h-6 fill-zinc-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subcategories Accordion Panel */}
                  <AnimatePresence initial={false}>
                    {isExpanded && subKeys.length > 0 && (
                      <m.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: 'easeInOut' }}
                        className="flex flex-col border-t border-zinc-800/60 bg-zinc-950/40 divide-y divide-zinc-900/50 overflow-hidden"
                      >
                        {subKeys.map((subId) => {
                          const subLabel = subcategoryMeta[`${catId}:${subId}`] || subcategoryMeta[subId] || subId;
                          const subData = catData.subcategories[subId];
                          const isSubSelected = selectedSubs.has(`${catId}:${subId}`);
                          const isOfflineAudio = subId === 'offline_audio';

                          return (
                            <div key={subId} className="flex flex-col">
                              <div
                                onClick={() => toggleSelectSub(catId, subId)}
                                className="flex items-center justify-between p-3 pl-9 gap-3 hover:bg-zinc-900/30 transition-colors ease-[ease] duration-300 cursor-pointer select-none"
                              >
                                <div className="flex items-center gap-3">
                                  {/* Subcategory checkbox merged with dot outline */}
                                  <div
                                    className="w-4 h-4 rounded-full border-2 flex items-center justify-center transition-[background-color,border-color,scale,transform] duration-300 active:scale-95"
                                    style={{
                                      borderColor: meta.color,
                                      backgroundColor: isSubSelected ? meta.color : 'transparent'
                                    }}
                                  >
                                    {isSubSelected && (
                                      <Icon name="IC-check-material" className="w-2.5 h-2.5 fill-black" />
                                    )}
                                  </div>
                                  <span className="text-zinc-300 text-sm">{subLabel}</span>
                                </div>
                                <span className="text-zinc-500 font-mono text-xs">{formatSize(subData.size)}</span>
                              </div>

                              {isOfflineAudio && downloadedTracks.length > 0 && (
                                <div className="flex flex-col pl-14 pr-3 pb-3 gap-1.5 bg-zinc-950/20 divide-y divide-zinc-900/30">
                                  {downloadedTracks.map((track) => {
                                    const trackTitle = track.title || `Трек #${track.id}`;
                                    const trackArtist = track.artist || 'Неизвестный исполнитель';
                                    return (
                                      <div key={track.id} className="flex items-center justify-between py-2 gap-3 text-sm">
                                        <div className="flex flex-col min-w-0">
                                          <span className="text-zinc-300 truncate font-medium">{trackTitle}</span>
                                          <span className="text-zinc-500 text-xs truncate">{trackArtist}</span>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                          <span className="text-zinc-400 font-mono text-xs">{formatSize(track.size)}</span>
                                          <button
                                            type="button"
                                            onClick={async (e) => {
                                              e.stopPropagation();
                                              try {
                                                await cache.audio.remove(track.id);
                                                showNote({
                                                  content: (lang?.track_removed_from_cache || 'Трек «{title}» удален из кэша').replace('{title}', trackTitle),
                                                  type: 'success',
                                                  time: 3
                                                });
                                                void loadCacheData();
                                              } catch (err) {
                                                console.error('Failed to delete single track', err);
                                              }
                                            }}
                                            className="p-1.5 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-red-400 transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-90 cursor-pointer"
                                            aria-label={lang?.delete_from_device || 'Удалить из устройства'}
                                            data-tip={lang?.delete_from_device || 'Удалить из устройства'}
                                          >
                                            <Icon name="IC-delete-material" className="w-5 h-5 fill-current" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
        )}
      </div>
        </>
      )}

      <ConfirmDeleteModal
        isOpen={pendingDraftClear !== null}
        onClose={() => setPendingDraftClear(null)}
        onConfirm={confirmDraftClear}
        title={lang?.cache_delete_drafts_title || 'Удалить все черновики?'}
        description={lang?.cache_delete_drafts_warning || 'Все черновики будут удалены из аккаунта на всех устройствах, даже если выбран только один раздел.'}
        confirmLabel={lang?.delete || 'Удалить'}
        cancelLabel={lang?.cancel || 'Отмена'}
      />

      <Modal
        isOpen={isTtlModalOpen}
        onClose={() => setIsTtlModalOpen(false)}
        title={lang?.cache_settings || 'Настройки кэша и памяти'}
      >
        <div className="flex flex-col gap-3">
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.cache_settings_ttl || 'Срок кэша'}
            hint={lang?.cache_ttl_desc || 'Сколько хранить данные'}
            options={ttlOptions}
            value={ttlOptions[ttlIdx]?.value ?? DEFAULT_CACHE_TTL}
            onChange={handleSaveTtl}
          />
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.cache_autosave || 'Автосохранение'}
            hint={autoSaveDescriptions[autoSaveMode]}
            options={autoSaveOptions}
            value={autoSaveMode}
            onChange={handleSelectAutoSaveMode}
          />
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.max_audio_cache_size || 'Лимит аудиокэша'}
            hint={lang?.max_audio_cache_size_desc || 'Старые треки удаляются'}
            options={maxAudioSizeOptions}
            value={maxAudioSizeOptions[maxAudioIdx]?.value ?? -1}
            onChange={handleSelectMaxAudioCacheSize}
          />
        </div>
      </Modal>
    </div>
  );
}
