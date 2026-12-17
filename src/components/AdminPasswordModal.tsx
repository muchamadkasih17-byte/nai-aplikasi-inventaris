import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';

interface AdminPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminPasswordModal: React.FC<AdminPasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim() === '123456') {
      setPassword('');
      setError('');
      onSuccess();
    } else {
      setError('Password salah. Silakan masukkan password Admin yang benar ya.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
      <div className="animate-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl">
        <div className="mb-4 flex justify-center">
          <img
            src="/assets/logo-nawasena.png"
            alt="Logo Nawasena Arsa Indonesia"
            className="h-24 w-auto object-contain"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-[#1A5276]">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Masuk ke Mode Admin
              </h2>
              <p className="text-sm text-slate-500">
                Khusus pengelola aset
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPassword('');
              setError('');
              onClose();
            }}
            aria-label="Tutup"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-4 text-base text-slate-600">
          Masukkan password Admin untuk membuka fitur edit Inventaris, tambah barang/kolom/ruangan, dan pengaturan link Google Sheet.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm font-bold text-rose-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Password Admin
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Ketik password di sini..."
              className="font-num mt-2 min-h-[56px] w-full rounded-2xl border-2 border-blue-300 bg-blue-50/40 px-4 text-center text-2xl font-extrabold tracking-widest text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="submit"
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A5276] px-6 py-3 text-lg font-extrabold text-white hover:bg-blue-900"
            >
              <ShieldCheck className="h-5 w-5" />
              <span>MASUK ADMIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPassword('');
                setError('');
                onClose();
              }}
              className="flex min-h-[54px] items-center justify-center rounded-2xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-700 hover:bg-slate-200"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
