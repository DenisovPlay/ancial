'use client';

import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { Switch as LiquidSwitch } from '../../../components/switch';
import { cache } from '../../../lib/cache.ts';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import { LoadingButton } from '../../../components/loading-button';
import SelectDropdown from '../../../components/select-dropdown';
import { SettingsItem } from '../../../components/settings-item';
import type { GameProgress } from '../../../apps/game-progress-client';
import { ACHIEVEMENT_CACHE } from '../../../apps/game-view-cache';
import { DEFAULT_PROFILE_PRIVACY, type OwnProfileInfo, type ProfilePrivacy, type Visibility } from '../../../lib/profile-fields';

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

type PresenceVisibility = 'everyone' | 'friends' | 'nobody';

interface PresencePrivacy {
  online_visibility: PresenceVisibility;
  page_visibility: PresenceVisibility;
  music_visibility: PresenceVisibility;
  chat_visibility: PresenceVisibility;
  call_visibility: PresenceVisibility;
  allow_call_join: PresenceVisibility;
}

const DEFAULT_PRESENCE_PRIVACY: PresencePrivacy = {
  online_visibility: 'friends',
  page_visibility: 'nobody',
  music_visibility: 'friends',
  chat_visibility: 'nobody',
  call_visibility: 'friends',
  allow_call_join: 'friends',
};

function LegacySwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return <LiquidSwitch checked={checked} onChange={onChange} tone="green" />;
}

