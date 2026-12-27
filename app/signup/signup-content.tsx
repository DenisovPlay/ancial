'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from "@/app/components/app-link";
import { AnimatePresence, m } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { setAuthToken } from '../lib/cache-helpers';
import { IS_NATIVE_APP } from '../lib/platform';
import { useAppearanceMotion } from '../lib/use-appearance';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { LoadingButton } from '../components/loading-button';
import { PasswordInput } from '../components/password-input';
import dynamic from 'next/dynamic';
import BrandLoader from '../components/brand-loader';
import { EmailConfirmationDialog } from '../components/email-confirmation-modal';
import SignupChallenge from './signup-challenge';
import OAuthButtons from '../components/oauth-buttons';
import { stashPendingChallenge } from '../lib/oauth-login';
import { SITE_DOMAIN } from '../config';
import { LEGAL_CONSENT_VERSION } from '../about/legal/documents/catalog';

const ChallengePreview = dynamic(() => import('./challenge-preview'), { loading: () => <BrandLoader page /> });

const LEGAL_LINK_CLASS = 'text-blue-400 hover:text-blue-300 transition-colors ease-[ease] duration-300';

/**
 * Ссылка на документ из формы регистрации. Сайт — в новой вкладке, чтобы не потерять заполненную форму;
 * приложение — обычный переход (WebView новых вкладок не открывает).
 */
function LegalLink({ href, children }: { href: string; children: React.ReactNode }) {
  if (IS_NATIVE_APP) return <Link href={href} className={LEGAL_LINK_CLASS}>{children}</Link>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={LEGAL_LINK_CLASS}>{children}</a>;
}

