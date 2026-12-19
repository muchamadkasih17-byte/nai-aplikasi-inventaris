import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  BedDouble,
  CheckCircle2,
  CloudUpload,
  Columns3,
  Copy,
  Download,
  FileSpreadsheet,
  FileUp,
  Link2,
  PackageMinus,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AppDataState, InventarisItem } from '../types';
import {
  autoMatchSheetColumns,
  buildPayloadFromMappedSheets,
  buildWhatsappSummary,
  downloadCsvTemplate,
  downloadRoomTemplateXlsx,
  downloadSpreadsheetTemplateXlsx,
  exportFullBackupJson,
  exportInventarisCsv,
  exportOpnameCsv,
  exportPengajuanCsv,
  exportRoomChecksCsv,
  getTargetFieldDefs,
  ImportTargetType,
  ParsedExternalPayload,
  ParsedSheetData,
  parseRoomTemplateFile,
  parseUploadedFileToWorkbook,
  pullWorkbookFromExternalUrl,
  RoomTemplateRow,
  SheetImportTarget,
  SheetMappingConfig,
} from '../utils/dataTransfer';
import { todayISO } from '../services/storageService';

interface DataTransferScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onRequestAdmin: () => void;
  onSyncFromMainSheet: () => Promise<boolean>;
  onApplyImportedData: (
    payload: ParsedExternalPayload,
    replaceMode: 'merge' | 'replace'
  ) => Promise<void>;
  onUploadRoomRows?: (
    roomName: string,
    rows: RoomTemplateRow[],
    uploadMode: 'tambah' | 'ganti'
  ) => Promise<void>;
  onRecordBarangKeluar: (
    item: InventarisItem,
    qtyOut: number,
    tanggalKeluar: string
  ) => Promise<void>;
  onShowFeedback: (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => void;
}

interface EditableSheetState extends ParsedSheetData {
  target: SheetImportTarget;
  mapping: Record<string, string>;
}

interface QuickRoomTemplateRow {
  id: string;
  namaBarang: string;
  inspectionDate: string;
  stock: number;
  qtyIn: number;
  qtyOut: number;
  baik: number;
  kurang: number;
  buruk: number;
}

const TARGET_LABELS: Record<SheetImportTarget, string> = {
  inventaris: '1. Inventaris Total',
  room_gi: '2. Cek Kamar / Barang per Kamar',
  pengajuan: '4. List Pengajuan',
  opname: '5. Stok Opname',
};

