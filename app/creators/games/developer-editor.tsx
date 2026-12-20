'use client';

import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import SelectDropdown from '../../components/select-dropdown';
import { LoadingButton } from '../../components/loading-button';
import { creatorCompactFormGrid, creatorPageHeading, settingsArea, settingsField, settingsLabel, settingsPill } from '../account-form-style';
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
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    void developerApi.mine()
      .then(async ({ profile }) => {
        if (!current) return;
        if (mode === 'new' && profile) {
          router.replace('/creators/games/developer/edit');
          return;
        }
        if (mode === 'edit' && !profile) {
          router.replace('/creators/games/developer');
          return;
        }
        const { communities } = await AncialAPI.getManagedCommunities<{ communities: Community[] }>();
        if (current) setData({ profile, groups: communities });
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt, mode, router]);

  if (failed) return <ErrorState variant="inline" onRetry={() => { setFailed(false); retry(attempt + 1); }} />;
  if (!data) return <SkeletonFields />;
  return <EditorForm {...data} />;

}

function EditorForm({ profile: initial, groups }: Data) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const router = useRouter();
  const [profile, setProfile] = useState(initial);
  const [community, setCommunity] = useState(() => groups.some((group) => group.id === initial?.community_id) ? String(initial?.community_id) : '');
  const noCommunity = lang?.developer_page_none || 'Без сообщества';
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
        community_id: Number(community) || null, logo_media_id: logo, cover_media_id: cover,
      });
      setProfile(updated);
      setCommunity(updated.community_id != null ? String(updated.community_id) : '');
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
        <div className={creatorCompactFormGrid}>
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.developer_page_name}</span>
            <span className={settingsPill}><input name="name" required maxLength={80} defaultValue={profile?.name} className={settingsField} /></span>
          </label>
          <SelectDropdown
            id="developer-community"
            label={lang?.developer_page_community || 'Сообщество'}
            value={community}
            onChange={setCommunity}
            options={groups.map((group) => ({ value: String(group.id), label: group.name }))}
            placeholder={noCommunity}
            emptyLabel={noCommunity}
            disabled={busy}
          />
          <label className="flex flex-col sm:col-span-2"><span className={settingsLabel}>{lang?.creator_games_description}</span>
            <textarea name="description" rows={3} maxLength={500} defaultValue={profile?.description} className={`${settingsArea} -mt-3`} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LoadingButton type="submit" className={publishClass} loading={busy} loadingText={phase === 'upload' ? lang?.uploading : lang?.saving}>{lang?.save}</LoadingButton>
          {profile?.live ? <Link className="hover:underline" href={`/apps/developer/${profile.id}`}>{lang?.developer_page_view}</Link> : null}
        </div>
      </fieldset>
    </form>
  );
}
