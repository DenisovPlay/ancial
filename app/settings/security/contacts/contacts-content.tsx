'use client';

import AppImage from '../../../components/app-image';
import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import Modal from '../../../components/modal';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import { LoadingButton } from '../../../components/loading-button';

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function hasValue(value: string | null | undefined) {
  return Boolean(value && value.trim() !== '' && value.trim() !== '0');
}

function guessNoteType(responseText: string) {
  const normalized = responseText.toLowerCase();
  if (
    normalized.includes('ошиб') ||
    normalized.includes('error') ||
    normalized.includes('невер') ||
    normalized.includes('invalid')
  ) {
    return 'error' as const;
  }

  return 'success' as const;
}

function StatusBadge({
  iconId,
  tone,
}: {
  iconId: 'IC-check' | 'IC-clock' | 'IC-times';
  tone: 'green' | 'amber' | 'red';
}) {
  const toneClass =
    tone === 'green'
      ? 'bg-green-500'
      : tone === 'amber'
        ? 'bg-amber-500'
        : 'bg-red-500';

  return (
    <div
      className={`rounded-full h-5 w-5 text-xs ${toneClass} flex items-center justify-center text-white duration-300 shrink-0`}
    >
      <Icon name={iconId} className="h-4 w-4 fill-white" />
    </div>
  );
}

function ContactRow({
  icon,
  label,
  value,
  status,
}: {
  icon: 'IC-call' | 'IC-email';
  label: string;
  value: string;
  status: { iconId: 'IC-check' | 'IC-clock' | 'IC-times'; tone: 'green' | 'amber' | 'red' };
}) {
  return (
    <div className="flex w-full items-center gap-3">
      <span
        aria-label={label}
        className="flex h-5 w-5 shrink-0 items-center justify-center text-zinc-400"
        data-tip={label}
      >
        <Icon name={icon} className="h-5 w-5 fill-current" />
      </span>
      <span className="text-zinc-200 text-sm min-w-0 flex-1 break-words">{value}</span>
      <StatusBadge {...status} />
    </div>
  );
}

