'use client';

import { useEffect, useRef, useState } from 'react';
import { SITE_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/modal';
import BrandLoader from '../components/brand-loader';
import ErrorState from '../components/error-state';

interface ChallengeProps {
  siteKey: string;
  origin?: string;
  onClose: () => void;
  onVerified: (token: string) => void;
}

export default function SignupChallenge({ siteKey, origin = SITE_URL, onClose, onVerified }: ChallengeProps) {
  const { lang } = useAuth();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const port = useRef<MessagePort | null>(null);

  function disconnect() {
    port.current?.close();
    port.current = null;
  }

  useEffect(() => disconnect, []);
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => {
      disconnect();
      setStatus('failed');
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [status]);

  function connect(frame: HTMLIFrameElement) {
    disconnect();
    const { port1, port2 } = new MessageChannel();
    port.current = port1;
    port1.onmessage = ({ data }) => {
      if (port.current !== port1) return;
      if (data?.ready) {
        setStatus('ready');
        return;
      }
      disconnect();
      if (typeof data?.token === 'string' && data.token) onVerified(data.token);
      else setStatus('failed');
    };
    frame.contentWindow?.postMessage({ sitekey: siteKey, language: lang?.langname }, origin, [port2]);
  }

  return (
    <Modal isOpen align="center" width="sm" panelClassName="max-w-[326px] rounded-3xl" bodyClassName="!px-0" title={lang?.signup_challenge} closeLabel={lang?.close}
      onClose={() => { disconnect(); onClose(); }}>
      {status === 'failed' ? (
        <ErrorState variant="inline" onRetry={() => setStatus('loading')} />
      ) : (
        <div className="relative flex items-center justify-center">
          {status === 'loading' && <div className="absolute"><BrandLoader size="sm" /></div>}
          <iframe
            src={origin + '/signup-turnstile.html'}
            title={lang?.signup_challenge}
            className={status === 'loading' ? 'invisible w-full' : 'w-full'}
            height={65}
            onLoad={event => connect(event.currentTarget)}
          />
        </div>
      )}
    </Modal>
  );
}
