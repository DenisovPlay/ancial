'use client';

import { useState } from 'react';

import SocialLinksInput, { appendSocialLink } from '../../../components/social-links-input';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { sanitizeUserHtml } from '../../../lib/sanitize-html';
import type { SocialLink } from '../../../lib/social-links';
import { communityErrorText } from '../lib/community-error';
import { Button, TextArea, TextInput } from './community-ui';

type Props = {
  communityId: number;
  description: string;
  link: string;
  name: string;
  socials?: SocialLink[];
  onSaved: (nextLink: string) => Promise<void>;
};

function sanitizeLink(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
}

export default function CommunitySettingsEditor({ communityId, description, link, name, socials: initialSocials = [], onSaved }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [form, setForm] = useState({ desk: description, name, slnk: link });
  const [socials, setSocials] = useState<SocialLink[]>(initialSocials);
  const [newValue, setNewValue] = useState('');
  const [saving, setSaving] = useState(false);

  const valid = form.name.trim() !== '' && form.slnk.trim() !== '';
  const socialsChanged = JSON.stringify(socials) !== JSON.stringify(initialSocials) || newValue.trim() !== '';
  const dirty = form.desk !== description || form.name !== name || form.slnk !== link || socialsChanged;

  const save = async () => {
    if (saving || !valid || !dirty) return;
    let nextSocials = socials;
    if (newValue.trim()) {
      const appended = appendSocialLink(socials, newValue);
      if (!appended.ok) {
        showNote({ content: lang?.community_socials_invalid || 'Укажите корректную ссылку', type: 'error', time: 4 });
        return;
      }
      nextSocials = appended.next;
      setSocials(nextSocials);
      setNewValue('');
    }
    setSaving(true);
    try {
      await AncialAPI.updateGroupInfo({
        gid: communityId,
        ...form,
        socials: JSON.stringify(nextSocials),
      });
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
      <div className="mb-1 flex items-center gap-3 rounded-3xl border border-amber-400/30 bg-amber-500/15 p-3 text-sm text-amber-300">
        <Icon name="IC-warning" className="h-8 w-8 shrink-0 fill-amber-400" />
        <div className="min-w-0" dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(lang?.editgroupWARN || '') }} />
      </div>
      <TextInput label={lang?.linktogroup} prefix="zypo.cc/$" value={form.slnk} onChange={(event) => setForm((current) => ({ ...current, slnk: sanitizeLink(event.target.value) }))} />
      <TextInput label={lang?.groupname} maxLength={80} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
      <TextArea label={lang?.groupdesc} maxLength={1000} value={form.desk} onChange={(event) => setForm((current) => ({ ...current, desk: event.target.value }))} />

      <SocialLinksInput
        id="community-socials-input"
        label={lang?.community_socials || 'Ссылки и соцсети'}
        value={socials}
        onChange={setSocials}
        draft={newValue}
        onDraftChange={setNewValue}
      />

      <Button type="submit" className="mt-3" disabled={saving || !valid || !dirty}>{lang?.apply}</Button>
    </form>
  );
}
