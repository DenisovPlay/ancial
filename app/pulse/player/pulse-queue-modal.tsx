'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer, type PulseTrack } from '../../context/PulsePlayerContext';
import { useUserCountry } from '../../lib/user-geo';
import { PulseTrackRow } from '../pulse-components';
import Icon from '../../components/svg-icon';

type PulseQueueModalProps = {
  isOpen: boolean;
  onClose: () => void;
  playlist: PulseTrack[];
  currentIndex: number;
  isRadioMode?: boolean;
  radioSeedName?: string;
  lang?: Record<string, string> | null;
  onPlayTrack: (index: number) => void;
  onRemoveTrack: (index: number) => void;
  onMoveTrack: (fromIndex: number, toIndex: number) => void;
};

const ROW_HEIGHT = 64;
const ROW_GAP = 12;
const ROW_STRIDE = ROW_HEIGHT + ROW_GAP;
const OVERSCAN = 8;
const INITIAL_WINDOW_SIZE = 28;

/** Список очереди: виртуализированное окно по scrollTop (на iOS не рендерит сотни строк сразу). */
function QueueList({
  centerCurrentRow,
  currentIndex,
  lang,
  onMoveTrack,
  onPlayTrack,
  onRemoveTrack,
  playlist,
}: Pick<PulseQueueModalProps, 'currentIndex' | 'lang' | 'onMoveTrack' | 'onPlayTrack' | 'onRemoveTrack' | 'playlist'> & { centerCurrentRow: (row: HTMLDivElement | null) => void }) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { currentSongId } = usePulsePlayer();
  const userCountry = useUserCountry();
  const noop = useCallback(() => {}, []);
  const noopAsync = useCallback(async () => {}, []);
  const listRef = useRef<HTMLDivElement | null>(null);

  const safeCurrent = Math.max(0, Math.min(currentIndex, Math.max(0, playlist.length - 1)));
  const initialStart = Math.max(0, safeCurrent - OVERSCAN);
  const initialEnd = Math.min(playlist.length, initialStart + INITIAL_WINDOW_SIZE);
  const [range, setRange] = useState(() => ({ start: initialStart, end: initialEnd }));

  useEffect(() => {
    const scroller = listRef.current?.closest<HTMLElement>('.overflow-y-auto');
    if (!scroller) return;

    let rafId = 0;
    const updateRange = () => {
      rafId = 0;
      const viewHeight = scroller.clientHeight || 500;
      const top = Math.max(0, scroller.scrollTop);
      const nextStart = Math.max(0, Math.floor(top / ROW_STRIDE) - OVERSCAN);
      const nextEnd = Math.min(playlist.length, Math.ceil((top + viewHeight) / ROW_STRIDE) + OVERSCAN);
      setRange((prev) => (prev.start === nextStart && prev.end === nextEnd ? prev : { start: nextStart, end: nextEnd }));
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateRange);
    };

    updateRange();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [playlist.length]);

  const start = Math.min(range.start, Math.max(0, playlist.length - 1));
  const end = Math.min(playlist.length, Math.max(range.end, start + 1));
  const topSpacer = start * ROW_STRIDE;
  const bottomSpacer = Math.max(0, (playlist.length - end) * ROW_STRIDE);

  return (
    <div ref={listRef} className="flex flex-col">
      {topSpacer > 0 ? <div style={{ height: topSpacer }} aria-hidden="true" /> : null}
      <div className="flex flex-col gap-3">
      {playlist.slice(start, end).map((track, offset) => {
        const i = start + offset;
        const isCurrent = i === currentIndex;
        // «Вверх очереди» = сразу после играющего; для уже сыгранных вставка идёт с учётом сдвига.
        const nextSlot = i > currentIndex ? currentIndex + 1 : currentIndex;
        const canMoveUp = !isCurrent && i !== currentIndex + 1;
        return (
          <div key={`${track.sid || i}-${i}`} ref={isCurrent ? centerCurrentRow : undefined}>
            <PulseTrackRow
              currentSongId={currentSongId}
              trailing={(
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={lang?.pulse_queue_move_up || 'Переместить выше'}
                    data-tip={lang?.pulse_queue_move_up || 'Переместить выше'}
                    disabled={i === 0}
                    onClick={() => onMoveTrack(i, i - 1)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-zinc-700/60 active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:border-transparent disabled:hover:bg-transparent"
                  >
                    <Icon name="IC-chevron-down" className="h-5 w-5 rotate-180 fill-white" />
                  </button>
                  <button
                    type="button"
                    aria-label={lang?.pulse_queue_move_down || 'Переместить ниже'}
                    data-tip={lang?.pulse_queue_move_down || 'Переместить ниже'}
                    disabled={i === playlist.length - 1}
                    onClick={() => onMoveTrack(i, i + 1)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-zinc-700/60 active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:border-transparent disabled:hover:bg-transparent"
                  >
                    <Icon name="IC-chevron-down" className="h-5 w-5 fill-white" />
                  </button>
                  <button
                    type="button"
                    aria-label={lang?.pulse_queue_remove || 'Удалить из очереди'}
                    data-tip={lang?.pulse_queue_remove || 'Удалить из очереди'}
                    onClick={() => onRemoveTrack(i)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-rose-500/20 active:scale-95"
                  >
                    <Icon name="IC-trash" className="h-5 w-5 fill-white" />
                  </button>
                </div>
              )}
              highlighted={isCurrent}
              hideMenu
              disableContentVisibility
              isAuthenticated={isAuthenticated}
              onAddToPlaylist={noop}
              onCopyTrackLink={noopAsync}
              onOpenArtist={(artistId) => router.push(`/pulse/artist/${encodeURIComponent(artistId)}`)}
              onPlayTrack={() => onPlayTrack(i)}
              onQueueTrackNext={noopAsync}
              swipeLeft={{ icon: 'IC-trash', onTrigger: () => onRemoveTrack(i), tone: 'rose' }}
              swipeRight={{ icon: 'IC-chart-hor', onTrigger: () => { if (canMoveUp) onMoveTrack(i, nextSlot); }, tone: 'purple' }}
              track={track}
              trackIndex={i}
              user={user}
              userCountry={userCountry}
            />
          </div>
        );
      })}
      </div>
      {bottomSpacer > 0 ? <div style={{ height: bottomSpacer }} aria-hidden="true" /> : null}
    </div>
  );
}

export function PulseQueueModal({
  isOpen,
  onClose,
  playlist,
  currentIndex,
  lang,
  onPlayTrack,
  onRemoveTrack,
  onMoveTrack,
}: PulseQueueModalProps) {
  // Строка играющего трека монтируется уже после открытия окна (Modal рисует содержимое на следующем кадре),
  // поэтому прокрутку делаем в ref-колбэке строки, а не в эффекте по isOpen. Крутим только список окна
  // (scrollIntoView дёргал бы ещё и страницу под ним).
  const centerCurrentRow = useCallback((row: HTMLDivElement | null) => {
    const scroller = row?.closest<HTMLElement>('.overflow-y-auto');
    if (!row || !scroller) return;
    const center = () => {
      if (!row.isConnected) return;
      const rowRect = row.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      // Играющий трек — вверху списка, сразу под шапкой окна (её высота = верхний отступ области прокрутки).
      scroller.scrollTop += rowRect.top - scrollerRect.top - (parseFloat(getComputedStyle(scroller).paddingTop) || 0);
    };
    center();
    requestAnimationFrame(center);
  }, []);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={lang?.pulse_queue_title || 'Очередь воспроизведения'}
      width="md"
    >
      <div className="flex flex-col gap-3">
        {playlist.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-zinc-400">
            <Icon name="IC-list-ul" className="mb-2 h-12 w-12 fill-zinc-600" />
            <p className="text-sm font-medium">{lang?.pulse_queue_empty || 'Очередь воспроизведения пуста'}</p>
          </div>
        ) : (
          <QueueList
            centerCurrentRow={centerCurrentRow}
            currentIndex={currentIndex}
            lang={lang}
            onMoveTrack={onMoveTrack}
            onPlayTrack={onPlayTrack}
            onRemoveTrack={onRemoveTrack}
            playlist={playlist}
          />
        )}
      </div>
    </Modal>
  );
}
