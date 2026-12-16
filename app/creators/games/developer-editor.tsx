'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { developerApi, type EditorProfile } from '../../apps/developer/api';
import AppImage from '../../components/app-image';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { uploadImageDetailed } from '../../lib/upload';

type Community = { id: number; name: string };
type Data = { profile: EditorProfile | null; groups: Community[] };
type Slot = 'logo' | 'cover';
const field = 'w-full rounded-full border border-zinc-600/30 bg-zinc-900 h-12 px-3';

async function imageId(data: FormData, slot: Slot) {
  const file = data.get(slot);
  if (file instanceof File && file.name) {
    const upload = await uploadImageDetailed(file, {
      type: slot === 'logo' ? 'avatar' : 'cover', targetType: `developer_${slot}`,
    });
    if (!upload.media_id) throw new Error('invalid_image');
    return upload.media_id;
  }
  return data.has(`remove_${slot}`) ? null : undefined;
}

export default function DeveloperEditor() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    void Promise.all([developerApi.mine(), AncialAPI.getManagedCommunities<{ communities: Community[] }>()])
      .then(([{ profile }, { communities }]) => {
        if (current) setData({ profile, groups: communities });
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt]);

  if (failed) return <ErrorState variant="inline" onRetry={() => { setFailed(false); retry(attempt + 1); }} />;
  if (!data) return <BrandLoader size="sm" />;
  return <EditorForm {...data} />;
}

function EditorForm({ profile: initial, groups }: Data) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [profile, setProfile] = useState(initial);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [revision, reset] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    try {
      const [logo, cover] = await Promise.all([imageId(data, 'logo'), imageId(data, 'cover')]);
      const updated = await developerApi.save({
        name: String(data.get('name')).trim(), description: String(data.get('description')).trim(),
        community_id: Number(data.get('community')) || null, logo_media_id: logo, cover_media_id: cover,
      });
      setProfile(updated);
      reset((n) => n + 1);
      showNote({ type: 'success', content: lang?.changessaved, time: 3 });
    } catch (reason) {
      showNote({ type: 'error', content: getApiMessage(reason instanceof Error ? reason.message : null, lang, lang?.somethingwrong), time: 5 });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <form key={revision} onSubmit={submit} className="mt-3">
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
        <label>{lang?.developer_page_name}
          <input name="name" required maxLength={80} defaultValue={profile?.name} className={field} />
        </label>
        <label>{lang?.creator_games_description}
          <textarea name="description" rows={3} maxLength={500} defaultValue={profile?.description} className="w-full rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['logo', 'cover'] as const).map((slot) => {
            const src = profile?.[slot];
            return (
              <div key={slot} className="min-w-0 space-y-3">
                {src && <AppImage alt="" src={src} width={300} height={96} className={slot === 'logo' ? 'size-24 rounded-full object-cover' : 'h-24 w-full rounded-3xl object-cover'} />}
                <label className="flex flex-col gap-3">
                  {slot === 'logo' ? lang?.developer_page_logo : lang?.creator_games_cover}
                  <input name={slot} type="file" accept="image/jpeg,image/png,image/webp" className="w-full cursor-pointer text-sm file:cursor-pointer file:rounded-full file:bg-zinc-800 file:px-3 file:py-2 file:text-white" />
                </label>
                {src && <label className="flex cursor-pointer gap-3 text-sm"><input type="checkbox" name={`remove_${slot}`} />{lang?.developer_page_remove}</label>}
              </div>
            );
          })}
        </div>
        <label>{lang?.developer_page_community}
          <select name="community" defaultValue={profile?.community_id ?? ''} className={field}>
            <option value="">{lang?.developer_page_none}</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="cursor-pointer rounded-full bg-white px-4 py-2 font-semibold text-black transition duration-300 active:scale-95 disabled:opacity-50">{lang?.save}</button>
          {profile?.live ? <Link className="hover:underline" href={`/apps/developer/${profile.id}`}>{lang?.developer_page_view}</Link> :
            <p className="text-sm text-zinc-300">{lang?.developer_page_pending}</p>}
        </div>
      </fieldset>
    </form>
  );
}
