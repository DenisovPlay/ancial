import { decodeHtmlEntities, normalizeText } from '../../lib/convert';

export function pulsePlaylistHref(id: number | string | null | undefined) {
  return `/pulse/playlist/${encodeURIComponent(normalizeText(String(id ?? '0')) || '0')}`;
}

export type PulsePlaylistMeta = {
  artist?: string | null;
  artists_ids?: string[] | string | null;
  creator?: string | null;
  desk?: string | null;
  genlist?: string | null;
  id?: number | string | null;
  img?: string | null;
  is_liked?: boolean | number | string | null;
  likes?: number | string | null;
  name?: string | null;
  type?: number | string | null;
  /** Видимость своего плейлиста: все / по ссылке / только я. */
  visibility?: 'public' | 'link' | 'private' | null;
  who_liked?: string | null;
};

export type PulsePlaylistTrackMeta = {
  listens?: number | string | null;
};

export type PulseTrackOwnerMeta = {
  uploaded_by?: number | string | null;
};

export type PulseTrackEditMeta = {
  artist?: string | null;
  artwork?: Array<{ src?: string | null }> | null;
  explicit?: boolean | number | string | null;
  lang?: string | null;
  sid?: number | string | null;
  title?: string | null;
  genre?: string | null;
  status?: number | string | null;
};

export type PulseTrackOwnerUserMeta = {
  id?: number | string | null;
};

export type PulseTrackEditInitialState = {
  artist: string;
  explicit: string;
  image: string;
  lang: string;
  name: string;
  trackId: string;
  genre: string;
  status: string;
};

export type PulsePlaylistActionTarget = {
  forceReload: boolean;
  id: string;
  kind: 'genlist' | 'playlist';
  shuffle: 0 | 1;
};

const GENERATED_PLAYLISTS: Record<string, string> = {
  '-1': 'Top',
  '-2': 'New',
  '-5': 'Your',
  // Дневные подборки («Для тебя сегодня»): состав собирает сервер на сутки пользователя.
  '-11': 'Daily_1',
  '-12': 'Daily_2',
  '-13': 'Daily_3',
};

/** Встроенные списки, доступные только вошедшему (персональные). */
export function isPulsePersonalPlaylist(value: string | number | null | undefined) {
  const id = normalizePulsePlaylistId(value);
  return id === '-5' || id === '-11' || id === '-12' || id === '-13';
}

/** Номер дневной подборки 1–3 по встроенному id (-11…-13) или genlist Daily_N; иначе 0. */
export function getPulseDailySlot(value: string | number | null | undefined, genlist?: string | null) {
  const fromGenlist = /^Daily_([123])$/.exec(String(genlist ?? '').trim());
  if (fromGenlist) return Number(fromGenlist[1]);
  const id = normalizePulsePlaylistId(value);
  return id === '-11' ? 1 : id === '-12' ? 2 : id === '-13' ? 3 : 0;
}

const BUILTIN_PLAYLIST_META: Record<string, PulsePlaylistMeta> = {
  '-1': {
    artist: '',
    creator: 'Pulse',
    desk: 'Лучшие песни',
    genlist: 'Top',
    id: '-1',
    img: '/img/pulse/cover/top.png',
    likes: '0',
    name: 'Топ',
    type: '4',
  },
  '-2': {
    artist: '',
    creator: 'Pulse',
    desk: 'Громкие новинки',
    genlist: 'New',
    id: '-2',
    img: '/img/pulse/cover/new.png',
    likes: '0',
    name: 'Новое',
    type: '4',
  },
  '-5': {
    artist: '',
    creator: 'Pulse',
    desk: 'Ваши избранные треки в Zypo Pulse.',
    genlist: 'Your',
    id: '-5',
    img: '/img/pulse/favorite_pulse.png',
    likes: '0',
    name: 'Избранное',
    type: '4',
  },
  // Daily covers arrive separately; PulseCoverImage owns the shared track fallback.
  '-11': { artist: '', creator: 'Pulse', desk: 'Любимое и знакомое', genlist: 'Daily_1', id: '-11', img: null, likes: '0', name: 'Микс дня', type: '4' },
  '-12': { artist: '', creator: 'Pulse', desk: 'Новое рядом с вашим вкусом', genlist: 'Daily_2', id: '-12', img: null, likes: '0', name: 'Открытия', type: '4' },
  '-13': { artist: '', creator: 'Pulse', desk: 'Под настроение этого времени суток', genlist: 'Daily_3', id: '-13', img: null, likes: '0', name: 'Вайбик дня', type: '4' },
};

export function normalizePulsePlaylistId(value: string | number | null | undefined) {
  const normalizedValue = String(value ?? '').trim();
  if (normalizedValue === 'Top') return '-1';
  if (normalizedValue === 'New') return '-2';
  if (normalizedValue === 'Your') return '-5';
  if (!/^(?:-?\d+|ext_album_yandex_[1-9][0-9]{0,17})$/.test(normalizedValue)) {
    return '0';
  }

  return normalizedValue;
}

