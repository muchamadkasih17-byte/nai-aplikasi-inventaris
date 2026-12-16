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
        <div className="animate-pop-in w-full max-w-lg rounded-3xl border-2 border-emerald-600 bg-emerald-600 p-8 text-center text-white shadow-2xl">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white text-emerald-600">
            <CheckCircle2 className="h-12 w-12" strokeWidth={2.5} />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {feedback.title}
          </h2>
          {feedback.detail && (
            <p className="mt-3 text-lg font-medium text-emerald-50">
              {feedback.detail}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="mt-7 inline-flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-white px-6 py-3 text-lg font-bold text-emerald-700 transition-transform hover:bg-emerald-50 active:scale-[0.98]"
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
      className="animate-pop-in mb-6 flex items-start justify-between gap-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 text-amber-950"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-amber-950">
          <AlertTriangle className="h-7 w-7" strokeWidth={2.25} />
        </div>
        <div>
          <p className="text-lg font-bold leading-snug">{feedback.title}</p>
          {feedback.detail && (
            <p className="mt-1 text-base text-amber-900">{feedback.detail}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup peringatan"
        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-amber-200/70 text-amber-950 hover:bg-amber-200"
      >
        <X className="h-6 w-6" />
      </button>
    </div>
  );
};
