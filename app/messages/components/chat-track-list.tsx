'use client';

import { useRouter } from 'next/navigation';

import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { useUserCountry } from '../../lib/user-geo';
import { PulseTrackRow, TracksPanelSkeleton } from '../../pulse/pulse-components';
import { usePulseTrackActions } from '../../pulse/use-pulse-track-actions';
import type { DialogMediaItem } from '../lib/use-dialog-media';
import { useTrackById } from '../lib/use-track-by-id';
import ChatSourceButton from './chat-source-button';

type Actions = ReturnType<typeof usePulseTrackActions>;

function ChatTrackRow({ actions, index, messageId, onOpenMessage, trackId }: {
  actions: Actions;
  index: number;
  messageId: number;
  onOpenMessage: (id: number) => void;
  trackId: number;
}) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { currentSongId, playTrack } = usePulsePlayer();
  const userCountry = useUserCountry();
  const { error, track } = useTrackById(trackId);

  if (error) return null;
  if (!track) return <TracksPanelSkeleton rows={1} />;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="min-w-0 flex-1">
        <PulseTrackRow
          currentSongId={currentSongId}
          isAuthenticated={isAuthenticated}
          onAddToPlaylist={actions.openAddTrackToPlaylist}
          onCopyTrackLink={actions.copyTrackLink}
          onOpenArtist={(artistId) => router.push(`/pulse/artist/${encodeURIComponent(artistId)}`)}
          onPlayTrack={(nextTrack) => void playTrack(nextTrack.sid ?? 0)}
          onQueueTrackNext={(id) => actions.playNextTrack(id)}
          onReportTrack={actions.reportTrack}
          track={track}
          trackIndex={index}
          user={user}
          userCountry={userCountry}
        />
      </div>
      <ChatSourceButton messageId={messageId} onOpenMessage={onOpenMessage} />
    </div>
  );
}

/**
 * Треки из переписки — тем же компонентом строки, что в плейлистах Pulse (лайк/свайп, меню, «следующим», радио).
 * Без своей карточки: окно «Информация о чате» уже карточка, вложенный блок только удваивал бы рамки и отступы.
 * Хуки действий монтируются только когда экран открыт.
 */
export default function ChatTrackList({ items, onOpenMessage }: {
  items: DialogMediaItem[];
  onOpenMessage: (id: number) => void;
}) {
  const actions = usePulseTrackActions();
  return (
    <>
      {items.map(({ message_id: messageId, track_id: trackId }, index) => trackId ? (
        <ChatTrackRow
          key={`${messageId}:${trackId}`}
          actions={actions}
          index={index}
          messageId={messageId}
          onOpenMessage={onOpenMessage}
          trackId={trackId}
        />
      ) : null)}
      {actions.modals}
    </>
  );
}
