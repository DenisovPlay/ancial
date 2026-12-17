'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ErrorState from '../../components/error-state';
import { LoadingButton } from '../../components/loading-button';
import { SkeletonFields } from '../../components/skeletons';
import { API_BASE, SITE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { getApiMessage } from '../../lib/api-v2';
import { creatorFormGrid, creatorPageHeading, settingsField, settingsLabel, settingsPill, settingsPrimary } from '../account-form-style';
import { developerOAuthApi, type DeveloperOAuthClient } from './oauth-api';

const LIST = '/creators/oauth';
const frame = 'flex w-full min-w-0 flex-col gap-3';

export function OAuthEditorSkeleton() {
  return <div className={frame}><SkeletonFields /></div>;
}

export function EditOAuthEditor() {
  const clientId = useSearchParams().get('id') || '';
  return <OAuthEditor clientId={clientId} />;
}

export default function OAuthEditor({ clientId }: { clientId?: string }) {
  const pathname = usePathname();
  const { isLoading, isAuthenticated, user, lang } = useAuth();
  if (isLoading) return <OAuthEditorSkeleton />;
  if (!isAuthenticated || !user) {
    const back = clientId ? `${pathname}?id=${encodeURIComponent(clientId)}` : pathname;
    return <ErrorState variant="page" title={lang?.creators_oauth_login || 'Войдите, чтобы управлять OAuth-приложениями'} actionHref={`/login?backurl=${encodeURIComponent(back)}`} actionLabel={lang?.log_in || 'Войти'} />;
  }
  return <EditorContent key={JSON.stringify([user.id, clientId])} clientId={clientId} />;
}

function EditorContent({ clientId }: { clientId?: string }) {
  const { lang } = useAuth();
  const say = (key: string, fallback: string) => lang?.[key] || fallback;
  const [snapshot, setSnapshot] = useState<{ client?: DeveloperOAuthClient; csrf: string }>();
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (clientId === '') return;
    const controller = new AbortController();
    void developerOAuthApi.list(controller.signal).then(({ csrf, clients }) => {
      if (!controller.signal.aborted) setSnapshot({ csrf, client: clients.find(client => client.client_id === clientId) });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'errorhappend');
    });
    return () => controller.abort();
  }, [attempt, clientId]);

  const editing = clientId !== undefined;
  const title = editing ? say('creators_oauth_edit', 'Изменить приложение') : say('creators_oauth_new', 'Новое приложение');
  return (
    <main className={frame}>
      <h1 className={creatorPageHeading}>{title}</h1>
      {loadError ? (
        <ErrorState description={getApiMessage(loadError, lang, say('somethingwrong', 'Что-то пошло не так'))} onRetry={() => { setLoadError(''); setAttempt(n => n + 1); }} />
      ) : clientId === '' || (snapshot && editing && !snapshot.client) ? (
        <ErrorState title={say('creators_oauth_not_found', 'Приложение не найдено')} actionHref={LIST} actionLabel={say('back', 'Назад')} />
      ) : snapshot ? <EditorForm client={snapshot.client} csrf={snapshot.csrf} /> : <SkeletonFields />}
    </main>
  );
}

function EditorForm({ client, csrf }: { client?: DeveloperOAuthClient; csrf: string }) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const router = useRouter();
  const [draft, setDraft] = useState(() => ({ name: client?.name ?? '', site: client?.site_url ?? '', callbacks: client?.redirect_uris.join('\n') ?? '' }));
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState('');
  const say = (key: string, fallback: string) => lang?.[key] || fallback;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    const fields = { name: draft.name.trim(), site_url: draft.site.trim(), redirect_uris: draft.callbacks.split(/\r?\n/).map(value => value.trim()).filter(Boolean) };
    try {
      const result = await developerOAuthApi.change(csrf, client ? { action: 'update', client_id: client.client_id, ...fields } : { action: 'create', ...fields });
      const id = result.client_id || client?.client_id;
      showNote({ content: say('informupdated', 'Информация обновлена'), type: 'success', time: 4 });
      router.push(id ? `${LIST}#creator-client-${encodeURIComponent(id)}` : LIST);
    } catch (cause) {
      setError(getApiMessage(cause instanceof Error ? cause.message : null, lang, say('somethingwrong', 'Что-то пошло не так')));
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <form aria-busy={busy} onSubmit={submit} className="flex w-full flex-col gap-3">
        <div className={creatorFormGrid}>
          <label className="flex w-full min-w-0 flex-col">
            <span className={settingsLabel}>{say('creators_oauth_name', 'Название приложения')}</span>
            <span className={settingsPill}><input className={settingsField} required maxLength={128} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} disabled={busy} /></span>
          </label>
          <label className="flex w-full min-w-0 flex-col">
            <span className={settingsLabel}>{say('creators_oauth_site', 'Сайт приложения')}</span>
            <span className={settingsPill}><input className={settingsField} required type="url" maxLength={255} placeholder="https://app.example.com" value={draft.site} onChange={event => setDraft({ ...draft, site: event.target.value })} disabled={busy} /></span>
          </label>
        </div>
        <div className="flex w-full min-w-0 flex-col">
          <label className={settingsLabel} htmlFor="oauth-callbacks">Redirect URI</label>
          <span className={`${settingsPill} !h-auto !min-h-24 !rounded-3xl`}>
            <textarea id="oauth-callbacks" className={`${settingsField} resize-y pt-3 pb-2`} aria-describedby="oauth-callback-help" required rows={3} maxLength={2565} placeholder="https://app.example.com/auth/callback" value={draft.callbacks} onChange={event => setDraft({ ...draft, callbacks: event.target.value })} disabled={busy} />
          </span>
          <p id="oauth-callback-help" className="px-4 pt-1 text-sm text-zinc-400">{say('creators_oauth_callback_help', 'До пяти точных HTTPS-адресов, по одному на строку. Шаблоны и фрагменты не поддерживаются.')}</p>
        </div>
        {client ? <p className="px-4 text-sm text-zinc-400">{say('creators_oauth_edit_warning', 'При изменении настроек выданные доступы будут отозваны. Пользователи смогут подключиться снова.')}</p> : null}
        {error ? <p role="alert" className="px-4 text-sm text-rose-300">{error}</p> : null}
        <LoadingButton type="submit" className={settingsPrimary} loading={busy} disabled={busy} loadingText={lang?.saving}>
          {client ? say('save', 'Сохранить') : say('creators_oauth_register', 'Зарегистрировать')}
        </LoadingButton>
      </form>
      {client ? (
        <details className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/40 p-3">
          <summary className="cursor-pointer font-semibold">{say('creators_oauth_integration', 'Подключение')}</summary>
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-sm text-zinc-400">{say('creators_oauth_protocol', 'Публичный клиент: Client ID, Authorization Code, PKCE S256 и state. Client secret не нужен.')}</p>
            <code className="break-all text-sm text-zinc-300">Client ID: {client.client_id}</code>
            <code className="break-all text-sm text-zinc-300">GET {SITE_URL}/oauth/authorize</code>
            <code className="break-all text-sm text-zinc-300">POST {API_BASE}api/V2/oauth/Token.php</code>
          </div>
        </details>
      ) : null}
    </>
  );
}