export const DataTransferScreen: React.FC<DataTransferScreenProps> = ({
  state,
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onRequestAdmin,
  onSyncFromMainSheet,
  onApplyImportedData,
  onUploadRoomRows,
  onRecordBarangKeluar,
  onShowFeedback,
}) => {
  const [tplRoom, setTplRoom] = useState(state.rooms[0] || 'Kamar 1');
  const [tplMode, setTplMode] = useState<'tambah' | 'ganti'>('tambah');
  const [tplRows, setTplRows] = useState<RoomTemplateRow[] | null>(null);
  const [tplUploading, setTplUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<'tarik' | 'keluar'>(
    isAdmin ? 'tarik' : 'keluar'
  );
  const effectiveTab: 'tarik' | 'keluar' = isAdmin ? activeTab : 'keluar';

  const [syncingMain, setSyncingMain] = useState(false);
  const [pushingMain, setPushingMain] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [targetHint, setTargetHint] = useState<ImportTargetType>('inventaris');
  const [replaceMode, setReplaceMode] = useState<'merge' | 'replace'>('merge');
  const [pulling, setPulling] = useState(false);
  const [savingImport, setSavingImport] = useState(false);

  const [sourceLabel, setSourceLabel] = useState('');
  const [mappedSheets, setMappedSheets] = useState<EditableSheetState[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [directBackupPayload, setDirectBackupPayload] =
    useState<ParsedExternalPayload | null>(null);
  const [alsoRegisterRoomItemsToInventaris, setAlsoRegisterRoomItemsToInventaris] =
    useState(true);
  const [showManualMapping, setShowManualMapping] = useState(false);

  const [quickRoomName, setQuickRoomName] = useState(
    state.rooms[0] || 'Kamar 1'
  );
  const [quickCustomRoom, setQuickCustomRoom] = useState('');
  const [quickAlsoInventaris, setQuickAlsoInventaris] = useState(true);
  const [quickRows, setQuickRows] = useState<QuickRoomTemplateRow[]>([
    {
      id: `qr_${Date.now()}`,
      namaBarang: '',
      inspectionDate: todayISO(),
      stock: 1,
      qtyIn: 0,
      qtyOut: 0,
      baik: 1,
      kurang: 0,
      buruk: 0,
    },
  ]);
  const [savingQuickRoom, setSavingQuickRoom] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState(
    state.inventaris[0]?.id || ''
  );
  const [keluarQty, setKeluarQty] = useState<number>(1);
  const [keluarTanggal, setKeluarTanggal] = useState(todayISO());
  const [savingKeluar, setSavingKeluar] = useState(false);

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

  const handleSyncMain = async () => {
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    setSyncingMain(true);
    const ok = await onSyncFromMainSheet();
    setSyncingMain(false);
    if (ok) {
      onShowFeedback(
        'success',
        'SINKRONISASI BERHASIL',
        'Data terbaru dari Google Spreadsheet sudah dimuat ke aplikasi.'
      );
    } else {
      onShowFeedback(
        'error',
        'Gagal menyinkronkan dengan Google Spreadsheet.',
        'Pastikan koneksi internet aktif dan URL Web App di Pengaturan sudah ter-deploy.'
      );
    }
  };

  const handlePushLocalToMainSheet = async () => {
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    setPushingMain(true);
    await onApplyImportedData(
      {
        sourceLabel: 'Sinkronisasi Data Aplikasi ke Sheet',
        inventaris: state.inventaris,
        pengajuan: state.pengajuan,
        opnameEntries: state.opnameEntries,
        roomChecks: state.roomChecks,
        rooms: state.rooms,
      },
      'merge'
    );
    setPushingMain(false);
  };

  const handlePullUrl = async (urlToFetch: string) => {
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    const clean = urlToFetch.trim();
    if (!clean) {
      onShowFeedback(
        'error',
        'Link sumber data belum diisi.',
        'Tempel link Google Sheet, CSV, JSON, atau Apps Script dulu ya.'
      );
      return;
    }
    setPulling(true);
    const res = await pullWorkbookFromExternalUrl(
      clean,
      targetHint,
      state.customColumns
    );
    setPulling(false);

    if (!res.ok) {
      onShowFeedback(
        'error',
        'Gagal menarik data dari luar.',
        res.error || 'Periksa kembali link dan pastikan aksesnya terbuka.'
      );
      return;
    }

    if (res.directPayload) {
      loadWorkbookIntoMatcher(res.directPayload.sourceLabel, [], res.directPayload);
      onShowFeedback(
        'success',
        'DATA BERHASIL DITARIK',
        'Periksa pratinjau di bawah lalu klik SIMPAN DATA.'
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
        'Cocokkan sheet & kolomnya di langkah 2 sebelum menyimpan.'
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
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
          'Gunakan file Excel (.xlsx/.xls), CSV, atau JSON dengan baris judul kolom yang jelas.'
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
        `FILE "${file.name}" DIBACA`,
        session.sheets.length > 0
          ? `Ditemukan ${session.sheets.length} sheet. Cocokkan sheet & kolomnya di bawah.`
          : 'File siap disimpan.'
      );
    } catch {
      onShowFeedback(
        'error',
        'Gagal membaca file tersebut.',
        'Pastikan file Excel/CSV/JSON tidak rusak atau terkunci.'
      );
    }
  };

  const updateSheetState = (
    idx: number,
    updater: (prev: EditableSheetState) => EditableSheetState
  ) => {
    setMappedSheets((prev) =>
      prev.map((s, i) => (i === idx ? updater(s) : s))
    );
  };

  const handleChangeSheetTarget = (idx: number, nextTarget: SheetImportTarget) => {
    updateSheetState(idx, (s) => ({
      ...s,
      target: nextTarget,
      mapping: autoMatchSheetColumns(
        s.headers,
        nextTarget,
        state.customColumns
      ),
    }));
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
    const payload = buildPayloadFromMappedSheets(
      configs,
      sourceLabel,
      state.customColumns
    );

    if (alsoRegisterRoomItemsToInventaris && payload.roomChecks.length > 0) {
      const existingKeys = new Set(
        payload.inventaris.map(
          (i) => `${(i.kelompok || '').toLowerCase()}__${i.namaBarang.toLowerCase()}`
        )
      );
      payload.roomChecks.forEach((chk) => {
        chk.items.forEach((it) => {
          const key = `${chk.kamar.toLowerCase()}__${it.barang.toLowerCase()}`;
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            payload.inventaris.push({
              id: `inv_rm_${Date.now()}_${payload.inventaris.length}`,
              nomor: payload.inventaris.length + 1,
              kelompok: chk.kamar,
              inspectionDate: chk.periode || todayISO(),
              namaBarang: it.barang,
              stock: Number(it.jumlahPasti || 0),
              tanggalMasuk: chk.periode || todayISO(),
              qtyIn: 0,
              tanggalKeluar: '',
              qtyOut: 0,
              baik: Number(it.baik || 0),
              kurang: Number(it.kurang || 0),
              buruk: Number(it.buruk || 0),
              totalStock:
                Number(it.baik || 0) +
                Number(it.kurang || 0) +
                Number(it.buruk || 0),
              customValues: {},
            });
          }
        });
      });
    }

    return payload;
  }, [
    mappedSheets,
    directBackupPayload,
    sourceLabel,
    state.customColumns,
    alsoRegisterRoomItemsToInventaris,
  ]);

  const handleConfirmImport = async () => {
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    if (!computedPayload) return;
    const total =
      computedPayload.inventaris.length +
      computedPayload.pengajuan.length +
      computedPayload.opnameEntries.length +
      computedPayload.roomChecks.length +
      computedPayload.rooms.length;
    if (total === 0) {
      onShowFeedback(
        'error',
        'Belum ada data yang cocok untuk disimpan.',
        'Pastikan kolom wajib (Nama Barang / Barang) sudah dicocokkan.'
      );
      return;
    }
    setSavingImport(true);
    await onApplyImportedData(computedPayload, replaceMode);
    setSavingImport(false);
    setMappedSheets([]);
    setDirectBackupPayload(null);
  };

  const effectiveQuickRoom =
    quickRoomName === '__new__' ? quickCustomRoom.trim() : quickRoomName;

  const handleAddQuickRow = () => {
    setQuickRows((prev) => [
      ...prev,
      {
        id: `qr_${Date.now()}_${prev.length}`,
        namaBarang: '',
        inspectionDate: todayISO(),
        stock: 1,
        qtyIn: 0,
        qtyOut: 0,
        baik: 1,
        kurang: 0,
        buruk: 0,
      },
    ]);
  };

  const handleSaveQuickRoomItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    if (!effectiveQuickRoom) {
      onShowFeedback('error', 'Nama kamar / ruangan belum dipilih atau diisi.');
      return;
    }
    const validRows = quickRows.filter((r) => r.namaBarang.trim() !== '');
    if (validRows.length === 0) {
      onShowFeedback(
        'error',
        'Isi minimal 1 nama barang untuk kamar ini dulu ya.'
      );
      return;
    }

    setSavingQuickRoom(true);
    const invItems: InventarisItem[] = quickAlsoInventaris
      ? validRows.map((r, idx) => ({
          id: `inv_quick_${Date.now()}_${idx}`,
          nomor: state.inventaris.length + idx + 1,
          kelompok: effectiveQuickRoom,
          inspectionDate: r.inspectionDate || todayISO(),
          namaBarang: r.namaBarang.trim(),
          stock: Number(r.stock || 0),
          tanggalMasuk: r.inspectionDate || todayISO(),
          qtyIn: Number(r.qtyIn || 0),
          tanggalKeluar: '',
          qtyOut: Number(r.qtyOut || 0),
          baik: Number(r.baik || 0),
          kurang: Number(r.kurang || 0),
          buruk: Number(r.buruk || 0),
          totalStock:
            Number(r.baik || 0) + Number(r.kurang || 0) + Number(r.buruk || 0),
          customValues: {},
        }))
      : [];

    const roomCheck = {
      id: `gi_quick_${Date.now()}`,
      periode: todayISO(),
      petugas: 'Admin',
      kamar: effectiveQuickRoom,
      tanggal: todayISO(),
      items: validRows.map((r) => {
        const total =
          Number(r.baik || 0) + Number(r.kurang || 0) + Number(r.buruk || 0);
        return {
          barang: r.namaBarang.trim(),
          jumlahMentah: total || Number(r.stock || 0),
          jumlahPasti: total || Number(r.stock || 0),
          baik: Number(r.baik || 0),
          kurang: Number(r.kurang || 0),
          buruk: Number(r.buruk || 0),
        };
      }),
      bersih: 'Ya' as const,
      rapi: 'Ya' as const,
      dilarang: 'Tidak Ada' as const,
      keteranganKamar: 'Input barang per ruangan',
    };

    await onApplyImportedData(
      {
        sourceLabel: `Input Ruangan (${effectiveQuickRoom})`,
        inventaris: invItems,
        pengajuan: [],
        opnameEntries: [],
        roomChecks: [roomCheck],
        rooms: [effectiveQuickRoom],
      },
      'merge'
    );
    setSavingQuickRoom(false);
    setQuickRows([
      {
        id: `qr_${Date.now()}`,
        namaBarang: '',
        inspectionDate: todayISO(),
        stock: 1,
        qtyIn: 0,
        qtyOut: 0,
        baik: 1,
        kurang: 0,
        buruk: 0,
      },
    ]);
  };

  const handleCopySummary = async () => {
    const text = buildWhatsappSummary(state);
    try {
      await navigator.clipboard.writeText(text);
      onShowFeedback(
        'success',
        'RINGKASAN DISALIN',
        'Laporan ringkas siap ditempel langsung ke WhatsApp.'
      );
    } catch {
      onShowFeedback('error', 'Gagal menyalin otomatis ke clipboard.');
    }
  };

  const handleSubmitBarangKeluar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      onRequestAdmin();
      return;
    }
    const targetItem =
      state.inventaris.find((i) => i.id === selectedItemId) ||
      state.inventaris[0];
    if (!targetItem) {
      onShowFeedback('error', 'Belum ada data barang di Inventaris Total.');
      return;
    }
    if (!keluarQty || keluarQty <= 0) {
      onShowFeedback('error', 'Jumlah barang keluar harus lebih dari 0.');
      return;
    }
    setSavingKeluar(true);
    await onRecordBarangKeluar(
      targetItem,
      Number(keluarQty),
      keluarTanggal || todayISO()
    );
    setSavingKeluar(false);
    setKeluarQty(1);
  };

  const renderPreviewCount = (p: ParsedExternalPayload) => {
    const parts: string[] = [];
    if (p.rooms.length > 0) parts.push(`${p.rooms.length} Ruangan`);
    if (p.inventaris.length > 0) parts.push(`${p.inventaris.length} Inventaris`);
    if (p.roomChecks.length > 0) parts.push(`${p.roomChecks.length} Cek Kamar`);
    if (p.pengajuan.length > 0) parts.push(`${p.pengajuan.length} Pengajuan`);
    if (p.opnameEntries.length > 0)
      parts.push(`${p.opnameEntries.length} Opname`);
    return parts.join(' · ') || '0 data';
  };

  const activeSheet = mappedSheets[activeSheetIdx];
  const activeFieldDefs = activeSheet
    ? getTargetFieldDefs(activeSheet.target, state.customColumns)
    : [];

  const selectedBarang =
    state.inventaris.find((i) => i.id === selectedItemId) ||
    state.inventaris[0];

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      {/* Baris Tombol Atas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[48px] sm:px-4 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>

        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={syncingMain}
              onClick={handleSyncMain}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#478A16] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 sm:min-h-[48px] sm:text-sm"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncingMain ? 'animate-spin' : ''}`}
              />
              <span>{syncingMain ? 'MENYINKRONKAN...' : 'Tarik dari Sheet'}</span>
            </button>

            <button
              type="button"
              disabled={pushingMain}
              onClick={handlePushLocalToMainSheet}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 sm:min-h-[48px] sm:text-sm"
            >
              <CloudUpload className="h-4 w-4" />
              <span>{pushingMain ? 'MENGIRIM...' : 'Kirim ke Sheet'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Header & Tab Switcher Ringkas */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              {isAdmin
                ? 'Tarik, Upload & Sinkronisasi Data'
                : 'Ekspor Data Keluar'}
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              {isAdmin
                ? 'Unggah Excel/CSV atau tarik link Sheet -> cocokkan kolom -> simpan ke Ruangan & Inventaris Total.'
                : 'Unduh laporan Excel (CSV) atau salin ringkasan WhatsApp. Impor & Tarik Data khusus Mode Admin.'}
            </p>
          </div>
          {state.lastSyncedAt && (
            <span className="text-xs font-semibold text-emerald-700">
              Sinkron: {new Date(state.lastSyncedAt).toLocaleString('id-ID')}
            </span>
          )}
        </div>

        {isAdmin && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('tarik')}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                effectiveTab === 'tarik'
                  ? 'border-[#478A16] bg-[#478A16] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <ArrowDownToLine className="h-4 w-4 shrink-0" />
              <span>Tarik &amp; Upload Data</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('keluar')}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                effectiveTab === 'keluar'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <ArrowUpFromLine className="h-4 w-4 shrink-0" />
              <span>Data Keluar &amp; Ekspor</span>
            </button>
          </div>
        )}
      </section>

      {/* TAB 1: UPLOAD / TARIK DATA SUPER PRAKTIS (KHUSUS ADMIN) */}
      {isAdmin && effectiveTab === 'tarik' && (
        <div className="space-y-4">
          {/* Template & Upload Excel Per Kamar */}
          <section className="space-y-3 rounded-2xl border-2 border-[#478A16]/30 bg-[#F7F9F4] p-4 sm:rounded-3xl sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                  Template &amp; Upload Excel Per Kamar (Kolom: Nama Barang | Baik | Kurang Baik | Perlu Diganti)
                </h2>
                <p className="text-xs text-slate-600">
                  Pilih kamar, unduh template Excel kosong, isi lalu upload kembali dengan Mode Tambah atau Mode Ganti Data Kamar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadRoomTemplateXlsx(tplRoom || 'Kamar')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#478A16]/30 bg-white px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]"
              >
                <Download className="h-4 w-4" />
                <span>Download Template Excel Kamar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                value={tplRoom}
                onChange={(e) => setTplRoom(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 sm:text-sm"
              >
                {state.rooms.map((rm) => (
                  <option key={rm} value={rm}>
                    {rm}
                  </option>
                ))}
              </select>

              <select
                value={tplMode}
                onChange={(e) => setTplMode(e.target.value as 'tambah' | 'ganti')}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 sm:text-sm"
              >
                <option value="tambah">Mode Tambah (Gabung dengan data kamar)</option>
                <option value="ganti">Mode Ganti Data Kamar (Reset kamar ini)</option>
              </select>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] sm:text-sm">
                <FileUp className="h-4 w-4" />
                <span>Upload Excel Kamar</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      const rows = await parseRoomTemplateFile(file);
                      if (rows.length === 0) {
                        onShowFeedback(
                          'error',
                          'File Excel kamar kosong atau kolom Nama Barang tidak ditemukan.'
                        );
                        return;
                      }
                      setTplRows(rows);
                    } catch {
                      onShowFeedback('error', 'Gagal membaca file Excel kamar.');
                    }
                  }}
                />
              </label>
            </div>

            {tplRows && tplRows.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-[#478A16] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                    Siap unggah {tplRows.length} barang ke "{tplRoom}" ({tplMode === 'ganti' ? 'Mode Ganti Data Kamar' : 'Mode Tambah'})
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={tplUploading}
                      onClick={() => setTplRows(null)}
                      className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={tplUploading}
                      onClick={async () => {
                        if (!onUploadRoomRows) return;
                        setTplUploading(true);
                        await onUploadRoomRows(tplRoom, tplRows, tplMode);
                        setTplUploading(false);
                        setTplRows(null);
                      }}
                      className="min-h-[38px] rounded-xl bg-[#478A16] px-4 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
                    >
                      {tplUploading ? 'Menyimpan...' : 'Ya, Simpan ke Kamar & Global'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Aksi Cepat 1-Klik */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={syncingMain}
                onClick={handleSyncMain}
                className="flex min-h-[62px] items-center justify-center gap-2.5 rounded-2xl bg-[#478A16] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] disabled:opacity-60 sm:text-base"
              >
                <RefreshCw
                  className={`h-5 w-5 shrink-0 ${syncingMain ? 'animate-spin' : ''}`}
                />
                <span>
                  {syncingMain
                    ? 'MENARIK DATA...'
                    : '1. Tarik Data Terbaru dari Sheet'}
                </span>
              </button>

              <label className="flex min-h-[62px] cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-emerald-500 bg-emerald-50 px-4 py-3 text-center text-sm font-extrabold text-emerald-950 hover:bg-emerald-100 sm:text-base">
                <FileUp className="h-5 w-5 shrink-0 text-emerald-700" />
                <span>2. Unggah Excel / CSV / JSON</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Jenis Data & Unduh Template */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-bold text-slate-500">
                  Target Upload:
                </span>
                {(
                  [
                    { id: 'inventaris', label: 'Inventaris Total' },
                    { id: 'room_gi', label: 'Barang per Kamar' },
                    { id: 'pengajuan', label: 'Pengajuan' },
                    { id: 'opname', label: 'Opname' },
                    { id: 'backup_json', label: 'Backup JSON' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetHint(opt.id)}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors ${
                      targetHint === opt.id
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadSpreadsheetTemplateXlsx(
                      state.rooms,
                      state.customColumns
                    )
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-950 hover:bg-emerald-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Template Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvTemplate(
                      targetHint === 'backup_json' ? 'inventaris' : targetHint,
                      state.rooms
                    )
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Tarik dari Link */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="Atau tempel link Google Sheet / CSV / Apps Script..."
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 font-num text-xs font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
                />
              </div>
              <button
                type="button"
                disabled={pulling}
                onClick={() => handlePullUrl(externalUrl)}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 sm:text-sm"
              >
                <RefreshCw
                  className={`h-4 w-4 ${pulling ? 'animate-spin' : ''}`}
                />
                <span>{pulling ? 'MENARIK...' : 'Tarik Link'}</span>
              </button>
            </div>
          </section>

          {/* LANGKAH 2: SIAP SIMPAN INSTAN + PENCOCOKAN KOLOM OPSIONAL */}
          {(mappedSheets.length > 0 || directBackupPayload) && (
            <section className="animate-pop-in space-y-4 rounded-2xl border-2 border-emerald-500 bg-white p-4 sm:rounded-3xl sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900 sm:text-base">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span>Data Terbaca &amp; Siap Disimpan ({sourceLabel})</span>
                  </div>
                  {computedPayload && (
                    <p className="mt-0.5 text-xs font-bold text-slate-600">
                      Otomatis dicocokkan: {renderPreviewCount(computedPayload)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReplaceMode('merge')}
                    className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-extrabold ${
                      replaceMode === 'merge'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Gabung (Aman)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplaceMode('replace')}
                    className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-extrabold ${
                      replaceMode === 'replace'
                        ? 'border-amber-500 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Ganti Daftar
                  </button>
                  {mappedSheets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManualMapping((v) => !v)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <Columns3 className="h-3.5 w-3.5" />
                      <span>
                        {showManualMapping
                          ? 'Sembunyikan Kolom'
                          : 'Sesuaikan Kolom (Opsional)'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {showManualMapping && mappedSheets.length > 0 && activeSheet && (
                <>
                  {/* Sheet selector */}
                  <div className="flex flex-wrap gap-2">
                    {mappedSheets.map((sh, idx) => {
                      const active = idx === activeSheetIdx;
                      return (
                        <div
                          key={`${sh.sheetName}-${idx}`}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                            active
                              ? 'border-[#478A16] bg-blue-50'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={sh.include}
                            onChange={(e) =>
                              updateSheetState(idx, (prev) => ({
                                ...prev,
                                include: e.target.checked,
                              }))
                            }
                            aria-label={`Ikutkan sheet ${sh.sheetName}`}
                            className="h-4 w-4 accent-emerald-600"
                          />
                          <button
                            type="button"
                            onClick={() => setActiveSheetIdx(idx)}
                            className="text-left"
                          >
                            <div className="font-extrabold text-slate-900">
                              {sh.sheetName}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {sh.rows.length} baris → {TARGET_LABELS[sh.target]}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tujuan & Default Kamar */}
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        Tujuan Sheet &ldquo;{activeSheet.sheetName}&rdquo;:
                      </label>
                      <select
                        value={activeSheet.target}
                        onChange={(e) =>
                          handleChangeSheetTarget(
                            activeSheetIdx,
                            e.target.value as SheetImportTarget
                          )
                        }
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 sm:text-sm"
                      >
                        {(Object.keys(TARGET_LABELS) as SheetImportTarget[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {TARGET_LABELS[k]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        Nama Ruangan / Kelompok Default:
                      </label>
                      <input
                        type="text"
                        value={activeSheet.defaultGroupOrRoom}
                        onChange={(e) =>
                          updateSheetState(activeSheetIdx, (prev) => ({
                            ...prev,
                            defaultGroupOrRoom: e.target.value,
                          }))
                        }
                        placeholder="Contoh: Kamar 1 (opsional)"
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 sm:text-sm"
                      />
                    </div>
                  </div>

                  {activeSheet.target === 'room_gi' && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={alsoRegisterRoomItemsToInventaris}
                        onChange={(e) =>
                          setAlsoRegisterRoomItemsToInventaris(e.target.checked)
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>
                        Sekaligus masukkan barang per kamar ke Inventaris Total (Menu 1)
                      </span>
                    </label>
                  )}

                  {/* Tabel Pencocokan Kolom */}
                  <div className="max-h-[55vh] overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#478A16] text-left text-white">
                          <th className="sticky top-0 z-20 bg-[#478A16] px-3 py-2 font-bold shadow-[inset_0_-2px_0_#2B5B0C]">
                            <span className="inline-flex items-center gap-1.5">
                              <Columns3 className="h-3.5 w-3.5" />
                              <span>Kolom Aplikasi</span>
                            </span>
                          </th>
                          <th className="sticky top-0 z-20 bg-[#478A16] px-3 py-2 font-bold shadow-[inset_0_-2px_0_#2B5B0C]">
                            Kolom File Masuk
                          </th>
                          <th className="sticky top-0 z-20 hidden bg-[#478A16] px-3 py-2 font-bold shadow-[inset_0_-2px_0_#2B5B0C] sm:table-cell">
                            Contoh Isi
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeFieldDefs.map((field, fIdx) => {
                          const selectedHeader =
                            activeSheet.mapping[field.key] || '';
                          const sampleVal = selectedHeader
                            ? activeSheet.rows[0]?.[selectedHeader] || '-'
                            : '-';
                          return (
                            <tr
                              key={field.key}
                              className={
                                fIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                              }
                            >
                              <td className="border-t border-slate-200 px-3 py-2 font-bold text-slate-900">
                                {field.label}
                                {field.required && (
                                  <span className="ml-0.5 text-rose-600">*</span>
                                )}
                              </td>
                              <td className="border-t border-slate-200 px-3 py-1.5">
                                <select
                                  value={selectedHeader}
                                  onChange={(e) =>
                                    updateSheetState(activeSheetIdx, (prev) => ({
                                      ...prev,
                                      mapping: {
                                        ...prev.mapping,
                                        [field.key]: e.target.value,
                                      },
                                    }))
                                  }
                                  className={`min-h-[36px] w-full rounded-lg border px-2 text-xs font-bold ${
                                    selectedHeader
                                      ? 'border-emerald-400 bg-emerald-50/50 text-emerald-950'
                                      : 'border-slate-300 bg-white text-slate-700'
                                  }`}
                                >
                                  <option value="">-- Tidak Dipakai --</option>
                                  {activeSheet.headers.map((h) => (
                                    <option key={h} value={h}>
                                      {h}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="hidden border-t border-slate-200 px-3 py-2 font-num text-xs text-slate-600 sm:table-cell">
                                {sampleVal}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* Pratinjau & Simpan */}
              {computedPayload && (
                <div className="space-y-3 rounded-xl border border-emerald-400 bg-emerald-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-emerald-950 sm:text-sm">
                      Siap Disimpan: {renderPreviewCount(computedPayload)}
                    </div>
                  </div>

                  {computedPayload.inventaris.length > 0 && (
                    <div className="overflow-x-auto rounded-lg bg-white p-2">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-600">
                            <th className="py-1 pr-2">Ruangan</th>
                            <th className="py-1 pr-2">Nama Barang</th>
                            <th className="py-1 pr-2 text-right">Stock</th>
                            <th className="py-1 pr-2 text-right">Baik</th>
                            <th className="py-1 text-right">Sdg/Brk</th>
                          </tr>
                        </thead>
                        <tbody>
                          {computedPayload.inventaris.slice(0, 5).map((it, idx) => (
                            <tr
                              key={idx}
                              className="border-b border-slate-100 last:border-0"
                            >
                              <td className="py-1 pr-2 font-semibold text-slate-700">
                                {it.kelompok || 'Umum'}
                              </td>
                              <td className="py-1 pr-2 font-bold text-slate-900">
                                {it.namaBarang}
                              </td>
                              <td className="font-num py-1 pr-2 text-right">
                                {it.stock}
                              </td>
                              <td className="font-num py-1 pr-2 text-right">
                                {it.baik}
                              </td>
                              <td className="font-num py-1 text-right">
                                {it.kurang}/{it.buruk}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingImport}
                      onClick={handleConfirmImport}
                      className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {savingImport
                          ? 'MENYIMPAN...'
                          : 'SIMPAN & SINKRONKAN DATA'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={savingImport}
                      onClick={() => {
                        setMappedSheets([]);
                        setDirectBackupPayload(null);
                      }}
                      className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* INPUT CEPAT BARANG KE RUANGAN & INVENTARIS TOTAL */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
            <div className="flex items-center gap-2">
              <BedDouble className="h-5 w-5 text-[#478A16]" />
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-lg">
                Input Barang per Ruangan (Template Spreadsheet)
              </h2>
            </div>

            <form onSubmit={handleSaveQuickRoomItems} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Pilih Kamar / Ruangan
                  </label>
                  <select
                    value={quickRoomName}
                    onChange={(e) => setQuickRoomName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 sm:text-sm"
                  >
                    {state.rooms.map((rm) => (
                      <option key={rm} value={rm}>
                        {rm}
                      </option>
                    ))}
                    <option value="__new__">+ Tambah Ruangan Baru...</option>
                  </select>
                </div>

                {quickRoomName === '__new__' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Nama Ruangan Baru *
                    </label>
                    <input
                      type="text"
                      value={quickCustomRoom}
                      onChange={(e) => setQuickCustomRoom(e.target.value)}
                      placeholder="Contoh: Kamar 4, Dapur"
                      className="mt-1 min-h-[42px] w-full rounded-xl border-2 border-amber-400 bg-amber-50/40 px-3 text-xs font-bold text-slate-900 sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="max-h-[55vh] overflow-auto rounded-xl border border-slate-300">
                <table className="w-full min-w-[680px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#478A16] text-center font-bold text-white">
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Tgl Cek
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Nama Barang *
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Stock
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        In
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Out
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Baik
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Kurang
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Buruk
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Total
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                        Hapus
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {quickRows.map((row) => {
                      const total =
                        Number(row.baik || 0) +
                        Number(row.kurang || 0) +
                        Number(row.buruk || 0);
                      return (
                        <tr key={row.id} className="bg-white">
                          <td className="border border-slate-200 p-1">
                            <input
                              type="date"
                              value={row.inspectionDate}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? { ...x, inspectionDate: e.target.value }
                                      : x
                                  )
                                )
                              }
                              className="min-h-[36px] w-full rounded border border-slate-300 px-1.5 text-[11px]"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#AED6F1]/40 p-1">
                            <input
                              type="text"
                              value={row.namaBarang}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? { ...x, namaBarang: e.target.value }
                                      : x
                                  )
                                )
                              }
                              placeholder="Nama barang..."
                              className="min-h-[36px] w-full rounded border border-slate-300 bg-white px-2 text-xs font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#FAD7A0]/50 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.stock}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          stock: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 bg-white px-1 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.qtyIn}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          qtyIn: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 px-1 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.qtyOut}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          qtyOut: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 px-1 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#58D68D]/40 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.baik}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          baik: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 bg-white px-1 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#F4D03F]/40 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.kurang}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          kurang: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 bg-white px-1 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#EC7063]/35 p-1">
                            <input
                              type="number"
                              min={0}
                              value={row.buruk}
                              onChange={(e) =>
                                setQuickRows((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? {
                                          ...x,
                                          buruk: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[36px] w-12 rounded border border-slate-300 bg-white px-1 text-center font-bold"
                            />
                          </td>
                          <td className="font-num border border-slate-200 bg-[#1E8449] px-2 py-1 text-center font-extrabold text-white">
                            {total}
                          </td>
                          <td className="border border-slate-200 p-1 text-center">
                            <button
                              type="button"
                              disabled={quickRows.length <= 1}
                              onClick={() =>
                                setQuickRows((prev) =>
                                  prev.filter((x) => x.id !== row.id)
                                )
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={quickAlsoInventaris}
                  onChange={(e) => setQuickAlsoInventaris(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>
                  Sekaligus masukkan ke Inventaris Total (Menu 1) &amp; Google Spreadsheet
                </span>
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleAddQuickRow}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-100"
                >
                  <Plus className="h-4 w-4" />
                  <span>+ Baris Barang</span>
                </button>

                <button
                  type="submit"
                  disabled={savingQuickRoom}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    {savingQuickRoom
                      ? 'MENYIMPAN...'
                      : `SIMPAN KE "${effectiveQuickRoom || 'RUANGAN'}"`}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: DATA KELUAR (EKSPOR + CATAT BARANG KELUAR) */}
      {effectiveTab === 'keluar' && (
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
            <div className="flex items-center gap-2">
              <Download className="h-5 w-5 text-emerald-700" />
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                Unduh Data Keluar (CSV &amp; JSON)
              </h2>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <tbody>
                  {[
                    {
                      title: 'Inventaris Total (.csv)',
                      count: `${state.inventaris.length} barang`,
                      action: () => {
                        exportInventarisCsv(state.inventaris);
                        onShowFeedback(
                          'success',
                          'DATA INVENTARIS DIUNDUH',
                          `${state.inventaris.length} barang diekspor ke CSV.`
                        );
                      },
                    },
                    {
                      title: 'Cek Kamar / Room GI (.csv)',
                      count: `${state.roomChecks.length} laporan`,
                      action: () => {
                        exportRoomChecksCsv(state.roomChecks);
                        onShowFeedback(
                          'success',
                          'DATA CEK KAMAR DIUNDUH',
                          `${state.roomChecks.length} laporan kamar diekspor ke CSV.`
                        );
                      },
                    },
                    {
                      title: 'List Pengajuan (.csv)',
                      count: `${state.pengajuan.length} pengajuan`,
                      action: () => {
                        exportPengajuanCsv(state.pengajuan);
                        onShowFeedback(
                          'success',
                          'DATA PENGAJUAN DIUNDUH',
                          `${state.pengajuan.length} pengajuan diekspor ke CSV.`
                        );
                      },
                    },
                    {
                      title: 'Stok Opname (.csv)',
                      count: `${state.opnameEntries.length} catatan`,
                      action: () => {
                        exportOpnameCsv(state.opnameEntries);
                        onShowFeedback(
                          'success',
                          'DATA STOK OPNAME DIUNDUH',
                          `${state.opnameEntries.length} catatan opname diekspor ke CSV.`
                        );
                      },
                    },
                  ].map((row, idx) => (
                    <tr
                      key={row.title}
                      className={idx > 0 ? 'border-t border-slate-200' : ''}
                    >
                      <td className="px-3 py-2.5 font-extrabold text-slate-900">
                        {row.title}
                      </td>
                      <td className="font-num px-3 py-2.5 text-slate-600">
                        {row.count}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={row.action}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#478A16] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Unduh</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  exportFullBackupJson(state);
                  onShowFeedback(
                    'success',
                    'BACKUP JSON DIUNDUH',
                    'Seluruh data aplikasi tersimpan dalam 1 file JSON.'
                  );
                }}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white hover:bg-slate-800 sm:text-sm"
              >
                <Download className="h-4 w-4" />
                <span>Backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 sm:text-sm"
              >
                <Copy className="h-4 w-4" />
                <span>Salin Ringkasan WA</span>
              </button>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
            <div className="flex items-center gap-2">
              <PackageMinus className="h-5 w-5 text-rose-600" />
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                Catat Barang Keluar (Out)
              </h2>
            </div>

            {state.inventaris.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-sm font-bold text-slate-700">
                Belum ada data, silakan tambah dulu ya
              </div>
            ) : (
              <form onSubmit={handleSubmitBarangKeluar} className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Pilih Barang
                    </label>
                    <select
                      value={selectedBarang?.id || ''}
                      onChange={(e) => setSelectedItemId(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 sm:text-sm"
                    >
                      {state.inventaris.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.namaBarang} (Stock: {it.stock})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Jumlah Keluar (Out)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={keluarQty}
                      onChange={(e) =>
                        setKeluarQty(Math.max(1, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-rose-300 bg-rose-50/40 px-3 text-sm font-extrabold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Tanggal Keluar
                    </label>
                    <input
                      type="date"
                      value={keluarTanggal}
                      onChange={(e) => setKeluarTanggal(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 sm:text-sm"
                    />
                  </div>
                </div>

                {selectedBarang && (
                  <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                    Sisa Stock setelah keluar:{' '}
                    <span className="font-num text-sm font-extrabold text-slate-950">
                      {Math.max(
                        0,
                        Number(selectedBarang.stock || 0) - Number(keluarQty || 0)
                      )}
                    </span>{' '}
                    · Total Out:{' '}
                    <span className="font-num text-sm font-extrabold text-rose-700">
                      {Number(selectedBarang.qtyOut || 0) + Number(keluarQty || 0)}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingKeluar}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  <PackageMinus className="h-4 w-4" />
                  <span>
                    {savingKeluar
                      ? 'MENYIMPAN...'
                      : isAdmin
                      ? 'SIMPAN DATA BARANG KELUAR'
                      : 'MASUK ADMIN & SIMPAN BARANG KELUAR'}
                  </span>
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
