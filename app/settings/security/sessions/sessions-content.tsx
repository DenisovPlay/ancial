'use client';

import Link from "@/app/components/app-link";
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI, type AuthSession } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';

function formatDateTime(value: string, langName?: string): string {
  const ts = value?.includes('T') ? value : value?.replace(' ', 'T');
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return value || '';
  const locale = langName === 'en' ? 'en-US' : langName === 'be' ? 'be-BY' : 'ru-RU';
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function methodLabel(session: AuthSession, lang: Record<string, string> | null): string {
  const base =
    session.auth_method === 'passkey'
      ? lang?.method_passkey || 'Passkey'
      : session.auth_method === 'oauth'
        ? lang?.method_oauth || 'OAuth'
        : session.auth_method === 'legacy'
          ? lang?.method_legacy || 'Совместимость'
          : lang?.method_password || 'Пароль';
  // Второй фактор дописываем, только если он реально другой метод (passkey-вход и так «Passkey»).
  if (session.second_factor === 'totp' && session.auth_method !== 'totp') return `${base} + 2FA`;
  if (session.second_factor === 'passkey' && session.auth_method !== 'passkey') return `${base} + Passkey`;
  return base;
}

function deviceTitle(session: AuthSession, lang: Record<string, string> | null): string {
  return session.device_label || lang?.session_unknown_device || 'Неизвестное устройство';
}

function deviceIcon(deviceType: AuthSession['device_type']): string {
  return deviceType === 'mobile' || deviceType === 'tablet' ? 'IC-mobile' : 'IC-laptop';
}

function SessionsSkeleton() {
  return (
    <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 md:gap-0 p-3 border-b border-zinc-600/30 last:border-b-0">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 rounded-full bg-zinc-700/60 animate-pulse" />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="h-4 w-48 rounded-full bg-zinc-700/60 animate-pulse" />
              <div className="h-3 w-64 rounded-full bg-zinc-800 animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SessionsContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, lang } = useAuth();
  const { showNote } = useNotification();

  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?backurl=/settings/security/sessions');
    }
  }, [isAuthenticated, isLoading, router]);

  // Кеш-first: сначала показываем сохранённый список, затем фоновое обновление и запись в кеш.
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const cached = cache.get<AuthSession[]>('auth_sessions_cache', { category: 'profile', subcategory: 'sessions' });
    if (cached && cached.length > 0) {
      // Есть кеш — показываем сразу, скелетон не нужен.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSessions(cached);
      setLoading(false);
    }

    void (async () => {
      try {
        const result = await AncialAPI.authSessions();
        if (cancelled) return;
        const list = Array.isArray(result.sessions) ? result.sessions : [];
        setSessions(list);
        setFailed(false);
        cache.set('auth_sessions_cache', list, { category: 'profile', subcategory: 'sessions' });
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const revokeOne = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        // Список перечитываем из ответа сервера: строка должна реально исчезнуть, а не оптимистично.
        const result = await AncialAPI.revokeAuthSession(id);
        const list = Array.isArray(result.sessions) ? result.sessions : [];
        setSessions(list);
        cache.set('auth_sessions_cache', list, { category: 'profile', subcategory: 'sessions' });
        showNote({ content: lang?.sessions_revoked_ok || 'Сессия завершена', type: 'success', time: 3 });
      } catch {
        showNote({ content: lang?.sessions_revoke_error || 'Не удалось завершить сессию', type: 'error', time: 4 });
      } finally {
        setBusyId(null);
      }
    },
    [lang, showNote],
  );

  const revokeOthers = useCallback(async () => {
    setRevokingOthers(true);
    try {
      const result = await AncialAPI.revokeOtherAuthSessions();
      const list = Array.isArray(result.sessions) ? result.sessions : [];
      setSessions(list);
      cache.set('auth_sessions_cache', list, { category: 'profile', subcategory: 'sessions' });
      showNote({ content: lang?.sessions_revoked_ok || 'Сессии завершены', type: 'success', time: 3 });
    } catch {
      showNote({ content: lang?.sessions_revoke_error || 'Не удалось завершить сессии', type: 'error', time: 4 });
    } finally {
      setRevokingOthers(false);
    }
  }, [lang, showNote]);

  if (isLoading && !user) {
    return (
      <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>
    );
  }

  if (!isAuthenticated || !user) return null;

  const hasOthers = sessions.some((session) => !session.current);

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-24 lg:pb-3 w-full bg-gradient-to-b from-sky-400/25 md:from-transparent via-transparent to-transparent">
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings/security"
            className="w-fit text-3xl font-extralight leading-tight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 shrink-0 fill-white inline" />
            {lang?.active_sessions || 'Активные сессии'}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        {loading && sessions.length === 0 ? (
          <SessionsSkeleton />
        ) : failed && sessions.length === 0 ? (
          <ErrorState title={lang?.sessions_load_error || 'Не удалось загрузить список сессий.'} />
        ) : sessions.length === 0 ? (
          <div className="rounded-3xl border border-zinc-600/30 bg-zinc-900 p-6 text-center text-sm text-zinc-500">
            {lang?.sessions_empty || 'Активных сессий пока нет.'}
          </div>
        ) : (
          <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
            {sessions.map((session) => {
              const metaParts = [methodLabel(session, lang), session.country_name, session.ip_masked].filter(Boolean);
              const metaLine = metaParts.join(' · ');
              const lastSeenText = `${lang?.session_last_seen || 'Активность'}: ${formatDateTime(session.last_seen_at, lang?.langname)}`;
              const hasBadges = session.current || session.is_trusted;

              return (
                <div
                  key={session.id}
                  className="flex flex-col gap-3 md:gap-0 p-3 border-b border-zinc-600/30 last:border-b-0"
                >
                  <div className="flex items-center gap-3 w-full">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-500/10">
                      <Icon name={deviceIcon(session.device_type)} className="h-6 w-6 fill-sky-400" />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="truncate text-base font-semibold text-white">
                          {deviceTitle(session, lang)}
                        </span>
                        {session.current ? (
                          <span className="hidden md:inline-flex shrink-0 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-400">
                            {lang?.session_this_device || 'Это устройство'}
                          </span>
                        ) : null}
                        {session.is_trusted ? (
                          <span className="hidden md:inline-flex shrink-0 rounded-full bg-purple-500/15 px-3 py-1.5 text-xs text-purple-300">
                            {lang?.session_trusted || 'Доверенное'}
                          </span>
                        ) : null}
                      </div>
                      <span className="truncate text-sm md:text-xs text-zinc-400">
                        {metaLine}
                        <span className="hidden md:inline"> · {lastSeenText}</span>
                      </span>
                    </div>

                    {!session.current ? (
                      <LoadingButton
                        onClick={() => void revokeOne(session.id)}
                        loading={busyId === session.id}
                        aria-label={lang?.sessions_revoke || 'Завершить'}
                        data-tip={lang?.sessions_revoke || 'Завершить'}
                        className="shrink-0 w-10 h-10 flex items-center justify-center cursor-pointer rounded-full border border-transparent text-red-400 transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-300 hover:border-red-500/30 hover:bg-red-500/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Icon name="IC-exit" className="w-5 h-5 fill-current" />
                      </LoadingButton>
                    ) : null}
                  </div>

                  {hasBadges ? (
                    <div className="md:hidden flex flex-wrap items-center gap-3">
                      {session.current ? (
                        <span className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-400">
                          {lang?.session_this_device || 'Это устройство'}
                        </span>
                      ) : null}
                      {session.is_trusted ? (
                        <span className="rounded-full bg-purple-500/15 px-3 py-1.5 text-xs text-purple-300">
                          {lang?.session_trusted || 'Доверенное'}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <span className="md:hidden text-xs text-zinc-400">{lastSeenText}</span>
                </div>
              );
            })}
          </div>
        )}

        {hasOthers ? (
          <LoadingButton
            onClick={() => void revokeOthers()}
            loading={revokingOthers}
            loadingText={lang?.loading || 'Загрузка...'}
            className="w-full cursor-pointer flex items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-[background-color,border-color,color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {lang?.sessions_revoke_others || 'Выйти со всех других устройств'}
          </LoadingButton>
        ) : null}
      </div>
    </div>
  );
}
