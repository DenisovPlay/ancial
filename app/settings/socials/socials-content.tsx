'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { getAuthToken } from '../../lib/cache-helpers';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { SITE_URL } from '../../config';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { loadScript } from '../../lib/load-script';
import { IS_NATIVE_APP } from '../../lib/platform';
import { OAUTH_CANCELLED } from '../../lib/oauth-login';
import { useAppearanceMotion } from '../../lib/use-appearance';
import { cn } from '../../lib/cn';
import { SkeletonPage, SkeletonSettings } from '../../components/skeletons';
import { LoadingButton } from '../../components/loading-button';


/** Результат инициализации Яндекс ID (YaAuthSuggest). */
interface YandexAuthResult {
  extraData?: { error?: string } | null;
}

/** Глобальный виджет YaAuthSuggest из Yandex SDK (подгружается как внешний скрипт). */
interface YandexAuthSuggest {
  init(
    clientConfig: { client_id: string; response_type: string; redirect_uri: string },
    oauthHost: string,
    widgetConfig: Record<string, unknown>
  ): Promise<{ handler: () => Promise<YandexAuthResult> }>;
}

export default function SocialsContent() {
  const router = useRouter();
  const { lang, user, isAuthenticated, isLoading: authLoading, checkAuth } = useAuth();
  const { showNote } = useNotification();

  const [isMounted, setIsMounted] = useState(false);
  const [tgWidgetKey, setTgWidgetKey] = useState(0);
  const [isUnlinkingTg, setIsUnlinkingTg] = useState(false);
  const [isUnlinkingYandex, setIsUnlinkingYandex] = useState(false);
  const [yandexLoading, setYandexLoading] = useState(true);
  const [yandexErrorText, setYandexErrorText] = useState<string | null>(null);
  const [nativeLinking, setNativeLinking] = useState<'yandex' | 'telegram' | null>(null);
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const expandMotion = useAppearanceMotion().expand;

  const tgInitializedRef = useRef(false);
  const yandexInitializedRef = useRef(false);

  // Set isMounted to true on client-side mount
  useEffect(() => {
    // Классический client-mount флаг: SSR-рендер и первый клиентский рендер
    // должны отличаться, иначе гидратация виджетов ломается.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
  }, []);

  // Reset Telegram initialization flag when tgWidgetKey forces a reload
  useEffect(() => {
    tgInitializedRef.current = false;
  }, [tgWidgetKey]);

  // Listen for postMessage from the popup windows (OAuth success)
  useEffect(() => {
    if (!isMounted) return;

    const handleMessage = (event: MessageEvent) => {
      // Validate origin to ensure it's from our frontend server (since oauth page is proxied)
      if (event.origin !== SITE_URL) return;

      if (event.data && event.data.type === 'oauth_success') {
        // Привязка идёт в текущей сессии — токен не передаётся, только обновляем данные пользователя.
        void checkAuth({ force: true });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isMounted, checkAuth]);

  // Redirect if not authenticated (client-side only)
  useEffect(() => {
    if (!isMounted || authLoading) return;
    if (!isAuthenticated) {
      router.push('/login?backurl=/settings/socials');
    }
  }, [isMounted, authLoading, isAuthenticated, router]);

  // Load Telegram Widget Script
  useEffect(() => {
    // Приложение: виджеты провайдеров работают только на домене сайта — там своя кнопка (linkInApp).
    if (!IS_NATIVE_APP && isMounted && !authLoading && isAuthenticated && user && !user.connected_telegram) {
      if (tgInitializedRef.current) return;
      const container = document.getElementById('telegram-widget-container');
      if (container) {
        tgInitializedRef.current = true;
        container.innerHTML = '';

        const token = getAuthToken();
        const origin = window.location.origin;
        const authUrl = `${SITE_URL}/api/V2/oauth/Telegram.php?action=connect&token=${encodeURIComponent(token)}&origin=${encodeURIComponent(origin)}`;

        const script = document.createElement('script');
        script.src = 'https://telegram.org/js/telegram-widget.js?22';
        script.async = true;
        script.setAttribute('data-telegram-login', 'ancialbot');
        script.setAttribute('data-size', 'large');
        script.setAttribute('data-userpic', 'false');
        script.setAttribute('data-radius', '30');
        script.setAttribute('data-auth-url', authUrl);
        script.setAttribute('data-request-access', 'write');
        container.appendChild(script);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- узкие deps: реинициализация Telegram-виджета только при смене статуса подключения
  }, [isMounted, authLoading, isAuthenticated, user?.connected_telegram, tgWidgetKey]);

  // Load Yandex Suggest Script
  useEffect(() => {
    let active = true;
    if (!IS_NATIVE_APP && isMounted && !authLoading && isAuthenticated && user && !user.connected_yacc) {
      if (yandexInitializedRef.current) return;
      yandexInitializedRef.current = true;
      setYandexLoading(true);
      loadScript('https://yastatic.net/s3/passport-sdk/autofill/v1/sdk-suggest-with-polyfills-latest.js')
        .then(() => {
          if (!active) return;
          const yandexBtn = document.getElementById('yandexbutton');
          if (!yandexBtn) return;

          yandexBtn.innerHTML = '';
          setYandexLoading(false);

          const token = getAuthToken();
          const origin = window.location.origin;
          const redirectUri = `${SITE_URL}/api/V2/oauth/Yandex.php?action=connect&token=${encodeURIComponent(token)}&origin=${encodeURIComponent(origin)}`;

          const YaAuthSuggest = (window as { YaAuthSuggest?: YandexAuthSuggest }).YaAuthSuggest;
          if (YaAuthSuggest) {
            YaAuthSuggest.init(
              {
                client_id: 'b9cad7a054c14c518c94de0183c3f000',
                response_type: 'token',
                redirect_uri: redirectUri
              },
              `${SITE_URL}/api/V2/oauth/Yandex.php`,
              {
                view: 'button',
                parentId: 'yandexbutton',
                buttonView: 'main',
                buttonTheme: 'light',
                buttonSize: 'm',
                buttonBorderRadius: 0
              }
            )
              .then((result) => result.handler())
              .then((data) => {
                if (!active) return;
                const responseData = data?.extraData;
                if (!responseData?.error) {
                  showNote({
                    content: lang?.yandexconnected || 'Аккаунты связаны!',
                    type: 'success',
                    time: 5
                  });
                  checkAuth();
                } else {
                  showNote({
                    content: getApiMessage(responseData.error, lang, responseData.error),
                    type: 'error',
                    time: 5
                  });
                  setYandexErrorText(lang?.updatetryagain || 'Обновите страницу и попробуйте ещё раз');
                  yandexInitializedRef.current = false;
                }
              })
              .catch((err) => {
                console.error('Yandex Suggestion error:', err);
                if (active) {
                  yandexInitializedRef.current = false;
                }
              });
          }
        })
        .catch((err) => {
          console.error(err);
          if (active) {
            setYandexLoading(false);
            yandexInitializedRef.current = false;
          }
        });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- узкие deps: реинициализация Яндекс-виджета только при смене статуса подключения
  }, [isMounted, authLoading, isAuthenticated, user?.connected_yacc, lang, checkAuth, showNote]);

  const handleDisconnectTelegram = async () => {
    if (isUnlinkingTg) return;
    setIsUnlinkingTg(true);
    try {
      const response = await AncialAPI.disconnectTelegram();
      showNote({
        content: getApiMessage(response.message, lang, lang?.telegramdiscon || 'Аккаунт Telegram отвязан'),
        type: 'success',
        time: 5
      });
      await checkAuth();
      setTgWidgetKey(prev => prev + 1);
    } catch (error) {
      console.error(error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, lang?.errorhappend || 'Произошла ошибка...'),
        type: 'error',
        time: 5
      });
    } finally {
      setIsUnlinkingTg(false);
    }
  };

  const handleDisconnectYandex = async () => {
    if (isUnlinkingYandex) return;
    setIsUnlinkingYandex(true);
    try {
      const response = await AncialAPI.disconnectYandex();
      showNote({
        content: getApiMessage(response.message, lang, lang?.yandexdiscon || 'Yandex отвязан!'),
        type: 'success',
        time: 5
      });
      await checkAuth();
      yandexInitializedRef.current = false;
    } catch (error) {
      console.error(error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, lang?.errorhappend || 'Произошла ошибка...'),
        type: 'error',
        time: 5
      });
    } finally {
      setIsUnlinkingYandex(false);
    }
  };

  // Memoize static containers to prevent React from unmounting/updating them
  // Приложение: провайдер в системном браузере, возврат по cc.zypo.app://oauth, привязка — app_connect.
  const linkInApp = async (provider: 'yandex' | 'telegram') => {
    if (nativeLinking) return;
    setNativeLinking(provider);
    try {
      const { startNativeOAuth } = await import('../../lib/native-oauth');
      const payload = await startNativeOAuth(provider);
      const result = await AncialAPI.oauthConnectResponse(provider, payload);
      if (result.success) {
        showNote({ content: getApiMessage(result.data?.message, lang, lang?.yandexconnected || 'Аккаунты связаны!'), type: 'success', time: 5 });
        await checkAuth();
      } else {
        showNote({ content: getApiMessage(result.error, lang, lang?.errorhappend || 'Произошла ошибка'), type: 'error', time: 5 });
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code !== OAUTH_CANCELLED) {
        showNote({ content: getApiMessage(code, lang, lang?.server_connection_error || 'Ошибка соединения с сервером'), type: 'error', time: 5 });
      }
    } finally {
      setNativeLinking(null);
    }
  };

  const renderLinkButton = (provider: 'yandex' | 'telegram') => (
    <LoadingButton
      onClick={() => void linkInApp(provider)}
      loading={nativeLinking === provider}
      disabled={nativeLinking !== null}
      className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 disabled:opacity-50 text-zinc-100 rounded-full w-full shadow font-medium"
    >
      {lang?.app_link_account || 'Привязать'}
    </LoadingButton>
  );

  const telegramContainer = useMemo(() => {
    return <div id="telegram-widget-container" className="flex justify-center items-center min-h-[40px] w-full" />;
  }, []);

  const yandexContainer = useMemo(() => {
    return <div className="rounded-full h-9 overflow-hidden w-full flex items-center justify-center relative min-h-[36px]" id="yandexbutton" />;
  }, []);

  if (!isMounted || authLoading || !isAuthenticated || !user) {
    return (
      <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>
    );
  }

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-lime-400/25 md:from-transparent via-transparent to-transparent">
      {/* Sticky Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings"
            className="w-fit text-3xl font-extralight hover:text-zinc-300 duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.socialnetworks || 'Социальные сети'}
          </Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-3 w-full max-w-3xl px-3 lg:px-0">
        {/* Telegram Card */}
        <div className="border border-zinc-600/30 bg-zinc-900 w-full p-3 shadow rounded-3xl flex flex-col justify-between gap-3">
          {/* Connected State */}
          <div className={cn('flex flex-col justify-between gap-3 flex-grow', !user.connected_telegram && 'hidden')}>
            <div className="flex items-start gap-3 w-full">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                <AppImage
                  width={48}
                  height={48}
                  className="h-12 w-12 shrink-0 rounded-2xl bg-blue-600 p-2 object-contain"
                  pendingStyle={{ backgroundColor: 'transparent' }}
                  src="/img/socials/tg.png"
                  alt="Telegram logo"
                />
                <div className="rounded-full h-4 w-4 bg-green-500 flex items-center justify-center text-white duration-300 absolute -bottom-0.5 -right-0.5 shadow">
                  <Icon name="IC-check" className="h-3 w-3 fill-white" />
                </div>
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-base font-semibold text-white">Telegram</span>
                <span className="text-sm text-zinc-400">
                  {lang?.telegramconnected || 'Аккаунт Telegram подключён'}
                </span>
              </div>
            </div>
            <LoadingButton
              onClick={handleDisconnectTelegram}
              loading={isUnlinkingTg}
              className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 duration-300 active:scale-95 bg-zinc-800 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 disabled:opacity-50 text-zinc-200 rounded-full w-full font-medium"
            >
              {lang?.unlink || 'Отвязать'}
            </LoadingButton>
          </div>

          {/* Disconnected State */}
          <div className={cn('flex flex-col justify-between gap-3 flex-grow', user.connected_telegram && 'hidden')}>
            <div className="flex items-start gap-3 w-full">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                <AppImage
                  width={48}
                  height={48}
                  className="h-12 w-12 shrink-0 rounded-2xl bg-blue-600 p-2 object-contain"
                  pendingStyle={{ backgroundColor: 'transparent' }}
                  src="/img/socials/tg.png"
                  alt="Telegram logo"
                />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-base font-semibold text-white">Telegram</span>
                <span className="text-sm text-zinc-400">
                  {lang?.connecttelegram || 'Подключите аккаунт Telegram, чтобы ускорить вход.'}
                </span>
              </div>
            </div>
            {IS_NATIVE_APP ? renderLinkButton('telegram') : telegramContainer}
          </div>
        </div>

        {/* Yandex Card */}
        <div className="border border-zinc-600/30 bg-zinc-900 w-full p-3 shadow rounded-3xl flex flex-col justify-between gap-3">
          {/* Connected State */}
          <div className={cn('flex flex-col justify-between gap-3 flex-grow', !user.connected_yacc && 'hidden')}>
            <div className="flex items-start gap-3 w-full">
              <div className="relative rounded-2xl h-12 w-12 shrink-0 flex items-center justify-center">
                <AppImage width={48} height={48} src="/img/socials/yandexlogo.png" className="w-12 h-12 shrink-0 shadow rounded-2xl object-cover" alt="Yandex logo" />
                <div className="rounded-full h-4 w-4 bg-green-500 flex items-center justify-center text-white duration-300 absolute -bottom-0.5 -right-0.5 shadow">
                  <Icon name="IC-check" className="h-3 w-3 fill-white" />
                </div>
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-base font-semibold text-white">{lang?.oauth_yandex || 'Яндекс ID'}</span>
                <span className="text-sm text-zinc-400 break-words">
                  {user.connected_yacc}
                </span>
              </div>
            </div>
            <LoadingButton
              onClick={handleDisconnectYandex}
              loading={isUnlinkingYandex}
              className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 duration-300 active:scale-95 bg-zinc-800 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 disabled:opacity-50 text-zinc-200 rounded-full w-full font-medium"
            >
              {lang?.unlink || 'Отвязать'}
            </LoadingButton>
          </div>

          {/* Disconnected State */}
          <div className={cn('flex flex-col justify-between gap-3 flex-grow', user.connected_yacc && 'hidden')}>
            <div className="flex items-start gap-3 w-full">
              <div className="rounded-2xl h-12 w-12 shrink-0 flex items-center justify-center overflow-hidden">
                <AppImage width={48} height={48} src="/img/socials/yandexlogo.png" className="w-12 h-12 shrink-0 shadow rounded-2xl object-cover" alt="Yandex logo" />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-base font-semibold text-white">{lang?.oauth_yandex || 'Яндекс ID'}</span>
                <span className="text-sm text-zinc-400">
                  {lang?.connyandextover || 'Подключите аккаунт Яндекс, чтобы подтвердить свою почту и телефон.'}
                </span>
                <span id="moreinfoyandex" className="text-xs text-zinc-500">
                  {lang?.socialnetworksdesc2 || 'Здесь вы можете подключить свой Yandex для более быстрого входа. Для этого нажмите на кнопку ниже!'}
                </span>
              </div>
            </div>

            {yandexErrorText && (
              <span className="text-sm text-red-400 text-center">
                {yandexErrorText}
              </span>
            )}

            <div className="w-full relative">
              {IS_NATIVE_APP ? renderLinkButton('yandex') : yandexContainer}
              {!IS_NATIVE_APP && yandexLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/90 rounded-full">
                  <Icon name="IC-loader" className="w-5 h-5 inline animate-spin fill-purple-500" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full max-w-3xl px-3 lg:px-0">
        <div className="bg-amber-500/10 text-amber-400 rounded-3xl w-full p-3 border border-zinc-600/30 flex flex-col">
          <button
            type="button"
            aria-expanded={isNoticeOpen}
            aria-controls="socials-149fz-details"
            onClick={() => setIsNoticeOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 text-left cursor-pointer rounded-3xl active:scale-[0.99] duration-300"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Icon name="IC-warning" className="w-6 h-6 shrink-0 fill-amber-400" />
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-semibold text-sm md:text-base text-amber-300">
                  {lang?.socials_149fz_title || 'Важная информация для пользователей из России'}
                </span>
                <span className="text-xs md:text-sm text-amber-400/80">
                  {lang?.socials_149fz_summary || 'Вход через Telegram больше не поддерживается по 149-ФЗ — доступна только привязка'}
                </span>
              </div>
            </div>
            <Icon
              name="IC-chevron-down"
              className={cn(
                'w-5 h-5 shrink-0 fill-amber-400 transition-transform duration-300',
                isNoticeOpen && 'rotate-180',
              )}
            />
          </button>

          <div
            id="socials-149fz-details"
            aria-hidden={!isNoticeOpen}
            inert={!isNoticeOpen}
            className={cn(
              'grid',
              expandMotion && 'transition-[grid-template-rows,opacity] duration-300 ease-in-out',
              isNoticeOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="pt-3 mt-3 border-t border-zinc-600/30 flex flex-col gap-3 text-sm font-light text-amber-400/90 leading-relaxed">
                <p>{lang?.socials_149fz_p1 || 'В соответствии с требованиями Федерального закона № 149-ФЗ, вход на сайт через иностранные мессенджеры и сервисы (в частности, через Telegram) больше не поддерживается.'}</p>
                <p>
                  <b className="font-semibold text-amber-300">{lang?.socials_149fz_p2_lead || 'Обращаем ваше внимание:'}</b>{' '}
                  {lang?.socials_149fz_p2 || 'вы по-прежнему можете привязать ваш Telegram-аккаунт в настройках профиля, однако использовать его для авторизации на сайте больше нельзя.'}
                </p>
                <p>{lang?.socials_149fz_p3 || 'Поскольку регистрация аккаунтов всегда осуществлялась иными способами, ваши данные в полной безопасности. Для входа, пожалуйста, используйте ваш номер телефона, почту или логин (подтверждение номера, как и прежде, осуществляется через сервисы Яндекса).'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
