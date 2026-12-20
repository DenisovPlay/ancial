'use client';

import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { useFirebaseMessaging, FIREBASE_CONFIG } from '../../lib/useFirebaseMessaging';
import Icon from '../../components/svg-icon';
import { LoadingButton } from '../../components/loading-button';
import NotificationPrefs from './notification-prefs';
import { IS_NATIVE_APP } from '../../lib/platform';
import { APP_VERSION } from '../../lib/app-version';

interface PushDevice {
  brand?: string;
  model?: string;
  os?: string;
  osver?: string;
  client?: string;
}

export default function NotificationsSettingsContent() {
  const router = useRouter();
  const { user, isAuthenticated, checkAuth, lang } = useAuth();
  const { showNote } = useNotification();
  const { messaging, error: firebaseError } = useFirebaseMessaging();

  const [pushDevice, setPushDevice] = useState<PushDevice | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const hasPush = Boolean(user?.pushsid && user.pushsid !== '0');

  useEffect(() => {
    if (user?.pushdevice) {
      try {
        const device = typeof user.pushdevice === 'string'
          ? JSON.parse(user.pushdevice)
          : user.pushdevice;
        // Десериализация пропа пользователя при монтировании — синхронный
        // сеттлер здесь и есть источник правды, альтернативы без каскада нет.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPushDevice(device);
      } catch {
        setPushDevice(null);
      }
    }
  }, [user?.pushdevice]);

  useEffect(() => {
    if (firebaseError) {
      console.error('Firebase error:', firebaseError);
    }
  }, [firebaseError]);

  const detectDevice = useCallback(() => {
    // Детекция устройства через userAgent (как в PHP версии)
    const ua = navigator.userAgent;
    let os = 'Unknown';
    let osver = '';
    let brand = 'Unknown';
    let model = 'Unknown';
    let client = 'Web Browser';

    // Определяем OS
    if (/iPhone OS ([0-9_]+)/i.test(ua)) {
      os = 'iOS';
      osver = RegExp.$1.replace(/_/g, '.');
      brand = 'Apple';
      model = 'iPhone';
    } else if (/iPad.*OS ([0-9_]+)/i.test(ua)) {
      os = 'iOS';
      osver = RegExp.$1.replace(/_/g, '.');
      brand = 'Apple';
      model = 'iPad';
    } else if (/Mac OS X ([0-9_]+)/i.test(ua)) {
      os = 'Mac';
      osver = RegExp.$1.replace(/_/g, '.');
      brand = 'Apple';
      model = 'Mac';
    } else if (/Android ([0-9.]+)?/i.test(ua)) {
      os = 'Android';
      osver = RegExp.$1 || '';
      // Пытаемся определить устройство Android
      const deviceMatch = ua.match(/;\s*([^;)]+)\s*Build/i);
      if (deviceMatch) {
        brand = 'Android';
        model = deviceMatch[1];
      } else {
        brand = 'Android';
        model = 'Device';
      }
    } else if (/Windows NT ([0-9.]+)/i.test(ua)) {
      os = 'Windows';
      osver = RegExp.$1;
      brand = 'Windows';
      model = 'PC';
    }

    // Определяем браузер
    if (/Chrome\/([0-9.]+)/i.test(ua)) {
      client = `Chrome ${RegExp.$1}`;
    } else if (/Safari\/([0-9.]+)/i.test(ua) && !/Chrome/i.test(ua)) {
      client = `Safari ${RegExp.$1}`;
    } else if (/Firefox\/([0-9.]+)/i.test(ua)) {
      client = `Firefox ${RegExp.$1}`;
    } else if (/Edg\/([0-9.]+)/i.test(ua)) {
      client = `Edge ${RegExp.$1}`;
    }

    return { brand, model, os, osver, client };
  }, []);

  const ensureServiceWorker = useCallback(async () => {
    if (!('serviceWorker' in navigator)) {
      throw new Error(lang?.service_worker_not_supported || 'Service Worker не поддерживается в этом браузере');
    }
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      updateViaCache: 'none',
      scope: '/',
    });
    await reg.update();
    await navigator.serviceWorker.ready;
    return reg;
  }, [lang?.service_worker_not_supported]);

  const setupNotifications = useCallback(async () => {
    try {
      // Приложение: нативный FCM-токен вместо web-push (SW и Firebase JS там не нужны).
      if (IS_NATIVE_APP) {
        setIsDetecting(true);
        const { registerNativePush } = await import('../../lib/native-push');
        const token = await registerNativePush(lang?.push_channel_name || 'Уведомления Zypo', lang ?? {});
        const device = detectDevice();
        const result = await AncialAPI.updateProfile({
          pushsid: token,
          'device[brand]': device.brand,
          'device[model]': device.model,
          'device[os]': device.os,
          'device[osver]': device.osver,
          'device[client]': `Zypo ${APP_VERSION}`,
        }) as { success?: boolean; message?: string; name?: string } | null | undefined;
        if (result?.success || result?.message || result?.name) {
          showNote({ content: lang?.connected || 'Подключено!', type: 'success', time: 3 });
          await checkAuth();
        } else {
          showNote({ content: lang?.connection_error || 'Ошибка при подключении', type: 'error', time: 5 });
        }
        return;
      }

      if (!messaging) {
        showNote({
          content: lang?.firebase_not_initialized || 'Firebase ещё не инициализирован. Попробуйте перезагрузить страницу.',
          type: 'error',
          time: 5,
        });
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setIsDetecting(true);
        const registration = await ensureServiceWorker();
        const token = await messaging.getToken({
          vapidKey: FIREBASE_CONFIG.vapidKey,
          serviceWorkerRegistration: registration,
        });

        const device = detectDevice();
        console.log('Device info:', device);

        let result: { success?: boolean; message?: string; name?: string } | null | undefined;
        try {
          result = await AncialAPI.updateProfile({
            pushsid: token,
            'device[brand]': device.brand,
            'device[model]': device.model,
            'device[os]': device.os,
            'device[osver]': device.osver,
            'device[client]': device.client,
          });
        } catch (error) {
          console.error('API error:', error);
          throw new Error('Invalid response from server');
        }

        // Firebase Admin SDK возвращает { name: 'projects/...' } при успехе
        if (result?.success || result?.message || result?.name) {
          showNote({
            content: lang?.connected || 'Подключено!',
            type: 'success',
            time: 3,
          });
          await checkAuth();
          setTimeout(() => router.push('/settings/notifications'), 1000);
        } else {
          showNote({
            content: lang?.connection_error || 'Ошибка при подключении',
            type: 'error',
            time: 5,
          });
        }
      }
    } catch (err) {
      console.error('Ошибка:', err);
      showNote({
        content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.notification_connection_error || 'Ошибка при подключении уведомлений'),
        type: 'error',
        time: 5,
      });
    } finally {
      setIsDetecting(false);
    }
  }, [lang, messaging, ensureServiceWorker, detectDevice, showNote, checkAuth, router]);

  const cancelNotifications = useCallback(async () => {
    try {
      let result: { success?: boolean; message?: string; name?: string } | null | undefined;
      try {
        result = await AncialAPI.updateProfile({ pushsid: '0' });
      } catch {
        throw new Error('Invalid response from server');
      }

      // Firebase Admin SDK возвращает { name: 'projects/...' } при успехе
      if (result?.success || result?.message || result?.name) {
        if (IS_NATIVE_APP) {
          const { unregisterNativePush } = await import('../../lib/native-push');
          await unregisterNativePush();
        }
        showNote({
          content: lang?.disconnected || 'Отключено',
          type: 'success',
          time: 3,
        });
        await checkAuth();
        router.push('/settings/notifications');
      } else {
        showNote({
          content: lang?.disconnection_error || 'Ошибка при отключении',
          type: 'error',
          time: 5,
        });
      }
    } catch (err) {
      console.error('Ошибка:', err);
      showNote({
        content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.notification_disconnection_error || 'Ошибка при отключении уведомлений'),
        type: 'error',
        time: 5,
      });
    }
  }, [lang, showNote, checkAuth, router]);

  const getDeviceIcon = () => {
    const os = pushDevice?.os?.toLowerCase() || '';
    
    if (os.includes('ios')) {
      return (
        <Icon name="IC-mobile" className="w-12 h-12 fill-lime-500" />
      );
    } else if (os.includes('mac')) {
      return (
        <Icon name="IC-laptop" className="w-12 h-12 fill-lime-500" />
      );
    } else if (os.includes('android')) {
      return (
        <Icon name="IC-android" className="w-12 h-12 fill-lime-500" />
      );
    } else if (os.includes('win')) {
      return (
        <Icon name="IC-windows" className="w-12 h-12 fill-lime-500" />
      );
    } else {
      return (
        <Icon name="IC-notification" className="w-12 h-12 fill-lime-500" />
      );
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col justify-center items-center min-h-[calc(100dvh-5rem)] lg:min-h-dvh">
        <p className="text-zinc-300">{lang?.auth_required || 'Требуется авторизация...'}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-amber-400/25 md:from-transparent via-transparent to-transparent">
      {/* Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent" style={{ zIndex: 99 }}>
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link href="/settings" className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer">
              <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" /> 
              {lang?.notif || 'Уведомления'}
          </Link>
        </div>
      </div>

      {/* Device Info or Info Text */}
      {hasPush && pushDevice ? (
        <>
          <div className="flex items-center px-3 lg:px-0 w-full justify-center">
            <div className="rounded-full bg-zinc-800/90 flex items-center gap-1.5 p-1 max-w-3xl w-full border border-zinc-600/30">
              <div className="w-16 h-16 shrink-0 bg-lime-500/25 rounded-full flex items-center justify-center">
                {getDeviceIcon()}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="truncate text-xl lg:text-2xl font-bold">
                  {pushDevice.brand || 'Unknown'} {pushDevice.model || ''}
                </span>
                <span className="truncate lg:text-lg text-zinc-300">
                  {pushDevice.os || ''} {pushDevice.osver || ''}, {pushDevice.client || ''}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center px-3 lg:px-0 w-full justify-center">
            <span className="w-full text-zinc-300 text-sm lg:text-base max-w-3xl">
              {lang?.push_activated || 'Push-уведомления активированы для этого устройства.'}
            </span>
          </div>
        </>
      ) : (
        <div className="flex items-center px-3 lg:px-0 w-full justify-center">
          <span className="w-full text-zinc-300 text-sm lg:text-base max-w-3xl">
            {lang?.enable_push_desc || 'Включите push-уведомления, чтобы получать уведомления о новых сообщениях и активностях.'}
          </span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center px-3 lg:px-0 w-full justify-center">
        <div className="grid grid-cols-2 gap-3 w-full max-w-3xl">
          {!hasPush ? (
            <LoadingButton
              onClick={setupNotifications}
              loading={isDetecting}
              loadingText={lang?.connecting || 'Подключение...'}
              className="border border-zinc-600/30 cursor-pointer col-span-2 flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow font-medium disabled:opacity-50"
            >
              {lang?.activate_notifications || 'Активировать уведомления'}
            </LoadingButton>
          ) : (
            <>
              <button
                type="button"
                onClick={cancelNotifications}
                className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-800 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 text-zinc-200 rounded-full w-full shadow font-medium"
              >
                {lang?.disable || 'Отключить'}
              </button>
              <LoadingButton
                onClick={setupNotifications}
                loading={isDetecting}
                loadingText={lang?.connecting || 'Подключение...'}
                className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow font-medium disabled:opacity-50"
              >
                {lang?.notif_change_device || 'Сменить'}
              </LoadingButton>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center px-3 lg:px-0 w-full justify-center">
        <NotificationPrefs lang={lang} />
      </div>
    </div>
  );
}
