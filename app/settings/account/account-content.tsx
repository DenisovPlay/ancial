"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { cache } from '../../lib/cache.ts';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { LoadingButton } from '../../components/loading-button';
import CountrySelect from '../../components/country-select';
import PillsInput from '../../components/pills-input';
import SocialLinksInput, { appendSocialLink } from '../../components/social-links-input';
import type { SocialLink } from '../../lib/social-links';
import DatePicker from '../../components/date-picker';
import SelectDropdown from '../../components/select-dropdown';
import {
  INTEREST_KEYS,
  LANGUAGE_KEYS,
  MAX_INTERESTS,
  interestIcon,
  interestLabel,
  languageLabel,
  type OwnProfileInfo,
} from '../../lib/profile-fields';

const PILL = 'relative flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30';
const FIELD = 'bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600';


export default function AccountSettingsPage() {
  const { user, lang, checkAuth } = useAuth();
  // Границы даты рождения (13–120 лет): считаются один раз при открытии страницы.
  const [birthBounds] = useState(() => {
    const now = new Date();
    return {
      min: new Date(now.getFullYear() - 120, 0, 1).toISOString().slice(0, 10),
      max: new Date(now.getTime() - 13 * 365.25 * 86400000).toISOString().slice(0, 10),
    };
  });
  const { showNote } = useNotification();

  const [formData, setFormData] = useState({
    fname: '',
    lname: '',
    desk: '',
    country: '',
    city: '',
    address: '',
  });
  // Расширенный профиль (свои значения грузятся отдельно; видимость — в настройках приватности).
  const [extra, setExtra] = useState({ birth_date: '', gender: '' as OwnProfileInfo['gender'], work: '' });
  const [languages, setLanguages] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [socials, setSocials] = useState<SocialLink[]>([]);
  const [socialDraft, setSocialDraft] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  // Инициализация при загрузке пользователя (избегаем ошибок undefined)
  useEffect(() => {
    if (user) {
      // Десериализация пропа user в форму — синхронный сеттлер здесь источник правды, альтернативы без каскада нет.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFormData({
        fname: user.fname || '',
        lname: user.lname || '',
        desk: user.desk || '',
        country: user.country || '',
        city: user.city || '',
        address: user.address || '',
      });
    }
  }, [user]);

  // Сначала — из кэша (сразу), затем свежие данные с сервера фоном. Пока пользователь не начал править форму.
  const editedRef = useRef(false);
  useEffect(() => {
    let active = true;
    const apply = (info: OwnProfileInfo | null | undefined) => {
      if (!info || editedRef.current) return;
      setExtra({ birth_date: info.birth_date || '', gender: info.gender || '', work: info.work || '' });
      setLanguages(Array.isArray(info.languages) ? info.languages : []);
      setInterests(Array.isArray(info.interests) ? info.interests : []);
      setSocials(Array.isArray(info.socials) ? info.socials : []);
    };
    apply(cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' }));
    void AncialAPI.getProfileInfo<OwnProfileInfo>()
      .then((info) => {
        if (!active || !info) return;
        cache.set('profile_info', info, { category: 'profile', subcategory: 'profile_info' });
        apply(info);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const touch = () => {
    editedRef.current = true;
    if (isSaved) setIsSaved(false);
  };
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (isSaved) setIsSaved(false);
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const updateInform = async () => {
    let nextSocials = socials;
    if (socialDraft.trim()) {
      const appended = appendSocialLink(socials, socialDraft);
      if (!appended.ok) {
        showNote({ content: lang?.community_socials_invalid || 'Укажите корректную ссылку', type: 'error', time: 4 });
        return;
      }
      nextSocials = appended.next;
      setSocials(nextSocials);
      setSocialDraft('');
    }
    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setIsSaved(false);
    setIsLoading(true);
    try {
      await AncialAPI.updateProfile({
        ...formData,
        ...extra,
        languages: languages.join(','),
        interests: interests.join(','),
        socials: JSON.stringify(nextSocials),
      });
        // Сохранённое — в кэш, чтобы при следующем открытии сразу было актуальное.
        const cachedInfo = cache.get<OwnProfileInfo>('profile_info', { category: 'profile', subcategory: 'profile_info' });
        cache.set('profile_info', { ...(cachedInfo ?? {}), ...extra, languages, interests, socials: nextSocials } as OwnProfileInfo, { category: 'profile', subcategory: 'profile_info' });
        editedRef.current = false;
        // Обновляем данные пользователя в приложении после сохранения
        if (checkAuth) {
            await checkAuth();
        }
        setIsSaved(true);
        savedTimerRef.current = window.setTimeout(() => {
          setIsSaved(false);
          savedTimerRef.current = null;
        }, 2500);
    } catch (error) {
      console.error(error);
      const rawMsg = error instanceof Error ? error.message : null;
      showNote({
        content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка =('),
        type: 'error',
        time: 5
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col justify-center items-center gap-3 pt-3 pb-24 lg:pb-3 w-full">
        <div className="flex flex-col gap-0.5 w-full max-w-3xl px-3 lg:px-0">
            
            <div className="grid grid-cols-2 gap-3 w-full">
                <div className="flex flex-col w-full">
                    <label htmlFor="fname" className="text-zinc-400 pl-4 z-20">{lang?.name || 'Имя'}</label>
                    <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                        <input id="fname" name="fname" type="text" autoComplete="off" value={formData.fname} onChange={handleChange} className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600" /> 
                    </div>
                </div>
                <div className="flex flex-col w-full">
                    <label htmlFor="lname" className="text-zinc-400 pl-4 z-20">{lang?.lname || 'Фамилия'}</label>
                    <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                        <input id="lname" name="lname" type="text" autoComplete="off" value={formData.lname} onChange={handleChange} className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600" /> 
                    </div>
                </div>
            </div>
            
            <div className="flex flex-col w-full">
                <label htmlFor="desk" className="text-zinc-400 pl-4 z-20">{lang?.description || 'О себе'}</label>
                <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                    <input id="desk" name="desk" type="text" autoComplete="off" value={formData.desk} onChange={handleChange} className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600" /> 
                </div>
            </div>
            
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 w-full">
                <div className="flex flex-col w-full">
                    <span className="text-zinc-400 pl-4 z-20">{lang?.country || 'Страна'}</span>
                    <CountrySelect
                      ariaLabel={lang?.country || 'Страна'}
                      id="country"
                      value={formData.country}
                      onChange={(code) => {
                        if (isSaved) setIsSaved(false);
                        setFormData((prev) => ({ ...prev, country: code }));
                      }}
                    />
                </div>
                <div className="flex flex-col w-full">
                    <label htmlFor="city" className="text-zinc-400 pl-4 z-20">{lang?.city || 'Город'}</label>
                    <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                        <input id="city" name="city" type="text" autoComplete="off" value={formData.city} onChange={handleChange} className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600" /> 
                    </div>
                </div>
                <div className="flex flex-col w-full col-span-2 lg:col-span-1 -mt-3 lg:mt-0">
                    <label htmlFor="address" className="text-zinc-400 pl-4 z-20">{lang?.address || 'Адрес'}</label>
                    <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                        <input id="address" name="address" type="text" autoComplete="off" value={formData.address} onChange={handleChange} className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600" /> 
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
                <div className="flex flex-col w-full">
                    <DatePicker
                      id="birth_date"
                      label={lang?.birthday || 'День рождения'}
                      value={extra.birth_date}
                      min={birthBounds.min}
                      max={birthBounds.max}
                      onChange={(next) => { touch(); setExtra((prev) => ({ ...prev, birth_date: next })); }}
                    />
                </div>
                <div className="flex flex-col w-full">
                    <span className="text-zinc-400 pl-4 z-20">{lang?.gender || 'Пол'}</span>
                    <SelectDropdown
                      id="gender"
                      value={extra.gender}
                      onChange={(next) => { touch(); setExtra((prev) => ({ ...prev, gender: next as OwnProfileInfo['gender'] })); }}
                      placeholder={lang?.gender_none || 'Не указан'}
                      options={[
                        { value: 'male', label: lang?.gender_male || 'Мужской' },
                        { value: 'female', label: lang?.gender_female || 'Женский' },
                      ]}
                    />
                </div>
            </div>

            <div className="flex flex-col w-full">
                <label htmlFor="work" className="text-zinc-400 pl-4 z-20">{lang?.work_study || 'Работа / учёба'}</label>
                <div className={PILL}>
                    <input id="work" type="text" autoComplete="off" maxLength={100} value={extra.work} onChange={(e) => { touch(); setExtra((prev) => ({ ...prev, work: e.target.value })); }} className={FIELD} />
                </div>
            </div>

            <div className="flex flex-col w-full">
                <PillsInput
                  id="languages"
                  label={lang?.languages || 'Языки'}
                  max={10}
                  value={languages}
                  onChange={(next) => { touch(); setLanguages(next); }}
                  options={LANGUAGE_KEYS.map((code) => ({ key: code, label: languageLabel(code, lang) }))}
                />
            </div>

            <div className="flex flex-col w-full">
                <PillsInput
                  id="interests"
                  label={lang?.interests || 'Интересы'}
                  max={MAX_INTERESTS}
                  value={interests}
                  onChange={(next) => { touch(); setInterests(next); }}
                  options={INTEREST_KEYS.map((key) => ({ key, label: interestLabel(key, lang), icon: interestIcon(key) }))}
                />
            </div>

            <div className="flex flex-col w-full">
                <SocialLinksInput
                  id="profile-socials"
                  label={lang?.community_socials || 'Ссылки и соцсети'}
                  value={socials}
                  onChange={(next) => { touch(); setSocials(next); }}
                  draft={socialDraft}
                  onDraftChange={(next) => { touch(); setSocialDraft(next); }}
                />
            </div>

            <LoadingButton
              onClick={updateInform}
              loading={isLoading}
              success={isSaved}
              loadingText={lang?.saving || 'Сохранение...'}
              successText={lang?.informupdated || 'Информация обновлена'}
              className="border border-zinc-600/30 cursor-pointer mt-3 flex items-center justify-center gap-3 px-4 py-2 text-lg transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-800 text-zinc-100 rounded-full w-full shadow disabled:opacity-50"
            >
              {lang?.save || 'Сохранить'}
            </LoadingButton>

        </div>
    </div>    
  );
}