export default function PrivacySecurityContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, lang, checkAuth } = useAuth();
  const { showNote } = useNotification();

  const [searchShow, setSearchShow] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [groupAddPrivacy, setGroupAddPrivacy] = useState<number>(0);
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);
  const accountId = isAuthenticated ? user?.id : undefined;
  const achievementRequest = useRef<AbortController | null>(null);
  const [achievementAttempt, retryAchievements] = useState(0);
  const [achievementPrivacy, setAchievementPrivacy] = useState<{
    accountId: string; saved: boolean | null; selected: boolean; ready: boolean; failed?: boolean;
  } | null>(null);
  const achievementSetting = achievementPrivacy?.accountId === accountId ? achievementPrivacy : null;
  const achievementLabel = lang?.apps_achievements_publish || 'Показывать достижения в публичном профиле';
  const [presencePrivacy, setPresencePrivacy] = useState<PresencePrivacy>(DEFAULT_PRESENCE_PRIVACY);
  const [profilePrivacy, setProfilePrivacyState] = useState<ProfilePrivacy>(DEFAULT_PROFILE_PRIVACY);
  // Пользователь начал править — фоновое обновление с сервера его выбор не перезатирает.
  const privacyEditedRef = useRef(false);
  const setProfilePrivacy: typeof setProfilePrivacyState = (next) => {
    privacyEditedRef.current = true;
    setProfilePrivacyState(next);
  };

  useEffect(() => {
    if (user) {
      // Десериализация пропа user в приватные настройки — сеттлер здесь источник правды, альтернативы без каскада нет.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearchShow(flag(user.searchshow));
      setMessagesOpen(flag(user.msgopen));
      setGroupAddPrivacy(user.group_add_privacy !== undefined ? Number(user.group_add_privacy) : 0);
    }
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    // Сначала — из кэша (сразу), затем свежее с сервера фоном (если пользователь ещё ничего не поменял).
    const cachedPresence = cache.get<PresencePrivacy>('presence_privacy', { category: 'profile', subcategory: 'presence_privacy' });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cachedPresence) setPresencePrivacy({ ...DEFAULT_PRESENCE_PRIVACY, ...cachedPresence });
    void AncialAPI.getPresencePrivacy<PresencePrivacy>()
      .then((privacy) => {
        if (!active || !privacy) return;
        cache.set('presence_privacy', privacy, { category: 'profile', subcategory: 'presence_privacy' });
        if (!privacyEditedRef.current) setPresencePrivacy({ ...DEFAULT_PRESENCE_PRIVACY, ...privacy });
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    achievementRequest.current = controller;
    const previous = cache.get<GameProgress>(accountId, ACHIEVEMENT_CACHE);
    const cachedValue = typeof previous?.publicAchievements === 'boolean' ? previous.publicAchievements : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Hydrate the browser-only snapshot, but do not grant writes until verified.
    setAchievementPrivacy({ accountId, saved: cachedValue, selected: cachedValue ?? false, ready: false });
    const cachedInfo = cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' });
    if (cachedInfo?.privacy && !privacyEditedRef.current) {
      setProfilePrivacyState({ ...DEFAULT_PROFILE_PRIVACY, ...cachedInfo.privacy });
    }
    void AncialAPI.getProfileInfo<OwnProfileInfo>(controller.signal).then(info => {
      if (controller.signal.aborted) return;
      if (!info) throw new Error('errorhappend');
      cache.set('profile_info', info, { category: 'profile', subcategory: 'profile_info' });
      if (info.privacy && !privacyEditedRef.current) setProfilePrivacyState({ ...DEFAULT_PROFILE_PRIVACY, ...info.privacy });
      const value = info.public_achievements;
      setAchievementPrivacy(typeof value === 'boolean'
        ? { accountId, saved: value, selected: value, ready: true }
        : { accountId, saved: cachedValue, selected: cachedValue ?? false, ready: false });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setAchievementPrivacy({ accountId, saved: cachedValue, selected: cachedValue ?? false, ready: false, failed: true });
      }
    });
    return () => controller.abort();
  }, [accountId, achievementAttempt]);

  const [isSavedPrivacy, setIsSavedPrivacy] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?backurl=/settings/security/privacy');
    }
  }, [isAuthenticated, isLoading, router]);

  const updateInform = async () => {
    const signal = achievementRequest.current?.signal;
    const selected = achievementSetting?.ready && achievementSetting.selected !== achievementSetting.saved
      ? achievementSetting.selected : undefined;
    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setIsSavedPrivacy(false);
    setIsSavingPrivacy(true);

    try {
      const [profileResult, presenceResult] = await Promise.allSettled([
        AncialAPI.updateProfile<{ public_achievements?: boolean }>({
          searchshow: searchShow ? '1' : '2',
          msgopen: messagesOpen ? '1' : '2',
          group_add_privacy: String(groupAddPrivacy),
          profile_privacy: JSON.stringify(profilePrivacy),
          ...(selected !== undefined ? { public_achievements: selected ? '1' : '0' } : {}),
        }, signal),
        AncialAPI.updatePresencePrivacy(presencePrivacy),
      ]);
      if (signal?.aborted) return;
      if (profileResult.status === 'rejected') throw profileResult.reason;
      if (selected !== undefined && profileResult.value?.public_achievements !== selected) throw new Error('errorhappend');
      if (accountId && selected !== undefined) {
        const previous = cache.get<GameProgress>(accountId, ACHIEVEMENT_CACHE);
        if (previous) cache.set(accountId, { ...previous, publicAchievements: selected }, ACHIEVEMENT_CACHE);
        setAchievementPrivacy({ accountId, saved: selected, selected, ready: true });
      }
      const savedInfo = cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' });
      if (savedInfo) {
        cache.set('profile_info', {
          ...savedInfo, privacy: profilePrivacy,
          ...(selected !== undefined ? { public_achievements: selected } : {}),
        }, { category: 'profile', subcategory: 'profile_info' });
      }
      if (presenceResult.status === 'rejected') throw presenceResult.reason;
      cache.set('presence_privacy', presencePrivacy, { category: 'profile', subcategory: 'presence_privacy' });
      privacyEditedRef.current = false;
      await checkAuth({ silent: true });
      setIsSavedPrivacy(true);
      savedTimerRef.current = window.setTimeout(() => {
        setIsSavedPrivacy(false);
        savedTimerRef.current = null;
      }, 2500);
    } catch (error) {
      if (signal?.aborted) return;
      console.error(error);
      showNote({
        content: getApiMessage(error instanceof Error ? error.message : null, lang, lang?.errorhappend || 'Произошла ошибка =('),
        time: 5,
        type: 'error',
      });
    } finally {
      setIsSavingPrivacy(false);
    }
  };

  if (isLoading && !user) {
    return (
      <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="flex flex-col justify-center items-center gap-3 pb-3 w-full bg-gradient-to-b from-purple-400/25 md:from-transparent via-transparent to-transparent">
      {/* Sticky Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings/security"
            className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.confidentiality || 'Конфиденциальность'}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
          <SettingsItem
            href="/settings/security/privacy/blocked"
            title={lang?.blocked_users_title || 'Чёрный список'}
            iconBgClass="bg-rose-500/10"
            icon={<Icon name="IC-block" className="w-6 h-6 fill-rose-500" />}
          />
        </div>

        <div className="cursor-pointer flex gap-3">
          <span className="w-full text-zinc-300">{lang?.showinsearch || 'Показывать в поиске'}</span>
          <div className="flex items-center h-5">
            <LegacySwitch checked={searchShow} onChange={setSearchShow} />
          </div>
        </div>

        <div className="cursor-pointer flex gap-3">
          <span className="w-full text-zinc-300">{lang?.openmessages || 'Открытые сообщения'}</span>
          <div className="flex items-center h-5">
            <LegacySwitch checked={messagesOpen} onChange={setMessagesOpen} />
          </div>
        </div>

        <div className="flex gap-3 text-zinc-300 items-center justify-between">
          <span className="flex flex-grow flex-col">
            <span>{lang?.group_add_privacy_title || 'Кто может добавлять меня в групповые чаты'}</span>
          </span>
          <SelectDropdown
            compact
            narrowMenu
            allowEmpty={false}
            value={String(groupAddPrivacy)}
            onChange={(next) => setGroupAddPrivacy(Number(next))}
            options={[
              { value: '0', label: lang?.privacy_everyone || 'Все пользователи' },
              { value: '1', label: lang?.privacy_friends || 'Только друзья' },
              { value: '2', label: lang?.privacy_nobody || 'Никто' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-xl">{lang?.profile_info_privacy_title || 'Информация профиля'}</span>
          {([
            ['birthday', lang?.birthday || 'День рождения'],
            ['location', lang?.profile_location || 'Город и страна'],
            ['work', lang?.work_study || 'Работа / учёба'],
            ['languages', lang?.languages || 'Языки'],
            ['interests', lang?.interests || 'Интересы'],
            ['gender', lang?.gender || 'Пол'],
          ] as Array<[Exclude<keyof ProfilePrivacy, 'birth_year'>, string]>).map(([key, label]) => (
            <div key={key} className="flex gap-3 text-zinc-300 items-center justify-between">
              <span className="flex-grow">{label}</span>
              <SelectDropdown
                compact
                narrowMenu
                allowEmpty={false}
                value={profilePrivacy[key]}
                onChange={(next) => setProfilePrivacy((current) => ({ ...current, [key]: next as Visibility }))}
                options={[
                  { value: 'everyone', label: lang?.privacy_everyone || 'Все пользователи' },
                  { value: 'friends', label: lang?.privacy_friends || 'Только друзья' },
                  { value: 'nobody', label: lang?.privacy_nobody || 'Никто' },
                ]}
              />
            </div>
          ))}
          <div className="cursor-pointer flex gap-3">
            <span className="w-full text-zinc-300">{lang?.show_birth_year || 'Показывать год рождения'}</span>
            <div className="flex items-center h-5">
              <LegacySwitch
                checked={profilePrivacy.birth_year}
                onChange={(value) => setProfilePrivacy((current) => ({ ...current, birth_year: value }))}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 text-zinc-300">
            <span className="flex-1">{achievementLabel}</span>
            {achievementSetting?.failed ? (
              <button type="button" className="shrink-0 rounded-full bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700"
                disabled={isSavingPrivacy} onClick={() => retryAchievements(value => value + 1)}>
                {lang?.retry || 'Повторить'}
              </button>
            ) : null}
            <LiquidSwitch
              tone="green"
              ariaLabel={achievementLabel}
              checked={achievementSetting?.selected ?? false}
              disabled={!achievementSetting?.ready || isSavingPrivacy}
              onChange={(selected) => setAchievementPrivacy(current => current?.accountId === accountId && current?.ready
                ? { ...current, selected }
                : current)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-xl">{lang?.presence_privacy_title || 'Видимость активности'}</span>
          {([
            ['online_visibility', lang?.presence_online_visibility || 'Статус в сети'],
            ['page_visibility', lang?.presence_page_visibility || 'Просматриваемая страница'],
            ['music_visibility', lang?.presence_music_visibility || 'Прослушиваемая музыка'],
            ['chat_visibility', lang?.presence_chat_visibility || 'Активность в чатах'],
            ['call_visibility', lang?.presence_call_visibility || 'Участие в звонках'],
            ['allow_call_join', lang?.presence_call_join_visibility || 'Кто может подключаться к звонкам'],
          ] as Array<[keyof PresencePrivacy, string]>).map(([key, label]) => (
            <div key={key} className="flex gap-3 text-zinc-300 items-center justify-between">
              <span className="flex-grow">{label}</span>
              <SelectDropdown
                compact
                narrowMenu
                allowEmpty={false}
                value={presencePrivacy[key]}
                onChange={(next) => { privacyEditedRef.current = true; setPresencePrivacy((current) => ({ ...current, [key]: next as PresenceVisibility })); }}
                options={[
                  { value: 'everyone', label: lang?.privacy_everyone || 'Все пользователи' },
                  { value: 'friends', label: lang?.privacy_friends || 'Только друзья' },
                  { value: 'nobody', label: lang?.privacy_nobody || 'Никто' },
                ]}
              />
            </div>
          ))}
        </div>

        <LoadingButton
          className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 text-lg transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow disabled:cursor-not-allowed disabled:opacity-60"
          loading={isSavingPrivacy}
          success={isSavedPrivacy}
          loadingText={lang?.saving || 'Сохранение...'}
          successText={lang?.informupdated || 'Информация обновлена'}
          onClick={updateInform}
        >
          {lang?.save || 'Сохранить'}
        </LoadingButton>
      </div>

      <div className="lg:hidden">
        <br />
        <br />
        <br />
        <br />
      </div>
    </div>
  );
}
