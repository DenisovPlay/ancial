'use client';

import Link from 'next/link';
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
    const cachedInfo = cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cachedPresence) setPresencePrivacy({ ...DEFAULT_PRESENCE_PRIVACY, ...cachedPresence });
    if (cachedInfo?.privacy) setProfilePrivacyState({ ...DEFAULT_PROFILE_PRIVACY, ...cachedInfo.privacy });
    void AncialAPI.getPresencePrivacy<PresencePrivacy>()
      .then((privacy) => {
        if (!active || !privacy) return;
        cache.set('presence_privacy', privacy, { category: 'profile', subcategory: 'presence_privacy' });
        if (!privacyEditedRef.current) setPresencePrivacy({ ...DEFAULT_PRESENCE_PRIVACY, ...privacy });
      })
      .catch(() => { });
    void AncialAPI.getProfileInfo<OwnProfileInfo>()
      .then((info) => {
        if (!active || !info) return;
        cache.set('profile_info', info, { category: 'profile', subcategory: 'profile_info' });
        if (info.privacy && !privacyEditedRef.current) setProfilePrivacyState({ ...DEFAULT_PROFILE_PRIVACY, ...info.privacy });
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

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
    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setIsSavedPrivacy(false);
    setIsSavingPrivacy(true);

    try {
      await Promise.all([
        AncialAPI.updateProfile({
          searchshow: searchShow ? '1' : '2',
          msgopen: messagesOpen ? '1' : '2',
          group_add_privacy: String(groupAddPrivacy),
          profile_privacy: JSON.stringify(profilePrivacy),
        }),
        AncialAPI.updatePresencePrivacy(presencePrivacy),
      ]);

      cache.set('presence_privacy', presencePrivacy, { category: 'profile', subcategory: 'presence_privacy' });
      const savedInfo = cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' });
      if (savedInfo) cache.set('profile_info', { ...savedInfo, privacy: profilePrivacy }, { category: 'profile', subcategory: 'profile_info' });
      privacyEditedRef.current = false;
      await checkAuth({ silent: true });
      setIsSavedPrivacy(true);
      savedTimerRef.current = window.setTimeout(() => {
        setIsSavedPrivacy(false);
        savedTimerRef.current = null;
      }, 2500);
    } catch (error) {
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
            className="w-fit text-3xl font-extralight hover:text-zinc-300 duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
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
          className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 text-lg duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow disabled:cursor-not-allowed disabled:opacity-60"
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
