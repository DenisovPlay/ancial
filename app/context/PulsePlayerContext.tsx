'use client';

import { createContext, useContext } from 'react';

import type { RepeatMode } from '../pulse/player/pulse-player-full-controls';
import type { ListenAlongListener } from '../pulse/player/listen-along';
import type { PulsePlayerMode, PulsePlayerState, PulseTrack } from '../pulse/player/pulse-player-types';
export type { PulsePlayerMode, PulseTrack } from '../pulse/player/pulse-player-types';
export { DOWNLOADS_COLLECTION_ID } from '../pulse/player/pulse-player-types';

export type PulsePlayerContextValue = {
  closePlayer: () => void;
  currentCollectionId: string;
  currentSongId: number;
  currentTrackObj: PulseTrack | null;
  isOpen: boolean;
  isPlaying: boolean;
  mode: PulsePlayerMode;
  openAddToPlaylist: (songId: number | string) => void;
  openBlockedTrackModal: () => void;
  playArtistPlaylist: (artistId: number | string, forceReload?: boolean, shuffle?: number, startIndex?: number, expectedSongId?: number | string | null) => Promise<void>;
  playDownloadedTracks: (forceReload?: boolean, shuffle?: number, startIndex?: number) => Promise<void>;
  playGenlist: (playlistId: number | string, forceReload?: boolean, shuffle?: number, startIndex?: number, expectedSongId?: number | string | null) => Promise<void>;
  playNextTrack: (trackId: number | string) => Promise<void>;
  playPlaylist: (playlistId: number | string, forceReload?: boolean, shuffle?: number, startIndex?: number, expectedSongId?: number | string | null) => Promise<void>;
  playTrack: (trackId: number | string) => Promise<void>;
  /** Радио по треку: играет сам трек, дальше бесконечная лента похожих. */
  startRadio: (track: PulseTrack | null | undefined) => Promise<void>;
  /** Вейв по настройкам аккаунта; label — подпись в плеере. false — под настройки не нашлось треков. */
  startWave: (label?: string) => Promise<boolean>;
  /** Вейв по конкретному артисту (его треки + похожие артисты). */
  startArtistWave: (artistId: number | string, artistName?: string) => Promise<boolean>;
  setMode: (mode: PulsePlayerMode) => void;
  togglePlay: () => void;
  repeatMode: RepeatMode;
  toggleRepeatMode: () => void;
  playlist: PulseTrack[];
  currentIndex: number;
  playQueueTrack: (index: number) => void;
  removeQueueTrack: (index: number) => void;
  moveQueueTrack: (fromIndex: number, toIndex: number) => void;
  /** Совместное прослушивание: чьё повторяем (0 — своё), кто слушает вместе, вход и выход. */
  listenAlongHostId: number;
  listenAlongListeners: ListenAlongListener[];
  joinListenAlong: (hostId: number | string) => void;
  leaveListenAlong: () => void;
  /** Забрать звук с другого устройства аккаунта на это. */
  transferPlaybackHere: () => void;
};

declare global {
  interface Window {
    PlayerClose?: () => void;
    PlayerMode?: (mode: PulsePlayerMode) => void;
    PlayerShow?: () => void;
    PlayerState?: PulsePlayerState;
    artistPlaylist?: (
      artistId: number | string,
      forceReload?: boolean,
      shuffle?: number,
      startIndex?: number,
      expectedSongId?: number | string | null,
    ) => void;
    audio?: HTMLAudioElement | null;
    changevolume?: (volume: number | string) => void;
    likeplaylist?: (playlistId: number | string) => void;
    likesong?: (songId: number | string, type?: number, playlistId?: number | string | null) => void;
    nextplaylisttrack?: () => void;
    openAddToPlaylist?: (songId: number | string) => void;
    play?: () => void;
    playGenlist?: (
      playlistId: number | string,
      forceReload?: boolean,
      shuffle?: number,
      startIndex?: number,
      expectedSongId?: number | string | null,
    ) => void;
    playNext?: (trackId: number | string) => void;
    playerLikeSong?: () => void;
    playtrack?: (trackId: number | string) => void;
    playtrackfromartist?: (
      artistId: number | string,
      trackNumber: number | string,
      expectedSongId?: number | string | null,
    ) => void;
    playtrackfromgenlist?: (
      playlistId: number | string,
      trackNumber: number | string,
      expectedSongId?: number | string | null,
    ) => void;
    playtrackfromplaylist?: (
      playlistId: number | string,
      trackNumber: number | string,
      expectedSongId?: number | string | null,
    ) => void;
    playlist?: (
      playlistId: number | string,
      forceReload?: boolean,
      shuffle?: number,
      startIndex?: number,
      expectedSongId?: number | string | null,
    ) => void;
    prevplaylisttrack?: () => void;
    statusAudio?: string;
    trackP?: (trackId: number | string) => void;
    updatePlayerLikeBtn?: (songId: number | string) => void;
    _pagePlaylistConf?: { id: number | string; type: number } | null;
    _pulseLikedSongs?: number[] | null;
  }
}

export const PulsePlayerContext = createContext<{
  live: PulsePlayerContextValue | undefined;
  pending: PulsePlayerContextValue;
} | undefined>(undefined);

export function usePulsePlayerOptional() {
  return useContext(PulsePlayerContext)?.live;
}

export function usePulsePlayer() {
  const context = useContext(PulsePlayerContext);
  if (!context) throw new Error('usePulsePlayer must be used within PulsePlayerBoundary');
  return context.live ?? context.pending;
}
