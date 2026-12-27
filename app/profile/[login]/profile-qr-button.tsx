'use client';

import { useEffect, useRef, useState } from 'react';
import AppImage from '../../components/app-image';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import { LoadingButton } from '../../components/loading-button';
import Modal from '../../components/modal';
import Icon from '../../components/svg-icon';
import { SITE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useCopyToClipboard } from '../../hooks/use-copy-to-clipboard';
import { cn } from '../../lib/cn';
import {
  formatQrHandle,
  generateStyledQr,
  renderProfileQrCardPng,
  type StyledQrGeometry,
} from '../../lib/styled-qr';

export const PROFILE_SMALL_ACTION_CLASS = 'border border-zinc-600/30 flex h-8 w-8 shrink-0 items-center justify-center bg-zinc-700 hover:bg-zinc-700/70 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 rounded-full cursor-pointer';

type QrResult = { target: string; geometry: StyledQrGeometry | null };

function supportsPngFileShare(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File([new Uint8Array(1)], 'qr.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getHandleFontClass(handle: string): string {
  if (handle.length > 20) return 'text-base';
  if (handle.length > 15) return 'text-xl';
  return 'text-2xl';
}

export default function ProfileQrButton({ login }: { login: string }) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();
  const [isOpen, setIsOpen] = useState(false);
  const [result, setResult] = useState<QrResult | null>(null);
  const [canShareFile, setCanShareFile] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const cleanLogin = login.trim().replace(/^@+/, '');
  const profileUrl = `${SITE_URL}/@${encodeURIComponent(cleanLogin)}`;
  const handle = formatQrHandle(cleanLogin);
  const qr = result?.target === profileUrl ? result : null;
  const label = lang?.profile_qr_title || 'QR-код профиля';

  useEffect(() => {
    if (!isOpen || qr) return undefined;
    let cancelled = false;
    void generateStyledQr(profileUrl)
      .then((geometry) => {
        if (!cancelled) setResult({ target: profileUrl, geometry });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('Failed to build profile QR', error);
        setResult({ target: profileUrl, geometry: null });
      });
    return () => { cancelled = true; };
  }, [isOpen, profileUrl, qr]);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(profileUrl);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } else {
      showNote({
        content: lang?.profile_qr_copy_failed || 'Не удалось скопировать ссылку',
        type: 'error',
        time: 4,
      });
    }
  };

  const handleShareOrSave = async () => {
    if (!qr?.geometry || sharing) return;
    setSharing(true);
    try {
      const pngBlob = await renderProfileQrCardPng(qr.geometry, cleanLogin);
      const safeName = cleanLogin.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'profile';
      const filename = `zypo-${safeName}-qr.png`;

      if (canShareFile) {
        const file = new File([pngBlob], filename, { type: 'image/png' });
        try {
          await navigator.share({
            files: [file],
            title: handle || label,
          });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }

      downloadBlob(pngBlob, filename);
      showNote({
        content: lang?.profile_qr_saved || 'QR-код сохранён',
        type: 'success',
        time: 3,
      });
    } catch (error) {
      console.error('Failed to export profile QR card', error);
      showNote({
        content: lang?.profile_qr_share_failed || 'Не удалось сохранить QR-код',
        type: 'error',
        time: 4,
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        data-tip={label}
        className={PROFILE_SMALL_ACTION_CLASS}
        onClick={() => {
          setCanShareFile(supportsPngFileShare());
          setIsOpen(true);
        }}
      >
        <Icon name="IC-qr-scanner" className="h-6 w-6 fill-white" />
      </button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={label} closeLabel={lang?.close || 'Закрыть'} width="sm">
        <div className="flex flex-col items-center gap-3">
          {qr?.geometry ? (
            <>
              <div className="flex w-full max-w-[320px] flex-col items-center gap-3 rounded-3xl bg-white p-6 shadow-xl">
                <div className="relative aspect-square w-full select-none">
                  <svg
                    viewBox={`0 0 ${qr.geometry.count} ${qr.geometry.count}`}
                    className="block h-full w-full"
                    role="img"
                    aria-label={label}
                  >
                    <path d={qr.geometry.finderPath} fill="#000000" fillRule="evenodd" />
                    <path d={qr.geometry.dataPath} fill="#000000" />
                  </svg>
                  {qr.geometry.logoPercent > 0 ? (
                    <AppImage
                      src="/img/zypo/logo-rounded.webp"
                      alt="Zypo"
                      width={72}
                      height={72}
                      skeleton={false}
                      unoptimized
                      draggable={false}
                      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-cover"
                      style={{
                        width: `${qr.geometry.logoPercent}%`,
                        height: `${qr.geometry.logoPercent}%`,
                      }}
                    />
                  ) : null}
                </div>
                {handle ? (
                  <p className={cn('w-full truncate text-center font-extrabold uppercase tracking-tight text-black select-all', getHandleFontClass(handle))}>
                    {handle}
                  </p>
                ) : null}
              </div>

              <div className="flex w-full max-w-[320px] items-center gap-3">
                <LoadingButton
                  loading={sharing}
                  onClick={() => void handleShareOrSave()}
                  className="flex-1 cursor-pointer whitespace-nowrap rounded-full border border-zinc-600/30 bg-purple-500 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
                >
                  <Icon name={canShareFile ? 'IC-share' : 'IC-download'} className="h-[1.25em] w-[1.25em] shrink-0 fill-current" />
                  <span>{canShareFile ? (lang?.share || 'Поделиться') : (lang?.download || 'Скачать')}</span>
                </LoadingButton>
                <LoadingButton
                  success={copied}
                  successText={lang?.search_copied || 'Скопировано'}
                  data-tip={lang?.copy_link || 'Скопировать ссылку'}
                  onClick={() => void handleCopyLink()}
                  className="flex-1 cursor-pointer whitespace-nowrap rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/80 active:scale-95"
                >
                  <Icon name="IC-copy-file" className="h-[1.25em] w-[1.25em] shrink-0 fill-current" />
                  <span>{lang?.profile_qr_link || 'Ссылка'}</span>
                </LoadingButton>
              </div>
            </>
          ) : qr ? (
            <ErrorState variant="inline" title={lang?.profile_qr_failed || 'Не удалось создать QR-код'} onRetry={() => setResult(null)} />
          ) : (
            <div className="flex aspect-square w-full max-w-[320px] items-center justify-center">
              <BrandLoader size="sm" />
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
