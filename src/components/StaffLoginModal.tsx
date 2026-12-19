import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AppUserAccount } from '../types';
import { NaiTreeLogo } from './NaiTreeLogo';

interface StaffLoginModalProps {
  isOpen: boolean;
  users: AppUserAccount[];
  foundationName?: string;
  canClose?: boolean;
  onClose?: () => void;
  onSwitchToAdmin: () => void;
  onSuccess: (user: { id: string; name: string; code: string }) => void;
}

export const StaffLoginModal: React.FC<StaffLoginModalProps> = ({
  isOpen,
  users,
  foundationName = 'Yayasan Nawasena Arsa Indonesia',
  canClose = false,
  onClose,
  onSwitchToAdmin,
  onSuccess,
}) => {
  const staffAccounts = users.filter((u) => u.role === 'staff');
  const [nameInput, setNameInput] = useState(staffAccounts[0]?.name || '');
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      setCodeInput('');
      setNameInput((prev) => prev || staffAccounts[0]?.name || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const cleanCode = codeInput.trim();

    if (!cleanName) {
      setError('Nama Staff wajib diisi.');
      return;
    }
    if (!cleanCode) {
      setError('Kode Staff wajib diisi.');
      return;
    }

    const normalizedName = cleanName.toLowerCase();
    const normalizedCode = cleanCode.toLowerCase();

    // Cocokkan berdasarkan Nama + Kode pada daftar pegawai Staff
    const matched = staffAccounts.find((u, idx) => {
      const expectedCode = (
        u.code || `STF-${String(idx + 1).padStart(2, '0')}`
      )
        .trim()
        .toLowerCase();
      return (
        u.name.trim().toLowerCase() === normalizedName &&
        expectedCode === normalizedCode
      );
    });

    if (!matched) {
      setError(
        'Nama atau Kode Staff tidak sesuai. Pastikan terdaftar di Pengaturan Akun (contoh default: Staff Operasional / STF-01).'
      );
      return;
    }

    setError('');
    onSuccess({
      id: matched.id,
      name: matched.name.trim(),
      code: (matched.code || cleanCode).trim().toUpperCase(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[3px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Login Staff"
        className="animate-pop-in w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#478A16]/30 bg-white shadow-2xl"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />

        <div className="flex items-start justify-between gap-3 bg-[#F7F9F4] px-6 py-5 border-b border-[#478A16]/15">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white p-1.5 shadow-xs border border-[#478A16]/15">
              <NaiTreeLogo size="sm" showText={false} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2B5B0C]">
                Login Staff Inventaris
              </h2>
              <p className="text-xs font-bold text-[#8A22A7]">
                {foundationName}
              </p>
            </div>
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200"
              aria-label="Tutup Login Staff"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-xs font-semibold text-slate-600">
            Masukkan <strong>Nama Staff</strong> dan <strong>Kode Staff</strong> untuk mulai Cek Kamar.
          </p>

          <div>
            <label
              htmlFor="staff-login-name"
              className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 sm:text-sm"
            >
              <UserCheck className="h-4 w-4 text-[#478A16]" />
              <span>Nama Staff *</span>
            </label>
            <input
              id="staff-login-name"
              type="text"
              list="staff-account-list"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: Staff Operasional"
              autoFocus
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-4 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
            {staffAccounts.length > 0 && (
              <datalist id="staff-account-list">
                {staffAccounts.map((u) => (
                  <option key={u.id} value={u.name} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <label
              htmlFor="staff-login-code"
              className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 sm:text-sm"
            >
              <KeyRound className="h-4 w-4 text-[#478A16]" />
              <span>Kode Staff *</span>
            </label>
            <input
              id="staff-login-code"
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: STF-01"
              className="font-num mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-4 text-sm font-extrabold uppercase tracking-wider text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 text-sm font-extrabold text-white shadow-sm hover:bg-[#2B5B0C]"
          >
            <LogIn className="h-4 w-4" />
            <span>MASUK SEBAGAI STAFF</span>
          </button>

          <div className="flex items-center justify-center border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold text-[#681882] hover:bg-[#F5EDFD]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Masuk Mode Admin</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
