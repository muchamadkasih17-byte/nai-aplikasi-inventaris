import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AppDataState,
  AppPreferences,
  AppUserAccount,
  MenuScreen,
  StaffFeatureConfig,
} from '../types';
import {
  AdminAuthConfig,
  DEFAULT_APP_PREFERENCES,
  isValidAppsScriptUrl,
} from '../services/storageService';
import {
  buildAppsScriptCode,
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_ID,
} from '../utils/appsScriptCode';

interface SettingsScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  adminAuth?: AdminAuthConfig;
  staffConfig?: StaffFeatureConfig;
  appPrefs?: AppPreferences;
  backLabel?: string;
  onBack: () => void;
  onRequestAdmin: () => void;
  onExitAdmin?: () => void;
  onUpdateAdminAuth?: (next: AdminAuthConfig) => void;
  onUpdateStaffConfig?: (next: StaffFeatureConfig) => void;
  onUpdateAppPrefs?: (next: AppPreferences) => void;
  onSaveConfig: (url: string, spreadsheetId: string, driveFolderId: string) => void;
  onPullData?: (remoteData: Partial<AppDataState>) => void;
  onApplyImportedData?: unknown;
  onQuickSaveRoomOrInventarisItem?: unknown;
  onOpenAddRoom?: () => void;
  onRenameRoom?: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  onOpenAddColumn?: () => void;
  onOpenInventarisForm?: () => void;
  onOpenDataTransfer?: () => void;
  onNavigate?: (screen: MenuScreen) => void;
  onShowFeedback: (type: 'success' | 'error', title: string, detail?: string) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  state,
  isAdmin,
  appPrefs = DEFAULT_APP_PREFERENCES,
  backLabel = 'Kembali ke Dashboard',
  onBack,
  onRequestAdmin,
  onUpdateAppPrefs,
  onSaveConfig,
  onShowFeedback,
}) => {
  const [url, setUrl] = useState(state.appsScriptUrl);
  const [spreadsheetId, setSpreadsheetId] = useState(state.spreadsheetId);
  const [driveFolderId, setDriveFolderId] = useState(state.driveFolderId);
  const [configError, setConfigError] = useState('');

  // Draft role per pegawai agar berubah hanya ketika Admin klik [SIMPAN ROLE]
  const [roleDrafts, setRoleDrafts] = useState<Record<string, 'admin' | 'staff'>>({});
  const [savedUserId, setSavedUserId] = useState<string | null>(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserCode, setNewUserCode] = useState('');
  const [newUserRole, setNewUserRole] = useState<'staff' | 'admin'>('staff');
  const [showGsCode, setShowGsCode] = useState(false);
  const [gsCopied, setGsCopied] = useState(false);

  const generatedGsCode = useMemo(
    () =>
      buildAppsScriptCode(
        (spreadsheetId || state.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim(),
        (driveFolderId || state.driveFolderId || DEFAULT_DRIVE_FOLDER_ID).trim()
      ),
    [spreadsheetId, state.spreadsheetId, driveFolderId, state.driveFolderId]
  );

  useEffect(() => {
    setUrl(state.appsScriptUrl);
    setSpreadsheetId(state.spreadsheetId);
    setDriveFolderId(state.driveFolderId);
  }, [state.appsScriptUrl, state.spreadsheetId, state.driveFolderId]);

  useEffect(() => {
    const map: Record<string, 'admin' | 'staff'> = {};
    (appPrefs.users || []).forEach((u) => {
      map[u.id] = u.role === 'admin' ? 'admin' : 'staff';
    });
    setRoleDrafts(map);
  }, [appPrefs.users]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-12 w-12 text-red-600" />
        <h2 className="mt-3 text-xl font-extrabold text-red-700">
          Akses Ditolak, Hanya untuk Admin.
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Halaman Pengaturan Akun hanya dapat dibuka oleh Admin.
        </p>
        <button
          type="button"
          onClick={onRequestAdmin}
          className="mt-5 min-h-[46px] rounded-2xl bg-[#478A16] px-6 text-sm font-extrabold text-white hover:bg-[#2B5B0C]"
        >
          Masuk Mode Admin
        </button>
      </div>
    );
  }

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigError('');
    const cleanUrl = url.trim();
    const cleanSheetId = spreadsheetId.trim();
    const cleanDriveId = driveFolderId.trim();

    if (cleanUrl && !isValidAppsScriptUrl(cleanUrl)) {
      const msg =
        'Link Apps Script belum valid. Harus diawali https://script.google.com/macros/s/... dan diakhiri /exec';
      setConfigError(msg);
      onShowFeedback('error', 'Link Apps Script Tidak Valid', msg);
      return;
    }

    onSaveConfig(cleanUrl, cleanSheetId, cleanDriveId);
    onShowFeedback(
      'success',
      'Pengaturan Disimpan',
      'Link Apps Script, ID Spreadsheet, dan ID Folder Drive berhasil disimpan.'
    );
  };

  const handleSaveRole = (user: AppUserAccount) => {
    if (!onUpdateAppPrefs) return;
    const nextRole: 'admin' | 'staff' =
      roleDrafts[user.id] === 'admin' ? 'admin' : 'staff';

    const nextUsers = (appPrefs.users || []).map((u) =>
      u.id === user.id ? { ...u, role: nextRole } : u
    );

    onUpdateAppPrefs({
      ...appPrefs,
      users: nextUsers,
    });

    setSavedUserId(user.id);
    window.setTimeout(() => {
      setSavedUserId((prev) => (prev === user.id ? null : prev));
    }, 2000);

    onShowFeedback(
      'success',
      'Role Pegawai Disimpan',
      `Role "${user.name}" berhasil diubah menjadi ${nextRole === 'admin' ? 'Admin' : 'Staff'}.`
    );
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAppPrefs) return;
    const cleanName = newUserName.trim();
    const cleanCode = newUserCode.trim().toUpperCase();
    if (!cleanName || !cleanCode) {
      onShowFeedback('error', 'Data Belum Lengkap', 'Nama Pegawai dan Kode wajib diisi.');
      return;
    }
    const duplicate = (appPrefs.users || []).some(
      (u) =>
        u.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        (u.code || '').trim().toUpperCase() === cleanCode
    );
    if (duplicate) {
      onShowFeedback('error', 'Pegawai Sudah Ada', `Pegawai "${cleanName}" (${cleanCode}) sudah terdaftar.`);
      return;
    }
    const created: AppUserAccount = {
      id: `usr_${Date.now()}`,
      name: cleanName,
      code: cleanCode,
      role: newUserRole,
    };
    onUpdateAppPrefs({
      ...appPrefs,
      users: [...(appPrefs.users || []), created],
    });
    setNewUserName('');
    setNewUserCode('');
    setNewUserRole('staff');
    onShowFeedback(
      'success',
      'Pegawai Ditambahkan',
      `"${created.name}" (Kode: ${created.code}) siap digunakan untuk login.`
    );
  };

  const handleDeleteUser = (user: AppUserAccount) => {
    if (!onUpdateAppPrefs) return;
    const nextUsers = (appPrefs.users || []).filter((u) => u.id !== user.id);
    onUpdateAppPrefs({ ...appPrefs, users: nextUsers });
    onShowFeedback('success', 'Pegawai Dihapus', `"${user.name}" dihapus dari daftar pegawai.`);
  };

  const handleCopyGsCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedGsCode);
      setGsCopied(true);
      window.setTimeout(() => setGsCopied(false), 2500);
      onShowFeedback(
        'success',
        'Kode GS Disalin',
        'Kode Apps Script terbaru siap ditempel ke Ekstensi -> Apps Script di Spreadsheet Anda.'
      );
    } catch {
      onShowFeedback(
        'error',
        'Gagal Menyalin Otomatis',
        'Silakan buka "Tampilkan Kode" lalu salin manual atau gunakan tombol Download Code.gs.'
      );
    }
  };

  const handleDownloadGsCode = () => {
    const blob = new Blob([generatedGsCode], {
      type: 'text/plain;charset=utf-8',
    });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objUrl);
    onShowFeedback(
      'success',
      'File Code.gs Diunduh',
      'Buka file Code.gs lalu tempel isinya ke Google Apps Script Spreadsheet Anda.'
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header Atas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-2xl">
              Pengaturan Akun
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Atur koneksi Google Apps Script, Spreadsheet, Folder Drive, dan role pegawai.
            </p>
          </div>
        </div>
      </div>

      {/* 3 Field Koneksi Utama */}
      <section className="rounded-3xl border-2 border-[#478A16]/25 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
          Koneksi Google Spreadsheet &amp; Drive
        </h2>

        <form onSubmit={handleSaveConfig} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="setting-apps-script"
              className="block text-xs font-extrabold text-slate-800 sm:text-sm"
            >
              A. Link Apps Script
            </label>
            <input
              id="setting-apps-script"
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setConfigError('');
              }}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-4 font-num text-sm text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-spreadsheet-id"
              className="block text-xs font-extrabold text-slate-800 sm:text-sm"
            >
              B. ID Spreadsheet (opsional untuk Spreadsheet baru)
            </label>
            <input
              id="setting-spreadsheet-id"
              type="text"
              value={spreadsheetId}
              onChange={(e) => setSpreadsheetId(e.target.value)}
              placeholder="Otomatis terhubung ke Spreadsheet tempat Code.gs dipasang..."
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-4 font-num text-sm text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-drive-folder-id"
              className="block text-xs font-extrabold text-slate-800 sm:text-sm"
            >
              C. ID Folder Drive
            </label>
            <input
              id="setting-drive-folder-id"
              type="text"
              value={driveFolderId}
              onChange={(e) => setDriveFolderId(e.target.value)}
              placeholder="Masukkan ID Folder Google Drive..."
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-4 font-num text-sm text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>

          {configError && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-red-800 sm:text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{configError}</span>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#2B5B0C]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>
      </section>

      {/* Kode Google Apps Script (Code.gs) Terbaru */}
      <section className="rounded-3xl border-2 border-[#478A16]/25 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF7E2] text-[#478A16]">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                Kode Google Apps Script (Code.gs) Terbaru
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Siap dipasang di <strong>Spreadsheet BARU</strong> (otomatis terikat ke Spreadsheet tempat kode ditempel). Setiap input <strong>Data Per Kamar</strong> otomatis masuk ke <strong>Inventaris Total / Global</strong>, serta mengisi data pertama di <strong>Cek Kamar (Data Awal)</strong> dan <strong>Hasil Pengecekan Room GI</strong> yang tetap bisa ditambah, dikurangi, atau diedit sesuai kebutuhan.
              </p>
            </div>
          </div>
        </div>

        <ol className="mt-4 list-decimal space-y-1 rounded-2xl border border-[#D9EEBE] bg-[#F7F9F4] py-3 pl-8 pr-4 text-xs font-semibold text-slate-700 sm:text-sm">
          <li>Buat atau buka <strong>Google Spreadsheet baru</strong>, lalu klik menu <strong>Ekstensi → Apps Script</strong>.</li>
          <li>Hapus kode lama, tempel <strong>Kode GS terbaru</strong> di bawah ini dan klik <strong>Simpan</strong>.</li>
          <li>Pilih fungsi <strong>setupSpreadsheet</strong> lalu klik <strong>Jalankan (Run)</strong> sekali agar tepat 8 sheet utama, rumus otomatis, neraca, warna tab, dan grafik terbentuk otomatis.</li>
          <li>Klik <strong>Terapkan → Deployment baru → Aplikasi web</strong> (Jalankan sebagai: Saya, Akses: Siapa saja), lalu tempel URL <strong>/exec</strong> barunya di kolom A di atas.</li>
        </ol>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyGsCode}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors sm:text-sm ${
              gsCopied ? 'bg-[#2B5B0C]' : 'bg-[#478A16] hover:bg-[#2B5B0C]'
            }`}
          >
            {gsCopied ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Salin Kode GS</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadGsCode}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#8A22A7] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#681882] sm:text-sm"
          >
            <Download className="h-4 w-4" />
            <span>Download Code.gs</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGsCode((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 sm:text-sm"
          >
            {showGsCode ? (
              <>
                <EyeOff className="h-4 w-4" />
                <span>Sembunyikan Kode</span>
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" />
                <span>Tampilkan Kode</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
          Otomatis terikat ke Spreadsheet baru tempat kode ditempel (cadangan ID: <span className="font-num font-bold text-slate-700">{(spreadsheetId || state.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim()}</span>).
        </p>

        {showGsCode && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
            <pre className="max-h-96 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-emerald-100">
              <code>{generatedGsCode}</code>
            </pre>
          </div>
        )}
      </section>

      {/* Tabel Daftar Pegawai */}
      <section className="rounded-3xl border-2 border-[#8A22A7]/25 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5EDFD] text-[#8A22A7]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#681882] sm:text-lg">
              Daftar Pegawai
            </h2>
            <p className="text-xs text-slate-600">
              Tambahkan pegawai (Nama + Kode) untuk login Staff, atau ubah role pegawai lalu klik [SIMPAN ROLE].
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddUser}
          className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#8A22A7]/20 bg-[#F5EDFD]/45 p-3.5 sm:grid-cols-12"
        >
          <input
            type="text"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            placeholder="Nama pegawai baru..."
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 sm:col-span-4 sm:text-sm"
          />
          <input
            type="text"
            value={newUserCode}
            onChange={(e) => setNewUserCode(e.target.value)}
            placeholder="Kode (cth: STF-02)"
            className="font-num min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold uppercase text-slate-900 sm:col-span-3 sm:text-sm"
          />
          <select
            value={newUserRole}
            onChange={(e) => setNewUserRole(e.target.value as 'staff' | 'admin')}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-900 sm:col-span-2 sm:text-sm"
          >
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-4 text-xs font-extrabold text-white hover:bg-[#2B5B0C] sm:col-span-3 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Pegawai</span>
          </button>
        </form>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#681882] text-white">
                <th className="px-4 py-3 font-extrabold">Nama Pegawai</th>
                <th className="px-4 py-3 font-extrabold">Kode</th>
                <th className="px-4 py-3 font-extrabold">Role</th>
                <th className="px-4 py-3 text-center font-extrabold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(appPrefs.users || []).length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-xs font-semibold text-slate-500"
                  >
                    Belum ada data pegawai.
                  </td>
                </tr>
              ) : (
                (appPrefs.users || []).map((user, idx) => {
                  const codeLabel =
                    user.code ||
                    `${user.role === 'admin' ? 'ADM' : 'STF'}-${String(idx + 1).padStart(2, '0')}`;
                  const currentRole = roleDrafts[user.id] ?? user.role;
                  const isJustSaved = savedUserId === user.id;

                  return (
                    <tr key={user.id} className="bg-white hover:bg-[#F7F9F4]">
                      <td className="px-4 py-3 font-extrabold text-slate-900">
                        {user.name}
                      </td>
                      <td className="font-num px-4 py-3 font-bold text-slate-600">
                        {codeLabel}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role untuk ${user.name}`}
                          value={currentRole}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [user.id]: e.target.value as 'admin' | 'staff',
                            }))
                          }
                          className="min-h-[40px] w-full max-w-[160px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-extrabold text-slate-900 focus:border-[#8A22A7] focus:bg-white focus:outline-none sm:text-sm"
                        >
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveRole(user)}
                            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white transition-colors ${
                              isJustSaved
                                ? 'bg-[#478A16]'
                                : 'bg-[#8A22A7] hover:bg-[#681882]'
                            }`}
                          >
                            {isJustSaved ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>TERSIMPAN</span>
                              </>
                            ) : (
                              <>
                                <Save className="h-3.5 w-3.5" />
                                <span>SIMPAN ROLE</span>
                              </>
                            )}
                          </button>
                          {(appPrefs.users || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(user)}
                              title={`Hapus ${user.name}`}
                              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
