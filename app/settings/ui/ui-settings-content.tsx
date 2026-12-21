'use client';

import Link from "@/app/components/app-link";
import { useMemo, useSyncExternalStore } from 'react';
import { useNotification } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { SettingsItem } from '../../components/settings-item';
import SettingSelect from '../../components/setting-select';
import SelectDropdown from '../../components/select-dropdown';
import { LiquidSegmented } from '../../components/liquid-segmented';
import { Switch as LiquidSwitch } from '../../components/switch';
import AppImage from '../../components/app-image';
import { AncialAPI } from '../../lib/api-v2';
import { cn } from '../../lib/cn';
import { availableLocales, loadLocaleDict, type SupportedLang } from '../../locales';
import {
  APPEARANCE_CHANGE_EVENT,
  APPEARANCE_STORAGE_KEY,
  cloneAppearance,
  applyAppearance,
  parseAppearanceSettings,
  saveAppearance,
  type AppearanceSettings,
  type GlassPreset,
  type LyricsSetting,
  type MotionToggle,
  type PulseColorSetting,
  type ScrollHideSetting,
  type TooltipMotion,
} from '../../lib/appearance';
import Icon from '../../components/svg-icon';

type Lang = Record<string, string> | null | undefined;

const PRESETS: Exclude<GlassPreset, 'custom'>[] = ['off', 'lite', 'full', 'auto'];

function subscribeAppearance(onChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === APPEARANCE_STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(APPEARANCE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(APPEARANCE_CHANGE_EVENT, onChange);
  };
}

/** Строка из localStorage — стабильный снимок для useSyncExternalStore; разбор — в useMemo. */
function readStoredAppearance(): string {
  try {
    return window.localStorage.getItem(APPEARANCE_STORAGE_KEY) ?? `legacy:${window.localStorage.getItem('zypo_glass_mode') ?? ''}`;
  } catch {
    return '';
  }
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <LiquidSwitch checked={checked} onChange={onChange} ariaLabel={label} tone="cyan" />;
}

/** Превью всех ролей стекла поверх картинки: меняется вместе с настройками. */
function GlassPreview({ lang }: { lang: Lang }) {
  return (
    <div className="relative flex w-full select-none flex-wrap items-stretch gap-3 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-950 p-3">
      <AppImage
        src="/img/backgrounds/bg.webp"
        alt=""
        fill
        sizes="(max-width: 768px) 100vw, 768px"
        skeleton={false}
        className="pointer-events-none object-cover"
        draggable={false}
      />

      {/* Дропдаун */}
      <div className="glass-menu relative flex w-32 flex-col self-start rounded-3xl border border-zinc-600/30 p-1.5 text-xs text-zinc-200 shadow-xl">
        {[lang?.appearance_preview_menu_1 || 'Профиль', lang?.appearance_preview_menu_2 || 'Настройки', lang?.appearance_preview_menu_3 || 'Выйти'].map((item) => (
          <span key={item} className="rounded-full px-3 py-1.5">{item}</span>
        ))}
      </div>

      {/* Поиск и навигация */}
      <div className="relative flex flex-col items-start gap-3">
        <div className="glass-input flex h-9 w-36 items-center gap-1.5 rounded-full border border-zinc-600/30 px-3 text-xs text-zinc-400">
          <Icon name="IC-search" className="h-4 w-4 fill-current" />
          {lang?.appearance_preview_input || 'Поиск'}
        </div>
        <div className="glass-nav flex items-center gap-1.5 rounded-full border border-zinc-600/30 p-1.5 shadow-xl">
          {(['IC-home', 'IC-feed', 'IC-settings'] as const).map((icon, index) => (
            <span key={icon} className={cn('flex h-9 w-9 items-center justify-center rounded-full', index === 0 && 'bg-white/10')}>
              <Icon name={icon} className="h-5 w-5 fill-white" />
            </span>
          ))}
        </div>
      </div>

      {/* Модалка поверх затемнения: занимает остаток строки, на телефоне — отдельной строкой */}
      <div className="glass-overlay relative flex min-w-44 flex-1 items-center justify-center rounded-3xl p-3">
        <div className="glass-panel flex w-full max-w-48 flex-col gap-1.5 rounded-3xl border border-zinc-600/30 p-3 text-xs text-zinc-200 shadow-xl">
          <span className="font-semibold text-white">{lang?.appearance_preview_panel || 'Панель'}</span>
          <span className="text-zinc-400">{lang?.appearance_preview_panel_text || 'Модалки, шторки, карточки'}</span>
        </div>
      </div>
    </div>
  );
}

