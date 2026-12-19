/** Abort a browser preload and release the media element's resource, without touching the main player. */
export function clearAudioPreload(audio: Pick<HTMLAudioElement, 'hasAttribute' | 'removeAttribute' | 'load'> | null) {
  if (!audio?.hasAttribute('src')) return;
  audio.removeAttribute('src');
  audio.load();
}
