'use client';

import { useEffect, useState } from 'react';
import BrandLoader from '../components/brand-loader';
import ErrorState from '../components/error-state';
import { useAuth } from '../context/AuthContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import SignupChallenge from './signup-challenge';

// Cloudflare's public interactive test key. Demo tokens never leave this component.
const INTERACTIVE_TEST_KEY = '3x00000000000000000000FF';

export default function ChallengePreview({ mode }: { mode: 'demo' | 'live' }) {
  const { lang } = useAuth();
  const [key, setKey] = useState(mode === 'demo' ? INTERACTIVE_TEST_KEY : '');
  const [open, setOpen] = useState(true);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (mode !== 'live') return;
    const controller = new AbortController();
    AncialAPI.requestRaw<{ turnstile_sitekey: string }>('/auth/TurnstilePreview.php', {
      method: 'POST', signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return;
      if (result.success && result.data?.turnstile_sitekey) setKey(result.data.turnstile_sitekey);
      else setError(result.error || 'signup_challenge_unavailable');
    }).catch(() => {
      if (!controller.signal.aborted) setError('signup_challenge_unavailable');
    });
    return () => controller.abort();
  }, [mode]);

  async function verify(token: string) {
    setOpen(false);
    if (mode === 'demo') {
      setVerified(true);
      return;
    }
    setChecking(true);
    try {
      const response = await AncialAPI.requestRaw<{ verified: boolean }>('/auth/TurnstilePreview.php', {
        method: 'POST', body: new URLSearchParams({ token }),
      });
      if (response.success && response.data?.verified) setVerified(true);
      else setError(response.error || 'signup_challenge_failed');
    } catch {
      setError('server_connection_error');
    } finally {
      setChecking(false);
    }
  }

  if (error) return <ErrorState variant="page" title={getApiMessage(error, lang)} onRetry={() => window.location.reload()} />;
  if (!key || checking) return <BrandLoader page />;
  return (
    <main className="flex flex-col items-center justify-center min-h-screen gap-3 p-6 text-center">
      {open ? (
        <SignupChallenge siteKey={key} origin={mode === 'demo' ? window.location.origin : undefined}
          onClose={() => setOpen(false)} onVerified={verify} />
      ) : (
        <>
          {verified && <p role="status">{mode === 'demo' ? lang?.signup_challenge_demo : lang?.signup_challenge_live}</p>}
          <button type="button" className="rounded-full px-4 py-2 bg-purple-600 cursor-pointer transition-[scale] duration-300 active:scale-95"
            onClick={() => { setVerified(false); setOpen(true); }}>
            {verified ? lang?.retry : lang?.signup_challenge_open}
          </button>
        </>
      )}
    </main>
  );
}
