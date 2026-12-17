'use client';

import { LoadingButton } from '../../components/loading-button';
import { settingsArea, settingsField, settingsLabel, settingsPill, settingsPrimary } from '../account-form-style';
import { useEffect, useState, type FormEvent } from 'react';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import Modal from '../../components/modal';
import { API_BASE, SITE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { getApiMessage } from '../../lib/api-v2';
import { developerOAuthApi, type DeveloperOAuthAction, type DeveloperOAuthClient } from './oauth-api';

const BUTTON = 'inline-flex items-center justify-center rounded-full border border-zinc-600/30 px-4 py-2 duration-300 active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';
const NEW_DRAFT = { name: '', site_url: '', callbacks: '' };

export default function CreatorOAuthContent() {
  const { isLoading, isAuthenticated, user, lang } = useAuth();
  if (isLoading) return <BrandLoader page />;
  if (!isAuthenticated || !user) {
    return <ErrorState variant="page" title={lang?.creators_oauth_login || 'Войдите, чтобы управлять OAuth-приложениями'} actionHref="/login?backurl=%2Fcreators%2Foauth" actionLabel={lang?.log_in || 'Войти'} />;
  }
  return <CreatorOAuthManager key={user.id} />;
}

function CreatorOAuthManager() {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [snapshot, setSnapshot] = useState<{ clients: DeveloperOAuthClient[]; csrf: string } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<DeveloperOAuthClient | null>(null);
  const [draft, setDraft] = useState(NEW_DRAFT);

  useEffect(() => {
    const controller = new AbortController();
    developerOAuthApi.list(controller.signal).then(result => {
      if (!controller.signal.aborted) setSnapshot(result);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'errorhappend');
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!snapshot) return;
    const revealTarget = () => {
      const id = window.location.hash.slice(1);
      if (id === 'oauth-client-form' || id.startsWith('creator-client-')) {
        document.getElementById(id)?.scrollIntoView({ block: 'center' });
      }
    };
    revealTarget();
    window.addEventListener('hashchange', revealTarget);
    return () => window.removeEventListener('hashchange', revealTarget);
  }, [snapshot]);

  const say = (key: string, fallback: string) => lang?.[key] || fallback;

  const startEdit = (client: DeveloperOAuthClient) => {
    setEditing(client.client_id);
    setFormError('');
    setDraft({ name: client.name, site_url: client.site_url, callbacks: client.redirect_uris.join('\n') });
  };

  const clearDraft = () => {
    setEditing(null);
    setDraft(NEW_DRAFT);
    setFormError('');
  };

  const mutate = async (action: DeveloperOAuthAction) => {
    if (!snapshot || busy) return;
    setBusy(true);
    setFormError('');
    try {
      const result = await developerOAuthApi.change(snapshot.csrf, action);
      setSnapshot({ ...snapshot, clients: result.clients });
      if (action.action !== 'disable' || editing === action.client_id) clearDraft();
      setDisabling(null);
    } catch (error: unknown) {
      const message = getApiMessage(error instanceof Error ? error.message : null, lang, say('somethingwrong', 'Что-то пошло не так'));
      if (action.action === 'disable') showNote({ content: message, type: 'error', time: 5 });
      else setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = {
      name: draft.name.trim(),
      site_url: draft.site_url.trim(),
      redirect_uris: draft.callbacks.split(/\r?\n/).map(uri => uri.trim()).filter(Boolean),
    };
    void mutate(editing ? { action: 'update', client_id: editing, ...fields } : { action: 'create', ...fields });
  };

  const copyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      showNote({ content: say('creators_oauth_copied', 'Client ID скопирован'), type: 'success', time: 4 });
    } catch {
      showNote({ content: say('somethingwrong', 'Что-то пошло не так'), type: 'error', time: 4 });
    }
  };

  return (
    <main className="flex w-full flex-col gap-3 text-white">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold text-zinc-100">{say('creators_oauth_heading', 'OAuth-приложения')}</h1>
        <p className="text-sm text-zinc-400">{say('creators_oauth_description', 'Подключите вход через Zypo к внешнему сайту. Пользователь сам решает, давать ли доступ к основным данным профиля.')}</p>
      </header>

      {!snapshot && !loadError ? <div className="flex justify-center p-6"><BrandLoader /></div> : null}
      {!snapshot && loadError ? (
        <ErrorState description={getApiMessage(loadError, lang, say('somethingwrong', 'Что-то пошло не так'))} onRetry={() => {
          setLoadError('');
          setReload(value => value + 1);
        }} />
      ) : null}

      {snapshot ? (
        <>
          <section aria-label={say('creators_oauth_apps', 'Мои приложения')} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{say('creators_oauth_apps', 'Мои приложения')}</h2>
            {snapshot.clients.length === 0 ? <p className="text-sm text-zinc-400">{say('creators_oauth_empty', 'Пока нет зарегистрированных приложений.')}</p> : null}
            {snapshot.clients.map(client => (
              <article id={`creator-client-${client.client_id}`} key={client.client_id} className="flex min-w-0 flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
                <h3 className="break-words font-semibold">{client.name}</h3>
                <span className="break-all text-sm text-zinc-400">{client.site_url}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <code className="break-all text-sm text-zinc-300">Client ID: {client.client_id}</code>
                  <button type="button" className={`${BUTTON} bg-zinc-800 hover:bg-zinc-700`} onClick={() => void copyId(client.client_id)}>{say('creators_oauth_copy_id', 'Скопировать Client ID')}</button>
                </div>
                <ul className="flex flex-col gap-3 break-all text-sm text-zinc-400" aria-label="Redirect URI">
                  {client.redirect_uris.map(uri => <li key={uri}>{uri}</li>)}
                </ul>
                <div className="flex flex-wrap gap-3">
                  <a href="#oauth-client-form" onClick={event => { if (busy) event.preventDefault(); else startEdit(client); }} aria-disabled={busy} className={`${BUTTON} bg-zinc-800 hover:bg-zinc-700 ${busy ? 'pointer-events-none opacity-50' : ''}`}>{say('edit', 'Изменить')}</a>
                  <button type="button" className={`${BUTTON} bg-zinc-800 text-rose-300 hover:bg-zinc-700`} disabled={busy} onClick={() => setDisabling(client)}>{say('creators_oauth_disable', 'Отключить')}</button>
                </div>
              </article>
            ))}
          </section>

          <form id="oauth-client-form" aria-busy={busy} onSubmit={submit} className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
            <h2 className="text-lg font-semibold">{editing ? say('creators_oauth_edit', 'Изменить приложение') : say('creators_oauth_new', 'Новое приложение')}</h2>
            {editing ? <p className="text-sm text-zinc-400">{say('creators_oauth_edit_warning', 'При изменении настроек выданные доступы будут отозваны. Пользователи смогут подключиться снова.')}</p> : null}
            <label className="flex flex-col"><span className={settingsLabel}>{say('creators_oauth_name', 'Название приложения')}</span>
              <span className={settingsPill}><input className={settingsField} required maxLength={128} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} disabled={busy} /></span>
            </label>
            <label className="flex flex-col"><span className={settingsLabel}>{say('creators_oauth_site', 'Сайт приложения')}</span>
              <span className={settingsPill}><input className={settingsField} required type="url" maxLength={255} placeholder="https://app.example.com" value={draft.site_url} onChange={event => setDraft({ ...draft, site_url: event.target.value })} disabled={busy} /></span>
            </label>
            <label className="flex flex-col gap-3 text-sm"><span className={settingsLabel}>Redirect URI
              </span><textarea className={settingsArea} aria-describedby="oauth-callback-help" required rows={3} maxLength={2565} placeholder="https://app.example.com/auth/callback" value={draft.callbacks} onChange={event => setDraft({ ...draft, callbacks: event.target.value })} disabled={busy} />
            </label>
            <p id="oauth-callback-help" className="text-sm text-zinc-400">{say('creators_oauth_callback_help', 'До пяти точных HTTPS-адресов, по одному на строку. Шаблоны и фрагменты не поддерживаются.')}</p>
            {formError ? <p role="alert" className="text-sm text-rose-300">{formError}</p> : null}
            <div className="flex flex-wrap gap-3">
              <LoadingButton type="submit" className={settingsPrimary} loading={busy && !disabling} disabled={busy} loadingText={lang?.saving}>
                {editing ? say('save', 'Сохранить') : say('creators_oauth_register', 'Зарегистрировать')}
              </LoadingButton>
              {editing ? <button type="button" className={`${BUTTON} bg-zinc-800 hover:bg-zinc-700`} disabled={busy} onClick={clearDraft}>{say('cancel', 'Отмена')}</button> : null}
            </div>
          </form>
        </>
      ) : null}

      <section className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
        <h2 className="font-semibold">{say('creators_oauth_integration', 'Подключение')}</h2>
        <p className="text-sm text-zinc-400">{say('creators_oauth_protocol', 'Публичный клиент: Client ID, Authorization Code, PKCE S256 и state. Client secret не нужен. Обмен требует тот же Redirect URI и возвращает только основные данные профиля без электронной почты.')}</p>
        <code className="break-all text-sm text-zinc-300">GET {SITE_URL}/oauth/authorize</code>
        <code className="break-all text-sm text-zinc-300">POST {API_BASE}api/V2/oauth/Token.php</code>
      </section>

      <Modal isOpen={Boolean(disabling)} onClose={() => { if (!busy) setDisabling(null); }} title={say('creators_oauth_disable', 'Отключить')} closeLabel={say('close', 'Закрыть')}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-300">{say('creators_oauth_disable_warning', 'Приложение перестанет принимать входы, а выданные доступы будут отозваны. Этот Client ID нельзя будет включить заново.')}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={`${BUTTON} bg-zinc-800 hover:bg-zinc-700`} disabled={busy} onClick={() => setDisabling(null)}>{say('cancel', 'Отмена')}</button>
            <LoadingButton type="button" className={`${BUTTON} bg-rose-700 hover:bg-rose-600`} loading={busy && Boolean(disabling)} disabled={!disabling} onClick={() => {
              if (disabling) void mutate({ action: 'disable', client_id: disabling.client_id });
            }}>{say('creators_oauth_disable', 'Отключить')}</LoadingButton>
          </div>
        </div>
      </Modal>
    </main>
  );
}
