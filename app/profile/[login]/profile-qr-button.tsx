import { useEffect, useState } from 'react';
import AppImage from '../../components/app-image';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import Modal from '../../components/modal';
import Icon from '../../components/svg-icon';
import { SITE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext';

export const PROFILE_SMALL_ACTION_CLASS = 'border border-zinc-600/30 flex h-8 w-8 shrink-0 items-center justify-center bg-zinc-700 hover:bg-zinc-700/70 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 rounded-full cursor-pointer';

type QrResult = { target: string; dataUrl: string | null };

export default function ProfileQrButton({ login }: { login: string }) {
  const { lang } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [result, setResult] = useState<QrResult | null>(null);
  const profileUrl = `${SITE_URL}/@${encodeURIComponent(login.replace(/^@+/, ''))}`;
  const qr = result?.target === profileUrl ? result : null;
  const label = lang?.profile_qr_title || 'QR-код профиля';

  useEffect(() => {
    if (!isOpen || qr) return;
    let cancelled = false;
    void import('qrcode-generator')
      .then(({ default: qrcode }) => {
        const code = qrcode(0, 'M');
        code.addData(profileUrl);
        code.make();
        // Keep a four-module quiet zone so phone cameras can read the code against any theme.
        if (!cancelled) setResult({ target: profileUrl, dataUrl: code.createDataURL(6, 24) });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('Failed to build profile QR', error);
        setResult({ target: profileUrl, dataUrl: null });
      });
    return () => { cancelled = true; };
  }, [isOpen, profileUrl, qr]);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        data-tip={label}
        className={PROFILE_SMALL_ACTION_CLASS}
        onClick={() => setIsOpen(true)}
      >
        <Icon name="IC-qr-scanner" className="h-6 w-6 fill-white" />
      </button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={label} closeLabel={lang?.close || 'Закрыть'}>
        <div className="flex flex-col items-center gap-3">
          <div className="flex w-full max-w-60 aspect-square items-center justify-center">
            {qr?.dataUrl ? (
              <AppImage
                src={qr.dataUrl}
                alt={label}
                width={240}
                height={240}
                skeleton={false}
                className="w-full aspect-square rounded-3xl bg-white [image-rendering:pixelated]"
              />
            ) : qr ? (
              <ErrorState variant="inline" title={lang?.profile_qr_failed || 'Не удалось создать QR-код'} onRetry={() => setResult(null)} />
            ) : (
              <BrandLoader size="sm" />
            )}
          </div>
          <a className="max-w-full break-all text-center text-sm text-zinc-300 hover:text-white" href={profileUrl}>{profileUrl}</a>
        </div>
      </Modal>
    </>
  );
}
