'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';
import Modal from '../../../components/modal';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { usePulsePlayer } from '../../../context/PulsePlayerContext';
import { AncialAPI } from '../../../lib/api-v2';
import { useUserCountry } from '../../../lib/user-geo';
import { useDislikeActions } from '../../dislikes/use-dislike-actions';
import {
  clearAllPulseDislikes,
  reloadPulseDislikes,
  rememberPulseChoice,
  usePulseDislikes,
} from '../../dislikes/use-pulse-dislikes';
import { usePulseHeaderSlot } from '../../pulse-search-shell';
import { usePulseTrackActions } from '../../use-pulse-track-actions';
import {
  PulseEmptyState,
  PulseLegalFooter,
  PulseSectionTitle,
  PulseTrackRow,
  TracksPanelSkeleton,
  type PulseTrack,
} from '../../pulse-components';

interface DislikesPageData {
  tracks?: PulseTrack[];
}

const ACTION_BUTTON = 'shrink-0 cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm font-medium text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95';

/** Медиатека → «Не интересно»: отмеченные треки и исполнители с кнопкой «Вернуть» и сброс в хедере. */
export default function PulseDislikesContent() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const { currentSongId, playTrack } = usePulsePlayer();
  const userCountry = useUserCountry();
  const actions = usePulseTrackActions();
  const { showNote } = useNotification();
  const state = usePulseDislikes();
  const { unmarkArtist } = useDislikeActions();
  const [tracks, setTracks] = useState<PulseTrack[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace('/login?backurl=/pulse/library/dislikes');
      return;
    }
    let cancelled = false;
    void AncialAPI.pulseGetDislikes<DislikesPageData>(true)
      .then((result) => {
        if (cancelled) return;
        setTracks(Array.isArray(result?.tracks) ? result.tracks : []);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    void reloadPulseDislikes();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, reloadToken, router]);

  // Снятая отметка убирает строку сразу, без повторного запроса.
  const visibleTracks = useMemo(
    () => (tracks ?? []).filter((track) => state.trackIds.has(Number(track.sid))),
    [state.trackIds, tracks],
  );
  const hasRemembered = Object.keys(state.remembered).length > 0;
  const hasDislikedItems = visibleTracks.length > 0 || state.artists.length > 0;
  const canReset = tracks !== null && (hasDislikedItems || hasRemembered);

  const resetRemembered = useCallback(async () => {
    await rememberPulseChoice({ dislike_favorite: null, play_disliked: null });
    setResetModalOpen(false);
    showNote({ content: lang?.pulse_reset_remembered_done || 'Запомненные ответы сброшены', type: 'success', time: 3 });
  }, [lang, showNote]);

  const resetAll = useCallback(async () => {
    if (resetting) return;
    setResetting(true);
    try {
      const ok = await clearAllPulseDislikes();
      if (ok) {
        setTracks([]);
        setResetModalOpen(false);
        showNote({ content: lang?.pulse_dislikes_reset_done || 'Список «Не интересно» сброшен', type: 'success', time: 3 });
      } else {
        showNote({ content: lang?.somethingwrong || 'Что-то пошло не так', type: 'error', time: 4 });
      }
    } finally {
      setResetting(false);
    }
  }, [lang, resetting, showNote]);

  const handleHeaderReset = useCallback(() => {
    if (!hasDislikedItems && hasRemembered) {
      void resetRemembered();
      return;
    }
    setResetModalOpen(true);
  }, [hasDislikedItems, hasRemembered, resetRemembered]);

  const resetAside = useMemo(() => {
    if (!canReset) return undefined;
    return (
      <button
        type="button"
        onClick={handleHeaderReset}
        className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] flex h-10 shrink-0 cursor-pointer items-center rounded-full border border-zinc-600/30 px-4 py-2 text-zinc-100 shadow transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95"
      >
        {lang?.pulse_wave_reset || 'Сбросить'}
      </button>
    );
  }, [canReset, handleHeaderReset, lang?.pulse_wave_reset]);

  usePulseHeaderSlot({ aside: resetAside });

  return (
    <div className="relative isolate flex flex-col items-center justify-center gap-3 bg-black pt-3 pb-40 lg:pb-64">
      {failed && tracks === null ? (
        <div className="w-full max-w-screen-2xl px-3 lg:px-0">
          <ErrorState onRetry={() => setReloadToken((token) => token + 1)} variant="block" />
        </div>
      ) : null}

      {!failed && tracks === null ? (
        <div className="w-full max-w-screen-2xl rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
          <TracksPanelSkeleton rows={6} />
        </div>
      ) : null}

      {tracks !== null && state.artists.length > 0 ? (
        <>
          <PulseSectionTitle>{lang?.pulse_dislikes_artists || 'Исполнители'}</PulseSectionTitle>
          <div className="flex w-full max-w-screen-2xl flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
            {state.artists.map((artist) => (
              <div key={artist.key} className="flex items-center gap-3">
                <span className="min-w-0 flex-grow truncate text-base font-medium text-white">{artist.label || artist.key}</span>
                <button type="button" className={ACTION_BUTTON} onClick={() => void unmarkArtist(artist)}>
                  {lang?.pulse_undislike_artist || 'Вернуть исполнителя'}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {tracks !== null && visibleTracks.length > 0 ? (
        <>
          <PulseSectionTitle>{lang?.pulse_dislikes_tracks || 'Треки'}</PulseSectionTitle>
          {/* Единым блоком, как на странице артиста, плейлиста и в истории: та же строка трека с меню. */}
          <div className="w-full max-w-screen-2xl rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
            <div className="flex flex-col gap-3">
              {visibleTracks.map((track, index) => (
                <PulseTrackRow
                  currentSongId={currentSongId}
                  isAuthenticated={isAuthenticated}
                  key={String(track.sid)}
                  onAddToPlaylist={actions.openAddTrackToPlaylist}
                  onCopyTrackLink={actions.copyTrackLink}
                  onOpenArtist={(artistId) => router.push(`/pulse/artist/${encodeURIComponent(artistId)}`)}
                  onPlayTrack={(nextTrack) => void playTrack(nextTrack.sid ?? 0)}
                  onQueueTrackNext={(trackId) => actions.playNextTrack(trackId)}
                  onReportTrack={actions.reportTrack}
                  track={track}
                  trackIndex={index}
                  user={user}
                  userCountry={userCountry}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}

      {tracks !== null && !hasDislikedItems ? (
        <PulseEmptyState description={lang?.pulse_dislikes_empty || 'Здесь пока пусто.'} title={lang?.pulse_dislikes_library || 'Не интересно'} />
      ) : null}

      <PulseLegalFooter className="mt-3" />

      <Modal
        isOpen={resetModalOpen}
        onClose={() => { if (!resetting) setResetModalOpen(false); }}
        title={lang?.pulse_dislikes_reset_title || 'Сбросить «Не интересно»?'}
        closeLabel={lang?.close}
        width="sm"
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-300">
            {lang?.pulse_dislikes_reset_desc || 'Все отмеченные треки и исполнители снова смогут попадать в подборки и Вейв.'}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={resetting}
              onClick={() => setResetModalOpen(false)}
              className="flex-1 cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {lang?.cancel || 'Отмена'}
            </button>
            <LoadingButton
              type="button"
              loading={resetting}
              onClick={() => void resetAll()}
              className="flex flex-1 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-red-600/25 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-red-600/80 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {lang?.pulse_dislikes_reset_all || 'Сбросить всё'}
            </LoadingButton>
          </div>
        </div>
      </Modal>

      {actions.modals}
    </div>
  );
}
