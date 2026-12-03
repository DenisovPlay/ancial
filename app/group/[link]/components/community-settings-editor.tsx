'use client';

import { useState } from 'react';

import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { sanitizeUserHtml } from '../../../lib/sanitize-html';
import { communityErrorText } from '../lib/community-error';
import { Button, TextArea, TextInput } from './community-ui';

type Props = {
  communityId: number;
  description: string;
  link: string;
  name: string;
  onSaved: (nextLink: string) => Promise<void>;
};

function sanitizeLink(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
}

export default function CommunitySettingsEditor({ communityId, description, link, name, onSaved }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [form, setForm] = useState({ desk: description, name, slnk: link });
  const [saving, setSaving] = useState(false);
  const valid = form.name.trim() !== '' && form.slnk.trim() !== '';
  const dirty = form.desk !== description || form.name !== name || form.slnk !== link;

  const save = async () => {
    if (saving || !valid || !dirty) return;
    setSaving(true);
    try {
      await AncialAPI.updateGroupInfo({ gid: communityId, ...form });
      showNote({ content: lang?.community_saved || '', type: 'success', time: 4 });
      await onSaved(form.slnk);
    } catch (error) {
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-0.5" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="mb-3 flex items-center gap-3 rounded-3xl border border-amber-400/30 bg-amber-500/15 p-3 text-sm text-amber-300">
        <Icon name="IC-warning" className="h-8 w-8 shrink-0 fill-amber-400" />
        <div className="min-w-0" dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(lang?.editgroupWARN || '') }} />
      </div>
      <TextInput label={lang?.linktogroup} prefix="zypo.cc/$" value={form.slnk} onChange={(event) => setForm((current) => ({ ...current, slnk: sanitizeLink(event.target.value) }))} />
      <TextInput label={lang?.groupname} maxLength={80} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
      <TextArea label={lang?.groupdesc} maxLength={1000} value={form.desk} onChange={(event) => setForm((current) => ({ ...current, desk: event.target.value }))} />
      <Button type="submit" className="mt-3" disabled={saving || !valid || !dirty}>{lang?.apply}</Button>
    </form>
  );
}
