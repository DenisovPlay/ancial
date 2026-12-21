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

const revokeButtonTone = 'bg-red-600/25 text-white hover:bg-red-600/80';
const revokeButtonClassName = 'w-full cursor-pointer rounded-3xl border border-zinc-600/30 px-4 py-2 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:cursor-not-allowed';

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

function ServiceIcon({ iconUrl, isGame, compact = false }: { iconUrl?: string | null; isGame?: boolean; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  // The catalog uses first-party media IDs; don't promote arbitrary
  // relative paths to executable navigation or image requests.
  const storedGameIcon = isGame && iconUrl && /^\/api\/V2\/media\/Image\.php\?id=[1-9][0-9]*$/.test(iconUrl)
    ? apiUrl(iconUrl) : null;
  const icon = storedGameIcon ?? connectedServiceUrl(iconUrl)?.href;

  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden bg-indigo-500/10 ${compact ? 'size-12 rounded-2xl lg:size-10 lg:rounded-xl' : 'size-12 rounded-2xl'}`}>
      {icon && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" referrerPolicy="no-referrer" loading="lazy"
          className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <Icon name={isGame ? 'IC-app-gamepad' : 'IC-globe'} className={compact ? 'size-6 fill-indigo-400 lg:size-5' : 'size-6 fill-indigo-400'} />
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
  const selectedSiteLabel = selectedUrl ? selectedUrl.host + (selectedUrl.pathname === '/' ? '' : selectedUrl.pathname) : null;
  const selectedAuthorized = formatDateTime(selected?.authorized_at ?? '', lang?.langname);
  const scopes = connectedServiceScopes(selected?.scope ?? '');
  const labels: Record<string, string | undefined> = {
    player_id: lang?.services_scope_player_id,
    player_login: lang?.game_access_prompt_player_login,
    achievements: lang?.services_scope_achievements,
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
                  className="flex w-full items-center gap-3 p-3 border-b border-zinc-600/30 last:border-b-0 text-left hover:bg-zinc-800 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-indigo-400 cursor-pointer transition-[background-color,border-color,border-radius,outline-color,scale,transform] ease-[ease] duration-300 active:scale-95 active:rounded-3xl">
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
            className={`w-full cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2.5 text-sm font-medium transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 ${revokeButtonTone}`}>
            {lang?.services_revoke_all}
          </button>
        ) : null}
      </div>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelectedKey(null)}
        title={selected?.client_name}
        closeLabel={lang?.close}
        titleIcon={selected ? (
          <ServiceIcon compact key={selected.icon_url} iconUrl={selected.icon_url} isGame={selected.service_type === 'game'} />
        ) : null}
        titleDetails={
          <>
            {selectedUrl && selectedSiteLabel ? (
              <a href={selectedUrl.href} title={selectedUrl.href} target="_blank" rel="noopener noreferrer"
                className="block text-[13px] leading-tight text-zinc-300 underline [overflow-wrap:anywhere] decoration-transparent transition-colors duration-300 hover:text-white hover:decoration-current focus-visible:text-white focus-visible:decoration-current">{selectedSiteLabel}</a>
            ) : null}
          </>
        }
      >
        {selected ? <div className="flex flex-col gap-3">
          {selectedAuthorized ? (
            <p className="text-sm text-zinc-400">{lang?.services_authorized_at}: {selectedAuthorized}</p>
          ) : null}
          {scopes.length > 0 ? (
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">{lang?.services_permissions}</p>
              <ul className="list-disc ps-5 text-sm text-zinc-300">
                {scopes.map((scope) => <li key={scope}>{labels[scope] ?? scope}</li>)}
              </ul>
            </div>
          ) : null}
          <LoadingButton onClick={() => void revoke(selected)} loading={pendingAction === 'one'} disabled={pendingAction === 'all'}
            className={`${revokeButtonClassName} ${revokeButtonTone}`}>
            {lang?.services_revoke}
          </LoadingButton>
        </div> : null}
      </Modal>

      <Modal isOpen={confirmAll} onClose={() => setConfirmAll(false)} title={lang?.services_revoke_all} closeLabel={lang?.close}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-300">{lang?.services_revoke_all_confirmation}</p>
          <LoadingButton onClick={() => void revoke()} loading={pendingAction === 'all'} disabled={pendingAction === 'one'}
            className={`${revokeButtonClassName} ${revokeButtonTone}`}>
            {lang?.services_revoke_all}
          </LoadingButton>
        </div>
      </Modal>
    </div>
  );
}