export default function UiSettingsContent() {
  const { showNote } = useNotification();
  const { isAuthenticated, lang, langCode, setLanguage } = useAuth();

  const stored = useSyncExternalStore(subscribeAppearance, readStoredAppearance, () => null);
  const settings = useMemo<AppearanceSettings>(
    () => (stored?.startsWith('legacy:') ? parseAppearanceSettings(null, stored.slice(7) || null) : parseAppearanceSettings(stored || null)),
    [stored],
  );
  // Пресет «Авто» раскрывается под устройство — показываем его в подписи.
  // До гидратации снимок пустой (SSR не знает устройства) — не показываем ничего устройство-зависимого.
  const resolved = useMemo(() => (stored === null ? null : applyAppearance(settings, false)), [settings, stored]);

  const update = (mutate: (draft: AppearanceSettings) => void) => {
    const draft: AppearanceSettings = cloneAppearance(settings);
    mutate(draft);
    saveAppearance(draft);
  };

  const presetLabels = useMemo<Record<GlassPreset, string>>(() => ({
    off: lang?.glass_mode_off || 'Отключено',
    lite: lang?.glass_mode_lite || 'Лайт',
    full: lang?.glass_mode_full || 'Полное',
    auto: lang?.glass_mode_auto || 'Авто',
    custom: lang?.glass_mode_custom || 'Своё',
  }), [lang]);
  const presetOptions = useMemo(() => PRESETS.map(value => ({
    value,
    label: presetLabels[value],
    className: 'whitespace-nowrap text-[11px] min-[360px]:text-xs sm:text-sm',
  })), [presetLabels]);

  const presetDescription = (preset: GlassPreset) => ({
    off: lang?.glass_mode_off_desc || 'Размытие выключено для наилучшей производительности.',
    lite: lang?.glass_mode_lite_desc || 'Оптимизированное размытие для плавной работы.',
    full: lang?.glass_mode_full_desc || 'Максимальные эффекты размытия и полупрозрачности.',
    auto: `${lang?.glass_mode_auto_desc || 'Автоматическая настройка под мощность устройства.'} ${resolved ? `(${presetLabels[resolved.preset]})` : ''}`.trim(),
    custom: lang?.glass_mode_custom_desc || 'Ваши собственные значения размытия, прозрачности и насыщенности.',
  })[preset];

  const toggleOptions: { value: MotionToggle; label: string }[] = [
    { value: 'auto', label: lang?.motion_auto || 'Авто' },
    { value: 'on', label: lang?.motion_on || 'Включено' },
    { value: 'off', label: lang?.motion_off || 'Выключено' },
  ];

  const selectLanguage = async (nextValue: string) => {
    const selectedLang = nextValue as SupportedLang;
    setLanguage(selectedLang);
    try {
      if (isAuthenticated) {
        await AncialAPI.updateProfile<{ lang?: string }>({ lang: selectedLang });
      }
    } catch {
      const nextDict = await loadLocaleDict(selectedLang);
      showNote({ content: nextDict?.language_update_error || 'Ошибка при смене языка', type: 'error' });
    }
  };

  const preset = settings.glass.preset;

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-cyan-400/25 md:from-transparent via-transparent to-transparent">
      {/* Sticky Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings"
            className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.interface_settings || 'Интерфейс'}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        {/* Language Section */}
        <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
          <SettingsItem
            title={lang?.language || 'Язык'}
            iconBgClass="bg-red-500/10"
            icon={
              <Icon name="IC-globe" className="w-6 h-6 fill-red-500" />
            }
            rightContent={
              <SelectDropdown
                compact
                narrowMenu
                allowEmpty={false}
                searchable={false}
                className="w-44 sm:w-52 max-w-[55vw] shrink-0"
                value={langCode}
                onChange={selectLanguage}
                options={availableLocales.map((loc) => ({
                  value: loc.code,
                  label: loc.title,
                  prefix: loc.flag,
                }))}
              />
            }
          />
        </div>

        {/* Стекло */}
        <div className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/10">
              <Icon name="IC-full-mode" className="h-5 w-5 fill-cyan-400" />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="text-lg text-white">{lang?.glass_effects || 'Эффекты стекла'}</span>
              <span className="text-xs text-zinc-400">{presetDescription(preset)}</span>
            </div>
          </div>

          <GlassPreview lang={lang} />

          <LiquidSegmented<GlassPreset>
            options={presetOptions}
            value={stored === null ? null : preset}
            onChange={(value) => update((draft) => { draft.glass.preset = value; })}
            ariaLabel={lang?.glass_effects || 'Эффекты стекла'}
            fullWidth
          />
        </div>

        {/* Анимации */}
        <div className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-500/10">
              <Icon name="IC-app-bolt" className="h-5 w-5 fill-purple-400" />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="text-lg text-white">{lang?.motion_title || 'Анимации'}</span>
              <span className="text-xs text-zinc-400">{lang?.motion_desc || 'Эффекты при наведении, подсказки и анимация текста.'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-white">{lang?.motion_snow}</span>
            <Switch
              label={lang?.motion_snow || ''}
              checked={settings.motion.snow}
              onChange={(checked) => update((draft) => { draft.motion.snow = checked; })}
            />
          </div>
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.motion_nav || 'Отзывчивое меню'}
            options={toggleOptions}
            value={settings.motion.nav}
            onChange={(value) => update((draft) => { draft.motion.nav = value; })}
          />
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.motion_menu || 'Отзывчивые дропдауны'}
            options={toggleOptions}
            value={settings.motion.menu}
            onChange={(value) => update((draft) => { draft.motion.menu = value; })}
          />
          <SettingSelect<TooltipMotion>
            selectClassName="w-40 shrink-0"
            label={lang?.motion_tooltips || 'Подсказки'}
            options={[
              { value: 'auto', label: lang?.motion_auto || 'Авто' },
              { value: 'smooth', label: lang?.motion_smooth || 'Плавно' },
              { value: 'instant', label: lang?.motion_instant || 'Мгновенно' },
            ]}
            value={settings.motion.tooltips}
            onChange={(value) => update((draft) => { draft.motion.tooltips = value; })}
          />
          <SettingSelect
            selectClassName="w-40 shrink-0"
            label={lang?.motion_expand || 'Плавное раскрытие'}
            options={toggleOptions}
            value={settings.motion.expand}
            onChange={(value) => update((draft) => { draft.motion.expand = value; })}
          />
          <SettingSelect<PulseColorSetting>
            selectClassName="w-40 shrink-0"
            label={lang?.pulse_color || 'Цвет Pulse'}
            options={[
              { value: 'cover', label: lang?.pulse_color_cover || 'По обложке' },
              { value: 'mood', label: lang?.pulse_color_mood || 'По настроению' },
              { value: 'off', label: lang?.pulse_color_off || 'Не менять' },
            ]}
            value={settings.motion.pulseColor}
            onChange={(value) => update((draft) => { draft.motion.pulseColor = value; })}
          />
          <SettingSelect<ScrollHideSetting>
            selectClassName="w-40 shrink-0"
            label={lang?.motion_scrollhide || 'Прятать панели при прокрутке'}
            options={[
              { value: 'off', label: lang?.motion_off || 'Выключено' },
              { value: 'on', label: lang?.motion_on || 'Включено' },
            ]}
            value={settings.motion.scrollHide}
            onChange={(value) => update((draft) => { draft.motion.scrollHide = value; })}
          />
          <SettingSelect<LyricsSetting>
            selectClassName="w-40 shrink-0"
            label={lang?.motion_lyrics || 'Анимация текста'}
            options={[
              { value: 'auto', label: lang?.motion_auto || 'Авто' },
              { value: 'words', label: lang?.motion_lyrics_words || 'По словам' },
              { value: 'lines', label: lang?.motion_lyrics_lines || 'Построчно' },
            ]}
            value={settings.motion.lyrics}
            onChange={(value) => update((draft) => { draft.motion.lyrics = value; })}
          />
        </div>
      </div>
    </div>
  );
}
