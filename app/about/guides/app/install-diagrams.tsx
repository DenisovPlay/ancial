'use client';

import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';

/** Минималистичная схема Safari на iPhone (нижняя панель → меню «На экран „Домой“»). */
export function IosPwaDiagram() {
  return (
    <div className="my-3 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
        <div className="flex h-10 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/80 px-3 text-sm text-zinc-300">
          zypo.cc
        </div>
        <div className="flex items-center justify-between px-3">
          <Icon name="IC-chevron-left" className="h-5 w-5 fill-zinc-600" />
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full">
            <span
              aria-hidden="true"
              className="guide-step-a absolute inset-0 rounded-full bg-white/15 ring-1 ring-white/40"
            />
            <Icon name="IC-share" className="relative h-5 w-5 fill-white" />
          </div>
          <Icon name="IC-book" className="h-5 w-5 fill-zinc-600" />
        </div>
      </div>

      <div className="flex flex-col justify-center overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 text-sm">
        <div className="px-3 py-2 text-zinc-500">Скопировать</div>
        <div className="relative flex items-center justify-between px-3 py-2 font-medium text-white">
          <span
            aria-hidden="true"
            className="guide-step-b absolute inset-x-1.5 inset-y-0.5 rounded-full bg-white/12 ring-1 ring-white/30"
          />
          <span className="relative">На экран «Домой»</span>
          <Icon name="IC-plus" className="relative h-5 w-5 fill-white" />
        </div>
        <div className="px-3 py-2 text-zinc-500">В закладки</div>
      </div>
    </div>
  );
}

/** Минималистичная схема Chrome на Android (адресная строка ⋮ → «Добавить на гл. экран»). */
export function AndroidPwaDiagram() {
  return (
    <div className="my-3 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
        <div className="flex h-10 flex-1 items-center rounded-full border border-zinc-600/30 bg-zinc-800/80 px-3 text-sm text-zinc-300">
          zypo.cc
        </div>
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white">
          <span
            aria-hidden="true"
            className="guide-step-a absolute inset-0 rounded-full bg-white/15 ring-1 ring-white/40"
          />
          <span className="relative">⋮</span>
        </div>
      </div>

      <div className="flex flex-col justify-center overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 text-sm">
        <div className="px-3 py-2 text-zinc-500">Поделиться…</div>
        <div className="relative flex items-center justify-between px-3 py-2 font-medium text-white">
          <span
            aria-hidden="true"
            className="guide-step-b absolute inset-x-1.5 inset-y-0.5 rounded-full bg-white/12 ring-1 ring-white/30"
          />
          <span className="relative">Добавить на гл. экран</span>
          <Icon name="IC-download" className="relative h-5 w-5 fill-white" />
        </div>
        <div className="px-3 py-2 text-zinc-500">Версия для ПК</div>
      </div>
    </div>
  );
}

/** Минималистичная схема установки APK на Android. */
export function ApkInstallDiagram() {
  return (
    <div className="my-3 flex w-full max-w-sm flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-sm">
      <div className="guide-seq-1 flex items-center gap-3 px-1">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800">
          <Icon name="IC-download" className="h-5 w-5 fill-lime-500" />
        </span>
        <span className="font-medium text-white">Zypo-*.apk</span>
      </div>

      <div className="guide-seq-2 flex items-center justify-between gap-3 px-1">
        <span className="text-zinc-200">Разрешить установку</span>
        <span className="relative h-6 w-10 shrink-0 rounded-full bg-zinc-700">
          <span className="guide-toggle-fill absolute inset-0 rounded-full bg-lime-500" />
          <span className="guide-toggle-slide absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow" />
        </span>
      </div>

      <div className="guide-seq-3 flex items-center gap-3 px-1">
        <AppImage
          src="/img/zypo/logo-rounded.webp"
          alt="Zypo"
          width={36}
          height={36}
          skeleton={false}
          className="h-9 w-9 shrink-0 rounded-2xl border border-zinc-600/30"
        />
        <span className="font-medium text-white">Готово</span>
      </div>
    </div>
  );
}

/** Минималистичная схема установки IPA на iPhone. */
export function IpaInstallDiagram() {
  return (
    <div className="my-3 flex w-full max-w-sm flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-sm">
      <div className="guide-seq-1 flex items-center gap-3 px-1">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800">
          <Icon name="IC-download" className="h-5 w-5 fill-blue-500" />
        </span>
        <span className="font-medium text-white">Zypo-*.ipa</span>
      </div>

      <div className="guide-seq-2 flex flex-col px-1">
        <span className="font-medium text-white">Подпись сертификатом</span>
        <span className="text-xs text-zinc-400">AltStore · Sideloadly · TrollStore</span>
      </div>

      <div className="guide-seq-3 flex items-center gap-3 px-1">
        <AppImage
          src="/img/zypo/logo-rounded.webp"
          alt="Zypo"
          width={36}
          height={36}
          skeleton={false}
          className="h-9 w-9 shrink-0 rounded-2xl border border-zinc-600/30"
        />
        <span className="font-medium text-white">Готово</span>
      </div>
    </div>
  );
}