export function isPulseBuiltinGeneratedPlaylist(value: string | number | null | undefined) {
  return Object.prototype.hasOwnProperty.call(GENERATED_PLAYLISTS, normalizePulsePlaylistId(value));
}

export function getPulseBuiltinPlaylistTitle(value: string | number | null | undefined, lang?: Record<string, string>) {
  const id = normalizePulsePlaylistId(value);
  if (id === '-1') return lang?.playlist_top || 'Топ';
  if (id === '-2') return lang?.playlist_new || 'Новинки';
  if (id === '-5') return lang?.your || 'Твой';
  const slot = getPulseDailySlot(id);
  if (slot) return lang?.[`pulse_daily_mix_${slot}`] || BUILTIN_PLAYLIST_META[id].name;
  return '';
}

export function getPulseBuiltinPlaylistDescription(value: string | number | null | undefined, lang?: Record<string, string>) {
  const id = normalizePulsePlaylistId(value);
  if (id === '-1') return lang?.playlist_top_desc || 'Самые популярные треки Zypo Pulse.';
  if (id === '-2') return lang?.playlist_new_desc || 'Новые треки Zypo Pulse.';
  if (id === '-5') return lang?.playlist_new_desc || 'Персональный плейлист Zypo Pulse.';
  const slot = getPulseDailySlot(id);
  if (slot) return lang?.[`pulse_daily_mix_${slot}_desc`] || BUILTIN_PLAYLIST_META[id].desk || '';
  return '';
}

export function getPulseBuiltinPlaylistMeta(value: string | number | null | undefined, lang?: Record<string, string>) {
  const id = normalizePulsePlaylistId(value);
  const playlist = BUILTIN_PLAYLIST_META[id];
  if (!playlist) return null;
  const meta = { ...playlist };
  if (id === '-1') {
    meta.name = lang?.playlist_top || 'Топ';
    meta.desk = lang?.playlist_top_meta_desc || 'Лучшие песни';
  } else if (id === '-2') {
    meta.name = lang?.playlist_new || 'Новое';
    meta.desk = lang?.playlist_new_meta_desc || 'Громкие новинки';
  } else if (id === '-5') {
    meta.name = lang?.your || 'Твой';
    meta.desk = lang?.playlist_new_desc || 'Персональный плейлист Zypo Pulse.';
  } else if (getPulseDailySlot(id)) {
    const slot = getPulseDailySlot(id);
    meta.name = lang?.[`pulse_daily_mix_${slot}`] || meta.name;
    meta.desk = lang?.[`pulse_daily_mix_${slot}_desc`] || meta.desk;
  }
  return meta;
}

export function getPulseBuiltinPlaylistCover(value: string | number | null | undefined) {
  return BUILTIN_PLAYLIST_META[normalizePulsePlaylistId(value)]?.img ?? '';
}

/** Название полки главной: из переводов (pulse_shelf_<ключ>), иначе сам ключ. */
export function getPulseShelfTitle(key: string, lang?: Record<string, string> | null): string {
  return lang?.[`pulse_shelf_${key}`] || key;
}

export function resolvePulsePlaylistTitle(
  card: {
    id?: number | string | null;
    genlist?: string | null;
    name?: string | null;
    type?: number | string | null;
  } | null | undefined,
  lang?: Record<string, string> | null,
): string {
  if (!card) return '';
  const genlist = String(card.genlist ?? '').trim();
  const id = normalizePulsePlaylistId(card.id);
  // Твой (рекомендации)
  if (genlist === 'Your' || id === '-5') return lang?.your || 'Твой';
  const dailySlot = getPulseDailySlot(id, genlist);
  if (dailySlot) return lang?.[`pulse_daily_mix_${dailySlot}`] || String(card.name ?? '');
  // Топ
  if (genlist === 'Top' || id === '-1') return lang?.playlist_top || 'Топ';
  // Новинки
  if (genlist === 'New' || id === '-2') return lang?.playlist_new || 'Новинки';
  // Избранное пользователя
  if (Number(card.type) === 3) return lang?.playlist_favorites || 'Избранное';
  return decodeHtmlEntities(String(card.name ?? '').trim()) || lang?.untitled || 'Без названия';
}

