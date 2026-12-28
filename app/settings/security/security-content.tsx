'use client';

import Appeals from './appeals';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { SettingsItem } from '../../components/settings-item';
import Icon from '../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../components/skeletons';

export default function SecuritySettingsContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, lang } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?backurl=/settings/security');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading && !user) {
    return (
      <SkeletonPage narrow><SkeletonSettings /></SkeletonPage>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="flex flex-col justify-center items-center gap-3 pt-3 pb-3 w-full">

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        <Appeals key={user.id} />
        <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
          <SettingsItem
            href="/settings/security/password"
            title={lang?.password || 'Пароль'}
            iconBgClass="bg-amber-500/10"
            icon={
              <Icon name="IC-lock" className="w-6 h-6 fill-amber-500" />
            }
          />

          <SettingsItem
            href="/settings/security/contacts"
            title={lang?.phoneandnumber || 'Телефон и почта'}
            iconBgClass="bg-emerald-500/10"
            icon={
              <Icon name="IC-user" className="w-6 h-6 fill-emerald-500" />
            }
          />

          <SettingsItem
            href="/settings/security/privacy"
            title={lang?.confidentiality || 'Конфиденциальность'}
            iconBgClass="bg-purple-500/10"
            icon={
              <Icon name="IC-auth-eye" className="w-6 h-6 fill-purple-500" />
            }
          />

          <SettingsItem
            href="/settings/security/2fa"
            title={lang?.twofa_title || 'Двухфакторная защита'}
            iconBgClass="bg-rose-500/10"
            icon={
              <Icon name="IC-lock" className="w-6 h-6 fill-rose-500" />
            }
          />

          <SettingsItem
            href="/settings/security/passkeys"
            title={lang?.passkeys_title || 'Passkeys'}
            iconBgClass="bg-teal-500/10"
            icon={
              <Icon name="IC-lock" className="w-6 h-6 fill-teal-500" />
            }
          />

          <SettingsItem
            href="/settings/security/sessions"
            title={lang?.active_sessions || 'Активные сессии'}
            iconBgClass="bg-sky-500/10"
            icon={
              <Icon name="IC-laptop" className="w-6 h-6 fill-sky-500" />
            }
          />

          <SettingsItem
            href="/settings/security/services"
            title={lang?.connected_services || 'Подключённые сервисы'}
            iconBgClass="bg-indigo-500/10"
            icon={
              <Icon name="IC-globe" className="w-6 h-6 fill-indigo-400" />
            }
          />
        </div>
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
