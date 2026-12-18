'use client';

import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, type GameAccessScope } from '../../lib/api-v2';
import { connectedServiceUrl } from '../../lib/connected-services';
import { LoadingButton } from '../../components/loading-button';
import Modal from '../../components/modal';

interface GameAccessProps {
  gameId: number;
  gameTitle: string;
  siteUrl: string;
  requestedScopes: readonly GameAccessScope[];
  existingScopes: readonly GameAccessScope[];
  onDismiss: (scopes?: GameAccessScope[]) => void;
}

export default function GameAccess({ gameId, gameTitle, siteUrl, requestedScopes, existingScopes, onDismiss }: GameAccessProps) {
  const { isAuthenticated, lang } = useAuth();
  const { showNote } = useNotification();
  const [saving, setSaving] = useState(false);
  const [accepted, setAccepted] = useState<GameAccessScope[]>([]);
  const pending = useRef(false);
  const scopeLabels: Record<GameAccessScope, string | undefined> = {
    player_id: lang?.game_access_scope_player_id,
    player_login: lang?.game_access_scope_player_login,
    achievements: lang?.game_access_scope_achievements,
  };
  const host = connectedServiceUrl(siteUrl)?.hostname;
  const optionalScopes = requestedScopes.filter((scope) => scope !== 'player_id');

  if (!isAuthenticated || !host || !requestedScopes.length) return null;

  async function allow() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const scopes = [...new Set<GameAccessScope>(['player_id', ...existingScopes, ...accepted])];
      const result = await AncialAPI.authorizeGameAccess(gameId, siteUrl, scopes);
      onDismiss(result.scopes);
    } catch {
      showNote({ content: lang?.game_access_save_failed, type: 'error', time: 4 });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <Modal isOpen onClose={() => { if (!pending.current) onDismiss(); }} title={lang?.game_access_review} closeLabel={lang?.close}>
    <div className="flex flex-col gap-3">
      <p className="font-medium">{gameTitle} · {host}</p>
      <p className="text-sm text-zinc-400">{lang?.game_access_consent_intro}</p>
      <label className="flex items-center gap-3 text-sm text-zinc-300">
        <input type="checkbox" checked disabled /> {scopeLabels.player_id}
      </label>
      {optionalScopes.map((scope) => (
        <label key={scope} className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
          <input type="checkbox" disabled={saving || existingScopes.includes(scope)}
            checked={accepted.includes(scope) || existingScopes.includes(scope)} onChange={(event) => {
              const enabled = event.target.checked;
              setAccepted((previous) => enabled ? [...previous, scope] : previous.filter((item) => item !== scope));
            }} /> {scopeLabels[scope]}
        </label>
      ))}
      <p className="text-sm text-zinc-400">{lang?.game_access_consent_settings}</p>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" disabled={saving} onClick={() => onDismiss()}
          className="cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2 text-sm">{lang?.game_access_play_without || lang?.cancel}</button>
        <LoadingButton onClick={() => void allow()} loading={saving}
          className="cursor-pointer rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2 text-sm transition duration-300 hover:bg-purple-800 active:scale-95">
          {lang?.game_access_allow}
        </LoadingButton>
      </div>
    </div>
  </Modal>;
}
