'use client';

import { useState } from 'react';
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
  /**
   * Only a verified first-party integration may supply this. Do not populate
   * from window messages originating in an opaque sandboxed frame.
   */
  requestedScopes?: readonly GameAccessScope[];
  onGranted?: (scopes: GameAccessScope[]) => void;
}

export default function GameAccess({ gameId, gameTitle, siteUrl, requestedScopes, onGranted }: GameAccessProps) {
  const { isAuthenticated, lang } = useAuth();
  const { showNote } = useNotification();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [accepted, setAccepted] = useState<GameAccessScope[]>([]);
  const scopeLabels: Record<GameAccessScope, string | undefined> = {
    player_id: lang?.game_access_scope_player_id,
    saves: lang?.game_access_scope_saves,
    achievements: lang?.game_access_scope_achievements,
  };
  const host = connectedServiceUrl(siteUrl)?.hostname;
  const optionalScopes = [...new Set(requestedScopes ?? [])].filter((scope) => scope === 'saves' || scope === 'achievements');

  if (!isAuthenticated || !host || !requestedScopes?.length) return null;

  async function allow() {
    if (saving) return;
    setSaving(true);
    try {
      const result = await AncialAPI.authorizeGameAccess(gameId, siteUrl, ['player_id', ...accepted]);
      setDialogOpen(false);
      onGranted?.(result.scopes);
    } catch {
      showNote({ content: lang?.game_access_save_failed, type: 'error', time: 4 });
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-900 px-4 py-2 text-sm duration-300 hover:bg-zinc-800 active:scale-95"
      onClick={() => { setAccepted([]); setDialogOpen(true); }}>
      {lang?.game_access_review}
    </button>
    <Modal isOpen={dialogOpen} onClose={() => setDialogOpen(false)} title={lang?.game_access_review} closeLabel={lang?.close}>
      <div className="flex flex-col gap-3">
        <p className="font-medium">{gameTitle} · {host}</p>
        <p className="text-sm text-zinc-400">{lang?.game_access_consent_intro}</p>
        <label className="flex items-center gap-3 text-sm text-zinc-300">
          <input type="checkbox" checked disabled /> {scopeLabels.player_id}
        </label>
        {optionalScopes.map((scope) => (
          <label key={scope} className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
            <input type="checkbox" checked={accepted.includes(scope)} onChange={(event) => {
              const enabled = event.target.checked;
              setAccepted((previous) => enabled ? [...previous, scope] : previous.filter((item) => item !== scope));
            }} /> {scopeLabels[scope]}
          </label>
        ))}
        <p className="text-sm text-zinc-400">{lang?.game_access_consent_settings}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" disabled={saving} onClick={() => setDialogOpen(false)}
            className="cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2 text-sm">{lang?.cancel}</button>
          <LoadingButton onClick={() => void allow()} loading={saving}
            className="cursor-pointer rounded-full border border-zinc-600/30 bg-indigo-600 px-4 py-2 text-sm">
            {lang?.game_access_allow}
          </LoadingButton>
        </div>
      </div>
    </Modal>
  </>;
}
