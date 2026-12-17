'use client';

import { LoadingButton } from '../../components/loading-button';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import BrandLoader from '../../components/brand-loader';
import { SkeletonRows } from '../../components/skeletons';
import { Dropdown, DropdownItem } from '../../components/navigation';
import Icon from '../../components/svg-icon';
import ErrorState from '../../components/error-state';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { getApiMessage } from '../../lib/api-v2';
import { developerOAuthApi, type DeveloperOAuthClient } from './oauth-api';

const BUTTON = 'inline-flex items-center justify-center rounded-full border border-zinc-600/30 px-4 py-2 duration-300 active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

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
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [disabling, setDisabling] = useState<DeveloperOAuthClient | null>(null);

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
      if (id.startsWith('creator-client-')) {
        document.getElementById(id)?.scrollIntoView({ block: 'center' });
      }
    };
    revealTarget();
    window.addEventListener('hashchange', revealTarget);
    return () => window.removeEventListener('hashchange', revealTarget);
  }, [snapshot]);

  const say = (key: string, fallback: string) => lang?.[key] || fallback;

  const disable = async (client: DeveloperOAuthClient) => {
    if (!snapshot || busy) return;
    setBusy(true);
    try {
      const result = await developerOAuthApi.change(snapshot.csrf, { action: 'disable', client_id: client.client_id });
      setSnapshot({ ...snapshot, clients: result.clients });
      setDisabling(null);
    } catch (error: unknown) {
      const message = getApiMessage(error instanceof Error ? error.message : null, lang, say('somethingwrong', 'Что-то пошло не так'));
      showNote({ content: message, type: 'error', time: 5 });
    } finally {
      setBusy(false);
    }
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
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-zinc-100">{say('creators_oauth_heading', 'OAuth-приложения')}</h1>
        <Link href="/creators/oauth/new" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black shadow duration-300 hover:bg-zinc-200 active:scale-95">
          <Icon name="IC-plus" className="h-4 w-4 fill-current" />
          {say('creators_oauth_new', 'Новое приложение')}
        </Link>
      </header>

      {!snapshot && !loadError ? <SkeletonRows rows={3} mediaClassName="h-14 w-14" /> : null}
      {!snapshot && loadError ? (
        <ErrorState description={getApiMessage(loadError, lang, say('somethingwrong', 'Что-то пошло не так'))} onRetry={() => {
          setLoadError('');
          setReload(value => value + 1);
        }} />
      ) : null}

      {snapshot ? (
        <section aria-label={say('creators_oauth_apps', 'Мои приложения')} className="flex flex-col gap-3">
          {snapshot.clients.length === 0 ? <p className="rounded-3xl border border-zinc-600/30 px-3 py-6 text-center text-sm text-zinc-400">{say('creators_oauth_empty', 'Пока нет зарегистрированных приложений.')}</p> : null}
          {snapshot.clients.map(client => {
            const href = `/creators/oauth/edit?id=${encodeURIComponent(client.client_id)}`;
            return (
              <article id={`creator-client-${client.client_id}`} key={client.client_id} className="flex min-w-0 scroll-mt-24 items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/40 pr-3">
                <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 rounded-full">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-400/10 text-blue-400">
                    <Icon name="IC-link" className="h-6 w-6 fill-current" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold text-white">{client.name}</span>
                    <span className="truncate text-sm text-zinc-400">{client.site_url}</span>
                  </span>
                </Link>
                <Dropdown position="bottom" align="end" portal width="auto" triggerSize="sm" triggerAriaLabel={client.name}>
                  <DropdownItem href={href} icon="IC-edit">{say('edit', 'Изменить')}</DropdownItem>
                  <DropdownItem icon="IC-copy-file" onClick={() => void copyId(client.client_id)}>{say('creators_oauth_copy_id', 'Скопировать Client ID')}</DropdownItem>
                  <DropdownItem icon="IC-close" onClick={() => setDisabling(client)}>{say('creators_oauth_disable', 'Отключить')}</DropdownItem>
                </Dropdown>
              </article>
            );
          })}
        </section>
      ) : null}

      <Modal isOpen={Boolean(disabling)} onClose={() => { if (!busy) setDisabling(null); }} title={say('creators_oauth_disable', 'Отключить')} closeLabel={say('close', 'Закрыть')}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-300">{say('creators_oauth_disable_warning', 'Приложение перестанет принимать входы, а выданные доступы будут отозваны. Этот Client ID нельзя будет включить заново.')}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={`${BUTTON} bg-zinc-800 hover:bg-zinc-700`} disabled={busy} onClick={() => setDisabling(null)}>{say('cancel', 'Отмена')}</button>
            <LoadingButton type="button" className={`${BUTTON} bg-rose-700 hover:bg-rose-600`} loading={busy && Boolean(disabling)} disabled={!disabling} onClick={() => {
              if (disabling) void disable(disabling);
            }}>{say('creators_oauth_disable', 'Отключить')}</LoadingButton>
          </div>
        </div>
      </Modal>
    </main>
  );
}
