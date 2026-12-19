'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import ConfirmDeleteModal from '../../../components/confirm-delete-modal';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import {
  COMMUNITY_CHANNEL_PERMISSION_NAMES,
  type CommunityChannel,
  type CommunityPermissionMap,
  type CommunityPermissionName,
  type CommunityRole,
  type CommunityStructure,
} from '../lib/community-types';
import { communityErrorText } from '../lib/community-error';
import { Button, Card, IconButton, Segmented, Select, SectionLabel, Switch, TextInput, ViewTransition, rowClass } from './community-ui';

type ChannelView = 'overview' | 'create_channel' | 'edit_channel' | 'categories' | 'channel_permissions' | 'create_role' | 'edit_role';
type OverrideValue = 'inherit' | 'allow' | 'deny';
type Props = { communityId: number; onChanged: () => Promise<void>; onOpenView: (view: ChannelView) => void; roles: CommunityRole[]; structure: CommunityStructure; view: ChannelView };
type PendingDelete = { id: number; kind: 'category' | 'channel' };

export default function CommunityChannelEditor({ communityId, onChanged, onOpenView, roles, structure, view }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  const [slowMode, setSlowMode] = useState(0);
  const editingIdRef = useRef(0);
  const [categoryName, setCategoryName] = useState('');
  const [pickedDialogId, setOverrideDialogId] = useState(0);
  const [pickedRoleId, setOverrideRoleId] = useState(0);
  const overrideDialogId = pickedDialogId || structure.channels[0]?.id || 0;
  const overrideRoleId = pickedRoleId || (roles.find((role) => role.system_key === 'member') ?? roles[0])?.id || 0;
  const [overrideValues, setOverrideValues] = useState<Partial<Record<CommunityPermissionName, OverrideValue>>>({});
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  const selectedRoleOverride = useMemo(() => ({ dialogId: overrideDialogId, roleId: overrideRoleId }), [overrideDialogId, overrideRoleId]);
  useEffect(() => {
    if (!selectedRoleOverride.dialogId || !selectedRoleOverride.roleId) {
      return;
    }
    let active = true;
    void AncialAPI.communityChannelOverrides(communityId, selectedRoleOverride.dialogId).then(({ overrides }) => {
      if (!active) return;
      const current = overrides.find((entry) => entry.target_type === 'role' && entry.target_id === selectedRoleOverride.roleId);
      const values: Partial<Record<CommunityPermissionName, OverrideValue>> = {};
      for (const permission of COMMUNITY_CHANNEL_PERMISSION_NAMES) {
        values[permission] = current?.deny[permission] ? 'deny' : current?.allow[permission] ? 'allow' : 'inherit';
      }
      setOverrideValues(values);
    }).catch(() => { if (active) setOverrideValues({}); });
    return () => { active = false; };
  }, [communityId, selectedRoleOverride]);

  const grouped = useMemo(() => {
    const known = new Set(structure.categories.map((category) => category.id));
    return {
      loose: structure.channels.filter((channel) => !channel.category_id || !known.has(channel.category_id)),
      sections: structure.categories
        .map((category) => ({ category, channels: structure.channels.filter((channel) => channel.category_id === category.id) }))
        .filter((section) => section.channels.length > 0),
    };
  }, [structure.categories, structure.channels]);

  const resetChannel = () => { setTitle(''); setCategoryId(null); setVoiceEnabled(true); setReadOnly(false); setSlowMode(0); editingIdRef.current = 0; };
  const openCreate = () => { resetChannel(); onOpenView('create_channel'); };
  const openEdit = (channel: CommunityChannel) => {
    editingIdRef.current = channel.id; setTitle(channel.title); setCategoryId(channel.category_id); setVoiceEnabled(channel.voice_enabled); setReadOnly(channel.read_only); setSlowMode(channel.slow_mode_seconds); onOpenView('edit_channel');
  };
  const saveChannel = async (action: 'create' | 'update') => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await AncialAPI.mutateCommunityChannel({ community_id: communityId, action, dialog_id: action === 'update' ? editingIdRef.current : undefined, title: title.trim(), channel_type: 'text', category_id: categoryId, voice_enabled: voiceEnabled, read_only: readOnly, slow_mode_seconds: slowMode });
      resetChannel(); await onChanged(); onOpenView('overview'); showNote({ content: lang?.community_saved || '', type: 'success', time: 4 });
    } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } finally { setSaving(false); }
  };
  const createCategory = async () => { if (!categoryName.trim()) return; try { await AncialAPI.mutateCommunityCategory({ community_id: communityId, action: 'create', name: categoryName.trim() }); setCategoryName(''); await onChanged(); } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } };
  const deleteCategory = async (id: number) => { try { await AncialAPI.mutateCommunityCategory({ community_id: communityId, action: 'delete', category_id: id }); await onChanged(); } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } };
  const deleteChannel = async (dialogId: number) => { try { await AncialAPI.mutateCommunityChannel({ community_id: communityId, action: 'delete', dialog_id: dialogId }); await onChanged(); } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); } };
  const saveOverride = async () => {
    if (!overrideDialogId || !overrideRoleId) return;
    const allow: CommunityPermissionMap = {}; const deny: CommunityPermissionMap = {};
    for (const permission of COMMUNITY_CHANNEL_PERMISSION_NAMES) { if (overrideValues[permission] === 'allow') allow[permission] = true; if (overrideValues[permission] === 'deny') deny[permission] = true; }
    try { await AncialAPI.mutateCommunityChannelOverride({ community_id: communityId, dialog_id: overrideDialogId, target_type: 'role', target_id: overrideRoleId, allow, deny }); await onChanged(); showNote({ content: lang?.community_saved || '', type: 'success', time: 4 }); } catch (error) { showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 }); }
  };
  const confirmDelete = () => { const pending = pendingDelete; setPendingDelete(null); if (!pending) return; if (pending.kind === 'category') void deleteCategory(pending.id); else void deleteChannel(pending.id); };

  const channelRow = (channel: CommunityChannel) => (
    <div key={channel.id} className={rowClass}>
      <button type="button" onClick={() => openEdit(channel)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-full text-left transition-transform ease-[ease] duration-300 active:scale-95">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-lg text-zinc-300">#</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-zinc-100">{channel.title}</span>
          {channel.voice_enabled ? <span className="block truncate text-xs text-green-400">{lang?.community_channel_calls}</span> : null}
        </span>
      </button>
      <IconButton icon="IC-trash" label={lang?.delete || ''} danger onClick={() => setPendingDelete({ id: channel.id, kind: 'channel' })} />
    </div>
  );

  const categoryOptions = [
    { value: '', label: lang?.community_channel_uncategorized || '' },
    ...structure.categories.map((category) => ({ value: String(category.id), label: category.name })),
  ];

  const channelForm = (action: 'create' | 'update') => (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <TextInput label={lang?.community_channel_name} value={title} onChange={(event) => setTitle(event.target.value)} />
        <Select label={lang?.community_categories} value={categoryId === null ? '' : String(categoryId)} options={categoryOptions} onChange={(next) => setCategoryId(next ? Number(next) : null)} />
      </div>
      <Card>
        <Switch checked={voiceEnabled} label={lang?.community_channel_calls || ''} onChange={setVoiceEnabled} />
        <Switch checked={readOnly} label={lang?.community_channel_read_only || ''} onChange={setReadOnly} />
      </Card>
      <TextInput type="number" min={0} max={21600} label={lang?.community_slow_mode || 'Slow mode'} value={slowMode} onChange={(event) => { const value = event.target.valueAsNumber; setSlowMode(Number.isFinite(value) ? value : 0); }} />
      <Button disabled={saving || !title.trim()} onClick={() => void saveChannel(action)}>{action === 'create' ? lang?.community_create_channel : lang?.save}</Button>
    </div>
  );

  const roleOptions = roles.map((role) => ({ value: String(role.id), label: role.name, color: role.color }));
  const channelOptions = structure.channels.map((channel) => ({ value: String(channel.id), label: channel.title }));
  const overrideTones = { allow: 'allow', deny: 'deny', inherit: 'default' } as const;

  return <>
    <ViewTransition viewKey={view} forward={view !== 'overview'} className="flex flex-col gap-3">
    {view === 'overview' ? <>
      <div className="grid grid-cols-3 gap-3">
        <Button size="sm" onClick={openCreate} className="!gap-1.5 !px-3"><Icon name="IC-plus" className="h-5 w-5 shrink-0 fill-current" />{lang?.community_btn_channel}</Button>
        <Button size="sm" variant="secondary" onClick={() => onOpenView('categories')} className="!gap-1.5 !px-3"><Icon name="IC-plus" className="h-5 w-5 shrink-0 fill-current" />{lang?.community_btn_category}</Button>
        <Button size="sm" variant="secondary" onClick={() => onOpenView('channel_permissions')} className="!px-3">{lang?.community_btn_permissions}</Button>
      </div>
      {grouped.loose.length > 0 ? <div className="flex flex-col gap-3">{grouped.loose.map(channelRow)}</div> : null}
      {grouped.sections.map(({ category, channels }) => (
        <section key={category.id} className="flex flex-col gap-3">
          <SectionLabel>{category.name}</SectionLabel>
          {channels.map(channelRow)}
        </section>
      ))}
    </> : null}

    {view === 'create_channel' ? channelForm('create') : null}
    {view === 'edit_channel' ? channelForm('update') : null}

    {view === 'categories' ? <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        <TextInput className="min-w-0 flex-1" aria-label={lang?.community_category_name || ''} value={categoryName} onChange={(event) => setCategoryName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void createCategory(); }} placeholder={lang?.community_category_name} />
        <Button aria-label={lang?.community_create_category || ''} data-tip={lang?.community_create_category || ''} disabled={!categoryName.trim()} onClick={() => void createCategory()} className="!h-12 !w-12 shrink-0 !p-0">
          <Icon name="IC-plus" className="h-6 w-6 fill-current" />
        </Button>
      </div>
      {structure.categories.map((category) => (
        <div key={category.id} className={rowClass}>
          <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">{category.name}</span>
          <IconButton icon="IC-trash" label={lang?.delete || ''} danger onClick={() => setPendingDelete({ id: category.id, kind: 'category' })} />
        </div>
      ))}
    </div> : null}

    {view === 'channel_permissions' ? <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select ariaLabel={lang?.community_select_channel || ''} placeholder={lang?.community_select_channel} value={overrideDialogId ? String(overrideDialogId) : ''} options={channelOptions} onChange={(next) => { setOverrideDialogId(Number(next)); setOverrideValues({}); }} />
        <Select ariaLabel={lang?.community_select_role || ''} placeholder={lang?.community_select_role} value={overrideRoleId ? String(overrideRoleId) : ''} options={roleOptions} onChange={(next) => { setOverrideRoleId(Number(next)); setOverrideValues({}); }} />
      </div>
      {overrideDialogId && overrideRoleId ? <>
        <Card>
          {COMMUNITY_CHANNEL_PERMISSION_NAMES.map((permission) => (
            <div key={permission} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 text-sm text-zinc-100">{lang?.[`community_permission_${permission}`]}</span>
              <Segmented<OverrideValue>
                value={overrideValues[permission] ?? 'inherit'}
                onChange={(next) => setOverrideValues((current) => ({ ...current, [permission]: next }))}
                options={(['inherit', 'allow', 'deny'] as OverrideValue[]).map((value) => ({ value, label: lang?.[`community_${value}`] || value, tone: overrideTones[value] }))}
              />
            </div>
          ))}
        </Card>
        <Button onClick={() => void saveOverride()}>{lang?.save}</Button>
      </> : null}
    </div> : null}

    </ViewTransition>
    <ConfirmDeleteModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)} onConfirm={confirmDelete} title={lang?.delete || ''} description={pendingDelete?.kind === 'category' ? (lang?.community_category_delete_confirm || '') : (lang?.community_channel_delete_confirm || '')} confirmLabel={lang?.delete} cancelLabel={lang?.cancel} />
  </>;
}
