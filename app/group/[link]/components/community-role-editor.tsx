'use client';

import { useState } from 'react';

import ConfirmDeleteModal from '../../../components/confirm-delete-modal';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { canManageCommunityRole, type CommunityPermissionMap, type CommunityPermissionName, type CommunityRole, type CommunityRoleList } from '../lib/community-types';
import { communityErrorText } from '../lib/community-error';
import { communityRoleLabel } from '../lib/community-presentation';
import { Button, Card, SectionLabel, Switch, TextInput, ViewTransition, rowClass } from './community-ui';

const PERMISSION_GROUPS: Array<{ key: string; permissions: CommunityPermissionName[] }> = [
  { key: 'management', permissions: ['manage_community', 'manage_channels', 'manage_roles', 'manage_members', 'manage_invites', 'manage_join_requests', 'view_audit_log'] },
  { key: 'content', permissions: ['manage_posts', 'manage_messages'] },
  { key: 'channels', permissions: ['view_channel', 'send_messages', 'add_reactions', 'mention_everyone', 'connect_voice', 'speak_voice', 'manage_voice'] },
];

type RoleView = 'overview' | 'create_channel' | 'edit_channel' | 'categories' | 'channel_permissions' | 'create_role' | 'edit_role';
type Props = { communityId: number; onChanged: () => Promise<void>; onOpenView: (view: RoleView) => void; roleList: CommunityRoleList; view: RoleView };

const DEFAULT_PERMISSIONS: CommunityPermissionMap = { view_channel: true, send_messages: true };

