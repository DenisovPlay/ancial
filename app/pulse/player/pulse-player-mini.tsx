'use client';

import { FavoriteIcon } from '../favorite-icon';

import { useLivePathname as usePathname } from '../../lib/use-live-pathname';
import { getNavDock, getServerNavDock, subscribeNavDock } from '../../lib/nav-dock';

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject, type TouchEventHandler, useSyncExternalStore } from 'react';

import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../pulse-image';
import { cn, formatPlaybackTime } from '../player/player-utils';
import { PulseRangeTrack } from './pulse-range-track';
import { usesPulseBottomPlayerOnDesktop } from './pulse-player-visibility';
import { usePulseTint } from './use-pulse-tint';
import { useIsListenFollower } from './listen-along';
import { useRemoteDevices } from './remote-devices';
import Icon from '../../components/svg-icon';

type ActiveSeekSlider = 'desktop' | 'mobile' | null;

type PulsePlayerMiniProps = {
  activeSeekSlider: ActiveSeekSlider;
  currentTime: number;
  desktopCurrentTimeLabelRef: RefObject<HTMLDivElement | null>;
  desktopSeekInputRef: RefObject<HTMLInputElement | null>;
  /** В слоте страницы (шапка чата): обычный поток вместо плавающей пилюли снизу, на ПК — компактнее. */
  docked: boolean;
  duration: number;
  isLiked: boolean;
  favoriteTrackId: number | string;
  isPlaying: boolean;
  isVisible: boolean;
  lang: Record<string, string> | null;
  nextArtist: string;
  nextArtwork: string;
  /** Настроения треков — для подкраски «по настроению». */
  nextMood?: string | null;
  playerMood?: string | null;
  prevMood?: string | null;
  nextTitle: string;
  onChangeVolume: (volume: number | string) => void;
  onToggleMute: () => void;
  onDesktopSeekCancel: () => void;
  onDesktopSeekChange: (value: number) => void;
  onDesktopSeekCommit: (value: number) => void;
  onDesktopSeekStart: () => void;
  onDesktopSeekSubmit: () => void;
  onLike: () => void;
  onNextTrack: () => void;
  onOpenFull: () => void;
  onPrevTrack: () => void;
  onTouchEnd: TouchEventHandler<HTMLDivElement>;
  onTouchMove: TouchEventHandler<HTMLDivElement>;
  onTouchStart: TouchEventHandler<HTMLDivElement>;
  onTogglePlay: () => void;
  playerArtist: string;
  playerArtwork: string;
  playerTitle: string;
  prevArtist: string;
  prevArtwork: string;
  prevTitle: string;
  seekValue: number;
  /** Кнопка лайка (только вошедшим): на ПК за названием, на телефоне рядом с play/pause */
  showLike: boolean;
  volume: number;
  volumeSliderRef: RefObject<HTMLInputElement | null>;
};

// disabled — для слушателя в совместном прослушивании: листать и перематывать может только хост.
const MINI_ICON_BUTTON = 'hidden shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent duration-300 hover:border-zinc-600/30 hover:bg-white/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100 disabled:hover:border-transparent disabled:hover:bg-transparent lg:flex';
const MINI_EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]';
// Слой цвета обложки: текущий, соседние и доли перетекания (--mini-tint-p/-n ставит setMiniSwipe в контексте плеера).
const TINT_STYLE: CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--tint-prev) calc(var(--mini-tint-p, 0) * 100%), color-mix(in srgb, var(--tint-next) calc(var(--mini-tint-n, 0) * 100%), var(--tint-cur)))',
  transition: 'background-color var(--mini-tint-ms, 500ms) ease-out, opacity 500ms ease-out',
};

