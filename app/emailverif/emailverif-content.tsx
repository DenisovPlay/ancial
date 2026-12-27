'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from "@/app/components/app-link";
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { sanitizeUserHtml } from '../lib/sanitize-html';
import Icon from '../components/svg-icon';
import { LoadingButton } from '../components/loading-button';
import { ACCOUNT_BUTTON, ACCOUNT_FIELD, ACCOUNT_INPUT, ACCOUNT_LABEL } from '../settings/account/form-styles';
import BrandLoader from '../components/brand-loader';

function EmailVerifContentInner() {
  const { lang, checkAuth } = useAuth();
  const { showNote } = useNotification();
  const searchParams = useSearchParams();
  const urlCode = searchParams.get('code') || '';

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [manualCode, setManualCode] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!urlCode) {
      // Нет кода в URL — терминальное состояние.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('idle');
      return;
    }

    let isMounted = true;
    setStatus('loading');

    AncialAPI.verifyEmailCode(urlCode)
      .then(() => {
        if (!isMounted) return;
        setStatus('success');
        checkAuth({ silent: true });
        showNote({
          content: lang?.successfullF || 'Успех!',
          type: 'success',
          time: 5,
        });
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setStatus('error');
        const rawMsg = err instanceof Error ? err.message : null;
        const msg = getApiMessage(rawMsg, lang, lang?.somethingwrong || 'Ошибка подтверждения');
        setErrorMessage(msg);
        showNote({
          content: msg,
          type: 'error',
          time: 5,
        });
      });

    return () => {
      isMounted = false;
    };
  }, [urlCode, checkAuth, showNote, lang]);

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const codeToVerify = manualCode.trim();
    if (submitting || codeToVerify.length !== 6) return;

    setSubmitting(true);
    try {
      await AncialAPI.verifyEmailCode(codeToVerify);
      setStatus('success');
      checkAuth({ silent: true });
      showNote({
        content: lang?.successfullF || 'Успех!',
        type: 'success',
        time: 5,
      });
    } catch (err: unknown) {
      setStatus('error');
      const rawMsg = err instanceof Error ? err.message : null;
      const msg = getApiMessage(rawMsg, lang, lang?.somethingwrong || 'Ошибка подтверждения');
      setErrorMessage(msg);
      showNote({
        content: msg,
        type: 'error',
        time: 5,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-5rem)] flex items-center justify-center p-3">
      <div className="glass-panel [--glass-alpha:0.8] [--glass-blur:40px] w-full max-w-md border border-zinc-600/30 rounded-3xl p-3 flex flex-col items-center text-center gap-3 shadow-2xl transition-[var(--glass-filter-transition,backdrop-filter),background-color] duration-300">
        <h1 className="text-2xl font-bold text-white tracking-tight">
          {lang?.verifimyemail || 'Подтвердить почту'}
        </h1>

        {/* LOADING STATE */}
        {status === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-6">
            <BrandLoader size="md" />
            <p className="text-zinc-400 text-sm animate-pulse">
              {lang?.email_checking_code}
            </p>
          </div>
        )}

        {/* SUCCESS STATE */}
        {status === 'success' && (
          <div className="flex flex-col items-center gap-3 w-full">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Icon name="IC-check-stroke" className="w-7 h-7 fill-none stroke-current stroke-2" />
            </div>

            <div className="bg-emerald-950/40 border border-emerald-500/20 rounded-3xl p-3 text-emerald-200 text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(lang?.Pemailverified || 'Почта успешно подтверждена!') }} />

            <Link
              href="/settings/security"
              className={ACCOUNT_BUTTON}
            >
              <span>{lang?.Popensecsettings || 'Открыть настройки безопасности'}</span>
            </Link>
          </div>
        )}

        {/* ERROR STATE */}
        {status === 'error' && (
          <div className="flex flex-col items-center gap-3 w-full">
            <div className="bg-rose-950/40 border border-rose-500/20 rounded-3xl p-3 text-rose-200 text-sm">
              {errorMessage || lang?.somethingwrong || 'Ошибка подтверждения'}
            </div>

            <button
              onClick={() => setStatus('idle')}
              className={ACCOUNT_BUTTON}
            >
              {lang?.email_enter_code}
            </button>
          </div>
        )}

        {/* IDLE / MANUAL INPUT FORM */}
        {status === 'idle' && (
          <form onSubmit={handleManualVerify} className="w-full flex flex-col text-left">
            <label htmlFor="email-code" className={ACCOUNT_LABEL}>{lang?.email_code_label}</label>
            <div className={ACCOUNT_FIELD}>
              <input
                id="email-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={manualCode}
                onChange={(event) => setManualCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                required
                disabled={submitting}
                className={ACCOUNT_INPUT}
              />
            </div>
            <LoadingButton
              type="submit"
              loading={submitting}
              loadingText={lang?.email_checking_code}
              disabled={manualCode.length !== 6}
              className={ACCOUNT_BUTTON}
            >
              {lang?.verifimyemail}
            </LoadingButton>
          </form>
        )}
      </div>
    </main>
  );
}

export default function EmailVerifContent() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-5rem)] flex items-center justify-center p-3">
          <BrandLoader size="md" />
        </main>
      }
    >
      <EmailVerifContentInner />
    </Suspense>
  );
}
