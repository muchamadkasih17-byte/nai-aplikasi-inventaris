import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

export interface FeedbackMessage {
  type: 'success' | 'error';
  title: string;
  detail?: string;
}

interface FeedbackBannerProps {
  feedback: FeedbackMessage | null;
  onClose: () => void;
}

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({ feedback, onClose }) => {
  if (!feedback) return null;

  if (feedback.type === 'success') {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      >
        <div className="animate-pop-in w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#7EC226] bg-gradient-to-br from-[#3B7712] via-[#478A16] to-[#681882] p-8 text-center text-white shadow-2xl">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#478A16]">
            <CheckCircle2 className="h-12 w-12" strokeWidth={2.5} />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {feedback.title}
          </h2>
          {feedback.detail && (
            <p className="mt-3 text-base font-medium text-[#EEF7E2] sm:text-lg">
              {feedback.detail}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="mt-7 inline-flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-white px-6 py-3 text-base font-extrabold text-[#2B5B0C] transition-transform hover:bg-[#EEF7E2] active:scale-[0.98]"
          >
            OKE, TUTUP PESAN INI
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="animate-pop-in mb-5 flex items-start justify-between gap-4 rounded-2xl border-2 border-red-400 bg-red-50 p-4 text-red-950 shadow-xs sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
          <AlertTriangle className="h-6 w-6" strokeWidth={2.25} />
        </div>
        <div>
          <p className="text-base font-extrabold leading-snug sm:text-lg">{feedback.title}</p>
          {feedback.detail && (
            <p className="mt-1 text-sm text-red-800 sm:text-base">{feedback.detail}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup peringatan"
        className="flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl bg-red-200/70 text-red-950 hover:bg-red-200"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
};
