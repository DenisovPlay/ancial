'use client';

import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, type GameAccessScope } from '../../lib/api-v2';
import { connectedServiceUrl } from '../../lib/connected-services';
import { LoadingButton } from '../../components/loading-button';
import Modal from '../../components/modal';
import Icon from '../../components/svg-icon';

interface GameAccessProps {
  gameId: number;
  gameTitle: string;
  siteUrl: string;
  requestedScopes: readonly GameAccessScope[];
  existingScopes: readonly GameAccessScope[];
  onDismiss: (scopes?: GameAccessScope[]) => void;
}

const buttons = 'inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold duration-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60';

export default function GameAccess({ gameId, gameTitle, siteUrl, requestedScopes, existingScopes, onDismiss }: GameAccessProps) {
  const { isAuthenticated, lang } = useAuth();
  const { showNote } = useNotification();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const scopeLabels: Record<GameAccessScope, string | undefined> = {
    player_id: lang?.game_access_scope_player_id,
    player_login: lang?.game_access_prompt_player_login,
    achievements: lang?.game_access_prompt_achievements,
  };
  const host = connectedServiceUrl(siteUrl)?.hostname;
  const requested = [...new Set<GameAccessScope>(['player_id', ...requestedScopes])];

  if (!isAuthenticated || !host || !requestedScopes.length) return null;

  function decline() {
    if (!pending.current) onDismiss();
  }

  async function allow() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const scopes = [...new Set<GameAccessScope>([...existingScopes, ...requested])];
      const result = await AncialAPI.authorizeGameAccess(gameId, siteUrl, scopes);
      onDismiss(result.scopes);
    } catch {
      showNote({ content: lang?.game_access_save_failed, type: 'error', time: 4 });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={decline} title={lang?.game_access_review} closeLabel={lang?.decline}
      showHeader={false} bodyClassName="p-3 sm:p-6">
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-zinc-800/80 text-zinc-100" aria-hidden="true">
            <Icon name="IC-app-gamepad" className="size-6 fill-current" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-lg leading-tight font-semibold">{gameTitle}</h2>
            <p className="break-all text-xs text-zinc-400">{host}</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 rounded-3xl bg-zinc-800/50 p-3">
          <p className="text-sm font-medium text-white">{lang?.game_access_consent_intro}</p>
          <ul className="space-y-1.5 text-sm text-zinc-300">
            {requested.map(scope => (
              <li key={scope} className="flex items-baseline gap-3">
                <span aria-hidden="true" className="text-zinc-500">•</span>{scopeLabels[scope]}
              </li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={saving} onClick={decline}
            className={`${buttons} cursor-pointer bg-zinc-800 text-zinc-100 hover:bg-zinc-700`}>{lang?.decline}</button>
          <LoadingButton type="button" onClick={() => void allow()} loading={saving} aria-label={lang?.allow}
            className={`${buttons} cursor-pointer bg-white text-black hover:bg-zinc-200`}>
            {lang?.allow}
          </LoadingButton>
        </div>
      </div>
    </Modal>
  );
}