export function resolvePulsePlaylistDescription(
  card: {
    artist?: string | null;
    id?: number | string | null;
    genlist?: string | null;
    desk?: string | null;
    type?: number | string | null;
  } | null | undefined,
  lang?: Record<string, string> | null,
  { showAlbumArtist = true }: { showAlbumArtist?: boolean } = {},
): string {
  if (!card) return 'Pulse';
  const genlist = String(card.genlist ?? '').trim();
  const id = normalizePulsePlaylistId(card.id);
  if (genlist === 'Your' || id === '-5') return lang?.playlist_new_desc || 'Персональный плейлист Zypo Pulse.';
  const dailySlot = getPulseDailySlot(id, genlist);
  if (dailySlot) return lang?.[`pulse_daily_mix_${dailySlot}_desc`] || String(card.desk ?? '');
  if (genlist === 'Top' || id === '-1') return lang?.playlist_top_desc || 'Самые популярные треки Zypo Pulse.';
  if (genlist === 'New' || id === '-2') return lang?.playlist_new_desc || 'Новые треки Zypo Pulse.';
  if (Number(card.type) === 3) return lang?.playlist_favorites_desc || 'Ваши избранные треки в Zypo Pulse.';
  const description = decodeHtmlEntities(String(card.desk ?? '').trim()).trim();
  const artist = decodeHtmlEntities(String(card.artist ?? '').trim()).trim();
  if (Number(card.type) === 1) {
    // Older search responses sometimes put the artist into the description too.
    if (!showAlbumArtist && description === artist) return '';
    return description || (showAlbumArtist ? artist : '');
  }
  return description || (showAlbumArtist ? artist : '') || 'Pulse';
}

export function getPulsePlaylistTrackParams(
  value: string | number,
  playlist?: Pick<PulsePlaylistMeta, 'genlist' | 'type'> | null,
) {
  const playlistId = normalizePulsePlaylistId(value);
  const genlist = String(playlist?.genlist ?? GENERATED_PLAYLISTS[playlistId] ?? '').trim();
  const type = Number.parseInt(String(playlist?.type ?? 0), 10);

  if (type === 4 || genlist) {
    return { gid: genlist };
  }

  return { pid: playlistId };
}

export function canViewPulsePlaylist(
  playlist: Pick<PulsePlaylistMeta, 'genlist' | 'type'> | null | undefined,
  isAuthenticated: boolean,
) {
  if (!playlist) return false;

  const type = Number.parseInt(String(playlist.type ?? 0), 10);
  const genlist = String(playlist.genlist ?? '').trim();
  const isPrivatePlaylist = type === 3 || genlist === 'Your';

  return !isPrivatePlaylist || isAuthenticated;
}

/**
 * «Добавить трек» показываем только на странице личного «Избранного» (type 3, у каждого пользователя свой id).
 * Встроенный ГенЛист «Твой» (-5, genlist Your) — подборка, не коллекция пользователя: там обычная кнопка лайка.
 */
export function canUploadToPulseFavoritesPlaylist(
  _value: string | number,
  playlist: Pick<PulsePlaylistMeta, 'creator' | 'genlist' | 'type'> | null | undefined,
  userId?: number | string | null,
) {
  if (Number.parseInt(String(playlist?.type ?? 0), 10) !== 3) return false;
  if (userId !== undefined) {
    return Boolean(userId) && String(playlist?.creator ?? '') === String(userId);
  }
  return true;
}


export function getPulsePlaylistCacheKey(value: string | number) {
  return `playlist_${normalizePulsePlaylistId(value)}`;
}

export function getPulsePlaylistTracksCacheKey(
  value: string | number,
  playlist: Pick<PulsePlaylistMeta, 'genlist' | 'type'> | null | undefined,
  artistId?: string | number | null,
) {
  const playlistId = normalizePulsePlaylistId(value);
  const genlist = String(playlist?.genlist ?? GENERATED_PLAYLISTS[playlistId] ?? '').trim();
  const type = Number.parseInt(String(playlist?.type ?? 0), 10);

  if (type === 4 || genlist) {
    return `playlist_tracks_gid_${genlist}`;
  }

  if (type === 5 && artistId != null) {
    return `playlist_tracks_aid_${String(artistId).trim()}`;
  }

  return `playlist_tracks_${playlistId}`;
}

export function getPulsePlaylistActionTarget(
  value: string | number,
  playlist: Pick<PulsePlaylistMeta, 'genlist' | 'type'> | null | undefined,
  options: { shuffle?: boolean } = {},
): PulsePlaylistActionTarget {
  const playlistId = normalizePulsePlaylistId(value);
  const genlist = String(playlist?.genlist ?? GENERATED_PLAYLISTS[playlistId] ?? '').trim();
  const type = Number.parseInt(String(playlist?.type ?? 0), 10);
  const isGenlist = type === 4 || Boolean(genlist);
  const shuffle = options.shuffle ? 1 : 0;

  return {
    forceReload: options.shuffle === true,
    id: isGenlist ? genlist : playlistId,
    kind: isGenlist ? 'genlist' : 'playlist',
    shuffle,
  };
}

