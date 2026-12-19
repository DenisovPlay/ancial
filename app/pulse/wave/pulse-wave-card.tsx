'use client';

import { useEffect, useRef, useState } from 'react';

import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { cn } from '../../lib/cn';
import { saveWavePrefs, usePulseWavePrefs } from './use-pulse-wave';
import { wavePickPrefs, WAVE_PICKS, type WavePick } from './wave-picks';
import WavePickReel, { wavePickWidth } from './wave-pick-reel';
import { summarizeWave, type PulseWavePrefs } from './wave-utils';
import WaveBackdrop from './wave-backdrop';
import { waveFont } from './wave-font';

const WAVE_LAYOUT = 'grid w-full max-w-screen-2xl min-w-0 items-center lg:grid-cols-[max-content_minmax(0,1fr)] lg:gap-6';
const WAVE_HERO = 'relative flex min-h-36 min-w-0 items-center justify-center text-center sm:min-h-44 lg:min-h-48 lg:justify-start lg:text-left';
const WAVE_PLAY = 'grid size-13 shrink-0 place-items-center rounded-full sm:size-14 lg:size-16';
const WAVE_TITLE = 'text-7xl leading-[0.85] font-black tracking-tight uppercase italic sm:text-8xl';

function WaveSkeleton({ title, pickName }: { title: string; pickName: (pick: WavePick) => string }) {
  return (
    <div aria-hidden className={cn(WAVE_LAYOUT, 'motion-safe:animate-pulse')}>
      <div className={WAVE_HERO}>
        <div className="flex items-center gap-3 lg:gap-6">
          <span className={cn(WAVE_PLAY, 'bg-white/10')} />
          <span className={cn(waveFont.className, WAVE_TITLE, 'relative text-transparent before:absolute before:inset-x-0 before:inset-y-[12%] before:rounded-2xl before:bg-white/10')}>{title}</span>
        </div>
      </div>
      <div className="flex min-w-0 gap-3 overflow-hidden pt-6 pb-3 lg:gap-6 lg:[mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]">
        {WAVE_PICKS.map((pick) => (
          <div key={`${pick.kind}:${pick.value}`} className={cn('flex shrink-0 flex-col items-center gap-1.5 text-center', wavePickWidth(pick))}>
            <span className="size-14 rounded-2xl bg-white/10 lg:size-16" />
            <span className="relative line-clamp-2 min-w-10 text-sm leading-tight text-transparent before:absolute before:inset-x-0 before:top-1/2 before:h-2 before:-translate-y-1/2 before:rounded-full before:bg-white/10 lg:text-[15px]">{pickName(pick)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PulseWaveCard({ pageTone }: { pageTone: string | null }) {
  const { isAuthenticated, isLoading, lang } = useAuth();
  const { showNote } = useNotification();
  const { wave } = usePulseWavePrefs();
  const { currentCollectionId, currentTrackObj, isPlaying, startWave, togglePlay } = usePulsePlayer();
  const [isStarting, setIsStarting] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const startPending = useRef(false);
  const heroRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = heroRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [isAuthenticated, isLoading]);

  const label = (prefs: PulseWavePrefs) => summarizeWave(prefs, (group, id) => {
    if (group === 'mood') return lang?.[`pulse_mood_${id}`] || id;
    if (group === 'lang') return lang?.[`pulse_wave_lang_${id}`] || id;
    return lang?.[`pulse_wave_character_${id}`] || id;
  });
  const choiceName = (pick: WavePick) => pick.kind === 'genre'
    ? lang?.[pick.labelKey] || pick.value
    : lang?.[`${pick.kind === 'mood' ? 'pulse_mood' : `pulse_wave_${pick.kind}`}_${pick.value}`] || pick.value;
  const title = lang?.pulse_wave || 'Вейв';
  if (isLoading) return <WaveSkeleton title={title} pickName={choiceName} />;
  if (!isAuthenticated) return null;

  const isActive = currentCollectionId === 'wave';
  const isWavePlaying = isActive && isPlaying;

  const start = async (prefs: PulseWavePrefs, options: { save?: boolean; title?: string } = {}) => {
    if (startPending.current) return;
    startPending.current = true;
    setIsStarting(true);
    try {
      const current = options.save ? await saveWavePrefs(prefs) : prefs;
      if (!await startWave(options.title || label(current))) {
        showNote({ content: lang?.pulse_wave_empty || 'Не нашли треков под такие настройки', type: 'info', time: 5 });
      }
    } catch {
      showNote({ content: lang?.errorhappend || 'Произошла ошибка', type: 'error', time: 4 });
    } finally {
      startPending.current = false;
      setIsStarting(false);
    }
  };

  return (
    <>
      <section aria-labelledby="pulse-wave-title" className={WAVE_LAYOUT}>
        <div ref={heroRef} className={WAVE_HERO}>
          <WaveBackdrop
            variant="liquid"
            className="-z-10 lg:-left-12 lg:-right-40"
            live={isVisible}
            playing={Boolean(currentTrackObj) && isPlaying}
            pageTone={pageTone}
            mood={currentTrackObj?.mood ?? undefined}
            genre={currentTrackObj?.genre ?? undefined}
            trackKey={String(currentTrackObj?.sid ?? '')}
          />
          <h2 id="pulse-wave-title" className="relative min-w-0">
            <button
              type="button"
              aria-label={`${isWavePlaying ? (lang?.pulse_wave_pause || 'Пауза') : (lang?.pulse_wave_play || 'Включить')}: ${title}`}
              aria-busy={isStarting}
              disabled={isStarting}
              onClick={() => (isActive ? togglePlay() : void start(wave))}
              className="group/wave-play flex min-w-0 cursor-pointer appearance-none items-center gap-3 rounded-full border-0 bg-transparent p-0 [-webkit-tap-highlight-color:transparent] disabled:cursor-wait lg:gap-6"
            >
              <span
                aria-hidden
                className={cn(
                  WAVE_PLAY,
                  'bg-white text-black motion-safe:transition-transform motion-safe:duration-300',
                  !isStarting && 'motion-safe:group-hover/wave-play:scale-[1.025] motion-safe:group-active/wave-play:scale-[0.97]',
                )}
              >
                {isStarting ? (
                  <Icon name="IC-loader" className="size-7 animate-spin fill-current motion-reduce:animate-none" />
                ) : (
                  <Icon name={isWavePlaying ? 'IC-pause' : 'IC-play'} className="size-9 fill-current lg:size-10" />
                )}
              </span>
              {/* Keep the label out of the spinner and pointer transform layers. */}
              <span className={cn(waveFont.className, WAVE_TITLE, 'text-white [text-shadow:0_4px_6px_rgba(0,0,0,0.2)]')}>
                {title}
              </span>
            </button>
          </h2>
        </div>

        <WavePickReel
          wave={wave}
          busy={isStarting}
          title={lang?.pulse_wave_quick_picks || 'Подборки'}
          pickName={choiceName}
          onPick={(pick) => void start(wavePickPrefs(wave, pick), { save: true, title: choiceName(pick) })}
        />
      </section>
    </>
  );
}
