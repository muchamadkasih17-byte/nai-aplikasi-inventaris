import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  BedDouble,
  Check,
  Code2,
  Columns3,
  Copy,
  Download,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  KeyRound,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
  Wifi,
} from 'lucide-react';
import {
  AppDataState,
  AppPreferences,
  AppUserAccount,
  InventarisItem,
  MenuScreen,
  StaffFeatureConfig,
} from '../types';
import { buildAppsScriptCode } from '../utils/appsScriptCode';
import {
  AdminAuthConfig,
  DEFAULT_APP_PREFERENCES,
  DEFAULT_STAFF_FEATURE_CONFIG,
  isValidAppsScriptUrl,
  postToAppsScript,
  pullFromAppsScript,
  todayISO,
} from '../services/storageService';
import { generateSingleFileHtml } from '../utils/singleFileHtmlGenerator';
import {
  autoMatchSheetColumns,
  buildPayloadFromMappedSheets,
  downloadSpreadsheetTemplateXlsx,
  getTargetFieldDefs,
  ImportTargetType,
  ParsedExternalPayload,
  ParsedSheetData,
  parseUploadedFileToWorkbook,
  pullWorkbookFromExternalUrl,
  SheetImportTarget,
  SheetMappingConfig,
} from '../utils/dataTransfer';
import {
  getCustomTreeLogo,
  NaiTreeLogo,
  saveCustomTreeLogo,
} from './NaiTreeLogo';
import { compressImageFile } from '../utils/imageCompress';

export type AdminSettingsTab =
  | 'spreadsheet'
  | 'tarik'
  | 'input'
  | 'staff_view'
  | 'kode';

interface SettingsScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  adminAuth: AdminAuthConfig;
  staffConfig: StaffFeatureConfig;
  appPrefs?: AppPreferences;
  backLabel?: string;
  onBack: () => void;
  onRequestAdmin: () => void;
  onExitAdmin: () => void;
  onUpdateAdminAuth: (next: AdminAuthConfig) => void;
  onUpdateStaffConfig: (next: StaffFeatureConfig) => void;
  onUpdateAppPrefs?: (next: AppPreferences) => void;
  onSaveConfig: (url: string, spreadsheetId: string, driveFolderId: string) => void;
  onPullData: (remoteData: Partial<AppDataState>) => void;
  onApplyImportedData: (
    payload: ParsedExternalPayload,
    replaceMode: 'merge' | 'replace'
  ) => Promise<void>;
  onQuickSaveRoomOrInventarisItem: (
    roomOrGroup: string,
    draft: Omit<InventarisItem, 'id' | 'nomor'>,
    alsoToInventaris: boolean
  ) => Promise<void>;
  onOpenAddRoom: () => void;
  onRenameRoom: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom: (roomName: string) => Promise<void>;
  onOpenAddColumn: () => void;
  onOpenInventarisForm: () => void;
  onOpenDataTransfer: () => void;
  onNavigate: (screen: MenuScreen) => void;
  onShowFeedback: (type: 'success' | 'error', title: string, detail?: string) => void;
}

interface EditableSheetState extends ParsedSheetData {
  target: SheetImportTarget;
  mapping: Record<string, string>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  state,
  isAdmin,
  adminAuth,
  staffConfig,
  appPrefs = DEFAULT_APP_PREFERENCES,
  backLabel = 'Kembali ke Dashboard',
  onBack,
  onRequestAdmin,
  onExitAdmin,
  onUpdateAdminAuth,
  onUpdateStaffConfig,
  onUpdateAppPrefs,
  onSaveConfig,
  onPullData,
  onApplyImportedData,
  onQuickSaveRoomOrInventarisItem,
  onOpenAddRoom,
  onRenameRoom,
  onDeleteRoom,
  onOpenAddColumn,
  onOpenInventarisForm,
  onOpenDataTransfer,
  onNavigate,
  onShowFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSettingsTab>('spreadsheet');

  // --- IDENTITAS YAYASAN & KELOLA USER ---
  const [foundationDraft, setFoundationDraft] = useState(appPrefs.foundationName);
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'staff'>('staff');

  useEffect(() => {
    setFoundationDraft(appPrefs.foundationName);
  }, [appPrefs.foundationName]);

  // --- KEAMANAN & PERSONEL ADMIN ---
  const [secPassword, setSecPassword] = useState(adminAuth.password);
  const [secQuestion, setSecQuestion] = useState(adminAuth.securityQuestion);
  const [secAnswer, setSecAnswer] = useState(adminAuth.securityAnswer);
  const [secRecoveryCode, setSecRecoveryCode] = useState(adminAuth.recoveryCode);
  const [newPersonnelName, setNewPersonnelName] = useState('');

  useEffect(() => {
    setSecPassword(adminAuth.password);
    setSecQuestion(adminAuth.securityQuestion);
    setSecAnswer(adminAuth.securityAnswer);
    setSecRecoveryCode(adminAuth.recoveryCode);
  }, [
    adminAuth.password,
    adminAuth.securityQuestion,
    adminAuth.securityAnswer,
    adminAuth.recoveryCode,
  ]);

  // --- KELOLA RUANGAN (RENAME / DELETE INLINE) ---
  const [editingRoomName, setEditingRoomName] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<string | null>(null);

  // --- TAB 1: SPREADSHEET & KONEKSI ---
  const [url, setUrl] = useState(state.appsScriptUrl);
  const [spreadsheetId, setSpreadsheetId] = useState(state.spreadsheetId);
  const [driveFolderId, setDriveFolderId] = useState(state.driveFolderId);
  const [testing, setTesting] = useState(false);

