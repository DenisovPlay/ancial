'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { Switch as LiquidSwitch } from '../../../components/switch';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import { LoadingButton } from '../../../components/loading-button';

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
    void AncialAPI.getPresencePrivacy<PresencePrivacy>()
      .then((privacy) => {
        if (active) setPresencePrivacy(privacy);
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
        }),
        AncialAPI.updatePresencePrivacy(presencePrivacy),
      ]);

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

        <label className="flex gap-3 text-zinc-300 items-center justify-between">
          <span className="flex flex-grow flex-col">
            <span>{lang?.group_add_privacy_title || 'Кто может добавлять меня в групповые чаты'}</span>
          </span>
          <select
            value={groupAddPrivacy}
            onChange={(event) => setGroupAddPrivacy(Number(event.target.value))}
            className="h-10 shrink-0 cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-800 px-3 text-white outline-none"
          >
            <option value={0}>{lang?.privacy_everyone || 'Все пользователи'}</option>
            <option value={1}>{lang?.privacy_friends || 'Только друзья'}</option>
            <option value={2}>{lang?.privacy_nobody || 'Никто'}</option>
          </select>
        </label>

        <div className="flex flex-col gap-3">
          <span className="text-xl">{lang?.presence_privacy_title || 'Видимость активности'}</span>
          {([
            ['online_visibility', lang?.presence_online_visibility || 'Статус в сети', lang?.presence_online_visibility_hint || 'Зелёная точка и «был(а) в сети» в чатах, профиле и списках друзей'],
            ['page_visibility', lang?.presence_page_visibility || 'Просматриваемая страница', lang?.presence_page_visibility_hint || 'Только раздел сайта, например «В Pulse», — без конкретных страниц'],
            ['music_visibility', lang?.presence_music_visibility || 'Прослушиваемая музыка', lang?.presence_music_visibility_hint || 'Трек в профиле, шапке чата, списке диалогов и в блоке «Друзья слушают»'],
            ['chat_visibility', lang?.presence_chat_visibility || 'Активность в чатах', lang?.presence_chat_visibility_hint || 'Только «общается в чате» — без собеседника'],
            ['call_visibility', lang?.presence_call_visibility || 'Участие в звонках', lang?.presence_call_visibility_hint || '«Участвует в звонке»; название чата видят только его участники'],
            ['allow_call_join', lang?.presence_call_join_visibility || 'Кто может подключаться к звонкам', lang?.presence_call_join_visibility_hint || 'Кнопка «Присоединиться» у групповых звонков — только участникам этого чата'],
          ] as Array<[keyof PresencePrivacy, string, string]>).map(([key, label, hint]) => (
            <label key={key} className="flex gap-3 text-zinc-300 items-center justify-between">
              <span className="flex flex-grow flex-col">
                <span>{label}</span>
                <span className="text-xs text-zinc-500">{hint}</span>
              </span>
              <select
                value={presencePrivacy[key]}
                onChange={(event) =>
                  setPresencePrivacy((current) => ({
                    ...current,
                    [key]: event.target.value as PresenceVisibility,
                  }))
                }
                className="h-10 cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-800 px-3 text-white outline-none"
              >
                <option value="everyone">{lang?.privacy_everyone || 'Все пользователи'}</option>
                <option value="friends">{lang?.privacy_friends || 'Только друзья'}</option>
                <option value="nobody">{lang?.privacy_nobody || 'Никто'}</option>
              </select>
            </label>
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
