'use client';

import { useState, useEffect, useCallback } from 'react';
import Modal from './modal';
import { AncialAPI } from '../lib/api-v2';
import { useAuth } from '../context/AuthContext';
import AppImage from './app-image';
import Icon from './svg-icon';

type TrackSearchResult = {
  id: number | string;
  name: string;
  artist: string;
  img: string;
  src: string;
  genre?: string | null;
  explicit?: boolean | number | string | null;
};

// Pulse API response format
type PulseTrack = {
  sid: number | string;
  title: string;
  artist: string;
  src: string;
  genre?: string | null;
  explicit?: boolean | number | string | null;
  artwork: { src: string }[];
};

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

export default function PostWidgetMusicModal({ isOpen, onClose, onAdd }: PostWidgetMusicModalProps) {
  const { lang } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TrackSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [favorites, setFavorites] = useState<TrackSearchResult[]>([]);

  const fetchFavorites = useCallback(async () => {
    try {
      // Directly request Library.php to get full track objects, since pulseGetLibrary returns only IDs for favorites
      const res = await AncialAPI.request<{ favorites?: PulseTrack[] }>('/pulse/Library.php?type=favorites');
      if (res?.favorites) {
        setFavorites(res.favorites.map(t => ({
          id: t.sid,
          name: t.title,
          artist: t.artist,
          src: t.src,
          img: t.artwork?.[0]?.src || '/img/noimg.png',
          genre: t.genre,
          explicit: t.explicit,
        })));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      // Сброс поиска при открытии модалки — сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery('');
      setResults([]);
      setSearching(false);
      void fetchFavorites();
    }
  }, [isOpen, fetchFavorites]);

  const handleSearch = useCallback(async (q: string) => {
    setQuery(q);
    if (!q.trim()) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await AncialAPI.pulseSearch<{ tracks?: PulseTrack[] }>(q);
      if (res?.tracks) {
        setResults(res.tracks.map(t => ({
          id: t.sid,
          name: t.title,
          artist: t.artist,
          src: t.src,
          img: t.artwork?.[0]?.src || '/img/noimg.png',
          genre: t.genre,
          explicit: t.explicit,
        })));
      } else {
        setResults([]);
      }
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSelect = (track: TrackSearchResult) => {
    onAdd({
      type: 'music',
      track_id: track.id,
      track_name: track.name,
      artist_name: track.artist,
      track_img: track.img,
      track_src: track.src,
      track_genre: track.genre,
      track_explicit: track.explicit,
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={lang?.attach_audio || "Прикрепить аудиозапись"} width="md">
      <div className="flex flex-col gap-3 relative">
        <div className="relative sticky top-0 z-[90]">
          <div className="glass-panel [--glass-blur:8px] [--glass-sat:2] relative border border-zinc-600/30 flex rounded-full w-full p-1 h-12">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              {searching ? (
                <Icon name="IC-loader" className="w-5 h-5 animate-spin fill-purple-500" />
              ) : (
                <Icon name="IC-search" className="w-5 h-5 fill-zinc-500" />
              )}
            </div>
            <input
              type="text"
              autoComplete="off"
              placeholder={lang?.search_tracks || "Поиск треков..."}
              value={query}
              onChange={e => void handleSearch(e.target.value)}
              className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-10 pr-2 placeholder-zinc-600 text-white text-sm"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {query.trim().length > 0 && results.length === 0 && !searching && (
            <div className="w-full flex items-center justify-center py-6 text-sm text-zinc-500">
              {lang?.nothing_found || "Ничего не найдено"}
            </div>
          )}

          {(query.trim().length === 0 ? favorites : results).map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => handleSelect(track)}
              className="flex items-center gap-3 rounded-3xl hover:bg-zinc-800/80 cursor-pointer active:scale-95 transition-[background-color,border-color,padding,scale,transform] ease-[ease] duration-300 text-left w-full border border-transparent hover:border-zinc-600/30 group hover:pr-3"
            >
              <div className="w-14 h-14 shrink-0 rounded-2xl overflow-hidden bg-zinc-800">
                <AppImage width={56} height={56} src={track.img} alt={track.name} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <span className="text-sm font-medium text-zinc-100 truncate">{track.name}</span>
                <span className="text-xs text-zinc-400 truncate">{track.artist}</span>
              </div>
              <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-zinc-800 text-zinc-400 border border-zinc-600/30 group-hover:bg-purple-600 group-hover:text-white group-hover:border-purple-500 transition-colors duration-300">
                <Icon name="IC-plus" className="w-4 h-4 fill-current" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
