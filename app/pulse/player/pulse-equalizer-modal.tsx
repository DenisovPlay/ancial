'use client';

import { PulseRangeTrack } from './pulse-range-track';
import { PulseModal } from '../pulse-modal';
import { EQ_BANDS } from './use-equalizer';
import { MAX_CROSSFADE_SECONDS } from './use-crossfade';

type PulseEqualizerModalProps = {
  isOpen: boolean;
  onClose: () => void;
  eqGains: number[];
  onGainChange: (index: number, gain: number) => void;
  crossfadeSeconds: number;
  onCrossfadeChange: (seconds: number) => void;
  onReset: () => void;
  lang?: Record<string, string> | null;
};

function formatBandLabel(frequency: number) {
  if (frequency < 1000) return String(frequency);
  return `${(frequency / 1000).toFixed(1).replace('.0', '')}k`;
}

export function PulseEqualizerModal({
  isOpen,
  onClose,
  eqGains,
  onGainChange,
  crossfadeSeconds,
  onCrossfadeChange,
  onReset,
  lang,
}: PulseEqualizerModalProps) {
  const isDefault = eqGains.every((gain) => gain === 0) && crossfadeSeconds === 0;

  return (
    <PulseModal
      isOpen={isOpen}
      onClose={onClose}
      title={lang?.pulse_equalizer || 'Эквалайзер'}
    >
      <div className="flex w-full items-end justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/40 p-3">
        {EQ_BANDS.map((frequency, index) => {
          const gain = eqGains[index] ?? 0;

          return (
            <div key={frequency} className="flex min-w-0 flex-1 flex-col items-center gap-3">
              <span className="text-xs font-medium tabular-nums text-zinc-400">
                {gain > 0 ? '+' : ''}{gain}
              </span>

              {/* Поворот и длина заданы обёрткой. w-full у PulseRangeTrack берёт
                  высоту шкалы, независимо от ширины одной из пяти колонок. */}
              <div className="relative flex h-40 w-full items-center justify-center">
                <div className="absolute w-40 origin-center -rotate-90">
                  <PulseRangeTrack
                    vertical
                    progressPercent={((gain + 12) / 24) * 100}
                    min="-12"
                    max="12"
                    step="1"
                    aria-label={`${formatBandLabel(frequency)} Hz`}
                    value={gain}
                    onValueChange={(value) => onGainChange(index, value)}
                  />
                </div>
              </div>

              <span className="text-xs font-medium tabular-nums text-zinc-400">
                {formatBandLabel(frequency)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex w-full flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/40 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-zinc-200">
            {lang?.pulse_crossfade || 'Кроссфейд'}
          </span>
          <span className="text-xs font-medium tabular-nums text-zinc-400">
            {crossfadeSeconds > 0
              ? `${crossfadeSeconds} ${lang?.pulse_seconds_short || 'с'}`
              : (lang?.pulse_crossfade_off || 'Выкл')}
          </span>
        </div>
        <PulseRangeTrack
          progressPercent={(crossfadeSeconds / MAX_CROSSFADE_SECONDS) * 100}
          min="0"
          max={String(MAX_CROSSFADE_SECONDS)}
          step="1"
          aria-label={lang?.pulse_crossfade || 'Кроссфейд'}
          value={crossfadeSeconds}
          onValueChange={onCrossfadeChange}
        />
      </div>

      <button
        type="button"
        onClick={onReset}
        disabled={isDefault}
        className="flex w-full items-center justify-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-zinc-300 transition-[background-color,color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-zinc-800 disabled:hover:text-zinc-300 enabled:cursor-pointer"
      >
        {lang?.pulse_equalizer_reset || 'Сбросить настройки'}
      </button>
    </PulseModal>
  );
}
