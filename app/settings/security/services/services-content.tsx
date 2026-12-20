'use client';

import Link from "@/app/components/app-link";
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI, type AuthService } from '../../../lib/api-v2';
import { apiUrl } from '../../../lib/api-url';
import { connectedServiceKey, connectedServiceScopes, connectedServiceUrl } from '../../../lib/connected-services';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';
import Modal from '../../../components/modal';

function formatDateTime(value: string, langName?: string): string {
  const ts = value?.includes('T') ? value : value?.replace(' ', 'T');
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return value || '';
  const locale = langName === 'en' ? 'en-US' : langName === 'be' ? 'be-BY' : 'ru-RU';
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function ServicesSkeleton() {
  return (
    <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 p-3 border-b border-zinc-600/30 last:border-b-0">
          <div className="h-12 w-12 shrink-0 rounded-2xl bg-zinc-700/60 animate-pulse" />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="h-4 w-48 rounded-full bg-zinc-700/60 animate-pulse" />
            <div className="h-3 w-64 rounded-full bg-zinc-800 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ServiceIcon({ iconUrl, isGame }: { iconUrl?: string | null; isGame?: boolean }) {
  const [failed, setFailed] = useState(false);
  // The catalog uses first-party media IDs; don't promote arbitrary
  // relative paths to executable navigation or image requests.
  const storedGameIcon = isGame && iconUrl && /^\/api\/V2\/media\/Image\.php\?id=[1-9][0-9]*$/.test(iconUrl)
    ? apiUrl(iconUrl) : null;
  const icon = storedGameIcon ?? connectedServiceUrl(iconUrl)?.href;

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/10 overflow-hidden">
      {icon && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" referrerPolicy="no-referrer" loading="lazy"
          className="h-8 w-8 object-contain" onError={() => setFailed(true)} />
      ) : (
        <Icon name={isGame ? 'IC-app-gamepad' : 'IC-globe'} className="h-6 w-6 fill-indigo-400" />
      )}
    </div>
  );
}

type ServicesState = { status: 'loading' | 'failed'; services?: never } | { status: 'ready'; services: AuthService[] };

export default function ServicesContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login?backurl=/settings/security/services');
  }, [isAuthenticated, isLoading, router]);

  if (isLoading && !user) return <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>;
  if (!isAuthenticated || !user) return null;
  // Grants are private and revoked state needs freshness; never load another
  // account's data from the old shared localStorage record.
  return <ServicesPanel key={user.id} />;
}

