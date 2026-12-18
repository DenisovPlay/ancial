'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { APP_CATEGORIES, appCategoryLabel, getAppCategory, type AppCategorySlug } from '../../../apps/app-categories';
import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';
import SelectDropdown from '../../../components/select-dropdown';
import { SkeletonFields } from '../../../components/skeletons';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { getApiMessage } from '../../../lib/api-v2';
import { uploadImageDetailed } from '../../../lib/upload';
import { creatorCompactFormGrid, creatorPageHeading, settingsArea, settingsField, settingsLabel, settingsPill } from '../../account-form-style';
import { creatorGamesApi, type CreatorGameSubmission } from '../../creator-games-api';
import GameImagePicker, { publishClass } from '../game-image-picker';

export default function GameSubmission() {
  const edit = useSearchParams().get('edit');
  return edit === null ? <SubmissionForm /> : <Revision key={edit} id={Number(edit)} />;
}

function Revision({ id }: { id: number }) {
  const { lang } = useAuth();
  const [row, setRow] = useState<CreatorGameSubmission | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const valid = id > 0 && Number.isSafeInteger(id + 1);
  useEffect(() => {
    if (!valid) return;
    let active = true;
    // The owner list is descending with an exclusive cursor, even for older revisions.
    creatorGamesApi.list(id + 1).then(({ submissions }) => {
      if (!active) return;
      setRow(submissions.find((entry) => entry.id === id && (entry.can_revise || entry.status === 'rejected')) ?? null);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt, id, valid]);
  if (!valid || row === null) return <ErrorState variant="inline" title={lang?.creator_games_unavailable} actionHref="/creators/games" actionLabel={lang?.creator_games_my} />;
  if (failed) return <ErrorState variant="inline" onRetry={() => { setFailed(false); retry((n) => n + 1); }} />;
  if (!row) return <SkeletonFields />;
  return <SubmissionForm row={row} />;
}

function SubmissionForm({ row }: { row?: CreatorGameSubmission }) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const router = useRouter();
  const [genre, setGenre] = useState<AppCategorySlug | ''>(() => getAppCategory(row?.genre)?.slug ?? '');
  const [phase, setPhase] = useState<'upload' | 'submit' | null>(null);
  const [failure, setFailure] = useState<string>();
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!genre) {
      showNote({ type: 'error', content: lang?.creator_games_genre_required || 'Выберите категорию игры', time: 5 });
      return;
    }
    const data = new FormData(event.currentTarget);
    const file = data.get('cover');
    const coverFile = file instanceof File && file.name ? file : null;
    inFlight.current = true;
    setPhase(coverFile ? 'upload' : 'submit');
    setFailure(undefined);
    try {
      const coverId = coverFile
        ? (await uploadImageDetailed(coverFile, { type: 'cover', targetType: 'creator_game' })).media_id
        : row?.cover_media_id;
      if (!coverId) throw new Error('invalid_image');
      setPhase('submit');
      await creatorGamesApi.change({
        action: 'submit', app_id: row?.app_id ?? null, title: String(data.get('title')),
        description: String(data.get('description')), genre,
        launch_url: String(data.get('launchUrl')), cover_media_id: coverId,
      });
      if (!mounted.current) return;
      showNote({ type: 'success', content: lang?.creator_games_submitted, time: 3 });
      router.replace('/creators/games');
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'errorhappend');
      inFlight.current = false;
      setPhase(null);
    }
  }

  return (
    <>
      <h1 className={creatorPageHeading}>{row?.app_id ? lang?.creator_games_revision : lang?.creator_games_submit}</h1>
      <form id="creator-game-form" onSubmit={submit} className="flex w-full flex-col gap-3">
        <fieldset disabled={phase !== null} className="flex min-w-0 flex-col items-center gap-3 lg:flex-row lg:items-start">
          <GameImagePicker name="cover" label={lang?.creator_games_cover || 'Обложка'} shape="game" src={row?.cover} required={!row?.cover_media_id} />
          <div className={`${creatorCompactFormGrid} flex-1`}>
            <label className="flex min-w-0 flex-col">
              <span className={settingsLabel}>{lang?.creator_games_name}</span>
              <span className={settingsPill}><input name="title" className={settingsField} required maxLength={100} defaultValue={row?.title} /></span>
            </label>
            <SelectDropdown
              id="creator-game-genre"
              label={lang?.creator_games_genre || 'Категория'}
              className="min-w-0"
              value={genre}
              onChange={(value) => {
                const category = getAppCategory(value);
                if (category) setGenre(category.slug);
              }}
              options={APP_CATEGORIES.map((category) => ({ value: category.slug, label: appCategoryLabel(category, lang) }))}
              placeholder={lang?.creators_not_specified || 'Не выбрано'}
              required
              disabled={phase !== null}
            />
            <label className="flex min-w-0 flex-col sm:col-span-2">
              <span className={settingsLabel}>{lang?.creator_games_link}</span>
              <span className={settingsPill}><input name="launchUrl" className={settingsField} type="url" required maxLength={2048} pattern="https://.+" defaultValue={row?.launch_url} /></span>
            </label>
            <label className="flex min-w-0 flex-col sm:col-span-2">
              <span className={settingsLabel}>{lang?.creator_games_description}</span>
              <textarea name="description" className={`${settingsArea} -mt-3`} maxLength={1000} rows={3} defaultValue={row?.description} />
            </label>
          </div>
        </fieldset>
        {failure ? <p role="alert" className="text-sm text-red-300">{getApiMessage(failure, lang, lang?.somethingwrong)}</p> : null}
        <LoadingButton type="submit" className={publishClass} loading={phase !== null} loadingText={phase === 'upload' ? lang?.uploading : lang?.saving}>
          {lang?.creator_games_send}
        </LoadingButton>
      </form>
    </>
  );
}
