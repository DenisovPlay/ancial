'use client';

import { useState } from 'react';
import Modal from './modal';
import type { ReportReason } from '../lib/report-reasons';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReport: (reason: string) => void | Promise<void>;
  reasons: ReportReason[];
  title: string;
}

export default function ReportModal({
  isOpen,
  onClose,
  onReport,
  reasons,
  title,
}: ReportModalProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleSelect = async (value: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onReport(value);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      width="sm"
    >
      <div className="flex flex-col justify-center rounded-3xl shadow overflow-hidden">
        {reasons.map((reason) => (
          <button
            key={reason.value}
            type="button"
            disabled={submitting}
            onClick={() => void handleSelect(reason.value)}
            className="text-left p-3 bg-zinc-800 text-base cursor-pointer transition-[background-color,color,scale,border-radius,opacity] duration-300 hover:bg-zinc-700 first:rounded-t-3xl last:rounded-b-3xl active:scale-95 active:rounded-3xl [&:has(+button:active)]:rounded-b-3xl [button:active+&]:rounded-t-3xl text-zinc-200 hover:text-white disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {reason.label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
