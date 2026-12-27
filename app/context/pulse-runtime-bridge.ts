import type { PulsePlayerContextValue } from './PulsePlayerContext';

type Intent = (player: PulsePlayerContextValue | undefined) => void;

// Feature components can render immediately. An action from an early click waits for
// the mounted engine rather than disappearing or replacing the page's React tree.
export function createPulseRuntimeBridge(load: () => boolean, reportError: (error: unknown) => void) {
  let intents: Intent[] = [];
  let active = true;
  let ready: PulsePlayerContextValue | undefined;

  const defer = <T,>(action: (player: PulsePlayerContextValue) => T, fallback: Awaited<T>) =>
    new Promise<Awaited<T>>((resolve, reject) => {
      const intent: Intent = (player) => {
        if (!player) {
          resolve(fallback);
          return;
        }
        try {
          Promise.resolve(action(player)).then(resolve, reject);
        } catch (error) {
          reject(error);
        }
      };
      if (ready) intent(ready);
      else if (active && load()) intents.push(intent);
      else intent(undefined);
    });

  const run = (action: (player: PulsePlayerContextValue) => void) => {
    void defer(action, undefined).catch(reportError);
  };

  const pending: PulsePlayerContextValue = {
    currentCollectionId: '0',
    currentSongId: 0,
    currentTrackObj: null,
    isOpen: false,
    isPlaying: false,
    mode: 'mini',
    repeatMode: 'none',
    playlist: [],
    currentIndex: 0,
    listenAlongHostId: 0,
    listenAlongListeners: [],
    closePlayer: () => {},
    openAddToPlaylist: (...args) => run((p) => p.openAddToPlaylist(...args)),
    openBlockedTrackModal: () => run((p) => p.openBlockedTrackModal()),
    playArtistPlaylist: (...args) => defer((p) => p.playArtistPlaylist(...args), undefined),
    playDownloadedTracks: (...args) => defer((p) => p.playDownloadedTracks(...args), undefined),
    playGenlist: (...args) => defer((p) => p.playGenlist(...args), undefined),
    playNextTrack: (...args) => defer((p) => p.playNextTrack(...args), undefined),
    playPlaylist: (...args) => defer((p) => p.playPlaylist(...args), undefined),
    playTrack: (...args) => defer((p) => p.playTrack(...args), undefined),
    startRadio: (...args) => defer((p) => p.startRadio(...args), undefined),
    startWave: (...args) => defer<Promise<boolean>>((p) => p.startWave(...args), false),
    startArtistWave: (...args) => defer<Promise<boolean>>((p) => p.startArtistWave(...args), false),
    setMode: (...args) => run((p) => p.setMode(...args)),
    togglePlay: () => run((p) => p.togglePlay()),
    toggleRepeatMode: () => run((p) => p.toggleRepeatMode()),
    playQueueTrack: (...args) => run((p) => p.playQueueTrack(...args)),
    removeQueueTrack: (...args) => run((p) => p.removeQueueTrack(...args)),
    moveQueueTrack: (...args) => run((p) => p.moveQueueTrack(...args)),
    joinListenAlong: (...args) => run((p) => p.joinListenAlong(...args)),
    leaveListenAlong: () => {},
    transferPlaybackHere: () => run((p) => p.transferPlaybackHere()),
  };

  const settle = (player?: PulsePlayerContextValue) => {
    ready = player;
    const batch = intents;
    intents = [];
    for (const intent of batch) intent(player);
  };

  return {
    pending,
    settle,
    activate: () => { active = true; },
    deactivate: () => { active = false; settle(); },
  };
}