  // --- TAB 2: TARIK DATA ---
  const [pullingMain, setPullingMain] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [targetHint, setTargetHint] = useState<ImportTargetType>('inventaris');
  const [replaceMode, setReplaceMode] = useState<'merge' | 'replace'>('merge');
  const [pullingExt, setPullingExt] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('');
  const [mappedSheets, setMappedSheets] = useState<EditableSheetState[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [directBackupPayload, setDirectBackupPayload] =
    useState<ParsedExternalPayload | null>(null);
  const [showColMatcher, setShowColMatcher] = useState(false);

  // --- TAB 3: INPUT DATA CEPAT ADMIN ---
  const [inputRoom, setInputRoom] = useState(
    state.rooms[0] || 'Pelayanan Residen/Klien'
  );
  const [customRoomInput, setCustomRoomInput] = useState('');
  const [inputNama, setInputNama] = useState('');
  const [inputDate, setInputDate] = useState(todayISO());
  const [inputStock, setInputStock] = useState<number>(1);
  const [inputQtyIn, setInputQtyIn] = useState<number>(0);
  const [inputQtyOut, setInputQtyOut] = useState<number>(0);
  const [inputBaik, setInputBaik] = useState<number>(1);
  const [inputKurang, setInputKurang] = useState<number>(0);
  const [inputBuruk, setInputBuruk] = useState<number>(0);
  const [alsoToInventaris, setAlsoToInventaris] = useState(true);
  const [savingQuickInput, setSavingQuickInput] = useState(false);

  // --- TAB 4: KODE CODE.GS ---
  const [copiedScript, setCopiedScript] = useState(false);
  const [codeSearch, setCodeSearch] = useState('');
  const [hasCustomLogo, setHasCustomLogo] = useState<boolean>(() =>
    Boolean(getCustomTreeLogo())
  );

  const scriptText = useMemo(
    () => buildAppsScriptCode(spreadsheetId, driveFolderId),
    [spreadsheetId, driveFolderId]
  );

  const filteredCodeLines = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    if (!q) return scriptText;
    const lines = scriptText.split('\n');
    const matched = lines
      .map((line, idx) => ({ line, num: idx + 1 }))
      .filter((item) => item.line.toLowerCase().includes(q));
    if (matched.length === 0) return '// Tidak ada baris yang cocok dengan pencarian tersebut.';
    return matched.map((m) => `${String(m.num).padStart(4, ' ')} | ${m.line}`).join('\n');
  }, [scriptText, codeSearch]);

  const connected = isValidAppsScriptUrl(url);

  // --- HANDLERS TAB 1 ---
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(url.trim(), spreadsheetId.trim(), driveFolderId.trim());
    onShowFeedback(
      'success',
      'BERHASIL DISIMPAN',
      'Pengaturan Google Spreadsheet & Folder Drive sudah disimpan.'
    );
  };

  const handleTest = async () => {
    if (!isValidAppsScriptUrl(url)) {
      onShowFeedback(
        'error',
        'URL Web App Apps Script belum benar, tolong dicek dulu ya.',
        'URL harus diawali https://script.google.com/macros/s/... dan diakhiri /exec'
      );
      return;
    }
    setTesting(true);
    const res = await postToAppsScript(url.trim(), { action: 'ping' });
    setTesting(false);
    if (res.synced) {
      onSaveConfig(url.trim(), spreadsheetId.trim(), driveFolderId.trim());
      onShowFeedback(
        'success',
        'KONEKSI BERHASIL',
        'Aplikasi sudah tersambung langsung ke Google Spreadsheet Anda!'
      );
    } else {
      onShowFeedback(
        'error',
        'Belum bisa tersambung ke Google Spreadsheet.',
        res.message ||
          'Pastikan akses deployment Apps Script dipilih: Siapa saja (Anyone).'
      );
    }
  };

  const handleDownloadSingleHtml = () => {
    const htmlContent = generateSingleFileHtml({
      appsScriptUrl:
        url.trim() || '[TEMPEL URL WEB APP KAMU DI SINI SETELAH DEPLOY]',
      spreadsheetId: spreadsheetId.trim(),
      driveFolderId: driveFolderId.trim(),
    });
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Sistem_Aset_Nawasena_1File.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    onShowFeedback(
      'success',
      'FILE HTML BERHASIL DIUNDUH',
      'File Sistem_Aset_Nawasena_1File.html siap dipakai offline maupun online.'
    );
  };

  // --- HANDLERS TAB 2: TARIK DATA ---
  const handlePullMain = async () => {
    if (!isValidAppsScriptUrl(url)) {
      onShowFeedback(
        'error',
        'Tempel dulu URL Web App Apps Script di tab Atur Spreadsheet.'
      );
      return;
    }
    setPullingMain(true);
    const res = await pullFromAppsScript(url.trim());
    setPullingMain(false);
    if (res.ok && res.data) {
      onPullData(res.data);
      onShowFeedback(
        'success',
        'DATA BERHASIL DITARIK',
        'Semua daftar barang, ruangan, hasil cek, pengajuan, dan opname dari Google Spreadsheet sudah masuk.'
      );
    } else {
      onShowFeedback(
        'error',
        'Gagal menarik data dari Spreadsheet.',
        res.error || 'Periksa kembali URL Web App Anda.'
      );
    }
  };

  const loadWorkbookIntoMatcher = (
    label: string,
    sheets: ParsedSheetData[],
    fullBackup?: ParsedExternalPayload
  ) => {
    setSourceLabel(label);
    setActiveSheetIdx(0);
    setMappedSheets(
      sheets.map((s) => ({
        ...s,
        target: s.detectedTarget,
        mapping: { ...s.suggestedMapping },
      }))
    );
    setDirectBackupPayload(fullBackup || null);
  };

  const handlePullExternal = async () => {
    const clean = externalUrl.trim();
    if (!clean) {
      onShowFeedback(
        'error',
        'Link sumber data belum diisi.',
        'Tempel link Google Sheets, CSV, JSON, atau Apps Script dulu ya.'
      );
      return;
    }
    setPullingExt(true);
    const res = await pullWorkbookFromExternalUrl(
      clean,
      targetHint,
      state.customColumns
    );
    setPullingExt(false);

    if (!res.ok) {
      onShowFeedback(
        'error',
        'Gagal menarik data dari luar.',
        res.error || 'Pastikan link dapat diakses publik (Siapa saja yang memiliki link).'
      );
      return;
    }

    if (res.directPayload) {
      loadWorkbookIntoMatcher(
        res.directPayload.sourceLabel,
        [],
        res.directPayload
      );
      onShowFeedback(
        'success',
        'DATA BERHASIL DITARIK',
        'Periksa ringkasan di bawah lalu klik Simpan Data ke Spreadsheet.'
      );
      return;
    }

    if (res.session) {
      loadWorkbookIntoMatcher(
        res.session.sourceLabel,
        res.session.sheets,
        res.session.fullBackupPayload
      );
      onShowFeedback(
        'success',
        'DATA SIAP DICOCOKKAN',
        'Cocokkan kolom sheet di bawah sebelum menyimpan.'
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const session = await parseUploadedFileToWorkbook(
        file,
        state.customColumns
      );
      if (session.sheets.length === 0 && !session.fullBackupPayload) {
        onShowFeedback(
          'error',
          'File tidak berisi data atau kolom yang terbaca.',
          'Gunakan file Excel (.xlsx/.xls), CSV, atau JSON.'
        );
        return;
      }
      loadWorkbookIntoMatcher(
        session.sourceLabel,
        session.sheets,
        session.fullBackupPayload
      );
      onShowFeedback(
        'success',
        `FILE "${file.name}" BERHASIL DIBACA`,
        session.sheets.length > 0
          ? `Ditemukan ${session.sheets.length} sheet. Periksa pencocokan kolom lalu simpan.`
          : 'Data siap disimpan.'
      );
    } catch {
      onShowFeedback(
        'error',
        'Gagal membaca file tersebut.',
        'Pastikan file Excel/CSV/JSON tidak rusak atau terkunci.'
      );
    }
  };

  const computedPayload = useMemo<ParsedExternalPayload | null>(() => {
    if (mappedSheets.length === 0 && directBackupPayload) {
      return directBackupPayload;
    }
    if (mappedSheets.length === 0) return null;

    const configs: SheetMappingConfig[] = mappedSheets.map((s) => ({
      sheetName: s.sheetName,
      target: s.target,
      rows: s.rows,
      mapping: s.mapping,
      defaultGroupOrRoom: s.defaultGroupOrRoom,
      include: s.include,
    }));
    return buildPayloadFromMappedSheets(
      configs,
      sourceLabel,
      state.customColumns
    );
  }, [mappedSheets, directBackupPayload, sourceLabel, state.customColumns]);

  const handleApplyExternalPayload = async () => {
    if (!computedPayload) return;
    setSavingImport(true);
    await onApplyImportedData(computedPayload, replaceMode);
    setSavingImport(false);
    setMappedSheets([]);
    setDirectBackupPayload(null);
    setExternalUrl('');
  };

  // --- HANDLERS TAB 3: INPUT DATA ---
  const handleQuickInputSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetRoom =
      inputRoom === '__custom__' ? customRoomInput.trim() : inputRoom.trim();
    const cleanNama = inputNama.trim();

    if (!targetRoom) {
      onShowFeedback('error', 'Pilih atau isi nama ruangan / kelompok terlebih dahulu.');
      return;
    }
    if (!cleanNama) {
      onShowFeedback('error', 'Nama barang wajib diisi ya.');
      return;
    }

    const total =
      Number(inputBaik || 0) + Number(inputKurang || 0) + Number(inputBuruk || 0);

    setSavingQuickInput(true);
    await onQuickSaveRoomOrInventarisItem(
      targetRoom,
      {
        kelompok: targetRoom,
        inspectionDate: inputDate || todayISO(),
        namaBarang: cleanNama,
        stock: Number(inputStock || 0),
        tanggalMasuk: inputDate || todayISO(),
        qtyIn: Number(inputQtyIn || 0),
        tanggalKeluar: '',
        qtyOut: Number(inputQtyOut || 0),
        baik: Number(inputBaik || 0),
        kurang: Number(inputKurang || 0),
        buruk: Number(inputBuruk || 0),
        totalStock: total > 0 ? total : Number(inputStock || 0),
        customValues: {},
      },
      alsoToInventaris
    );
    setSavingQuickInput(false);

    setInputNama('');
    setInputStock(1);
    setInputQtyIn(0);
    setInputQtyOut(0);
    setInputBaik(1);
    setInputKurang(0);
    setInputBuruk(0);
    setCustomRoomInput('');
  };

  // --- HANDLERS TAB 4: CODE.GS ---
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
      onShowFeedback(
        'success',
        'KODE CODE.GS DISALIN',
        'Tempel kode ke Ekstensi > Apps Script di Google Spreadsheet Anda.'
      );
    } catch {
      onShowFeedback(
        'error',
        'Gagal menyalin otomatis. Silakan blok dan salin manual.'
      );
    }
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([scriptText], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Code.gs';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    onShowFeedback('success', 'FILE CODE.GS DIUNDUH', 'File Code.gs siap dipasang di Google Apps Script.');
  };

  const currentSheet = mappedSheets[activeSheetIdx];
  const totalSummaryCount = computedPayload
    ? computedPayload.inventaris.length +
      computedPayload.roomChecks.length +
      computedPayload.pengajuan.length +
      computedPayload.opnameEntries.length
    : 0;

  const handleSaveSecuritySettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secPassword.trim() || secPassword.trim().length < 4) {
      onShowFeedback('error', 'Password Admin minimal 4 karakter ya.');
      return;
    }
    if (!secQuestion.trim() || !secAnswer.trim() || !secRecoveryCode.trim()) {
      onShowFeedback(
        'error',
        'Pertanyaan keamanan, jawaban, dan kode pemulihan tidak boleh kosong.'
      );
      return;
    }
    onUpdateAdminAuth({
      ...adminAuth,
      password: secPassword.trim(),
      securityQuestion: secQuestion.trim(),
      securityAnswer: secAnswer.trim(),
      recoveryCode: secRecoveryCode.trim(),
    });
    onShowFeedback(
      'success',
      'KEAMANAN ADMIN DISIMPAN',
      'Password & cara pemulihan lupa password Admin berhasil diperbarui.'
    );
  };

  const handleAddPersonnel = () => {
    const clean = newPersonnelName.trim();
    if (!clean) return;
    if (
      adminAuth.personnelList.some(
        (p) => p.toLowerCase() === clean.toLowerCase()
      )
    ) {
      onShowFeedback('error', `Personel "${clean}" sudah terdaftar.`);
      return;
    }
    onUpdateAdminAuth({
      ...adminAuth,
      personnelList: [...adminAuth.personnelList, clean],
    });
    setNewPersonnelName('');
    onShowFeedback('success', 'PERSONEL ADMIN DITAMBAHKAN', `"${clean}" siap dipilih saat Ganti Akun.`);
  };

  const handleRemovePersonnel = (name: string) => {
    if (adminAuth.personnelList.length <= 2) {
      onShowFeedback(
        'error',
        'Minimal harus ada 2 personel admin agar fitur konfirmasi admin tetap berjalan.'
      );
      return;
    }
    const nextList = adminAuth.personnelList.filter((p) => p !== name);
    const nextActive =
      adminAuth.activeAdminName === name ? nextList[0] : adminAuth.activeAdminName;
    onUpdateAdminAuth({
      ...adminAuth,
      personnelList: nextList,
      activeAdminName: nextActive,
    });
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 sm:text-base"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" />
            <span>{backLabel}</span>
          </button>
        </div>

        <section className="rounded-3xl border-2 border-red-300 bg-white p-6 text-center sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-red-700 sm:text-2xl">
            Akses Ditolak, Hanya untuk Admin.
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Halaman Pengaturan hanya dapat dibuka oleh Admin. Klik tombol di bawah jika ingin masuk sebagai Admin.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onRequestAdmin}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-6 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#2B5B0C] whitespace-nowrap"
            >
              <Users className="h-5 w-5 shrink-0" />
              <span>Masuk Mode Admin</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-[#F7F9F4] px-5 py-3 text-base font-bold text-slate-800 hover:bg-[#EEF7E2] whitespace-nowrap"
            >
              <ArrowLeft className="h-5 w-5 shrink-0" />
              <span>Kembali ke Dashboard</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Navigasi & Aksi Utama */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 sm:text-base"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRequestAdmin}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
          >
            <Users className="h-4 w-4 shrink-0 text-[#478A16]" />
            <span>Ganti Personel ({adminAuth.activeAdminName})</span>
          </button>

          <button
            type="button"
            onClick={onOpenDataTransfer}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#478A16] bg-white px-4 py-2.5 text-sm font-bold text-[#478A16] hover:bg-blue-50 whitespace-nowrap"
          >
            <ArrowLeftRight className="h-4 w-4 shrink-0" />
            <span>Tarik & Ekspor Lengkap</span>
          </button>

          <a
            href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            <span>Buka Google Spreadsheet</span>
          </a>

          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Kembali ke Mode Staff</span>
          </button>
        </div>
      </div>

      {/* Header Pengaturan Admin + Tab Switcher */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Pengaturan Admin & Google Spreadsheet
            </h1>
            <p className="mt-1 text-sm text-slate-600 sm:text-base">
              Kelola koneksi Spreadsheet, tarik data dari luar/Sheet, input data barang, dan lihat kode Google Apps Script (Code.gs).
            </p>
          </div>
          <div className="text-xs font-semibold text-slate-600 sm:text-right">
            <div>
              Status Koneksi:{' '}
              <span
                className={
                  connected
                    ? 'font-extrabold text-emerald-700'
                    : 'font-extrabold text-amber-700'
                }
              >
                {connected ? 'Terhubung ke Apps Script' : 'Belum Terhubung'}
              </span>
            </div>
            <div className="font-num mt-0.5 text-slate-500">
              {state.inventaris.length} Barang · {state.rooms.length} Ruangan ·{' '}
              {state.customColumns.length} Kolom Tambahan
            </div>
          </div>
        </div>

        {/* 5 Tab Navigasi Admin */}
        <div
          role="tablist"
          aria-label="Menu Pengaturan Admin"
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-3 lg:grid-cols-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'spreadsheet'}
            onClick={() => setActiveTab('spreadsheet')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
              activeTab === 'spreadsheet'
                ? 'bg-[#478A16] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Atur Spreadsheet</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tarik'}
            onClick={() => setActiveTab('tarik')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
              activeTab === 'tarik'
                ? 'bg-[#478A16] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4 shrink-0" />
            <span>Tarik &amp; Upload</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'input'}
            onClick={() => setActiveTab('input')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
              activeTab === 'input'
                ? 'bg-[#478A16] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Input Data</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'staff_view'}
            onClick={() => setActiveTab('staff_view')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
              activeTab === 'staff_view'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <Sliders className="h-4 w-4 shrink-0" />
            <span>User &amp; Fitur Staff</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kode'}
            onClick={() => setActiveTab('kode')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
              activeTab === 'kode'
                ? 'bg-[#478A16] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <Code2 className="h-4 w-4 shrink-0" />
            <span>Kode Code.gs</span>
          </button>
        </div>
      </section>

      {/* ==================== TAB 1: ATUR SPREADSHEET ==================== */}
      {activeTab === 'spreadsheet' && (
        <div className="space-y-5">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              Koneksi Google Spreadsheet & Google Drive
            </h2>
            <p className="mt-1 text-sm text-slate-600 sm:text-base">
              Atur alamat Web App Apps Script, ID Google Spreadsheet, dan ID Folder Google Drive untuk penyimpanan foto dan sinkronisasi otomatis.
            </p>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-800 sm:text-base">
                  Apps Script Web App URL
                </label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="mt-1.5 min-h-[50px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 font-num text-sm text-slate-900 focus:border-[#478A16] focus:outline-none sm:text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-bold text-slate-800 sm:text-base">
                    Spreadsheet ID
                  </label>
                  <input
                    type="text"
                    value={spreadsheetId}
                    onChange={(e) => setSpreadsheetId(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-num text-sm text-slate-800 focus:border-[#478A16] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800 sm:text-base">
                    Folder Drive Foto ID
                  </label>
                  <input
                    type="text"
                    value={driveFolderId}
                    onChange={(e) => setDriveFolderId(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-num text-sm text-slate-800 focus:border-[#478A16] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 whitespace-nowrap sm:text-base"
                >
                  <Save className="h-5 w-5" />
                  <span>Simpan Pengaturan</span>
                </button>

                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 whitespace-nowrap sm:text-base"
                >
                  <Wifi className="h-5 w-5" />
                  <span>{testing ? 'Mengetes...' : 'Tes Koneksi Sheet'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadSpreadsheetTemplateXlsx(
                      state.rooms,
                      state.customColumns
                    )
                  }
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 whitespace-nowrap sm:text-base"
                >
                  <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
                  <span>Unduh Template Spreadsheet (.xlsx)</span>
                </button>
              </div>
            </form>
          </section>

          {/* Logo NAI (Header, Login, Laporan PDF) */}
          <section className="rounded-3xl border border-[#478A16]/20 bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <NaiTreeLogo size="lg" />
                <div>
                  <h2 className="text-lg font-extrabold text-[#2B5B0C]">
                    Logo Aplikasi NAI
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Ditampilkan di pojok atas Dashboard, layar login Admin, dan header laporan PDF.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] sm:text-sm">
                  <FileUp className="h-4 w-4" />
                  <span>Ganti Logo Kustom</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const res = await compressImageFile(file, 400, 0.85, 200);
                        saveCustomTreeLogo(res.dataUrl);
                        setHasCustomLogo(true);
                        onShowFeedback(
                          'success',
                          'LOGO NAI DIPERBARUI',
                          'Logo baru langsung dipakai di Dashboard, login, dan laporan PDF.'
                        );
                      } catch {
                        onShowFeedback(
                          'error',
                          'Gagal memproses file gambar logo.'
                        );
                      }
                    }}
                  />
                </label>
                {hasCustomLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      saveCustomTreeLogo(null);
                      setHasCustomLogo(false);
                      onShowFeedback(
                        'success',
                        'LOGO DIKEMBALIKAN KE DEFAULT',
                        'Menggunakan Logo NAI resmi bawaan aplikasi.'
                      );
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-300 bg-[#F7F9F4] px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2] sm:text-sm"
                  >
                    <span>Reset Logo Default NAI</span>
                  </button>
                )}
              </div>
            </div>

            {/* Pengaturan Nama Yayasan */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <label className="block text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                Nama Yayasan / Lembaga (Ditampilkan di Header &amp; Laporan PDF)
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={foundationDraft}
                  onChange={(e) => setFoundationDraft(e.target.value)}
                  placeholder="Yayasan Nawasena Arsa Indonesia"
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = foundationDraft.trim();
                    if (!clean) {
                      onShowFeedback('error', 'Nama Yayasan tidak boleh kosong.');
                      return;
                    }
                    onUpdateAppPrefs?.({ ...appPrefs, foundationName: clean });
                    onShowFeedback('success', 'NAMA YAYASAN DIPERBARUI', clean);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] sm:text-sm"
                >
                  <Save className="h-4 w-4" />
                  <span>Simpan Nama Yayasan</span>
                </button>
              </div>
            </div>
          </section>

          {/* Kelola Struktur Ruangan & Kolom Spreadsheet */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Kelola Ruangan & Kolom Spreadsheet
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tambahkan ruangan atau kolom baru agar muncul otomatis di aplikasi dan tab Google Spreadsheet.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onOpenAddRoom}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-amber-100 px-4 py-2 text-sm font-extrabold text-amber-950 hover:bg-amber-200 whitespace-nowrap"
                >
                  <BedDouble className="h-4 w-4" />
                  <span>+ Tambah Ruangan</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAddColumn}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-blue-100 px-4 py-2 text-sm font-extrabold text-blue-900 hover:bg-blue-200 whitespace-nowrap"
                >
                  <Columns3 className="h-4 w-4" />
                  <span>+ Tambah Kolom</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
              <div>
                <div className="text-xs font-extrabold text-slate-500">
                  Daftar Ruangan Aktif ({state.rooms.length}) · Tambah / Ubah Nama / Hapus Khusus Admin
                </div>
                {state.rooms.length === 0 ? (
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    Belum ada ruangan terdaftar.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {state.rooms.map((rm) => (
                      <div
                        key={rm}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        {editingRoomName === rm ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="min-h-[34px] flex-1 rounded-lg border border-blue-400 bg-white px-2 text-xs font-bold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const trimmed = renameDraft.trim();
                                if (!trimmed || trimmed === rm) {
                                  setEditingRoomName(null);
                                  return;
                                }
                                await onRenameRoom(rm, trimmed);
                                setEditingRoomName(null);
                              }}
                              className="min-h-[34px] rounded-lg bg-emerald-600 px-2.5 text-xs font-bold text-white"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRoomName(null)}
                              className="min-h-[34px] rounded-lg bg-slate-200 px-2 text-xs font-bold text-slate-700"
                            >
                              Batal
                            </button>
                          </div>
                        ) : confirmDeleteRoom === rm ? (
                          <div className="flex flex-1 items-center justify-between gap-2">
                            <span className="text-xs font-bold text-rose-800">
                              Hapus "{rm}"?
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteRoom(rm);
                                  setConfirmDeleteRoom(null);
                                }}
                                className="min-h-[32px] rounded-lg bg-rose-600 px-2.5 text-xs font-extrabold text-white"
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRoom(null)}
                                className="min-h-[32px] rounded-lg bg-slate-200 px-2.5 text-xs font-bold text-slate-700"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="text-xs font-extrabold text-slate-900 sm:text-sm">
                              {rm}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteRoom(null);
                                  setEditingRoomName(rm);
                                  setRenameDraft(rm);
                                }}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-700 hover:bg-blue-50"
                              >
                                <Edit2 className="h-3 w-3" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRoomName(null);
                                  setConfirmDeleteRoom(rm);
                                }}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-500">
                  Kolom Tambahan Spreadsheet ({state.customColumns.length})
                </div>
                <p className="mt-1 text-sm font-medium text-slate-700">
                  {state.customColumns.length > 0
                    ? state.customColumns
                        .map((c) => `${c.label} (${c.target})`)
                        .join(' · ')
                    : 'Belum ada kolom tambahan.'}
                </p>
              </div>
            </div>
          </section>

          {/* Keamanan, Personel & Pemulihan Password Admin */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[#478A16]" />
              <h2 className="text-lg font-extrabold text-slate-900">
                Keamanan, Personel &amp; Pemulihan Password Admin
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Atur password Admin, pertanyaan keamanan, dan kode pemulihan darurat agar Admin tidak pernah terkunci permanen bila lupa password.
            </p>

            <form
              onSubmit={handleSaveSecuritySettings}
              className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                  Password Admin Saat Ini
                </label>
                <input
                  type="text"
                  value={secPassword}
                  onChange={(e) => setSecPassword(e.target.value)}
                  className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                  Kode Pemulihan Darurat (Lupa Password)
                </label>
                <input
                  type="text"
                  value={secRecoveryCode}
                  onChange={(e) => setSecRecoveryCode(e.target.value)}
                  className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                  Pertanyaan Keamanan
                </label>
                <input
                  type="text"
                  value={secQuestion}
                  onChange={(e) => setSecQuestion(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                  Jawaban Pertanyaan Keamanan
                </label>
                <input
                  type="text"
                  value={secAnswer}
                  onChange={(e) => setSecAnswer(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#478A16] px-5 py-2 text-sm font-extrabold text-white hover:bg-[#2B5B0C]"
                >
                  <Save className="h-4 w-4" />
                  <span>Simpan Pengaturan Keamanan Admin</span>
                </button>
              </div>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="text-xs font-extrabold text-slate-700 sm:text-sm">
                Daftar Personel Admin (Untuk Ganti Personel &amp; Konfirmasi Pemulihan)
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {adminAuth.personnelList.map((name) => (
                  <div
                    key={name}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      adminAuth.activeAdminName === name
                        ? 'border-red-300 bg-red-50 text-red-900'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span>{name}</span>
                    {adminAuth.personnelList.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePersonnel(name)}
                        aria-label={`Hapus personel ${name}`}
                        className="ml-1 text-slate-500 hover:text-rose-700"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newPersonnelName}
                  onChange={(e) => setNewPersonnelName(e.target.value)}
                  placeholder="Tambah nama personel admin baru..."
                  className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddPersonnel}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-900"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Personel</span>
                </button>
              </div>
            </div>
          </section>

          {/* Unduh 1 File HTML */}
          <section className="rounded-3xl border border-blue-200 bg-blue-50/60 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Unduh Aplikasi Versi 1 File (HTML + CSS + JavaScript)
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  Simpan 1 file HTML siap pakai yang sudah tertanam URL Apps Script & ID Spreadsheet Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSingleHtml}
                className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#2B5B0C] whitespace-nowrap"
              >
                <Download className="h-5 w-5" />
                <span>Unduh File HTML</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: TARIK DATA ==================== */}
      {activeTab === 'tarik' && (
        <div className="space-y-5">
          {/* Tarik dari Sheet Utama */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  1. Tarik Data dari Google Spreadsheet Utama
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Mengambil data terbaru Inventaris, Ruangan, Cek Kamar, Hasil Cek, List Pengajuan, dan Stok Opname dari Google Spreadsheet yang tersambung.
                </p>
                <p className="font-num mt-1.5 text-xs font-semibold text-slate-500">
                  Inventaris: {state.inventaris.length} · Cek Kamar:{' '}
                  {state.roomChecks.length} · Pengajuan: {state.pengajuan.length} ·
                  Opname: {state.opnameEntries.length}
                </p>
              </div>
              <button
                type="button"
                onClick={handlePullMain}
                disabled={pullingMain}
                className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 whitespace-nowrap sm:text-base"
              >
                <RefreshCw
                  className={`h-5 w-5 ${pullingMain ? 'animate-spin' : ''}`}
                />
                <span>
                  {pullingMain
                    ? 'Menarik Data...'
                    : 'Tarik Data dari Sheet Utama'}
                </span>
              </button>
            </div>
          </section>

          {/* Tarik Data dari Luar (Link Sheet / Upload File) */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  2. Tarik Data dari Luar (Link Spreadsheet / Upload File)
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tarik data dari file Excel (.xlsx/.xls), CSV, JSON, atau link Google Sheets eksternal lalu cocokkan kolomnya sebelum disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDataTransfer}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100 whitespace-nowrap sm:text-sm"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span>Buka Menu Tarik & Ekspor Lengkap →</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Via Link */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                  <Link2 className="h-4 w-4 text-[#478A16]" />
                  <span>Tarik dari Link Google Sheets / CSV / JSON</span>
                </label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="mt-2 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#478A16] focus:outline-none"
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    value={targetHint}
                    onChange={(e) =>
                      setTargetHint(e.target.value as ImportTargetType)
                    }
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"
                  >
                    <option value="inventaris">Inventaris Total</option>
                    <option value="room_gi">Cek Kamar / Per Ruangan</option>
                    <option value="pengajuan">List Pengajuan</option>
                    <option value="opname">Stok Opname</option>
                  </select>

                  <button
                    type="button"
                    onClick={handlePullExternal}
                    disabled={pullingExt}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#478A16] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 whitespace-nowrap"
                  >
                    <ArrowDownToLine className="h-4 w-4" />
                    <span>{pullingExt ? 'Menarik...' : 'Tarik Link'}</span>
                  </button>
                </div>
              </div>

              {/* Via File Upload */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                  <FileUp className="h-4 w-4 text-emerald-700" />
                  <span>Unggah File Excel / CSV / Backup JSON</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Pilih file dari HP atau laptop untuk dicocokkan kolomnya secara otomatis.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-emerald-700 whitespace-nowrap">
                    <FileUp className="h-4 w-4" />
                    <span>Pilih File Excel / CSV</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  <select
                    value={replaceMode}
                    onChange={(e) =>
                      setReplaceMode(e.target.value as 'merge' | 'replace')
                    }
                    className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"
                  >
                    <option value="merge">Gabung Data</option>
                    <option value="replace">Ganti Data Lama</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Preview Instan 1-Klik & Column Matcher Opsional */}
            {(mappedSheets.length > 0 || directBackupPayload) && (
              <div className="mt-5 rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-emerald-950">
                      Siap Disimpan: {sourceLabel}
                    </div>
                    <div className="font-num text-xs font-semibold text-emerald-900">
                      {totalSummaryCount} baris otomatis dicocokkan (Inventaris:{' '}
                      {computedPayload?.inventaris.length || 0} · Kamar:{' '}
                      {computedPayload?.roomChecks.length || 0} · Pengajuan:{' '}
                      {computedPayload?.pengajuan.length || 0} · Opname:{' '}
                      {computedPayload?.opnameEntries.length || 0})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyExternalPayload}
                      disabled={savingImport}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      <Save className="h-4 w-4" />
                      <span>
                        {savingImport
                          ? 'Menyimpan...'
                          : 'Simpan & Sinkronkan Sekarang'}
                      </span>
                    </button>
                    {mappedSheets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowColMatcher((v) => !v)}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Columns3 className="h-4 w-4" />
                        <span>
                          {showColMatcher
                            ? 'Tutup Pengaturan Kolom'
                            : 'Ubah Pencocokan Kolom (Opsional)'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {showColMatcher && mappedSheets.length > 0 && currentSheet && (
                  <div className="mt-2 space-y-3 border-t border-emerald-200 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {mappedSheets.map((s, idx) => (
                        <button
                          key={s.sheetName}
                          type="button"
                          onClick={() => setActiveSheetIdx(idx)}
                          className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                            idx === activeSheetIdx
                              ? 'bg-[#478A16] text-white'
                              : 'border border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {s.sheetName} ({s.rows.length})
                        </button>
                      ))}
                      <select
                        value={currentSheet.target}
                        onChange={(e) => {
                          const nextTarget = e.target.value as SheetImportTarget;
                          setMappedSheets((prev) =>
                            prev.map((s, idx) =>
                              idx === activeSheetIdx
                                ? {
                                    ...s,
                                    target: nextTarget,
                                    mapping: autoMatchSheetColumns(
                                      s.headers,
                                      nextTarget,
                                      state.customColumns
                                    ),
                                  }
                                : s
                            )
                          );
                        }}
                        className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
                      >
                        <option value="inventaris">1. Inventaris Total</option>
                        <option value="room_gi">2. Cek Kamar / Ruangan</option>
                        <option value="pengajuan">4. List Pengajuan</option>
                        <option value="opname">5. Stok Opname</option>
                      </select>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="bg-[#478A16] text-white">
                            <th className="px-3 py-2 font-bold">Kolom di Aplikasi</th>
                            <th className="px-3 py-2 font-bold">
                              Cocokkan dengan Kolom File
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {getTargetFieldDefs(
                            currentSheet.target,
                            state.customColumns
                          ).map((field) => (
                            <tr key={field.key}>
                              <td className="px-3 py-2 font-bold text-slate-800">
                                {field.label}
                                {field.required ? ' *' : ''}
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  value={currentSheet.mapping[field.key] || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setMappedSheets((prev) =>
                                      prev.map((s, idx) =>
                                        idx === activeSheetIdx
                                          ? {
                                              ...s,
                                              mapping: {
                                                ...s.mapping,
                                                [field.key]: val,
                                              },
                                            }
                                          : s
                                      )
                                    );
                                  }}
                                  className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                                >
                                  <option value="">-- Abaikan --</option>
                                  {currentSheet.headers.map((h) => (
                                    <option key={h} value={h}>
                                      {h}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: INPUT DATA ==================== */}
      {activeTab === 'input' && (
        <div className="space-y-5">
          {/* Form Input Barang Cepat Admin */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              Input Data Barang Cepat (Langsung ke Ruangan & Inventaris Total)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Admin dapat menginput barang langsung per ruangan atau langsung ke Inventaris Total dan otomatis tersimpan ke Google Spreadsheet.
            </p>

            <form onSubmit={handleQuickInputSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-bold text-slate-800">
                    Ruangan / Kelompok *
                  </label>
                  <select
                    value={inputRoom}
                    onChange={(e) => setInputRoom(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                  >
                    <option value="Pelayanan Residen/Klien">
                      Pelayanan Residen/Klien
                    </option>
                    {state.rooms.map((rm) => (
                      <option key={rm} value={rm}>
                        {rm}
                      </option>
                    ))}
                    <option value="__custom__">+ Ketik Ruangan Baru...</option>
                  </select>
                </div>

                {inputRoom === '__custom__' && (
                  <div>
                    <label className="block text-sm font-bold text-slate-800">
                      Nama Ruangan Baru *
                    </label>
                    <input
                      type="text"
                      value={customRoomInput}
                      onChange={(e) => setCustomRoomInput(e.target.value)}
                      placeholder="Contoh: Kamar 7 / Ruang Tengah"
                      className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-slate-800">
                    Nama Barang *
                  </label>
                  <input
                    type="text"
                    value={inputNama}
                    onChange={(e) => setInputNama(e.target.value)}
                    placeholder="Contoh: Kasur Busa / Lemari"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800">
                    Tanggal Input / Cek
                  </label>
                  <input
                    type="date"
                    value={inputDate}
                    onChange={(e) => setInputDate(e.target.value)}
                    className="font-num mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Stock Awal
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputStock}
                    onChange={(e) => setInputStock(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Masuk (In)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputQtyIn}
                    onChange={(e) => setInputQtyIn(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Keluar (Out)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputQtyOut}
                    onChange={(e) => setInputQtyOut(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-800">
                    Baik
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputBaik}
                    onChange={(e) => setInputBaik(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-emerald-400 bg-emerald-50 px-3 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-800">
                    Kurang
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputKurang}
                    onChange={(e) => setInputKurang(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-amber-400 bg-amber-50 px-3 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-red-800">
                    Buruk
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={inputBuruk}
                    onChange={(e) => setInputBuruk(Number(e.target.value || 0))}
                    className="font-num mt-1 min-h-[46px] w-full rounded-xl border border-red-400 bg-red-50 px-3 text-center text-sm font-bold"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={alsoToInventaris}
                  onChange={(e) => setAlsoToInventaris(e.target.checked)}
                  className="h-4 w-4 accent-[#478A16]"
                />
                <span>
                  Sekaligus masukkan ke Inventaris Total (Menu 1) & Google Spreadsheet
                </span>
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={savingQuickInput}
                  className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap sm:text-base"
                >
                  <Save className="h-5 w-5" />
                  <span>
                    {savingQuickInput ? 'Menyimpan...' : 'Simpan Data Barang'}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* Pintasan Input Data Lainnya */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <h2 className="text-lg font-extrabold text-slate-900">
              Pintasan Input Data Lengkap & Struktur
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button
                type="button"
                onClick={onOpenInventarisForm}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#2B5B0C]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Form Inventaris Lengkap</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddRoom}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-amber-100 px-4 py-3 text-sm font-extrabold text-amber-950 hover:bg-amber-200"
              >
                <BedDouble className="h-4 w-4 shrink-0" />
                <span>+ Tambah Ruangan Baru</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddColumn}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-blue-100 px-4 py-3 text-sm font-extrabold text-blue-900 hover:bg-blue-200"
              >
                <Columns3 className="h-4 w-4 shrink-0" />
                <span>+ Tambah Kolom Spreadsheet</span>
              </button>

              <button
                type="button"
                onClick={onOpenDataTransfer}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-extrabold text-slate-800 hover:bg-slate-100"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>Input Banyak Barang per Ruangan</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('room_gi')}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-extrabold text-slate-800 hover:bg-slate-100"
              >
                <BedDouble className="h-4 w-4 shrink-0 text-indigo-700" />
                <span>Buka Cek Kamar / GI</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('pengajuan_form')}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-extrabold text-slate-800 hover:bg-slate-100"
              >
                <Plus className="h-4 w-4 shrink-0 text-amber-700" />
                <span>Input Pengajuan Barang Baru</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: KODE CODE.GS ==================== */}
      {activeTab === 'kode' && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                Kode Google Apps Script (Code.gs)
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Kode ini sudah otomatis memakai Spreadsheet ID & Folder Drive ID Anda. Salin atau unduh lalu pasang di Google Spreadsheet.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition-colors whitespace-nowrap ${
                  copiedScript
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {copiedScript ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiedScript ? 'Kode Tersalin!' : 'Salin Code.gs'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Unduh Code.gs</span>
              </button>
            </div>
          </div>

          {/* Panduan Pemasangan 4 Langkah */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs font-medium text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="font-extrabold text-slate-900">1. Buka Spreadsheet</span>
              <p className="mt-0.5">Klik Ekstensi &gt; Apps Script di Google Spreadsheet Anda.</p>
            </div>
            <div>
              <span className="font-extrabold text-slate-900">2. Tempel Kode</span>
              <p className="mt-0.5">Hapus isi lama lalu tempel kode Code.gs di bawah dan simpan.</p>
            </div>
            <div>
              <span className="font-extrabold text-slate-900">3. Deploy Web App</span>
              <p className="mt-0.5">Terapkan &gt; Deployment baru &gt; Aplikasi web (Akses: Siapa saja).</p>
            </div>
            <div>
              <span className="font-extrabold text-slate-900">4. Pasang URL</span>
              <p className="mt-0.5">Salin URL /exec lalu tempel di tab Atur Spreadsheet.</p>
            </div>
          </div>

          {/* Pencarian Baris Kode */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={codeSearch}
                onChange={(e) => setCodeSearch(e.target.value)}
                placeholder="Cari fungsi atau kata di Code.gs (contoh: doGet, doPost, addCekKamar)..."
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs font-semibold text-slate-800 focus:border-[#478A16] focus:outline-none sm:text-sm"
              />
            </div>
            {['doGet', 'doPost', 'INVENTARIS', 'CEK KAMAR', 'importDataBatch'].map(
              (chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setCodeSearch(codeSearch === chip ? '' : chip)}
                  className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    codeSearch === chip
                      ? 'border-[#478A16] bg-[#478A16] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {chip}
                </button>
              )
            )}
          </div>

          <pre className="mt-3 max-h-[460px] overflow-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 font-num text-xs leading-relaxed text-slate-100">
            {filteredCodeLines}
          </pre>
        </section>
      )}

      {/* ==================== TAB 5: KELOLA USER & KONTROL MODE STAFF ==================== */}
      {activeTab === 'staff_view' && (
        <div className="space-y-5">
          {/* Kelola User & Role Admin / Staff */}
          <section className="rounded-3xl border border-[#478A16]/20 bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-[#2B5B0C] sm:text-xl">
                  Kelola User &amp; Role (Admin / Staff)
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tambahkan atau ubah user beserta perannya, serta pilih User Aktif yang tampil di pojok atas Dashboard.
                </p>
              </div>
              <span className="rounded-xl bg-[#EEF7E2] px-3 py-1.5 text-xs font-extrabold text-[#2B5B0C]">
                User Aktif: {appPrefs.activeUserName}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {appPrefs.users.map((user: AppUserAccount) => {
                const isActiveUser =
                  user.name.trim().toLowerCase() ===
                  appPrefs.activeUserName.trim().toLowerCase();
                return (
                  <div
                    key={user.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 ${
                      isActiveUser
                        ? 'border-[#478A16] bg-[#EEF7E2]/70'
                        : 'border-slate-200 bg-[#F7F9F4]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-slate-900">
                        {user.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs font-bold">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                            user.role === 'admin'
                              ? 'bg-[#478A16] text-white'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {user.role === 'admin' ? 'Admin' : 'Staff'}
                        </span>
                        {isActiveUser && (
                          <span className="text-[11px] font-extrabold text-[#2B5B0C]">
                            • Aktif
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isActiveUser && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAppPrefs?.({
                              ...appPrefs,
                              activeUserName: user.name,
                            });
                            onShowFeedback(
                              'success',
                              `User Aktif: ${user.name}`,
                              `Ditampilkan di Dashboard sebagai ${user.role === 'admin' ? 'Admin' : 'Staff'}.`
                            );
                          }}
                          className="min-h-[32px] rounded-lg bg-[#478A16] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#2B5B0C]"
                        >
                          Jadikan Aktif
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const nextRole = user.role === 'admin' ? 'staff' : 'admin';
                          const adminCount = appPrefs.users.filter((u) => u.role === 'admin').length;
                          if (user.role === 'admin' && adminCount <= 1) {
                            onShowFeedback('error', 'Minimal harus ada 1 akun Admin.');
                            return;
                          }
                          onUpdateAppPrefs?.({
                            ...appPrefs,
                            users: appPrefs.users.map((u) =>
                              u.id === user.id ? { ...u, role: nextRole } : u
                            ),
                          });
                        }}
                        className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        Ubah ke {user.role === 'admin' ? 'Staff' : 'Admin'}
                      </button>
                      {appPrefs.users.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = appPrefs.users.filter((u) => u.id !== user.id);
                            if (!remaining.some((u) => u.role === 'admin')) {
                              onShowFeedback('error', 'Minimal harus ada 1 akun Admin.');
                              return;
                            }
                            onUpdateAppPrefs?.({
                              ...appPrefs,
                              users: remaining,
                              activeUserName: isActiveUser
                                ? remaining[0]?.name || 'Admin Utama'
                                : appPrefs.activeUserName,
                            });
                          }}
                          className="min-h-[32px] rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row">
              <input
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Nama user baru (misal: Budi / Petugas Pagi)..."
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as 'admin' | 'staff')}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"
              >
                <option value="staff">Role: Staff</option>
                <option value="admin">Role: Admin</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const clean = newUserName.trim();
                  if (!clean) {
                    onShowFeedback('error', 'Nama user wajib diisi.');
                    return;
                  }
                  if (
                    appPrefs.users.some(
                      (u) => u.name.trim().toLowerCase() === clean.toLowerCase()
                    )
                  ) {
                    onShowFeedback('error', `User "${clean}" sudah terdaftar.`);
                    return;
                  }
                  const nextUser: AppUserAccount = {
                    id: `usr_${Date.now()}`,
                    name: clean,
                    role: newUserRole,
                  };
                  onUpdateAppPrefs?.({
                    ...appPrefs,
                    users: [...appPrefs.users, nextUser],
                  });
                  setNewUserName('');
                  onShowFeedback('success', `User "${clean}" ditambahkan sebagai ${newUserRole}.`);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#2B5B0C]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah User</span>
              </button>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  Atur Tampilan Kartu &amp; Fitur di Mode Staff
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Sembunyikan kartu menu atau fitur tertentu saat Mode Staff aktif.{' '}
                  <strong className="text-slate-900">
                    Fungsi &amp; sinkronisasi Google Spreadsheet tetap berjalan normal untuk semua data yang diinput Staff.
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateStaffConfig(DEFAULT_STAFF_FEATURE_CONFIG);
                  onShowFeedback(
                    'success',
                    'PENGATURAN STAFF DIRESET',
                    'Semua kartu menu dan fitur Mode Staff ditampilkan kembali.'
                  );
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                Aktifkan Semua Default
              </button>
            </div>

            {/* 1. Kartu Menu yang Ditampilkan di Dashboard Staff */}
            <div className="mt-5">
              <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                1. Kartu Menu di Dashboard &amp; Navigasi Staff
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Jika dimatikan, Staff tidak melihat kartu tersebut (contoh: Hasil Cek disembunyikan di Staff, namun hasil cek kamar Staff tetap terhitung otomatis di Spreadsheet &amp; Mode Admin).
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      key: 'showInventaris',
                      label: 'Kartu Inventaris Total',
                      desc: 'Daftar aset keseluruhan yayasan & stok gudang.',
                    },
                    {
                      key: 'showRoomGi',
                      label: 'Kartu Cek Kamar / GI',
                      desc: 'Pengecekan kondisi barang di tiap kamar/ruangan.',
                    },
                    {
                      key: 'showHasilCek',
                      label: 'Kartu Hasil Pengecekan',
                      desc: 'Rekap hasil cek rumah & neraca ruangan (tetap tersinkron di Spreadsheet meski disembunyikan).',
                    },
                    {
                      key: 'showPengajuan',
                      label: 'Kartu Pengajuan Barang',
                      desc: 'Pengajuan pembelian/kebutuhan barang baru.',
                    },
                    {
                      key: 'showOpname',
                      label: 'Kartu Stok Opname',
                      desc: 'Catat pemakaian harian & cek stok akhir gudang.',
                    },
                    {
                      key: 'showDashboardSearch',
                      label: 'Kotak Pencarian Dashboard Staff',
                      desc: 'Kolom cari cepat menu/barang di halaman depan Mode Staff.',
                    },
                  ] as Array<{
                    key: keyof StaffFeatureConfig;
                    label: string;
                    desc: string;
                  }>
                ).map((item) => {
                  const enabled = staffConfig[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        onUpdateStaffConfig({
                          ...staffConfig,
                          [item.key]: !enabled,
                        })
                      }
                      className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-all ${
                        enabled
                          ? 'border-emerald-500 bg-emerald-50/70'
                          : 'border-slate-200 bg-slate-50 opacity-80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900">
                          {item.label}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {item.desc}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                          enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-400 text-white'
                        }`}
                      >
                        {enabled ? 'TAMPIL' : 'SEMBUNYI'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Sub-Fitur di Dalam Setiap Menu Kartu */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                2. Fitur di Dalam Menu Kartu (Tampil / Sembunyi di Mode Staff)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Sembunyikan bagian atau kolom tertentu di dalam setiap menu tanpa mengganggu fungsi penyimpanan data ke Google Spreadsheet.
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      key: 'showRoomItemQty',
                      label: '[Cek Kamar] Tampilkan Jumlah Barang di Kamar',
                      desc: 'Sembunyikan kolom Jumlah Total & Jumlah Hari Sebelumnya dari Staff (hitungan jumlah tetap masuk ke Spreadsheet).',
                      highlight: true,
                    },
                    {
                      key: 'allowStaffAddRoomItem',
                      label: '[Cek Kamar] Tambah Jenis Barang Baru',
                      desc: 'Tombol tambah jenis barang baru yang ditemukan di dalam kamar.',
                    },
                    {
                      key: 'showRoomConditionChecks',
                      label: '[Cek Kamar] Pertanyaan Bersih / Rapi / Dilarang',
                      desc: 'Pilihan cek kebersihan, kerapian, barang dilarang, & catatan kamar.',
                    },
                    {
                      key: 'showInventarisSummary',
                      label: '[Inventaris] Kotak Ringkasan Total/Baik/Buruk',
                      desc: '3 angka ringkasan di bagian atas menu Inventaris Total.',
                    },
                    {
                      key: 'showInventarisDiagram',
                      label: '[Inventaris] Diagram Inventaris per Ruangan',
                      desc: 'Grafik batang/kurva/lingkaran di menu Inventaris Total.',
                    },
                    {
                      key: 'showInventarisStockCols',
                      label: '[Inventaris] Kolom Stock / Masuk / Keluar',
                      desc: 'Tampilkan kolom Stock, Tgl Masuk, In, Tgl Keluar, & Out di tabel Staff.',
                    },
                    {
                      key: 'showHasilCekDiagram',
                      label: '[Hasil Cek] Diagram & Pembacaan per Ruangan',
                      desc: 'Grafik & rincian barang per ruangan di bagian atas Hasil Cek.',
                    },
                    {
                      key: 'showHasilCekNeraca',
                      label: '[Hasil Cek] Tabel Neraca Inventaris & Selisih',
                      desc: 'Matriks Neraca perbandingan Inventaris Awal vs Hasil Cek.',
                    },
                    {
                      key: 'allowStaffCreatePengajuan',
                      label: '[Pengajuan] Tombol + Pengajuan Baru',
                      desc: 'Izin bagi Staff untuk mengajukan pembelian barang baru.',
                    },
                    {
                      key: 'allowStaffAccOrNota',
                      label: '[Pengajuan] Tombol ACC, Nota & Selesai',
                      desc: 'Tombol ubah status ACC, upload Foto Nota, dan tandai Selesai.',
                    },
                    {
                      key: 'showPengajuanHarga',
                      label: '[Pengajuan] Tampilkan Estimasi & Total Harga',
                      desc: 'Tampilkan nominal harga di daftar pengajuan Mode Staff.',
                    },
                    {
                      key: 'showOpnameStokAwal',
                      label: '[Stok Opname] Tampilkan Angka Stok Awal & Akhir',
                      desc: 'Jika disembunyikan, Staff tetap bisa input Pemakaian namun angka sisa gudang tidak ditampilkan.',
                    },
                    {
                      key: 'showOpnameRekap',
                      label: '[Stok Opname] Tampilkan Tabel Rekap & Ceklist',
                      desc: 'Tabel rekap harian di bawah opname Staff (tombol Simpan Final tetap aktif).',
                    },
                  ] as Array<{
                    key: keyof StaffFeatureConfig;
                    label: string;
                    desc: string;
                    highlight?: boolean;
                  }>
                ).map((feat) => {
                  const enabled = staffConfig[feat.key];
                  return (
                    <button
                      key={feat.key}
                      type="button"
                      onClick={() =>
                        onUpdateStaffConfig({
                          ...staffConfig,
                          [feat.key]: !enabled,
                        })
                      }
                      className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-all ${
                        feat.highlight
                          ? enabled
                            ? 'border-blue-600 bg-blue-50/70 sm:col-span-2'
                            : 'border-amber-400 bg-amber-50/60 sm:col-span-2'
                          : enabled
                            ? 'border-emerald-500 bg-emerald-50/60'
                            : 'border-slate-200 bg-slate-50 opacity-80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900">
                          {feat.label}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {feat.desc}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                          enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        {enabled ? 'TAMPIL' : 'SEMBUNYI'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