export default function ContactsSecurityContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, lang, checkAuth } = useAuth();
  const { showNote } = useNotification();

  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [changeEmail, setChangeEmail] = useState('');
  const [changePhone, setChangePhone] = useState('');
  const [isSendingVerification, setIsSendingVerification] = useState(false);
  const [isSavingContacts, setIsSavingContacts] = useState(false);

  useEffect(() => {
    if (user) {
      // Десериализация пропа user — сеттлер здесь источник правды, альтернативы без каскада нет.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setChangeEmail(user.email || '');
      setChangePhone(user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?backurl=/settings/security/contacts');
    }
  }, [isAuthenticated, isLoading, router]);

  const numberVerified = flag(user?.numberverif);
  const emailVerified = flag(user?.emailverif);
  const hasConnectedYandex = hasValue(user?.connected_yacc);
  const hasYandexPhone = hasValue(user?.yandex_phone);

  const emailText = user?.email || '--';
  const phoneText = user?.phone || '--';
  const yandexEmailText = user?.connected_yacc || (lang?.unknown || 'Неизвестен');
  const yandexPhoneText = user?.yandex_phone || (lang?.unknown || 'Неизвестен');

  const [isVerificationSent, setIsVerificationSent] = useState(false);
  const verificationTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (verificationTimerRef.current) window.clearTimeout(verificationTimerRef.current);
    };
  }, []);

  const sendVerificationEmail = async () => {
    if (verificationTimerRef.current) {
      window.clearTimeout(verificationTimerRef.current);
      verificationTimerRef.current = null;
    }
    setIsVerificationSent(false);
    setIsSendingVerification(true);

    try {
      await AncialAPI.request<{ message?: string }>('/verification/Email.php?action=send', {
        method: 'POST',
      });

      setIsVerificationSent(true);
      verificationTimerRef.current = window.setTimeout(() => {
        setIsVerificationSent(false);
        verificationTimerRef.current = null;
      }, 2500);
    } catch (error) {
      console.error(error);
      const rawMsg = error instanceof Error ? error.message : null;
      showNote({
        content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка =('),
        time: 5,
        type: 'error',
      });
    } finally {
      setIsSendingVerification(false);
    }
  };

  const changePhoneEmail = async () => {
    setIsSavingContacts(true);

    try {
      const response = await AncialAPI.securityAction<{ message?: string } | string>('change_email_phone', {
        phone: changePhone,
        email: changeEmail,
      });

      const msgCode = typeof response === 'object' && response !== null && 'message' in response
        ? response.message
        : typeof response === 'string' ? response : null;

      showNote({
        content: getApiMessage(msgCode, lang, lang?.dataupdated || lang?.done || 'Готово'),
        html: true,
        time: 5,
        type: 'success',
      });

      setChangeModalOpen(false);
      await checkAuth({ silent: true });
    } catch (error) {
      console.error(error);
      const rawMsg = error instanceof Error ? error.message : null;
      showNote({
        content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка =('),
        time: 5,
        type: 'error',
      });
    } finally {
      setIsSavingContacts(false);
    }
  };

  const securityStatus = useMemo(
    () => ({
      email: emailVerified
        ? { iconId: 'IC-check' as const, tone: 'green' as const }
        : { iconId: 'IC-clock' as const, tone: 'amber' as const },
      phone: numberVerified
        ? { iconId: 'IC-check' as const, tone: 'green' as const }
        : { iconId: 'IC-clock' as const, tone: 'amber' as const },
      yandexPhone: hasYandexPhone
        ? { iconId: 'IC-check' as const, tone: 'green' as const }
        : { iconId: 'IC-times' as const, tone: 'red' as const },
    }),
    [emailVerified, hasYandexPhone, numberVerified],
  );

  if (isLoading && !user) {
    return (
      <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <>
      <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-emerald-400/25 md:from-transparent via-transparent to-transparent">
        {/* Sticky Header */}
        <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
          <div className="w-full max-w-3xl flex items-center gap-3">
            <Link
              href="/settings/security"
              className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
            >
              <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
              {lang?.phoneandnumber || 'Телефон и почта'}
            </Link>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-3 w-full max-w-3xl px-3 lg:px-0">
          <div className="border border-zinc-600/30 bg-zinc-900 w-full p-3 shadow rounded-3xl flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-3 w-full">
              <div className="flex items-center gap-3 w-full">
                <AppImage
                  alt="Zypo logo"
                  className="w-12 h-12 shrink-0 shadow rounded-2xl object-cover"
                  height={48}
                  src="/img/zypo/logo.webp"
                  unoptimized
                  width={48}
                />
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-base font-semibold text-white">Zypo</span>
                  <span className="text-sm text-zinc-400 truncate">
                    {user.username ? `@${user.username}` : (lang?.account || 'Аккаунт')}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-3 w-full">
                <ContactRow icon="IC-call" label={lang?.phone || 'Телефон'} value={phoneText} status={securityStatus.phone} />
                <ContactRow icon="IC-email" label={lang?.email || 'Почта'} value={emailText} status={securityStatus.email} />
              </div>
            </div>

            <div className="flex gap-3 w-full justify-center">
              <button
                className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow font-medium"
                onClick={() => setChangeModalOpen(true)}
                type="button"
              >
                {lang?.change || 'Изменить'}
              </button>

              {!emailVerified ? (
                <LoadingButton
                  className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-full w-full shadow font-medium disabled:opacity-60"
                  loading={isSendingVerification}
                  success={isVerificationSent}
                  successText={lang?.done || 'Готово'}
                  onClick={sendVerificationEmail}
                >
                  {lang?.verifimyemail || 'Подтвердить почту'}
                </LoadingButton>
              ) : null}
            </div>
          </div>

          {hasConnectedYandex ? (
            <div className="border border-zinc-600/30 bg-zinc-900 w-full p-3 shadow rounded-3xl flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3 w-full">
                <div className="flex items-center gap-3 w-full">
                  <div className="relative rounded-2xl h-12 w-12 shrink-0 flex items-center justify-center">
                    <AppImage
                      alt="Yandex"
                      className="w-12 h-12 shrink-0 shadow rounded-2xl object-cover"
                      height={48}
                      src="/img/socials/yandexlogo.png"
                      unoptimized
                      width={48}
                    />
                    {hasYandexPhone ? (
                      <div className="rounded-full h-4 w-4 bg-green-500 flex items-center justify-center text-white transition ease-[ease] duration-300 absolute -bottom-0.5 -right-0.5 shadow">
                        <Icon name="IC-check" className="h-3 w-3 fill-white" />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-base font-semibold text-white">{lang?.oauth_yandex || 'Яндекс ID'}</span>
                    <span className="text-sm text-zinc-400 truncate">
                      {lang?.phoneandnumber || 'Почта и телефон'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 w-full">
                  <ContactRow icon="IC-call" label={lang?.phone || 'Телефон'} value={yandexPhoneText} status={securityStatus.yandexPhone} />
                  <ContactRow icon="IC-email" label={lang?.email || 'Почта'} value={yandexEmailText} status={{ iconId: 'IC-check', tone: 'green' }} />
                </div>
              </div>

              <Link
                className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-800 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 text-zinc-200 rounded-full w-full shadow font-medium"
                href="/settings/socials"
              >
                {lang?.unlink || 'Отвязать'}
              </Link>
            </div>
          ) : (
            <div className="border border-zinc-600/30 bg-zinc-900 w-full p-3 shadow rounded-3xl flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3 w-full">
                <div className="rounded-2xl h-12 w-12 shrink-0 flex items-center justify-center overflow-hidden">
                  <AppImage
                    alt="Yandex"
                    className="w-12 h-12 shrink-0 shadow rounded-2xl object-cover"
                    height={48}
                    src="/img/socials/yandexlogo.png"
                    unoptimized
                    width={48}
                  />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-base font-semibold text-white">{lang?.oauth_yandex || 'Яндекс ID'}</span>
                  <span className="text-sm text-zinc-400">
                    {lang?.connyandextover || 'Привяжите Яндекс для подтверждения данных'}
                  </span>
                </div>
              </div>
              <Link
                className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow font-medium"
                href="/settings/socials"
              >
                {lang?.yalink || 'Привязать Яндекс'}
              </Link>
            </div>
          )}
        </div>
      </div>

      <Modal
        align="responsive"
        animation="sheet"
        bodyClassName="p-3 pt-[72px]"
        isOpen={changeModalOpen}
        onClose={() => setChangeModalOpen(false)}
        panelClassName="max-w-screen-sm w-full"
        swipeable
        title={lang?.changeemailandphone || 'Изменить почту и телефон'}
        width="full"
      >
        <div className="text-zinc-100 w-full">
          <form
            className="flex flex-col gap-3 justify-center items-center"
            onSubmit={(event) => {
              event.preventDefault();
              void changePhoneEmail();
            }}
          >
            <input
              className="border border-zinc-600/30 flex bg-zinc-800/90 rounded-full w-full px-3 h-12 focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 text-white"
              id="changeemail"
              onChange={(event) => setChangeEmail(event.target.value)}
              placeholder={lang?.email || 'Почта'}
              value={changeEmail}
            />
            <input
              className="border border-zinc-600/30 flex bg-zinc-800/90 rounded-full w-full px-3 h-12 focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 text-white"
              id="changephone"
              onChange={(event) => setChangePhone(event.target.value)}
              placeholder={lang?.phone || 'Телефон'}
              value={changePhone}
            />
          </form>
          <div className="gap-3 grid grid-cols-2 mt-3">
            <LoadingButton
              className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow text-lg disabled:opacity-60"
              loading={isSavingContacts}
              loadingText={lang?.saving || 'Сохранение...'}
              onClick={changePhoneEmail}
            >
              {lang?.save || 'Сохранить'}
            </LoadingButton>
            <button
              className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-700 hover:bg-zinc-800 text-zinc-100 rounded-full w-full shadow text-lg"
              onClick={() => setChangeModalOpen(false)}
              type="button"
            >
              {lang?.cancel || 'Отмена'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