function ServicesPanel() {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [result, setResult] = useState<ServicesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'one' | 'all' | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const pendingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void AncialAPI.authServices().then(
      ({ services }) => {
        if (!cancelled) setResult({ status: 'ready', services: Array.isArray(services) ? services : [] });
      },
      () => {
        if (!cancelled) setResult({ status: 'failed' });
      },
    );
    return () => { cancelled = true; };
  }, [attempt]);

  const services = result.services ?? [];
  const selected = services.find((service) => connectedServiceKey(service) === selectedKey);
  const selectedUrl = connectedServiceUrl(selected?.site_url);
  const scopes = connectedServiceScopes(selected?.scope ?? '');
  const labels: Record<string, string | undefined> = {
    player_id: lang?.game_access_scope_player_id,
    player_login: lang?.game_access_scope_player_login,
    achievements: lang?.game_access_scope_achievements,
    profile: lang?.services_scope_profile,
  };

  async function revoke(service?: AuthService) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPendingAction(service ? 'one' : 'all');
    try {
      const updated = service ? await AncialAPI.revokeAuthService(service.client_id, service.service_type)
        : await AncialAPI.revokeAllAuthServices();
      setResult({ status: 'ready', services: Array.isArray(updated.services) ? updated.services : [] });
      setSelectedKey(null);
      setConfirmAll(false);
      showNote({ content: service ? lang?.services_revoked_ok : lang?.services_all_revoked_ok, type: 'success', time: 3 });
    } catch {
      showNote({ content: lang?.services_revoke_error, type: 'error', time: 4 });
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 pb-24 lg:pb-3 w-full">
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link href="/settings/security" className="w-fit text-3xl font-extralight leading-tight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer">
            <Icon name="IC-chevron-left" className="w-8 h-8 shrink-0 fill-white inline" />
            {lang?.connected_services}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        {result.status === 'loading' ? <ServicesSkeleton />
          : result.status === 'failed' ? <ErrorState title={lang?.services_load_error} onRetry={() => {
              setResult({ status: 'loading' });
              setAttempt((value) => value + 1);
            }} />
          : services.length === 0 ? <div className="rounded-3xl border border-zinc-600/30 bg-zinc-900 p-6 text-center text-sm text-zinc-500">{lang?.services_empty}</div>
          : <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
            {services.map((service) => {
              const key = connectedServiceKey(service);
              const site = connectedServiceUrl(service.site_url);
              const linkText = site ? site.host + (site.pathname === '/' ? '' : site.pathname) : null;
              const authorized = formatDateTime(service.authorized_at, lang?.langname);
              return (
                <button key={key} type="button" aria-haspopup="dialog" onClick={() => setSelectedKey(key)}
                  className="flex w-full items-center gap-3 p-3 border-b border-zinc-600/30 last:border-b-0 text-left hover:bg-zinc-800 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-indigo-400 cursor-pointer transition-[background-color,border-color,outline-color] ease-[ease] duration-300">
                  <ServiceIcon key={service.icon_url} iconUrl={service.icon_url} isGame={service.service_type === 'game'} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-base font-semibold text-white">{service.client_name}</span>
                    {linkText ? <span className="truncate text-sm text-zinc-400">{linkText}</span> : null}
                    {authorized ? <span className="truncate text-xs text-zinc-400">{lang?.services_authorized_at}: {authorized}</span> : null}
                  </span>
                  <Icon name="IC-chevron-right" className="h-5 w-5 shrink-0 fill-zinc-400" />
                </button>
              );
            })}
          </div>}

        {services.length > 0 ? (
          <button type="button" aria-haspopup="dialog" onClick={() => setConfirmAll(true)}
            className="w-full cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-[background-color,color,scale,transform] ease-[ease] duration-300 hover:bg-red-500/15 hover:text-red-300 active:scale-95">
            {lang?.services_revoke_all}
          </button>
        ) : null}
      </div>

      <Modal isOpen={Boolean(selected)} onClose={() => setSelectedKey(null)} title={selected?.client_name} closeLabel={lang?.close}>
        {selected ? <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <ServiceIcon key={selected.icon_url} iconUrl={selected.icon_url} isGame={selected.service_type === 'game'} />
            <div className="min-w-0">
              {selectedUrl ? <a href={selectedUrl.href} target="_blank" rel="noopener noreferrer"
                className="break-all text-indigo-300 hover:underline">{selectedUrl.href}</a> : null}
              {selected.authorized_at ? <p className="text-sm text-zinc-400">
                {lang?.services_authorized_at}: {formatDateTime(selected.authorized_at, lang?.langname)}
              </p> : null}
              {selected.last_used_at ? <p className="text-sm text-zinc-400">
                {lang?.services_last_used}: {formatDateTime(selected.last_used_at, lang?.langname)}
              </p> : null}
            </div>
          </div>
          <div className="rounded-3xl border border-zinc-600/30 p-3">
            <p className="font-medium">{lang?.services_permissions}</p>
            {scopes.length > 0
              ? <ul className="list-disc ps-6 text-sm text-zinc-300">{scopes.map((scope) => <li key={scope}>{labels[scope] ?? scope}</li>)}</ul>
              : <p className="text-sm text-zinc-400">{lang?.services_permissions_empty}</p>}
          </div>
          {selected.service_type === 'game' ? <p className="text-sm text-zinc-400">{lang?.game_access_external_progress}</p> : null}
          <LoadingButton onClick={() => void revoke(selected)} loading={pendingAction === 'one'} disabled={pendingAction === 'all'}
            className="cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2 text-red-300 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-red-500/15 active:scale-95">
            {lang?.services_revoke}
          </LoadingButton>
        </div> : null}
      </Modal>

      <Modal isOpen={confirmAll} onClose={() => setConfirmAll(false)} title={lang?.services_revoke_all} closeLabel={lang?.close}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-300">{lang?.services_revoke_all_confirmation}</p>
          <LoadingButton onClick={() => void revoke()} loading={pendingAction === 'all'} disabled={pendingAction === 'one'}
            className="cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2 text-red-300 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-red-500/15 active:scale-95">
            {lang?.services_revoke_all}
          </LoadingButton>
        </div>
      </Modal>
    </div>
  );
}
