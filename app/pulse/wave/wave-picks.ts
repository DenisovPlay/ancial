import { WAVE_PRESETS, type PulseWavePrefs, type WaveCharacter } from './wave-utils.ts';

export type WavePick =
  | { kind: 'preset'; value: keyof typeof WAVE_PRESETS; tone: string }
  | { kind: 'genre'; value: string; tone: string; labelKey: string }
  | { kind: 'mood'; value: string; tone: string }
  | { kind: 'character'; value: WaveCharacter; tone: string };

export const WAVE_PICKS: readonly WavePick[] = [
  { kind: 'character', value: 'familiar', tone: 'pink' },
  { kind: 'character', value: 'discover', tone: 'teal' },
  { kind: 'character', value: 'balanced', tone: 'indigo' },
  { kind: 'genre', value: 'Russian Rap', labelKey: 'pulse_wave_pick_russian_rap', tone: 'violet' },
  { kind: 'preset', value: 'morning', tone: 'amber' },
  { kind: 'genre', value: 'Dance', labelKey: 'pulse_wave_pick_dance', tone: 'teal' },
  { kind: 'mood', value: 'energetic', tone: 'pink' },
  { kind: 'genre', value: 'Rap', labelKey: 'pulse_wave_pick_rap', tone: 'indigo' },
  { kind: 'mood', value: 'funny', tone: 'amber' },
  { kind: 'preset', value: 'focus', tone: 'teal' },
  { kind: 'mood', value: 'chill', tone: 'violet' },
  { kind: 'preset', value: 'night', tone: 'indigo' },
  { kind: 'genre', value: 'Phonk', labelKey: 'pulse_wave_pick_phonk', tone: 'pink' },
  { kind: 'preset', value: 'commute', tone: 'teal' },
  { kind: 'mood', value: 'calm', tone: 'teal' },
  { kind: 'genre', value: 'Rock', labelKey: 'pulse_wave_pick_rock', tone: 'amber' },
  { kind: 'mood', value: 'dreamy', tone: 'indigo' },
  { kind: 'preset', value: 'workout', tone: 'pink' },
  { kind: 'genre', value: 'House', labelKey: 'pulse_wave_pick_house', tone: 'violet' },
  { kind: 'mood', value: 'happy', tone: 'amber' },
  { kind: 'genre', value: 'Lo-Fi', labelKey: 'pulse_wave_pick_lofi', tone: 'teal' },
  { kind: 'preset', value: 'evening', tone: 'amber' },
  { kind: 'mood', value: 'romantic', tone: 'pink' },
  { kind: 'genre', value: 'Electronic', labelKey: 'pulse_wave_pick_electronic', tone: 'indigo' },
];

export function wavePickPrefs(prefs: PulseWavePrefs, pick: WavePick): PulseWavePrefs {
  return {
    ...prefs,
    character: pick.kind === 'character' ? pick.value : prefs.character,
    genres: pick.kind === 'genre' ? [pick.value] : [],
    moods: pick.kind === 'mood' ? [pick.value] : pick.kind === 'preset' ? [...WAVE_PRESETS[pick.value]] : [],
    preset: pick.kind === 'preset' ? pick.value : null,
  };
}

export function matchesWavePick(prefs: PulseWavePrefs, pick: WavePick): boolean {
  const next = wavePickPrefs(prefs, pick);
  if (prefs.character !== next.character || prefs.preset !== next.preset) return false;
  const moods = new Set(prefs.moods);
  return prefs.genres[0] === next.genres[0]
    && prefs.genres.length === next.genres.length
    && prefs.moods.length === next.moods.length && next.moods.every(mood => moods.has(mood));
}

/** Rebase by whole copies so the visible items never jump when crossing the seam. */
export function loopWavePickOffset(left: number, cycleWidth: number): number {
  if (cycleWidth <= 0 || !Number.isFinite(left)) return left;
  if (left >= cycleWidth && left < cycleWidth * 2) return left;
  return cycleWidth + ((left % cycleWidth) + cycleWidth) % cycleWidth;
}