export default function CommunityRoleEditor({ communityId, onChanged, onOpenView, roleList, view }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [editingRoleId, setEditingRoleId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#a855f7');
  const [permissions, setPermissions] = useState<CommunityPermissionMap>(DEFAULT_PERMISSIONS);
  const [saving, setSaving] = useState(false);
  const [pendingRoleId, setPendingRoleId] = useState<number | null>(null);
  const editingRole = editingRoleId ? roleList.roles.find((role) => role.id === editingRoleId) ?? null : null;

  const reset = () => { setEditingRoleId(null); setName(''); setColor('#a855f7'); setPermissions({ ...DEFAULT_PERMISSIONS }); };
  const openCreate = () => { reset(); onOpenView('create_role'); };
  const openEdit = (role: CommunityRole) => { setEditingRoleId(role.id); setName(role.name); setColor(role.color); setPermissions({ ...role.permissions }); onOpenView('edit_role'); };
  const closeForm = () => { reset(); onOpenView('overview'); };

  const saveRole = async () => {
    if ((!editingRole?.is_system && !name.trim()) || saving) return;
    setSaving(true);
    try {
      await AncialAPI.mutateCommunityRole({
        community_id: communityId,
        action: editingRoleId ? 'update' : 'create',
        role_id: editingRoleId ?? undefined,
        name: editingRole?.is_system ? undefined : name.trim(),
        color: editingRole?.is_system ? undefined : color,
        permissions,
      });
      await onChanged(); closeForm(); showNote({ content: lang?.community_saved || '', type: 'success', time: 4 });
    } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } finally { setSaving(false); }
  };
  const deleteRole = async (roleId: number) => { try { await AncialAPI.mutateCommunityRole({ community_id: communityId, action: 'delete', role_id: roleId }); await onChanged(); } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } };
  const confirmDeleteRole = () => { const roleId = pendingRoleId; setPendingRoleId(null); if (roleId) { closeForm(); void deleteRole(roleId); } };
  const moveRole = async (roleId: number, direction: -1 | 1) => {
    const customRoleIds = roleList.roles.filter((role) => !role.is_system).map((role) => role.id);
    const currentIndex = customRoleIds.indexOf(roleId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= customRoleIds.length) return;
    [customRoleIds[currentIndex], customRoleIds[nextIndex]] = [customRoleIds[nextIndex], customRoleIds[currentIndex]];
    try {
      await AncialAPI.mutateCommunityRole({ community_id: communityId, action: 'reorder', role_ids: customRoleIds });
      await onChanged();
    } catch (error) {
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    }
  };

  const roleForm = (
    <div className="flex flex-col gap-3">
      {!editingRole?.is_system ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <TextInput label={lang?.community_role_name} value={name} onChange={(event) => setName(event.target.value)} />
          <div className="flex flex-col">
            <span className="pl-4 z-20 text-zinc-400 whitespace-nowrap">{lang?.community_role_color}</span>
            <label className="relative -mt-3 z-10 flex h-12 cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/90 p-1 pl-3 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/60 active:scale-95 focus-within:ring-2 focus-within:ring-purple-400">
              <span className="font-mono text-sm uppercase text-zinc-400">{color}</span>
              <span className="h-10 w-10 shrink-0 rounded-full border border-zinc-600/30" style={{ backgroundColor: color }} />
              <input type="color" aria-label={lang?.community_role_color || ''} value={color} onChange={(event) => setColor(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </label>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/60 p-3 font-semibold text-zinc-100">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: editingRole.color }} />
          {communityRoleLabel(editingRole, lang)}
        </div>
      )}
      {PERMISSION_GROUPS.map((group) => (
        <section key={group.key} className="flex flex-col gap-3">
          <SectionLabel>{lang?.[`community_permission_group_${group.key}`]}</SectionLabel>
          <Card>
            {group.permissions.map((permission) => (
              <Switch
                key={permission}
                label={lang?.[`community_permission_${permission}`] || permission}
                checked={permissions[permission] === true}
                disabled={!editingRole?.is_system && roleList.permissions[permission] !== true}
                onChange={(next) => setPermissions((current) => ({ ...current, [permission]: next }))}
              />
            ))}
          </Card>
        </section>
      ))}
      {editingRole && !editingRole.is_system ? (() => {
        const ids = roleList.roles.filter((role) => !role.is_system).map((role) => role.id);
        const index = ids.indexOf(editingRole.id);
        const arrow = 'flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/90 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100';
        return (
          <div className="flex items-center gap-3">
            <button type="button" disabled={index <= 0} aria-label={lang?.community_role_move_up || ''} data-tip={lang?.community_role_move_up || ''} onClick={() => void moveRole(editingRole.id, -1)} className={arrow}>
              <Icon name="IC-chevron-left" className="h-5 w-5 rotate-90 fill-current" />
            </button>
            <button type="button" disabled={index < 0 || index >= ids.length - 1} aria-label={lang?.community_role_move_down || ''} data-tip={lang?.community_role_move_down || ''} onClick={() => void moveRole(editingRole.id, 1)} className={arrow}>
              <Icon name="IC-chevron-left" className="h-5 w-5 -rotate-90 fill-current" />
            </button>
            <Button variant="danger" onClick={() => setPendingRoleId(editingRole.id)}>{lang?.delete}</Button>
          </div>
        );
      })() : null}
      <div className="sticky bottom-0 z-[30] -mx-3 -mb-3 bg-gradient-to-t from-zinc-900 via-zinc-900/90 to-transparent px-3 pb-3 pt-6">
        <Button onClick={() => void saveRole()} disabled={saving || (!editingRole?.is_system && !name.trim())}>
          {editingRoleId ? lang?.community_update_role : lang?.community_create_role}
        </Button>
      </div>
    </div>
  );

  return <>
    <ViewTransition viewKey={view} forward={view !== 'overview'} className="flex flex-col gap-3">
    {view === 'overview' ? <>
      <Button onClick={openCreate}>{lang?.community_create_role}</Button>
      <div className="flex flex-col gap-3">
        {roleList.roles.map((role) => {
          const manageable = canManageCommunityRole({
            actorIsOwner: roleList.is_owner,
            actorPosition: roleList.highest_role_position,
            roleIsSystem: role.is_system,
            rolePosition: role.position,
          });
          const body = (
            <>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: role.color }} />
              <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">{communityRoleLabel(role, lang)}</span>
              <span className="text-xs text-zinc-500">{role.member_count}</span>
              {manageable ? <Icon name="IC-chevron-right" className="h-5 w-5 shrink-0 fill-zinc-600" /> : null}
            </>
          );
          return (
            <div key={role.id} className={rowClass}>
              {manageable ? (
                <button type="button" onClick={() => openEdit(role)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-full text-left transition-transform ease-[ease] duration-300 active:scale-95">{body}</button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
              )}
            </div>
          );
        })}
      </div>
    </> : null}
    {view === 'create_role' || view === 'edit_role' ? roleForm : null}
    </ViewTransition>
    <ConfirmDeleteModal isOpen={pendingRoleId !== null} onClose={() => setPendingRoleId(null)} onConfirm={confirmDeleteRole} title={lang?.delete || ''} description={lang?.community_role_delete_confirm || ''} confirmLabel={lang?.delete} cancelLabel={lang?.cancel} />
  </>;
}