export default function SignupContent() {
  const [login, setLogin] = useState('');
  const [email, setEmail] = useState('');
  const [fname, setFname] = useState('');
  const [lname, setLname] = useState('');
  const [password, setPassword] = useState('');
  const [password_2, setPassword2] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<'demo' | 'live' | 'email' | null>(null);
  const [challenge, setChallenge] = useState('');
  // Согласие с Правилами, Политикой и на обработку ПД: без него регистрация (и через Яндекс/Telegram) недоступна.
  const [agreed, setAgreed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [checkedSession, setCheckedSession] = useState<{ memberId?: string | number } | null>(null);
  const [hostname, setHostname] = useState('ancial.vercel.app');
  const router = useRouter();
  const { checkAuth, isAuthenticated, user, lang } = useAuth();
  const motionCfg = useAppearanceMotion();

  useEffect(() => {
    // hostname доступен только на клиенте — сеттлер здесь источник правды (SSR не знает хост).
    // Приложение: предупреждение о домене — про сайт, а не про внутренний https://localhost.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHostname(IS_NATIVE_APP ? SITE_DOMAIN : window.location.host);
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('captcha');
    if (params.get('preview') === 'email') {
      setPreview('email');
    } else if (mode === 'demo' || mode === 'live') {
      setPreview(mode);
    } else if (checkedSession) {
      // Не открываем главную гостем или с профилем от предыдущей сессии.
      const sameUser = checkedSession.memberId == null || String(user?.id) === String(checkedSession.memberId);
      router.replace(isAuthenticated && user?.id && sameUser ? '/' : '/login');
    } else if (isAuthenticated && !isLoading) {
      router.replace('/');
    }
  }, [checkedSession, isAuthenticated, isLoading, router, user?.id]);

  if (preview === 'email') {
    return <EmailConfirmationDialog open hasEmail close={() => {
      setPreview(null);
      router.replace('/signup');
    }} />;
  }
  if (preview) return <ChallengePreview mode={preview} />;

  const completeSignup = async (token?: string | null, memberId?: string | number) => {
    setIsLoading(true);
    if (token) setAuthToken(token);
    // Как при обычном входе, снимаем блокировку checkAuth после выхода.
    await checkAuth({ force: true });
    setCheckedSession({ memberId });
  };

  const handleRegister = async (challengeToken?: string) => {
    if (!agreed || isLoading) return;
    setChallenge('');

    setError(null);
    setIsLoading(true);

    try {
      const result = await AncialAPI.signupResponse<{ token?: string | null; user?: { id: string | number }; turnstile_sitekey?: string }>({
        login,
        email,
        fname,
        lname,
        password,
        password_2,
        consent: '1',
        consent_version: LEGAL_CONSENT_VERSION,
        ...(challengeToken && { turnstile_token: challengeToken }),
      });

      if (!result.success) {
        if (result.error === 'rate_limited' && result.data?.turnstile_sitekey) {
          if (challengeToken) {
            setError(getApiMessage('signup_challenge_failed', lang));
            setIsLoading(false);
            return;
          }
          setChallenge(result.data.turnstile_sitekey);
          setIsLoading(false);
          return;
        }
        setError(getApiMessage(result.error, lang, lang?.signup_error || 'Ошибка регистрации'));
        setIsLoading(false);
        return;
      }

      // SignUp уже создал сессию. На сайте без токена CheckStatus может прочитать её по cookie.
      await completeSignup(result.data?.token, result.data?.user?.id);
    } catch (err) {
      console.error(err);
      setError(lang?.server_connection_error || 'Ошибка соединения с сервером');
      setIsLoading(false);
    }
  };

  return (
    <main className="md:min-h-screen flex items-center justify-center pb-24 lg:pb-3">
      <div className="flex flex-col w-full md:w-fit">
        <div className="bg-purple-600/25 transition ease-[ease] duration-300 text-purple-600 rounded-3xl rounded-b-none flex p-1 justify-center items-center pb-10 -mb-9 shadow">
          <span>
            <Icon name="IC-lock" className="w-5 h-5 inline fill-purple-600 mr-1" />
            <span>{lang?.checkdomain || 'Проверяйте домен'}</span>: <b>https://</b>{hostname}
          </span>
        </div>

        <div className="flex flex-col lg:grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden shadow-xl">
          <div className="bg-zinc-900 transition-[max-width] ease-[ease] duration-300 flex flex-col lg:max-w-xs p-3 gap-3 shadow">
            <div className="flex flex-row gap-3 items-center">
              <AppImage width={64} height={64} className="w-16 h-16 rounded-2xl inline" src="/img/zypo/logo-rounded.webp" alt="Logo" />
              <span className="text-zinc-200 text-lg">{lang?.reghello || 'Создайте аккаунт'}</span>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex gap-3 items-center">
                <div className="w-8 h-8 flex items-center justify-center shrink-0">
                  <Icon name="IC-socials" className="w-8 h-8 fill-white" />
                </div>
                <span className="text-zinc-400 text-sm">{lang?.logfea1 || 'Безопасная авторизация'}</span>
              </div>

              <div className="flex gap-3 items-center">
                <div className="w-8 h-8 flex items-center justify-center shrink-0">
                  <Icon name="IC-login" className="w-8 h-8 fill-white" />
                </div>
                <span className="text-zinc-400 text-sm">{lang?.logfea2 || 'Быстрый доступ'}</span>
              </div>

              <div className="flex gap-3 items-center">
                <div className="w-8 h-8 flex items-center justify-center shrink-0">
                  <Icon name="IC-lock" className="w-8 h-8 fill-white" />
                </div>
                <span className="text-zinc-400 text-sm">{lang?.logfea3 || 'Защита данных'}</span>
              </div>
            </div>

            <div className="mt-auto pt-4 text-center">
              <span className="text-zinc-400 text-sm">{lang?.already_have_account || 'Уже есть аккаунт? '}</span>
              <Link href="/login" className="text-purple-400 hover:text-purple-300 text-sm font-medium">
                {lang?.log_in || 'Войти'}
              </Link>
            </div>
          </div>

          <div className="bg-zinc-800 transition-[max-width] ease-[ease] duration-300 flex flex-col gap-3 p-3 lg:max-w-xs justify-center items-center shadow">
            <span className="text-zinc-200 text-lg font-bold w-full">{lang?.regcitata || 'Присоединяйся к нам'}</span>

            <form onSubmit={event => { event.preventDefault(); void handleRegister(); }} className="flex flex-col gap-3 justify-center items-center w-full">
              <div className="flex items-center bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30">
                <input
                  autoComplete="username"
                  placeholder={lang?.username || "Имя пользователя"}
                  type="text"
                  maxLength={63}
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  disabled={isLoading}
                  className="px-3 py-2 bg-transparent w-full grow focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 rounded-3xl"
                  required
                />
              </div>

              <span className="text-zinc-400 text-sm -my-1.5 w-full">{lang?.regname || 'Как вас зовут?'}</span>

              <div className="grid grid-cols-2 gap-3 w-full">
                <div className="flex items-center overflow-hidden bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30">
                  <input
                    autoComplete="given-name"
                    placeholder={lang?.name || "Имя"}
                    maxLength={31}
                    type="text"
                    value={fname}
                    onChange={(e) => setFname(e.target.value)}
                    disabled={isLoading}
                    className="px-3 py-2 bg-transparent w-full grow focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 rounded-3xl"
                  />
                </div>
                <div className="flex items-center overflow-hidden bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30">
                  <input
                    autoComplete="family-name"
                    placeholder={lang?.lname || "Фамилия"}
                    maxLength={31}
                    type="text"
                    value={lname}
                    onChange={(e) => setLname(e.target.value)}
                    disabled={isLoading}
                    className="px-3 py-2 bg-transparent w-full grow focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 rounded-3xl"
                  />
                </div>
              </div>

              <span className="text-zinc-400 text-sm -my-1.5 w-full">{lang?.regcont || 'Контактные данные'}</span>

              <div className="flex w-full">
                <div className="flex items-center overflow-hidden bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30">
                  <input
                    autoComplete="email"
                    placeholder={lang?.email || "E-mail"}
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    className="px-3 py-2 bg-transparent w-full grow focus:ring-0 focus:outline-0 focus:border-0 placeholder-zinc-600 rounded-3xl"
                    required
                  />
                </div>
              </div>

              <span className="text-zinc-400 text-sm -my-1.5 w-full">{lang?.regpass || 'Придумайте пароль'}</span>

              <div className="grid grid-cols-2 gap-3 w-full">
                <div className="flex items-center overflow-hidden bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30">
                  <PasswordInput
                    autoComplete="new-password"
                    placeholder={lang?.password || "Пароль"}
                    shown={showPassword}
                    showToggle={false}
                    value={password}
                    onChange={setPassword}
                    disabled={isLoading}
                    className="px-3 py-2 placeholder-zinc-600 rounded-3xl"
                    required
                  />
                </div>
                <div className="flex items-center overflow-hidden bg-zinc-900 rounded-3xl w-full shadow border border-zinc-600/30 pr-1">
                  <PasswordInput
                    autoComplete="new-password"
                    placeholder={lang?.passwordrep || "Повторите пароль"}
                    shown={showPassword}
                    onShownChange={setShowPassword}
                    value={password_2}
                    onChange={setPassword2}
                    disabled={isLoading}
                    className="px-3 py-2 placeholder-zinc-600 rounded-3xl"
                    toggleClassName="w-9 h-9 bg-zinc-900 hover:bg-zinc-800 rounded-3xl"
                    required
                  />
                </div>
              </div>

              <label className="flex items-start gap-1.5 cursor-pointer text-sm text-zinc-300 select-none">
                {/* Нативный флажок скрыт (клавиатура, скринридер, required), виден круглый в стиле полей формы. */}
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  disabled={isLoading}
                  className="peer sr-only"
                  required
                />
                <span
                  aria-hidden="true"
                  className="-mt-0.5 w-6 h-6 shrink-0 rounded-full border border-zinc-600/30 bg-zinc-900 flex items-center justify-center transition-[background-color,border-color,box-shadow,opacity] ease-[ease] duration-300 peer-checked:bg-purple-500 peer-checked:border-purple-500 peer-focus-visible:ring-2 peer-focus-visible:ring-purple-500/60 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
                >
                  <Icon name="IC-check-bold" className="w-4 h-4 fill-white transition ease-[ease] duration-300" />
                </span>
                <span className="text-xs">
                  {lang?.signup_consent_1 || 'Согласен с'}{' '}
                  <LegalLink href={lang?.signup_consent_rules_href || '/about/legal/rules'}>{lang?.signup_consent_rules || 'Правилами'}</LegalLink>{' '}
                  {lang?.signup_consent_2 || 'и'}{' '}
                  <LegalLink href={lang?.signup_consent_privacy_href || '/about/legal/privacy'}>{lang?.signup_consent_privacy || 'Политикой обработки персональных данных'}</LegalLink>
                  {lang?.signup_consent_3 || ', даю'}{' '}
                  <LegalLink href="/about/legal/consent">{lang?.signup_consent_consent || 'согласие на обработку персональных данных'}</LegalLink>
                </span>
              </label>

              <AnimatePresence initial={false}>
                {error ? (
                  <m.div
                    key="signup-error"
                    initial={motionCfg.expand ? { opacity: 0, height: 0 } : false}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={motionCfg.expand ? { opacity: 0, height: 0 } : { opacity: 0 }}
                    transition={{ duration: motionCfg.expand ? 0.22 : 0, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden w-full"
                  >
                    <div className="px-3 py-2 bg-red-500/25 text-red-500 shadow rounded-3xl w-full border border-zinc-600/30">
                      <div className="flex items-center w-full gap-3">
                        <Icon name="IC-info-circle" fill="none" className="w-6 h-6 shrink-0 stroke-current" />
                        <span role="alert" className="text-sm lg:text-base w-full break-words">{error}</span>
                      </div>
                    </div>
                  </m.div>
                ) : null}
              </AnimatePresence>

              <LoadingButton
                type="submit"
                loading={isLoading}
                disabled={!agreed}
                spinnerClassName="w-5 h-5 fill-current"
                className="w-full rounded-full border border-zinc-600/30 shadow flex items-center justify-center bg-purple-500 hover:bg-purple-600 active:scale-95 disabled:opacity-50 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 px-3 py-2 font-bold uppercase cursor-pointer text-white"
              >
                {lang?.signup || 'Зарегистрироваться'}
              </LoadingButton>

              <OAuthButtons
                action="signup"
                disabled={isLoading || !agreed}
                signupFields={{ consent: '1', consent_version: LEGAL_CONSENT_VERSION }}
                onToken={(token) => void completeSignup(token)}
                onChallenge={(challenge) => { stashPendingChallenge(challenge); router.push('/login'); }}
                onError={setError}
              />
            </form>
          </div>
        </div>
      </div>
      {challenge && (
        <SignupChallenge siteKey={challenge} onClose={() => setChallenge('')}
          onVerified={token => void handleRegister(token)} />
      )}
    </main>
  );
}
