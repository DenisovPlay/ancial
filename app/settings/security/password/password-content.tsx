'use client';

import Link from "@/app/components/app-link";
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { cn } from '../../../lib/cn';
import Icon from '../../../components/svg-icon';
import { SkeletonPage, SkeletonSettings } from '../../../components/skeletons';
import { LoadingButton } from '../../../components/loading-button';
import { PasswordInput } from '../../../components/password-input';

type PasswordField = 'old' | 'new' | 'repeat';

function PasswordInputField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hasError,
  inputRef,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  hasError?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col w-full', className)}>
      <span className={cn('pl-4 z-20 transition-colors duration-300', hasError ? 'text-red-400' : 'text-zinc-400')}>{label}</span>
      <div
        className={cn(
          'flex items-center overflow-hidden bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border transition-colors duration-300',
          hasError ? 'border-red-500' : 'border-zinc-600/30',
        )}
      >
        <PasswordInput
          id={id}
          inputRef={inputRef}
          autoComplete={autoComplete}
          aria-invalid={hasError || undefined}
          value={value}
          onChange={onChange}
          className="px-3 placeholder-zinc-600 text-white"
          toggleClassName="w-10 h-10 bg-zinc-900 hover:bg-zinc-800"
        />
      </div>
    </div>
  );
}

export default function PasswordContent() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, lang, checkAuth } = useAuth();
  const { showNote } = useNotification();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PasswordField, boolean>>>({});
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isSavedPassword, setIsSavedPassword] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const oldInputRef = useRef<HTMLInputElement>(null);
  const newInputRef = useRef<HTMLInputElement>(null);
  const repeatInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?backurl=/settings/security/password');
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) return;
    const timer = setTimeout(() => setFieldErrors({}), 5000);
    return () => clearTimeout(timer);
  }, [fieldErrors]);

  // Аккаунт через Яндекс/Telegram: пароля ещё нет — задаётся без старого. undefined (старый бэкенд) = пароль есть.
  const needsOldPassword = user?.has_password !== false;
  const passwordButtonLabel = needsOldPassword ? (lang?.save || 'Сохранить') : (lang?.set_password || 'Установить пароль');

  const clearFieldError = (field: PasswordField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const changePassword = async () => {
    const errors: Partial<Record<PasswordField, boolean>> = {};

    if (needsOldPassword && !oldPassword) {
      errors.old = true;
    }
    if (!newPassword || newPassword.length <= 6) {
      errors.new = true;
    }
    if (!repeatPassword || (newPassword && newPassword !== repeatPassword)) {
      errors.repeat = true;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.old) oldInputRef.current?.focus();
      else if (errors.new) newInputRef.current?.focus();
      else if (errors.repeat) repeatInputRef.current?.focus();
      return;
    }

    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setIsSavedPassword(false);
    setFieldErrors({});
    setIsSavingPassword(true);

    try {
      await AncialAPI.securityAction<{ message?: string } | string>('change_password', {
        old_password: oldPassword,
        new_password: newPassword,
        new_password_confirm: repeatPassword,
        oldpas: oldPassword,
        newpas: newPassword,
        nrepas: repeatPassword,
      });

      setOldPassword('');
      setNewPassword('');
      setRepeatPassword('');
      await checkAuth({ silent: true });
      setIsSavedPassword(true);
      savedTimerRef.current = window.setTimeout(() => {
        setIsSavedPassword(false);
        savedTimerRef.current = null;
      }, 2500);
    } catch (error) {
      console.error(error);
      const rawMsg = error instanceof Error ? error.message : null;
      if (rawMsg === 'wrongoldornewpassds' && needsOldPassword) {
        setFieldErrors({ old: true });
        oldInputRef.current?.focus();
        return;
      }
      showNote({
        content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка =('),
        time: 5,
        type: 'error',
      });
    } finally {
      setIsSavingPassword(false);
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
    <div className="flex flex-col justify-center items-center gap-3 pb-3 w-full bg-gradient-to-b from-amber-400/25 md:from-transparent via-transparent to-transparent">
      {/* Sticky Header */}
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings/security"
            className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.password || 'Пароль'}
          </Link>
        </div>
      </div>

      <form
        className="flex flex-col gap-0.5 w-full max-w-3xl px-3 lg:px-0"
        onSubmit={(event) => {
          event.preventDefault();
          void changePassword();
        }}
      >
        {!needsOldPassword ? (
          <p className="text-sm text-zinc-400 px-1 pb-3">
            {lang?.set_password_hint || 'У аккаунта ещё нет пароля — вы входите через Яндекс или Telegram. Задайте пароль, чтобы входить и по логину.'}
          </p>
        ) : null}
        <div className={`grid gap-3 w-full ${needsOldPassword ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
          {needsOldPassword ? (
            <PasswordInputField
              id="oldpas"
              label={lang?.old_pass || 'Старый пароль'}
              value={oldPassword}
              onChange={(val) => {
                setOldPassword(val);
                clearFieldError('old');
              }}
              autoComplete="current-password"
              hasError={fieldErrors.old}
              inputRef={oldInputRef}
            />
          ) : null}
          <PasswordInputField
            id="newpas"
            label={lang?.new_pass || 'Новый пароль'}
            value={newPassword}
            onChange={(val) => {
              setNewPassword(val);
              clearFieldError('new');
              clearFieldError('repeat');
            }}
            autoComplete="new-password"
            hasError={fieldErrors.new}
            inputRef={newInputRef}
            className={needsOldPassword ? '-mt-3 lg:mt-0' : ''}
          />
          <PasswordInputField
            id="nrepas"
            label={lang?.repeat_new_pass || 'Повторите новый пароль'}
            value={repeatPassword}
            onChange={(val) => {
              setRepeatPassword(val);
              clearFieldError('repeat');
            }}
            autoComplete="new-password"
            hasError={fieldErrors.repeat}
            inputRef={repeatInputRef}
            className="-mt-3 lg:mt-0"
          />
        </div>

        <LoadingButton
          type="submit"
          className="border border-zinc-600/30 cursor-pointer mt-3 flex items-center justify-center gap-3 px-4 py-2 text-lg transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-800 text-zinc-100 rounded-full w-full shadow disabled:opacity-60"
          loading={isSavingPassword}
          success={isSavedPassword}
          loadingText={lang?.saving || 'Сохранение...'}
          successText={lang?.done || 'Готово'}
        >
          {passwordButtonLabel}
        </LoadingButton>
      </form>

      <div className="lg:hidden">
        <br />
        <br />
        <br />
        <br />
      </div>
    </div>
  );
}
