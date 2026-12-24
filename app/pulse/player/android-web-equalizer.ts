type CapturableAudioElement = HTMLAudioElement & { captureStream(): MediaStream };

export function supportsAndroidWebEqualizer() {
  return typeof window !== 'undefined'
    && /Android/i.test(window.navigator.userAgent)
    && typeof window.AudioContext === 'function'
    && typeof (window.HTMLAudioElement?.prototype as Partial<CapturableAudioElement> | undefined)?.captureStream === 'function';
}

/**
 * Захват не забирает исходный выход у <audio>. Если контекст остановится или
 * поток ещё не готов после смены трека, звук можно сразу вернуть на этот выход.
 */
export function connectAndroidEqualizer(
  element: HTMLAudioElement,
  context: AudioContext,
  input: AudioNode,
  output: GainNode,
) {
  const stream = (element as CapturableAudioElement).captureStream();
  let track: MediaStreamTrack | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let enabled = false;
  let mutedByEqualizer = false;

  const routeAudio = () => {
    const processed = enabled && context.state === 'running'
      && source !== undefined && track?.readyState === 'live' && !track.muted
      && !element.paused && !element.ended && element.readyState >= 2
      && (!element.muted || mutedByEqualizer);

    output.gain.value = processed ? element.volume : 0;
    if (processed && !element.muted) {
      mutedByEqualizer = true;
      element.muted = true;
    } else if (!processed && mutedByEqualizer) {
      mutedByEqualizer = false;
      element.muted = false;
    }
  };

  const trackEvents = ['mute', 'unmute'] as const;
  const rebind = () => {
    const nextTrack = stream.getAudioTracks().find((candidate) => candidate.readyState === 'live');
    if (nextTrack !== track) {
      source?.disconnect();
      source = undefined;
      trackEvents.forEach((event) => track?.removeEventListener(event, routeAudio));
      track?.removeEventListener('ended', rebind);
      track = nextTrack;
      if (track) {
        trackEvents.forEach((event) => track?.addEventListener(event, routeAudio));
        track.addEventListener('ended', rebind);
        try {
          const nextSource = context.createMediaStreamSource(new MediaStream([track]));
          nextSource.connect(input);
          source = nextSource;
        } catch (error) {
          console.warn('Pulse could not connect captured Android audio', error);
        }
      }
    }
    routeAudio();
  };

  const audioEvents = ['playing', 'pause', 'emptied', 'ended', 'volumechange', 'error'] as const;
  audioEvents.forEach((event) => element.addEventListener(event, routeAudio));
  stream.addEventListener('addtrack', rebind);
  stream.addEventListener('removetrack', rebind);
  context.addEventListener('statechange', routeAudio);
  rebind();

  return {
    setEnabled(next: boolean) {
      enabled = next;
      routeAudio();
    },
    disconnect() {
      enabled = false;
      routeAudio();
      audioEvents.forEach((event) => element.removeEventListener(event, routeAudio));
      context.removeEventListener('statechange', routeAudio);
      stream.removeEventListener('addtrack', rebind);
      stream.removeEventListener('removetrack', rebind);
      trackEvents.forEach((event) => track?.removeEventListener(event, routeAudio));
      track?.removeEventListener('ended', rebind);
      source?.disconnect();
      stream.getTracks().forEach((currentTrack) => currentTrack.stop());
    },
  };
}
