import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminAuthConfig } from '../services/storageService';

type RecoveryMethod = 'question' | 'code' | 'personnel';

interface AdminPasswordModalProps {
  isOpen: boolean;
  adminAuth: AdminAuthConfig;
  spreadsheetId?: string;
  onUpdateAdminAuth: (next: AdminAuthConfig) => void;
  onClose: () => void;
  onSuccess: (adminName: string) => void;
}

export const AdminPasswordModal: React.FC<AdminPasswordModalProps> = ({
  isOpen,
  adminAuth,
  spreadsheetId = '',
  onUpdateAdminAuth,
  onClose,
  onSuccess,
}) => {
  const [selectedPersonnel, setSelectedPersonnel] = useState(
    adminAuth.activeAdminName || adminAuth.personnelList[0] || 'Admin Utama'
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryMethod, setRecoveryMethod] =
    useState<RecoveryMethod>('question');

  // State pemulihan
  const [securityAnswerInput, setSecurityAnswerInput] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [coAdminName, setCoAdminName] = useState('');
  const [coAdminConfirmed, setCoAdminConfirmed] = useState(false);

  // Langkah buat password baru setelah verifikasi pemulihan berhasil
  const [verifiedForReset, setVerifiedForReset] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      const primary =
        adminAuth.activeAdminName || adminAuth.personnelList[0] || 'Admin Utama';
      setSelectedPersonnel(primary);
      const other =
        adminAuth.personnelList.find((p) => p !== primary) ||
        'Koordinator Aset';
      setCoAdminName(other);
    }
  }, [isOpen, adminAuth.activeAdminName, adminAuth.personnelList]);

  if (!isOpen) return null;

  const resetFormState = () => {
    setPassword('');
    setError('');
    setRecoveryMode(false);
    setSecurityAnswerInput('');
    setRecoveryCodeInput('');
    setCoAdminConfirmed(false);
    setVerifiedForReset(false);
    setNewPasswordInput('');
  };

  const handleClose = () => {
    resetFormState();
    onClose();
  };

  const completeLogin = (nextPassword?: string) => {
    const chosen = selectedPersonnel.trim() || 'Admin Utama';
    const nextConfig: AdminAuthConfig = {
      ...adminAuth,
      activeAdminName: chosen,
      password:
        nextPassword && nextPassword.trim()
          ? nextPassword.trim()
          : adminAuth.password,
    };
    onUpdateAdminAuth(nextConfig);
    resetFormState();
    onSuccess(chosen);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim() === adminAuth.password) {
      completeLogin();
    } else {
      setError(
        'Password salah. Silakan cek lagi atau klik "Lupa Password? Masuk dengan Cara Lain".'
      );
    }
  };

  const handleVerifyRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (recoveryMethod === 'question') {
      const input = securityAnswerInput.trim().toLowerCase();
      const expected = adminAuth.securityAnswer.trim().toLowerCase();
      if (!input) {
        setError('Silakan isi jawaban pertanyaan keamanan dulu.');
        return;
      }
      const isDefaultMatch =
        expected === 'nawasena' &&
        (input === 'nawasena' ||
          input === 'yayasan nawasena arsa indonesia' ||
          input === 'nawasena arsa indonesia');
      if (input === expected || isDefaultMatch) {
        setVerifiedForReset(true);
      } else {
        setError(
          'Jawaban pertanyaan keamanan belum cocok. Anda bisa coba Kode Pemulihan atau Konfirmasi Personel Admin Lain.'
        );
      }
      return;
    }

    if (recoveryMethod === 'code') {
      const input = recoveryCodeInput.trim();
      if (!input) {
        setError('Silakan masukkan kode pemulihan atau akhiran ID Spreadsheet.');
        return;
      }
      const codeMatch =
        input.toLowerCase() === adminAuth.recoveryCode.trim().toLowerCase();
      const cleanSheetId = spreadsheetId.trim();
      const sheetSuffix = cleanSheetId.slice(-6);
      const sheetMatch =
        Boolean(cleanSheetId) &&
        (input === cleanSheetId ||
          (sheetSuffix.length >= 6 &&
            input.toLowerCase() === sheetSuffix.toLowerCase()));

      if (codeMatch || sheetMatch) {
        setVerifiedForReset(true);
      } else {
        setError(
          'Kode pemulihan belum cocok. Coba gunakan 6 karakter terakhir Spreadsheet ID atau Konfirmasi Personel Admin Lain.'
        );
      }
      return;
    }

    if (recoveryMethod === 'personnel') {
      if (!coAdminName.trim() || coAdminName.trim() === selectedPersonnel.trim()) {
        setError('Pilih personel admin lain yang berbeda untuk mengonfirmasi.');
        return;
      }
      if (!coAdminConfirmed) {
        setError(
          'Centang pernyataan konfirmasi personel admin pendamping terlebih dahulu.'
        );
        return;
      }
      setVerifiedForReset(true);
    }
  };

  const handleConfirmResetAndEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNew = newPasswordInput.trim();
    if (cleanedNew && cleanedNew.length < 4) {
      setError('Password baru minimal 4 karakter ya.');
      return;
    }
    completeLogin(cleanedNew || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/55 p-4 backdrop-blur-[2px]">
      <div className="animate-pop-in w-full max-w-md overflow-hidden rounded-3xl border border-[#661278]/20 bg-white shadow-2xl">
        <div className="h-2 w-full bg-gradient-to-r from-[#78B81E] via-[#661278] to-[#78B81E]" />
        <div className="p-6 sm:p-7">
        <div className="mb-3 flex justify-center">
          <img
            src="/assets/logo-nawasena.png"
            alt="Logo Nawasena Arsa Indonesia"
            className="h-20 w-auto object-contain"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7EFFA] text-[#661278]">
              {recoveryMode ? (
                <KeyRound className="h-6 w-6" />
              ) : (
                <Lock className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {recoveryMode
                  ? 'Pemulihan Akses Admin'
                  : 'Ganti Akun / Mode Admin'}
              </h2>
              <p className="text-sm text-slate-500">
                {recoveryMode
                  ? 'Pilih cara alternatif masuk tanpa kunci permanen'
                  : 'Pilih personel admin & masukkan password'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm font-bold text-rose-900">
            {error}
          </div>
        )}

        {/* Pilihan Personel Admin */}
        <div className="mt-4">
          <label className="block text-xs font-extrabold text-slate-700 sm:text-sm">
            Personel Admin yang Masuk
          </label>
          <select
            value={selectedPersonnel}
            onChange={(e) => {
              setSelectedPersonnel(e.target.value);
              setError('');
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 focus:border-[#661278] focus:bg-white focus:outline-none"
          >
            {adminAuth.personnelList.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {!recoveryMode ? (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-800">
                Password Admin
              </label>
              <input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Ketik password di sini..."
                className="font-num mt-1.5 min-h-[54px] w-full rounded-2xl border-2 border-[#661278]/35 bg-[#F7EFFA]/50 px-4 text-center text-2xl font-extrabold tracking-widest text-slate-900 focus:border-[#661278] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="submit"
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#661278] px-5 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#4B0A59]"
              >
                <ShieldCheck className="h-5 w-5" />
                <span>MASUK ADMIN</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex min-h-[52px] items-center justify-center rounded-2xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-200"
              >
                Batal
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(true);
                  setError('');
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-[#661278] hover:bg-[#F7EFFA] sm:text-sm"
              >
                <HelpCircle className="h-4 w-4" />
                <span>Lupa Password? Masuk dengan Cara Lain</span>
              </button>
            </div>
          </form>
        ) : verifiedForReset ? (
          <form
            onSubmit={handleConfirmResetAndEnter}
            className="mt-4 space-y-4 rounded-2xl border border-emerald-300 bg-emerald-50/60 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
              <UserCheck className="h-5 w-5 text-emerald-700" />
              <span>Verifikasi Pemulihan Berhasil!</span>
            </div>
            <p className="text-xs font-medium text-emerald-900">
              Anda dapat membuat password Admin baru sekarang, atau kosongkan untuk langsung masuk dengan password lama.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-800">
                Password Admin Baru (Opsional)
              </label>
              <input
                type="text"
                value={newPasswordInput}
                onChange={(e) => {
                  setNewPasswordInput(e.target.value);
                  setError('');
                }}
                placeholder="Isi password baru atau biarkan kosong..."
                className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-emerald-400 bg-white px-3 text-center text-base font-extrabold text-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white hover:bg-emerald-700"
            >
              <ShieldCheck className="h-5 w-5" />
              <span>MASUK MODE ADMIN SEKARANG</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyRecovery} className="mt-4 space-y-4">
            {/* Pilih Metode Pemulihan */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('question');
                  setError('');
                }}
                className={`min-h-[38px] rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition-colors sm:text-xs ${
                  recoveryMethod === 'question'
                    ? 'bg-[#661278] text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Pertanyaan
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('code');
                  setError('');
                }}
                className={`min-h-[38px] rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition-colors sm:text-xs ${
                  recoveryMethod === 'code'
                    ? 'bg-[#661278] text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Kode Darurat
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('personnel');
                  setError('');
                }}
                className={`min-h-[38px] rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition-colors sm:text-xs ${
                  recoveryMethod === 'personnel'
                    ? 'bg-[#661278] text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Personel Lain
              </button>
            </div>

            {recoveryMethod === 'question' && (
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-extrabold text-slate-700">
                  Pertanyaan Keamanan Admin:
                </div>
                <div className="text-sm font-bold text-[#661278]">
                  {adminAuth.securityQuestion}
                </div>
                <input
                  type="text"
                  value={securityAnswerInput}
                  onChange={(e) => {
                    setSecurityAnswerInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Ketik jawaban keamanan..."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#661278] focus:outline-none"
                />
              </div>
            )}

            {recoveryMethod === 'code' && (
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-extrabold text-slate-700">
                  Kode Pemulihan Admin / 6 Karakter Akhir ID Spreadsheet
                </div>
                <p className="text-[11px] text-slate-600">
                  Masukkan Kode Pemulihan Admin atau 6 karakter terakhir ID Google Spreadsheet yayasan.
                </p>
                <input
                  type="text"
                  value={recoveryCodeInput}
                  onChange={(e) => {
                    setRecoveryCodeInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Kode pemulihan atau 6 digit akhir ID Sheet..."
                  className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-[#661278] focus:outline-none"
                />
              </div>
            )}

            {recoveryMethod === 'personnel' && (
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                  <Users className="h-4 w-4 text-[#661278]" />
                  <span>Konfirmasi Personel Admin Pendamping</span>
                </div>
                <select
                  value={coAdminName}
                  onChange={(e) => {
                    setCoAdminName(e.target.value);
                    setError('');
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 sm:text-sm"
                >
                  {adminAuth.personnelList
                    .filter((p) => p !== selectedPersonnel)
                    .map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                </select>
                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={coAdminConfirmed}
                    onChange={(e) => {
                      setCoAdminConfirmed(e.target.checked);
                      setError('');
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#661278]"
                  />
                  <span>
                    Saya mengonfirmasi bahwa <strong>{coAdminName || 'Personel Admin lain'}</strong> menyetujui pembukaan akses Mode Admin untuk{' '}
                    <strong>{selectedPersonnel}</strong>.
                  </span>
                </label>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="submit"
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#661278] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#4B0A59]"
              >
                <KeyRound className="h-4 w-4" />
                <span>VERIFIKASI &amp; BUKA AKSES</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(false);
                  setError('');
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali</span>
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
};
