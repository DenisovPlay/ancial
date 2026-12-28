'use client';

import { useEffect, useState } from 'react';
import ErrorState from '../../components/error-state';
import { LoadingButton } from '../../components/loading-button';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI } from '../../lib/api-v2';
import { cn } from '../../lib/cn';

type Restriction = {
  id: number;
  scope: string;
  reason: string;
  until_ts: number;
  status: number | null;
  lifted_at: string | null;
};

const ENDPOINT = '/user/Appeals.php';

const STATUS_BADGE_CLASS: Record<number, string> = {
  0: 'bg-amber-500/15 text-amber-300',
  1: 'bg-emerald-500/15 text-emerald-300',
  2: 'bg-rose-500/15 text-rose-300',
};

const STATUS_FALLBACK: Record<number, string> = {
  0: 'Апелляция на рассмотрении',
  1: 'Апелляция принята',
  2: 'Апелляция отклонена',
};

function formatUntil(untilTs: number, langCode: string): string {
  const locale = langCode === 'en' ? 'en-US' : langCode === 'be' ? 'be-BY' : 'ru-RU';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(Number(untilTs) * 1000));
}

export default function Appeals() {
  const { lang, langCode } = useAuth();
  const { showNote } = useNotification();
  const [rows, setRows] = useState<Restriction[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    AncialAPI.requestRaw<Restriction[]>(ENDPOINT, { signal: controller.signal, cache: 'no-store' })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.success && result.data) setRows(result.data);
        setFailed(!result.success);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);

  async function send(id: number, rawMessage: string) {
    const message = rawMessage.trim();
    if (message.length < 5) {
      showNote({
        content: lang?.appeal_too_short || 'Опишите причину чуть подробнее (минимум 5 символов)',
        type: 'warning',
        time: 4,
      });
      return;
    }

    setSending(id);
    try {
      const result = await AncialAPI.requestRaw<Restriction[]>(ENDPOINT, {
        method: 'POST',
        headers: { 'X-Requested-With': 'ZypoAppeal' },
        body: new URLSearchParams({ id: String(id), message }),
      });
      if (result.success && result.data) {
        setRows(result.data);
        showNote({
          content: lang?.appeal_sent || 'Апелляция отправлена на рассмотрение',
          type: 'success',
          time: 4,
        });
      } else {
        showNote({
          content: lang?.appeal_send_failed || 'Не удалось отправить апелляцию',
          type: 'error',
          time: 4,
        });
      }
    } catch {
      showNote({
        content: lang?.appeal_send_failed || 'Не удалось отправить апелляцию',
        type: 'error',
        time: 4,
      });
    } finally {
      setSending(null);
    }
  }

  return (
    <>
      {failed ? <ErrorState variant="inline" onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {rows.map((row) => {
        const isWarning = row.scope === 'warning';
        const title = lang?.[`restriction_${row.scope}`] || (isWarning ? 'Предупреждение' : 'Ограничение');
        const statusText = row.status !== null
          ? (lang?.[`appeal_status_${row.status}`] || STATUS_FALLBACK[row.status] || '')
          : '';

        return (
          <section
            key={row.id}
            className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 shadow-lg"
          >
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                  isWarning ? 'bg-amber-500/10' : 'bg-rose-500/10',
                )}
              >
                <Icon
                  name="IC-warning"
                  className={cn('h-5 w-5', isWarning ? 'fill-amber-400' : 'fill-rose-400')}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="text-lg font-medium text-white">{title}</h2>
                {!isWarning && !row.lifted_at && Number(row.until_ts) > 0 ? (
                  <time className="text-xs text-zinc-400">
                    {lang?.restriction_until || 'До'} {formatUntil(row.until_ts, langCode || 'ru')}
                  </time>
                ) : null}
              </div>
            </div>

            {row.reason ? (
              <p className="text-sm text-zinc-300 [overflow-wrap:anywhere]">{row.reason}</p>
            ) : null}

            {row.status !== null ? (
              <span
                role="status"
                className={cn(
                  'inline-flex w-fit items-center rounded-full border border-zinc-600/30 px-3 py-1.5 text-xs font-medium',
                  STATUS_BADGE_CLASS[row.status] ?? 'bg-zinc-800 text-zinc-300',
                )}
              >
                {statusText}
              </span>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(row.id, String(new FormData(event.currentTarget).get('message') ?? ''));
                }}
              >
                <textarea
                  name="message"
                  minLength={5}
                  maxLength={1500}
                  required
                  rows={3}
                  aria-label={lang?.appeal_message || 'Почему вы не согласны с решением?'}
                  placeholder={lang?.appeal_message || 'Почему вы не согласны с решением?'}
                  className="w-full resize-none rounded-3xl border border-zinc-600/30 bg-zinc-950/60 p-3 text-sm text-white placeholder:text-zinc-500 outline-none transition-colors duration-300 focus:border-purple-500"
                />
                <LoadingButton
                  type="submit"
                  loading={sending === row.id}
                  disabled={sending !== null}
                  className="w-full cursor-pointer rounded-full border border-zinc-600/30 bg-purple-500 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {lang?.appeal_submit || 'Обжаловать'}
                </LoadingButton>
              </form>
            )}
          </section>
        );
      })}
    </>
  );
}
