'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Modal from './modal';
import { AncialAPI } from '../lib/api-v2';
import { listFilterTabClass } from '../lib/list-filter-tab';
import { useAuth } from '../context/AuthContext';
import { usePulsePlayerOptional } from '../context/PulsePlayerContext';
import { useUserCountry } from '../lib/user-geo';
import {
  PulseTrackRow,
  TracksPanelSkeleton,
  getTrackArtwork,
  type PulseTrack,
} from '../pulse/pulse-components';
import Icon from './svg-icon';

export type MusicWidgetDraft = {
  type: 'music';
  track_id: number | string;
  track_name: string;
  artist_name: string;
  track_img: string;
  track_src?: string;
  track_genre?: string | null;
  track_explicit?: boolean | number | string | null;
};

type PostWidgetMusicModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (music: MusicWidgetDraft) => void;
};

type SourceTab = 'history' | 'favorites';

type RawHistoryEntry = {
  track?: PulseTrack | null;
  date?: string | null;
};

type RawPlaylistMeta = {
  id?: number | string | null;
  type?: number | string | null;
};

function dedupeTracks(tracks: PulseTrack[]): PulseTrack[] {
  const seen = new Set<string>();
  const out: PulseTrack[] = [];
  for (const track of tracks) {
    const key = String(track.sid ?? '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(track);
  }
  return out;
}

export default function PostWidgetMusicModal({ isOpen, onClose, onAdd }: PostWidgetMusicModalProps) {
  const { isAuthenticated, lang, user } = useAuth();
  const player = usePulsePlayerOptional();
  const userCountry = useUserCountry();
  const currentSongId = player?.currentSongId ?? 0;

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SourceTab>('history');
  const [results, setResults] = useState<PulseTrack[]>([]);
  const [searching, setSearching] = useState(false);

  const [historyTracks, setHistoryTracks] = useState<PulseTrack[]>([]);
  const [favoriteTracks, setFavoriteTracks] = useState<PulseTrack[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingFavorites, setLoadingFavorites] = useState(false);

  const searchSeqRef = useRef(0);
  const searchTimerRef = useRef<number | null>(null);
  const loadSeqRef = useRef(0);
  const noop = useCallback(() => {}, []);
  const noopAsync = useCallback(async () => {}, []);

  const loadHistory = useCallback(async (seq: number) => {
    setLoadingHistory(true);
    try {
      const res = await AncialAPI.request<{ history?: RawHistoryEntry[] }>('/pulse/Library.php?type=history');
      if (seq !== loadSeqRef.current) return;
      const raw = Array.isArray(res?.history) ? res.history : [];
      const tracks = dedupeTracks(
        raw
          .map((item) => item?.track)
          .filter((track): track is PulseTrack => Boolean(track && track.sid != null)),
      );
      setHistoryTracks(tracks);
    } catch {
      if (seq === loadSeqRef.current) setHistoryTracks([]);
    } finally {
      if (seq === loadSeqRef.current) setLoadingHistory(false);
    }
  }, []);

  const loadFavorites = useCallback(async (seq: number) => {
    setLoadingFavorites(true);
    try {
      // Берём плейлист «Избранное» (type === 3) через GetPlaylist.php — тот же источник и порядок,
      // что и на странице самого плейлиста (новые добавленные сверху, без обратного DESC из Library.php).
      const library = await AncialAPI.pulseGetLibrary<{ playlists?: RawPlaylistMeta[] }>('my');
      if (seq !== loadSeqRef.current) return;
      const favPlaylist = Array.isArray(library?.playlists)
        ? library.playlists.find((item) => Number(item?.type) === 3 && item?.id != null)
        : null;
      if (!favPlaylist?.id) {
        setFavoriteTracks([]);
        return;
      }
      const tracks = await AncialAPI.pulseGetPlaylist<PulseTrack[]>({ pid: favPlaylist.id });
      if (seq !== loadSeqRef.current) return;
      setFavoriteTracks(Array.isArray(tracks) ? dedupeTracks(tracks) : []);
    } catch {
      if (seq === loadSeqRef.current) setFavoriteTracks([]);
    } finally {
      if (seq === loadSeqRef.current) setLoadingFavorites(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const seq = ++loadSeqRef.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- сброс состояния модалки при открытии
    setQuery('');
    setResults([]);
    setSearching(false);
    setActiveTab('history');
    void loadHistory(seq);
    void loadFavorites(seq);
    return () => {
      loadSeqRef.current += 1;
      searchSeqRef.current += 1;
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, [isOpen, loadFavorites, loadHistory]);

  const handleSearchChange = useCallback((value: string) => {
    setQuery(value);
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearching(false);
      setResults([]);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearching(true);
    searchTimerRef.current = window.setTimeout(() => {
      searchTimerRef.current = null;
      void AncialAPI.pulseSearch<{ tracks?: PulseTrack[] }>(trimmed)
        .then((res) => {
          if (seq !== searchSeqRef.current) return;
          setResults(Array.isArray(res?.tracks) ? dedupeTracks(res.tracks) : []);
        })
        .catch(() => {
          if (seq !== searchSeqRef.current) return;
          setResults([]);
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setSearching(false);
        });
    }, 250);
  }, []);

  const handleSelect = useCallback((track: PulseTrack) => {
    onAdd({
      type: 'music',
      track_id: track.sid ?? '',
      track_name: track.title ?? '',
      artist_name: track.artist ?? '',
      track_img: getTrackArtwork(track),
      track_src: track.src ?? undefined,
      track_genre: track.genre,
      track_explicit: track.explicit,
    });
    onClose();
  }, [onAdd, onClose]);

  const isSearchingMode = query.trim().length > 0;
  const activeTracks = isSearchingMode
    ? results
    : activeTab === 'history'
      ? historyTracks
      : favoriteTracks;
  const isListLoading = isSearchingMode
    ? searching
    : activeTab === 'history'
      ? loadingHistory
      : loadingFavorites;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={lang?.attach_audio || 'Прикрепить аудиозапись'} width="md">
      <div className="relative flex flex-col gap-3">
        <div className="sticky top-0 z-[90] flex flex-col gap-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-3 -top-16 -bottom-6 bg-gradient-to-b from-zinc-900 via-zinc-900/85 via-55% to-transparent"
          />
          <div className="glass-panel [--glass-blur:8px] [--glass-sat:2] relative z-10 flex h-12 w-full items-center justify-center rounded-full border border-zinc-600/30 p-1">
            <input
              type="text"
              autoComplete="off"
              aria-label={lang?.search_tracks || 'Поиск треков'}
              placeholder={lang?.search_tracks || 'Поиск треков...'}
              value={query}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full border-0 bg-transparent pl-3 text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0"
            />
            {searching ? (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                <Icon name="IC-loader" className="h-5 w-5 animate-spin fill-purple-400" />
              </span>
            ) : query ? (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label={lang?.clear || 'Очистить'}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
              >
                <Icon name="IC-times" className="h-5 w-5 fill-zinc-300" />
              </button>
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                <Icon name="IC-search" className="h-7 w-7 fill-zinc-400" />
              </span>
            )}
          </div>

          {!isSearchingMode ? (
            <div className="no-scrollbar relative z-10 -mx-3 flex items-center gap-3 overflow-x-auto px-3">
              {(
                [
                  { id: 'history', label: lang?.pulse_recently_listened || 'Недавно прослушано' },
                  { id: 'favorites', label: lang?.playlist_favorites || 'Избранное' },
                ] as const
              ).map((tabItem) => (
                <button
                  key={tabItem.id}
                  type="button"
                  aria-pressed={activeTab === tabItem.id}
                  onClick={() => setActiveTab(tabItem.id)}
                  className={listFilterTabClass(activeTab === tabItem.id, 'compact')}
                >
                  <span>{tabItem.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3">
          {isListLoading ? (
            <TracksPanelSkeleton rows={5} />
          ) : activeTracks.length === 0 ? (
            <div className="flex w-full flex-col items-center justify-center gap-3 py-6 text-center text-zinc-400">
              <Icon name={isSearchingMode ? 'IC-search' : 'IC-music'} className="h-10 w-10 fill-zinc-600" />
              <span className="text-sm text-zinc-400">
                {isSearchingMode
                  ? (lang?.nothing_found || 'Ничего не найдено')
                  : (lang?.empty || 'Пока пусто')}
              </span>
            </div>
          ) : (
            activeTracks.map((track, index) => (
              <PulseTrackRow
                key={`${track.sid ?? index}-${index}`}
                currentSongId={currentSongId}
                disableContentVisibility
                hideMenu
                isAuthenticated={isAuthenticated}
                onAddToPlaylist={noop}
                onCopyTrackLink={noopAsync}
                onOpenArtist={noop}
                onPlayTrack={() => handleSelect(track)}
                onQueueTrackNext={noopAsync}
                track={track}
                trackIndex={index}
                trailing={(
                  <button
                    type="button"
                    aria-label={lang?.attach_audio || 'Прикрепить аудиозапись'}
                    data-tip={lang?.attach_audio || 'Прикрепить аудиозапись'}
                    onClick={() => handleSelect(track)}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800 text-zinc-300 transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 hover:border-purple-500/60 hover:bg-purple-600 hover:text-white active:scale-95"
                  >
                    <Icon name="IC-plus" className="h-5 w-5 fill-current" />
                  </button>
                )}
                user={user}
                userCountry={userCountry}
              />
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