// Листание свайпом: сдвиг и длительность — CSS-переменные оболочки (--mini-swipe-x, --mini-swipe-ms, --mini-w).
const SWIPE_TRANSITION = 'transform var(--mini-swipe-ms, 0ms) cubic-bezier(0.22, 1, 0.36, 1)';
const SLIDE_STYLE: CSSProperties = { transform: 'translate3d(var(--mini-swipe-x, 0px), 0, 0)', transition: SWIPE_TRANSITION, willChange: 'transform' };
// Соседние треки лежат в DOM заранее (обложки подгружены), но видны только пока идёт жест (--mini-peek): на широкой пилюле сдвига на ширину оболочки мало, чтобы убрать их из поля зрения.
const PEEK_VISIBILITY = 'var(--mini-peek, hidden)' as CSSProperties['visibility'];
const PREV_PEEK_STYLE: CSSProperties = { visibility: PEEK_VISIBILITY, transform: 'translate3d(calc(var(--mini-swipe-x, 0px) - var(--mini-w, 360px)), 0, 0)', transition: SWIPE_TRANSITION, willChange: 'transform' };
// Правый край области трека гаснет на время жеста (--mini-fade), чтобы приезжающий трек не накладывался на кнопки управления; на ПК не нужен.
const TRACK_FADE_STYLE: CSSProperties = { maskImage: 'linear-gradient(to right, #000 calc(100% - var(--mini-fade, 0px)), transparent)', WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - var(--mini-fade, 0px)), transparent)' };
const NEXT_PEEK_STYLE: CSSProperties = { visibility: PEEK_VISIBILITY, transform: 'translate3d(calc(var(--mini-swipe-x, 0px) + var(--mini-w, 360px)), 0, 0)', transition: SWIPE_TRANSITION, willChange: 'transform' };

const PHONE_QUERY = '(max-width: 1023px)';
function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
const readPhone = () => window.matchMedia(PHONE_QUERY).matches;