export function getPulsePlaylistListenTotal(tracks: PulsePlaylistTrackMeta[]) {
  return tracks.reduce((sum, track) => {
    const listens = Number.parseInt(String(track.listens ?? 0), 10);
    return sum + (Number.isFinite(listens) ? listens : 0);
  }, 0);
}

export function formatPulseTracksCount(count: number, lang?: Record<string, string> | null) {
  const abs = Math.abs(count);
  const locale = lang?.langname || 'ru';
  let category: Intl.LDMLPluralRule;
  try {
    category = new Intl.PluralRules(locale).select(abs);
  } catch {
    const mod100 = abs % 100;
    const mod10 = abs % 10;
    category = mod100 >= 11 && mod100 <= 19 ? 'many' : mod10 === 1 ? 'one' : mod10 >= 2 && mod10 <= 4 ? 'few' : 'many';
  }
  const word = category === 'one'
    ? (lang?.pulse_track_one || 'трек')
    : category === 'few'
      ? (lang?.pulse_track_few || 'трека')
      : (lang?.pulse_track_many || 'треков');
  return `${count} ${word}`;
}

export function getPulseTrackDropdownZIndex(trackIndex: number, isOpen: boolean) {
  if (isOpen) {
    return 1200;
  }

  const normalizedIndex = Number.isFinite(trackIndex) ? Math.max(0, Math.floor(trackIndex)) : 0;

  return Math.max(1, 999 - (normalizedIndex + 1));
}

export function canManagePulseTrack(
  track: PulseTrackOwnerMeta | null | undefined,
  user: PulseTrackOwnerUserMeta | null | undefined,
) {
  const uploadedBy = Number.parseInt(String(track?.uploaded_by ?? ''), 10);
  const userId = Number.parseInt(String(user?.id ?? ''), 10);

  return Number.isFinite(uploadedBy) && uploadedBy > 0 && uploadedBy === userId;
}

export function getPulseTrackEditInitialState(track: PulseTrackEditMeta): PulseTrackEditInitialState {
  const artwork = Array.isArray(track.artwork) ? track.artwork : [];
  const cover = artwork.find((item) => String(item?.src ?? '').trim());
  const explicit = track.explicit === true || String(track.explicit ?? '') === '1';

  return {
    artist: String(track.artist ?? '').trim(),
    explicit: explicit ? '1' : '0',
    image: String(cover?.src ?? '').trim(),
    lang: String(track.lang ?? '').trim(),
    name: String(track.title ?? '').trim(),
    trackId: String(track.sid ?? '').trim(),
    genre: String(track.genre ?? '').trim(),
    status: String(track.status ?? '1').trim(),
  };
}

export type PulseTrackUploadPayloadInput = {
  artist?: string | null;
  explicit?: boolean | number | string | null;
  image?: string | null;
  lang?: string | null;
  name?: string | null;
  trackId: string | number;
  genre?: string | null;
  status?: string | number | null;
};

export function getPulseTrackUploadPayload(input: PulseTrackUploadPayloadInput, langObj?: Record<string, string>) {
  const payload = new URLSearchParams();
  const explicit = String(input.explicit ?? '').trim();
  const lang = String(input.lang ?? '').trim();

  payload.set('name', String(input.name ?? '').trim() || (langObj?.untitled || 'Неизвестный трек'));
  payload.set('artist', String(input.artist ?? '').trim() || (langObj?.unknown_artist || 'Неизвестный исполнитель'));
  payload.set('img', String(input.image ?? '').trim());
  payload.set('lang', lang);
  payload.set('explicit', explicit === '' ? '0' : explicit);
  payload.set('id', String(input.trackId ?? '').trim());
  payload.set('src', String(input.trackId ?? '').trim());
  payload.set('genre', input.genre != null ? String(input.genre).trim() : '');
  payload.set('status', input.status != null ? String(input.status).trim() : '1');
  payload.set('duration', '0');

  return payload;
}

export type PulsePlaylistManagePayloadInput = {
  id?: number | string | null;
  image?: string | null;
  name?: string | null;
};

export function getPulsePlaylistManagePayload(input: PulsePlaylistManagePayloadInput) {
  const payload = new URLSearchParams();
  const id = String(input.id ?? '').trim();
  const image = String(input.image ?? '').trim();

  payload.set('action', id ? 'update' : 'create');
  payload.set('name', String(input.name ?? '').trim());

  if (id) {
    payload.set('id', id);
  }

  if (image) {
    payload.set('img', image);
  }

  return payload;
}

export type PulseUploadDropzoneVisibilityInput = {
  isAudioUploading: boolean;
  isEditingExistingTrack: boolean;
  trackId?: string | number | null;
};

export function getPulseUploadDropzoneVisible(input: PulseUploadDropzoneVisibilityInput) {
  return !input.isEditingExistingTrack
    && !input.isAudioUploading
    && !String(input.trackId ?? '').trim();
}
