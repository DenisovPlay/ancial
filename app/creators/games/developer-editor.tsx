'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoadingButton } from '../../components/loading-button';
import { creatorFormGrid, creatorPageHeading, settingsArea, settingsField, settingsLabel, settingsPill } from '../account-form-style';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { developerApi, type EditorProfile } from '../../apps/developer/api';
import GameImagePicker, { publishClass } from './game-image-picker';
import { SkeletonFields } from '../../components/skeletons';
import ErrorState from '../../components/error-state';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { uploadImageDetailed } from '../../lib/upload';

type Community = { id: number; name: string };
type Data = { profile: EditorProfile | null; groups: Community[] };
type Slot = 'logo' | 'cover';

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

export default function DeveloperEditor({ mode }: { mode: 'new' | 'edit' }) {
  const { lang } = useAuth();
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
  if (!data) return <SkeletonFields />;
  if ((mode === 'new' && data.profile) || (mode === 'edit' && !data.profile)) return (
    <ErrorState variant="inline" actionHref="/creators/games/developer" actionLabel={lang?.back || 'Назад'} />
  );
  return <EditorForm {...data} />;

}

function EditorForm({ profile: initial, groups }: Data) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const router = useRouter();
  const [profile, setProfile] = useState(initial);
  const [phase, setPhase] = useState<'upload' | 'save' | null>(null);
  const busy = phase !== null;
  const pending = useRef(false);
  const [revision, reset] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setPhase(['logo', 'cover'].some((slot) => { const file = data.get(slot); return file instanceof File && Boolean(file.name); }) ? 'upload' : 'save');
    try {
      const [logo, cover] = await Promise.all([imageId(data, 'logo'), imageId(data, 'cover')]);
      setPhase('save');
      const updated = await developerApi.save({
        name: String(data.get('name')).trim(), description: String(data.get('description')).trim(),
        community_id: Number(data.get('community')) || null, logo_media_id: logo, cover_media_id: cover,
      });
      setProfile(updated);
      reset((n) => n + 1);
      showNote({ type: 'success', content: lang?.changessaved, time: 3 });
      if (!initial) router.replace('/creators/games/developer');
    } catch (reason) {
      showNote({ type: 'error', content: getApiMessage(reason instanceof Error ? reason.message : null, lang, lang?.somethingwrong), time: 5 });
    } finally {
      pending.current = false;
      setPhase(null);
    }
  }

  return (
    <form key={revision} onSubmit={submit} className="flex flex-col gap-3">
      <h1 className={creatorPageHeading}>{lang?.developer_page_title}</h1>
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
          {(['logo', 'cover'] as const).map((slot) => {
            const src = profile?.[slot];
            return (
              <div key={slot} className="flex min-w-0 flex-col items-center gap-3">
                <GameImagePicker name={slot} label={slot === 'logo' ? lang?.developer_page_logo || 'Логотип' : lang?.creator_games_cover || 'Обложка'} src={src}
                  shape={slot === 'logo' ? 'logo' : 'banner'} />
                {src && <label className="flex cursor-pointer gap-3 text-sm"><input type="checkbox" name={`remove_${slot}`} />{lang?.developer_page_remove}</label>}
              </div>
            );
          })}
        </div>
        <div className={creatorFormGrid}>
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.developer_page_name}</span>
            <span className={settingsPill}><input name="name" required maxLength={80} defaultValue={profile?.name} className={settingsField} /></span>
          </label>
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.developer_page_community}</span>
            <span className={settingsPill}><select name="community" defaultValue={profile?.community_id ?? ''} className={settingsField}>
              <option value="">{lang?.developer_page_none}</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select></span>
          </label>
          <label className="flex flex-col sm:col-span-2"><span className={settingsLabel}>{lang?.creator_games_description}</span>
            <textarea name="description" rows={3} maxLength={500} defaultValue={profile?.description} className={`${settingsArea} -mt-2`} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LoadingButton type="submit" className={publishClass} loading={busy} loadingText={phase === 'upload' ? lang?.uploading : lang?.saving}>{lang?.save}</LoadingButton>
          {profile?.live ? <Link className="hover:underline" href={`/apps/developer/${profile.id}`}>{lang?.developer_page_view}</Link> :
            <p className="text-sm text-zinc-300">{lang?.developer_page_pending}</p>}
        </div>
      </fieldset>
    </form>
  );
}
