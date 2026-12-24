'use client';

import { useState } from 'react';
import Link from '@/app/components/app-link';
import Icon from '../../../components/svg-icon';
import { LiquidSegmented } from '../../../components/liquid-segmented';
import { MOBILE_APP_DOWNLOAD_URL } from '../../../config';
import {
  AndroidPwaDiagram,
  ApkInstallDiagram,
  IosPwaDiagram,
  IpaInstallDiagram,
} from './install-diagrams';

type GuidePlatform = 'ios' | 'android';

const INLINE_LINK = 'text-blue-500 hover:text-blue-600 cursor-pointer transition-colors ease-[ease] duration-300';

export default function GuidesPage() {
  const [platform, setPlatform] = useState<GuidePlatform>('ios');

  return (
    <div className="flex flex-col justify-center items-center gap-3 py-3">
      <div className="flex flex-col w-full max-w-4xl pb-64">
        <h1 className="w-full text-2xl text-zinc-100 px-3 lg:px-0 font-bold">Как установить приложение?</h1>

        <span className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3">
          Zypo можно поставить как веб-приложение (<b>PWA</b>) прямо из браузера или как отдельную сборку — <b>APK</b> для Android и <b>IPA</b> для iPhone. Скачать нужный файл проще всего на{' '}
          <Link href="/app/mobile" className={INLINE_LINK}>странице загрузки приложения</Link>{' '}
          или в{' '}
          <a href={MOBILE_APP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className={INLINE_LINK}>GitHub Releases</a>.
        </span>

        <div className="px-3 pt-3 lg:px-0 w-full max-w-4xl">
          <div className="border border-zinc-600/30 p-3 bg-blue-500/25 text-blue-500 shadow rounded-3xl flex items-center w-full gap-3">
            <Icon name="IC-warning" className="w-8 h-8 fill-blue-500 shrink-0" />
            <span className="text-sm lg:text-base w-full">
              <b>PWA</b> работает везде и обновляется само. <b>APK</b> и <b>IPA</b> — полноценные сборки (на Android есть нативные push-уведомления; на iOS-сборке пуши недоступны, а IPA ставится без подписи).
            </span>
          </div>
        </div>

        <div className="px-3 pt-3 lg:px-0">
          <LiquidSegmented<GuidePlatform>
            value={platform}
            onChange={setPlatform}
            ariaLabel="Платформа"
            options={[
              { value: 'ios', label: 'iPhone', className: 'px-4 text-sm font-semibold' },
              { value: 'android', label: 'Android', className: 'px-4 text-sm font-semibold' },
            ]}
          />
        </div>

        {platform === 'ios' ? (
          <div key="ios" className="flex flex-col animate-opacity-fade-in [animation-duration:250ms]">
            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
              <span><b className="text-blue-500">IPA-файл</b> (отдельное приложение)</span>
              <span>1. Откройте <Link href="/app/mobile" className={INLINE_LINK}>страницу загрузки</Link> и скачайте файл <b>Zypo-*.ipa</b>.</span>
              <span>2. Подпишите и установите его своим сертификатом через <b>AltStore</b>, <b>Sideloadly</b> или <b>TrollStore</b>.</span>
              <span>3. Если iOS спросит, перейдите в <b>Настройки → Основные → VPN и управление устройством</b> и нажмите «Доверять».</span>
              <IpaInstallDiagram />
              <span className="text-base text-zinc-400">
                С бесплатным Apple ID через AltStore/Sideloadly профиль нужно обновлять раз в 7 дней.
              </span>
            </div>

            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
              <span><b className="text-blue-500">PWA</b> через Safari</span>
              <span>1. Откройте Safari.</span>
              <span>2. Откройте Zypo.cc.</span>
              <span>3. Нажмите «Поделиться» внизу экрана.</span>
              <span>4. Выберите пункт «На экран „Домой“».</span>
              <IosPwaDiagram />
              <span>Готово — иконка Zypo появится на домашнем экране и будет обновляться сама.</span>
            </div>
          </div>
        ) : (
          <div key="android" className="flex flex-col animate-opacity-fade-in [animation-duration:250ms]">
            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
              <span><b className="text-lime-500">APK-файл</b> (отдельное приложение)</span>
              <span>1. Откройте <Link href="/app/mobile" className={INLINE_LINK}>страницу загрузки</Link> и скачайте файл <b>Zypo-*.apk</b>.</span>
              <span>2. Откройте загруженный файл.</span>
              <span>3. Разрешите установку из этого источника, если Android спросит, и нажмите «Установить».</span>
              <ApkInstallDiagram />
              <span className="text-base text-zinc-400">
                Приложение само проверяет свежие версии на GitHub при запуске и предлагает обновиться.
              </span>
            </div>

            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
              <span><b className="text-lime-500">PWA</b> через Chrome</span>
              <span>1. Откройте Chrome.</span>
              <span>2. Откройте Zypo.cc.</span>
              <span>3. Нажмите «⋮» рядом с адресной строкой.</span>
              <span>4. Выберите пункт «Установить приложение» или «Добавить на главный экран».</span>
              <AndroidPwaDiagram />
              <span>Готово — Zypo появится на главном экране и будет обновляться автоматически.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
