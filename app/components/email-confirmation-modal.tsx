'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { EMAIL_CONFIRMATION_REQUIRED } from '../lib/email-confirmation';
import Link from './app-link';
import Modal from './modal';

export default function EmailConfirmationModal() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(EMAIL_CONFIRMATION_REQUIRED, show);
    return () => window.removeEventListener(EMAIL_CONFIRMATION_REQUIRED, show);
  }, []);

  return <EmailConfirmationDialog open={open} close={() => setOpen(false)} hasEmail={Boolean(user?.email)} />;
}

export function EmailConfirmationDialog({ open, close, hasEmail }: {
  open: boolean;
  close: () => void;
  hasEmail: boolean;
}) {
  const { lang } = useAuth();
  return (
    <Modal isOpen={open} onClose={close} title={lang?.verifimyemail} closeLabel={lang?.close} width="sm" align="center"
      panelClassName="max-w-sm rounded-3xl" bodyClassName="!pt-15">
      <div className="flex flex-col gap-3">
        <p className="text-zinc-300 text-pretty">{lang?.email_confirmation_required}</p>
        <div className="flex flex-col-reverse gap-3 min-[380px]:flex-row">
          {hasEmail && <Link href="/settings/security/contacts" onClick={close}
            className="flex-1 rounded-full px-4 py-2 text-center text-sm font-medium bg-zinc-800 hover:bg-zinc-700 cursor-pointer transition-[background-color,scale] duration-300 active:scale-95">
            {lang?.email_settings_action}
          </Link>}
          <Link href={hasEmail ? "/emailverif" : "/settings/security/contacts"} onClick={close}
            className="flex-1 rounded-full px-4 py-2 text-center text-sm font-medium bg-purple-600 hover:bg-purple-500 text-white cursor-pointer transition-[background-color,scale] duration-300 active:scale-95">
            {hasEmail ? lang?.email_enter_code : lang?.verifimyemail}
          </Link>
        </div>
      </div>
    </Modal>
  );
}