/** Prop-driven mini player presentation. Playback and gesture ownership stay in the provider. */
export function PulsePlayerMini({
  activeSeekSlider,
  currentTime,
  desktopCurrentTimeLabelRef,
  desktopSeekInputRef,
  docked,
  duration,
  isLiked,
  favoriteTrackId,
  isPlaying,
  isVisible,
  lang,
  nextArtist,
  nextArtwork,
  nextMood,
  nextTitle,
  onChangeVolume,
  onToggleMute,
  onDesktopSeekCancel,
  onDesktopSeekChange,
  onDesktopSeekCommit,
  onDesktopSeekStart,
  onDesktopSeekSubmit,
  onLike,
  onNextTrack,
  onOpenFull,
  onPrevTrack,
  onTouchEnd,
  onTouchMove,
  onTouchStart,
  onTogglePlay,
  playerArtist,
  playerArtwork,
  playerMood,
  playerTitle,
  prevArtist,
  prevArtwork,
  prevMood,
  prevTitle,
  seekValue,
  showLike,
  volume,
  volumeSliderRef,
}: PulsePlayerMiniProps) {
  // Тап по пилюле (кроме play) открывает full. Касание, сдвинувшее палец, — это жест (свайп вверх
  // или листание трека), и его click игнорируется: иначе после свайпа трека открылся бы full.
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef(false);
  const desktopSeekTime = activeSeekSlider === 'desktop' ? seekValue : currentTime;

  // ПК: нижний мини-плеер только в Pulse, на остальных страницах — вертикальный под навигацией.
  const usesDesktopRail = !usesPulseBottomPlayerOnDesktop(usePathname());
  // Телефон: есть место между пилюлями навигации — встаём туда (не в шапке чата).
  const navDockRaw = useSyncExternalStore(subscribeNavDock, getNavDock, getServerNavDock);
  const navDock = docked ? null : navDockRaw;
  // Телефон: геометрия задаётся всегда (и над навигацией тоже) — переезд в обе стороны анимируется одинаково.
  const isPhone = useSyncExternalStore(subscribePhone, readPhone, () => false);
  const isFollower = useIsListenFollower();
  const isMuted = volume <= 0;
  // Цвет подкраски по настройке «Цвет Pulse»: обложка, настроение или ничего.
  const curColor = usePulseTint(playerArtwork, playerMood);
  const prevColor = usePulseTint(prevArtwork, prevMood);
  const nextColor = usePulseTint(nextArtwork, nextMood);

  useEffect(() => {
    const slider = volumeSliderRef?.current;
    if (!slider) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onChangeVolume(Number.parseFloat(slider.value) + (event.deltaY < 0 ? 0.025 : -0.025));
    };

    slider.addEventListener('wheel', handleWheel, { passive: false });
    return () => slider.removeEventListener('wheel', handleWheel);
  }, [onChangeVolume, volumeSliderRef]);
  // Звук может идти на другом устройстве: тогда кнопки здесь — пульт, и об этом надо сказать.
  const devices = useRemoteDevices();
  const activeDevice = devices.isRemote ? devices.devices.find((device) => device.active) ?? null : null;
  // Содержимое пилюли едет за пальцем без перерисовки React: контекст пишет --mini-swipe-x/-ms прямо на оболочку.
  // Когда трек сменился, возвращаем на место до отрисовки (в том же кадре, без «мигания» старого трека).
  const shellRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    shellRef.current?.style.setProperty('--mini-swipe-ms', '0ms');
    shellRef.current?.style.setProperty('--mini-swipe-x', '0px');
    shellRef.current?.style.setProperty('--mini-peek', 'hidden');
    // Доли перетекания цвета тоже обнуляем (иначе после быстрых свайпов слой застревает на цвете «следующего»).
    shellRef.current?.style.setProperty('--mini-tint-n', '0');
    shellRef.current?.style.setProperty('--mini-tint-p', '0');
    shellRef.current?.style.setProperty('--mini-tint-ms', '500ms');
  }, [playerTitle, playerArtwork]);

  const shell = (
    <div
      id="NAVPmini"
      ref={shellRef}
      className={cn(
        'glass-input [--glass-sat:2] pulse-player-mini-shell relative flex w-full cursor-pointer touch-none items-center lg:cursor-auto gap-1 overflow-hidden rounded-full border border-zinc-600/30 lg:gap-3 lg:p-1 shadow',
        // Между пилюлями навигации: та же высота и отступ p-1, обложка — как кнопка навигации (56px).
        'max-lg:h-full max-lg:[transition:padding_400ms_cubic-bezier(0.32,0.72,0,1)]',
        navDock && 'p-1',
        // Прозрачность — на самой стеклянной пилюле: у предка она отключила бы backdrop-blur.
        docked ? cn(
          'transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0',
          MINI_EASE,
          isVisible ? 'opacity-100' : 'opacity-0',
        ) : 'duration-300',
      )}
      onTouchStart={(event) => {
        touchOriginRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        touchMovedRef.current = false;
        onTouchStart(event);
      }}
      onTouchMove={(event) => {
        const origin = touchOriginRef.current;
        if (origin && Math.hypot(event.touches[0].clientX - origin.x, event.touches[0].clientY - origin.y) > 10) {
          touchMovedRef.current = true;
        }
        onTouchMove(event);
      }}
      onTouchEnd={onTouchEnd}
      onClick={(event) => {
        if (window.innerWidth >= 1024 || touchMovedRef.current) return;
        if ((event.target as HTMLElement).closest('[data-mini-controls]')) return;
        onOpenFull();
      }}
    >
      {/* Слой цвета всегда в DOM: цвет «проявляется» и «гаснет» плавно (из/в прозрачный), а не появляется и исчезает рывком. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-50 starting:opacity-0"
        style={{ ...TINT_STYLE, '--tint-cur': curColor ?? 'transparent', '--tint-prev': prevColor ?? curColor ?? 'transparent', '--tint-next': nextColor ?? curColor ?? 'transparent' } as CSSProperties}
      />

      {/* Track Info Area: обложка + название/артист с каруселью на мобильных */}
      <div data-mini-track className="relative flex min-w-0 flex-1 items-center lg:basis-0" style={TRACK_FADE_STYLE}>
        {/* Предыдущий трек (подкладывается только во время свайпа) */}
        {prevArtwork ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center gap-1 lg:hidden"
            style={PREV_PEEK_STYLE}
          >
            <span className={cn('relative block h-10 w-10 shrink-0 overflow-hidden rounded-full bg-zinc-800 shadow transition-[width,height] duration-400 ease-[cubic-bezier(0.32,0.72,0,1)]', navDock && 'h-14 w-14')}>
              <PulseCoverImage alt="" className="rounded-full" sizes={PULSE_COVER_IMAGE_SIZES.miniPlayer} src={prevArtwork} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="w-full truncate text-sm text-white">{prevTitle}</span>
              <span className="w-full truncate text-xs text-zinc-300">{prevArtist}</span>
            </span>
          </div>
        ) : null}

        {/* Текущий трек */}
        <div
          className="relative z-10 flex min-w-0 flex-1 items-center gap-1 lg:flex-none lg:shrink-0 lg:gap-3"
          style={SLIDE_STYLE}
        >
          <button
            type="button"
            onClick={(event) => {
              // На телефоне тап обрабатывает вся пилюля (с защитой от свайпа), на ПК — только обложка.
              if (window.innerWidth < 1024) return;
              event.stopPropagation();
              onOpenFull();
            }}
            className={cn(
              'group relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full bg-zinc-800 shadow transition-[width,height,scale] duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-95',
              !docked && 'lg:h-14 lg:w-14',
              navDock && 'h-14 w-14',
            )}
          >
            <PulseCoverImage alt={playerTitle} className="rounded-full" sizes={PULSE_COVER_IMAGE_SIZES.miniPlayer} src={playerArtwork} />
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/80 opacity-0 transition-opacity ease-[ease] duration-300 group-hover:opacity-100">
              <Icon name="IC-full-mode" className={cn('h-6 w-6 fill-white', !docked && 'lg:h-7 lg:w-7')} />
            </div>
          </button>

          <div className="flex min-w-0 flex-initial flex-col lg:max-w-56 lg:flex-none">
            <span className={cn('w-full truncate text-sm font-medium text-white', !docked && 'lg:text-base')}>{playerTitle}</span>
            <span className={cn('flex w-full items-center gap-1.5 text-xs text-zinc-400', !docked && 'lg:text-sm')}>
              {activeDevice ? (
                <Icon
                  name={activeDevice.kind === 'mobile' ? 'IC-mobile' : 'IC-laptop'}
                  className="h-3.5 w-3.5 shrink-0 fill-purple-400"
                />
              ) : null}
              <span className="truncate">{activeDevice ? activeDevice.name || playerArtist : playerArtist}</span>
            </span>
          </div>

          {showLike ? (
            <button
              type="button"
              data-mini-controls
              aria-label={isLiked ? (lang?.pulse_unlike || 'Убрать из избранного') : (lang?.pulse_like || 'В избранное')}
              onClick={(event) => {
                event.stopPropagation();
                onLike();
              }}
              className="hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-white/10 active:scale-95 lg:flex"
            >
              <FavoriteIcon trackId={favoriteTrackId} liked={isLiked} size="h-6 w-6" likedClassName="fill-pink-400" />
            </button>
          ) : null}

        </div>

        {/* Следующий трек (подкладывается только во время свайпа) */}
        {nextArtwork ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center gap-1 lg:hidden"
            style={NEXT_PEEK_STYLE}
          >
            <span className={cn('relative block h-10 w-10 shrink-0 overflow-hidden rounded-full bg-zinc-800 shadow transition-[width,height] duration-400 ease-[cubic-bezier(0.32,0.72,0,1)]', navDock && 'h-14 w-14')}>
              <PulseCoverImage alt="" className="rounded-full" sizes={PULSE_COVER_IMAGE_SIZES.miniPlayer} src={nextArtwork} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="w-full truncate text-sm text-white">{nextTitle}</span>
              <span className="w-full truncate text-xs text-zinc-300">{nextArtist}</span>
            </span>
          </div>
        ) : null}
      </div>

      {/* Перемотка — только десктоп: таймкоды по бокам дорожки, моноширинно, чтобы не прыгали. */}
      <div className="hidden min-w-0 flex-[2] basis-0 items-center justify-center gap-3 lg:flex">
        <div ref={desktopCurrentTimeLabelRef} className="w-10 shrink-0 text-right text-xs tabular-nums text-zinc-400">
          {formatPlaybackTime(desktopSeekTime)}
        </div>
        <PulseRangeTrack
          className="max-w-md"
          disabled={isFollower}
          min={0}
          max={duration || 0}
          step="0.01"
          aria-label={lang?.pulse_seek || 'Перемотка'}
          value={desktopSeekTime}
          inputRef={desktopSeekInputRef}
          onPointerDown={onDesktopSeekStart}
          onPointerUp={onDesktopSeekSubmit}
          onPointerCancel={onDesktopSeekCancel}
          onLostPointerCapture={onDesktopSeekCancel}
          onValueChange={onDesktopSeekChange}
          onCommit={onDesktopSeekCommit}
        />
        <div className="w-10 shrink-0 text-xs tabular-nums text-zinc-400">{formatPlaybackTime(duration)}</div>
      </div>

      <div data-mini-controls className="relative z-20 flex shrink-0 items-center justify-end gap-1.5 lg:flex-1 lg:basis-0 lg:gap-3 lg:pr-1">
        <div className="hidden w-28 items-center gap-3 lg:flex">
          <button
            type="button"
            data-tip={
              devices.isRemote
                ? lang?.pulse_volume_remote || 'Громкость меняется на устройстве, где идёт звук'
                : isMuted
                  ? lang?.pulse_unmute || 'Включить звук'
                  : lang?.pulse_mute || 'Выключить звук'
            }
            aria-label={
              devices.isRemote
                ? lang?.pulse_volume_remote || 'Громкость меняется на устройстве, где идёт звук'
                : isMuted
                  ? lang?.pulse_unmute || 'Включить звук'
                  : lang?.pulse_mute || 'Выключить звук'
            }
            disabled={devices.isRemote}
            onClick={() => onToggleMute()}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-white/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 disabled:hover:border-transparent disabled:hover:bg-transparent"
          >
            <Icon
              name={isMuted ? 'IC-speaker-off' : 'IC-speaker'}
              className={cn('h-5 w-5 shrink-0 duration-300', isMuted ? 'fill-zinc-500' : 'fill-zinc-400')}
            />
          </button>
          <PulseRangeTrack
            min={0}
            max={1}
            step="0.005"
            aria-label={lang?.volume || 'Громкость'}
            disabled={devices.isRemote}
            value={volume}
            inputRef={volumeSliderRef}
            progressPercent={volume * 100}
            onValueChange={onChangeVolume}
          />
        </div>

        {/* Телефон: лайк рядом с play/pause (на ПК он стоит за названием) */}
      {showLike && !navDock ? (
        <button
          type="button"
          data-mini-controls
          aria-label={isLiked ? (lang?.pulse_unlike || 'Убрать из избранного') : (lang?.pulse_like || 'В избранное')}
          onClick={(event) => {
            event.stopPropagation();
            onLike();
          }}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform ease-[ease] duration-300 active:scale-95 lg:hidden"
        >
          <FavoriteIcon trackId={favoriteTrackId} liked={isLiked} size="h-6 w-6" likedClassName="fill-pink-400" />
        </button>
      ) : null}

        {/* prev/next — только десктоп; на телефонах треки листаются свайпом */}
        <button type="button" onClick={onPrevTrack} aria-label={lang?.pulse_prev_track || 'Предыдущий трек'} disabled={isFollower} className={cn(MINI_ICON_BUTTON, docked ? 'h-8 w-8' : 'h-10 w-10')}>
          <Icon name="IC-moveback" className={cn('fill-white', docked ? 'h-6 w-6' : 'h-7 w-7')} />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? (lang?.pulse_wave_pause || 'Пауза') : (lang?.pulse_wave_play || 'Включить')}
          className={cn(
            'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full duration-300 active:scale-95 lg:bg-[var(--play-tint,var(--color-purple-500))] lg:shadow lg:hover:brightness-110',
            !docked && 'lg:h-12 lg:w-12',
          )}
          style={{ '--play-tint': curColor ?? undefined } as CSSProperties}
        >
          <Icon name={isPlaying ? 'IC-pause' : 'IC-play'} className={cn('h-7 w-7 fill-white', docked ? 'lg:h-6 lg:w-6' : 'lg:h-8 lg:w-8')} />
        </button>

        <button type="button" onClick={onNextTrack} aria-label={lang?.pulse_next_track || 'Следующий трек'} disabled={isFollower} className={cn(MINI_ICON_BUTTON, docked ? 'h-8 w-8' : 'h-10 w-10')}>
          <Icon name="IC-moveforward" className={cn('fill-white', docked ? 'h-6 w-6' : 'h-7 w-7')} />
        </button>
      </div>
    </div>
  );

  if (docked) {
    // В шапке чата плеер мягко выплывает из-под строки шапки и уходит под неё же: при открытии чата,
    // старте и закрытии трека, переходе в full. Без клипа — жёсткий край резал пилюлю; вместо него
    // короткий сдвиг + лёгкий масштаб (здесь) и растворение (на пилюле).
    // Место в шапке держится и в скрытом состоянии, чтобы лента не прыгала.
    return (
      <div className={cn('pt-3 lg:pt-1.5', usesDesktopRail && 'lg:hidden')}>
        <div
          aria-hidden={!isVisible}
          className={cn(
            'pulse-player-mini-host relative flex origin-top transition-transform duration-500 motion-reduce:transition-none starting:-translate-y-6 starting:scale-95',
            MINI_EASE,
            isVisible ? 'pointer-events-auto translate-y-0 scale-100' : 'pointer-events-none -translate-y-6 scale-95',
          )}
        >
          {shell}
        </div>
      </div>
    );
  }

  // pulse-player-mini-host — адрес обёртки для CSS (прячется на оверлеях и в звонке). Раньше её искали через
  // `div:has(> .pulse-player-mini-shell)` под `body:has(…)`: такое правило заставляло браузер пересчитывать
  // стили всех div страницы при каждом изменении DOM (тик таймкода — раз в секунду).
  return (
    <div
      data-bottom-bar=""
      data-nav-docked={navDock ? '' : undefined}
      className={cn(
        // fixed, а не absolute внутри fixed-оверлея: на Android при скролле панель браузера меняет
        // высоту вьюпорта, и вложенный absolute догонял её рывком, а fixed у низа ведёт композитор.
        // starting: — выезд снизу и при монтировании уже видимым (выход из чата, где плеер был в шапке).
        // Скрытое положение — своя высота + bottom-16 + запас на тень: пилюля уходит за нижний край целиком
        // (200% от высоты обёртки не перекрывали отступ над навигацией). Уход быстрее появления.
        // ПК, мессенджер: нижний уезжает вниз, его место занимает вертикальный под навигацией.
        // Вертикальный не влез по высоте окна (data-pulse-rail-off) — нижний остаётся.
        usesDesktopRail && 'lg:[html:not([data-pulse-rail-off])_&]:pointer-events-none lg:[html:not([data-pulse-rail-off])_&]:!translate-y-[calc(100%_+_5rem)]',
        'pulse-player-mini-host fixed inset-x-0 bottom-16 z-[60] flex justify-center px-1.5 pb-2.5 transition-transform motion-reduce:transition-none starting:translate-y-[calc(100%_+_5rem)] lg:bottom-1.5 lg:justify-end lg:pb-1.5',
        MINI_EASE,
        isVisible
          ? 'pointer-events-auto translate-y-0 duration-500'
          : 'pointer-events-none translate-y-[calc(100%_+_5rem)] duration-300',
      )}
      style={isPhone && !docked ? {
        // Между пилюлями — свободное место навигации; иначе — полоса над навигацией (как bottom-16 + pb-2.5 + px-1.5).
        left: navDock ? navDock.left : 6,
        right: 'auto',
        width: navDock ? navDock.width : 'calc(100vw - 12px)',
        bottom: navDock ? navDock.bottom : 74,
        height: navDock ? navDock.height : 42,
        padding: 0,
        alignItems: 'center',
        zIndex: navDock ? 1601 : 60,
        transition: ['transform 400ms', 'translate 500ms', 'left 450ms', 'width 450ms', 'bottom 450ms', 'height 450ms']
          .map((item) => `${item} cubic-bezier(0.32,0.72,0,1)`).join(', '),
      } : undefined}
    >
      {shell}
    </div>
  );
}
