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
  Layers,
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
  parseUploadedFileToWorkbook,
  pullWorkbookFromExternalUrl,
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
  onRecordBarangKeluar,
  onShowFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<'tarik' | 'keluar'>(
    isAdmin ? 'tarik' : 'keluar'
  );
  const effectiveTab: 'tarik' | 'keluar' = isAdmin ? activeTab : 'keluar';

  // State Sinkronisasi & Tarik Data (Khusus Mode Admin)
  const [syncingMain, setSyncingMain] = useState(false);
  const [pushingMain, setPushingMain] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [targetHint, setTargetHint] = useState<ImportTargetType>('inventaris');
  const [replaceMode, setReplaceMode] = useState<'merge' | 'replace'>('merge');
  const [pulling, setPulling] = useState(false);
  const [savingImport, setSavingImport] = useState(false);

  // State Pencocokan Sheet & Kolom
  const [sourceLabel, setSourceLabel] = useState('');
  const [mappedSheets, setMappedSheets] = useState<EditableSheetState[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [directBackupPayload, setDirectBackupPayload] =
    useState<ParsedExternalPayload | null>(null);
  const [alsoRegisterRoomItemsToInventaris, setAlsoRegisterRoomItemsToInventaris] =
    useState(true);

  // State Input Cepat Ruangan & Barang Template Spreadsheet
  const [quickRoomName, setQuickRoomName] = useState(
    state.rooms[0] || 'Kamar 1'
  );
  const [quickCustomRoom, setQuickCustomRoom] = useState('');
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

  // State Data Keluar (Barang Keluar)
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
    setSyncingMain(true);
    const ok = await onSyncFromMainSheet();
    setSyncingMain(false);
    if (ok) {
      onShowFeedback(
        'success',
        'SINKRONISASI BERHASIL',
        'Data terbaru dari Google Spreadsheet (barang, kamar, cek kamar, pengajuan, dan opname) sudah dimuat ke aplikasi.'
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
        'Periksa ringkasan di bawah lalu klik SIMPAN & MASUKKAN DATA.'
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
        'Cocokkan dulu nama sheet & kolomnya di bawah sebelum menekan Simpan.'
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
          'Gunakan file Excel (.xlsx/.xls), CSV, atau JSON dengan baris header kolom yang jelas.'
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
          ? `Ditemukan ${session.sheets.length} sheet. Silakan cocokkan antar sheet & kolomnya di bawah.`
          : 'File backup siap dimasukkan.'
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

  // Hitung hasil pencocokan secara real-time untuk preview & simpan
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

    // Jika mencocokkan barang per kamar (room_gi) & opsi aktif, daftarkan juga ke Inventaris Total (kelompok = kamar)
    if (alsoRegisterRoomItemsToInventaris && payload.roomChecks.length > 0) {
      const existingNames = new Set(
        payload.inventaris.map((i) => i.namaBarang.toLowerCase())
      );
      payload.roomChecks.forEach((chk) => {
        chk.items.forEach((it) => {
          if (!existingNames.has(it.barang.toLowerCase())) {
            existingNames.add(it.barang.toLowerCase());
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
        'Pastikan minimal kolom wajib (seperti Nama Barang / Barang) sudah dicocokkan pada tabel di atas.'
      );
      return;
    }
    setSavingImport(true);
    await onApplyImportedData(computedPayload, replaceMode);
    setSavingImport(false);
    setMappedSheets([]);
    setDirectBackupPayload(null);
  };

  // --- INPUT CEPAT BARANG PER KAMAR (TEMPLATE SAMA SPREADSHEET) ---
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
    const invItems: InventarisItem[] = validRows.map((r, idx) => ({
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
    }));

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
      keteranganKamar: 'Input template kamar',
    };

    await onApplyImportedData(
      {
        sourceLabel: `Input Template Ruangan (${effectiveQuickRoom})`,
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
        'Laporan ringkas siap ditempel langsung ke WhatsApp atau catatan.'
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
      parts.push(`${p.opnameEntries.length} Stok Opname`);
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
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>

        <button
          type="button"
          disabled={syncingMain}
          onClick={handleSyncMain}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#1A5276] px-5 py-3 text-base font-extrabold text-white hover:bg-blue-900 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-5 w-5 ${syncingMain ? 'animate-spin' : ''}`}
          />
          <span>
            {syncingMain ? 'MENYINKRONKAN...' : 'Sinkronkan Google Sheet'}
          </span>
        </button>
      </div>

      {/* Header & Switch Tab */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isAdmin
              ? 'Sinkronisasi Sheet, Tarik & Cocokkan Data'
              : 'Data Keluar (Ekspor Laporan)'}
          </h1>
          <p className="mt-1 text-base text-slate-600">
            {isAdmin
              ? 'Sinkronkan data Google Spreadsheet dengan aplikasi, input ruangan & barang dengan template Spreadsheet, atau unggah Excel/CSV dan cocokkan antar sheet serta kolomnya.'
              : 'Unduh data keluar ke Excel (CSV) atau salin ringkasan laporan. Fitur Tarik & Impor Data khusus untuk Mode Admin.'}
          </p>
        </div>

        {isAdmin && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('tarik')}
              className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-base font-extrabold transition-colors ${
                effectiveTab === 'tarik'
                  ? 'border-[#1A5276] bg-[#1A5276] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <ArrowDownToLine className="h-5 w-5 shrink-0" />
              <span>Tarik, Cocokkan & Input</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('keluar')}
              className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-base font-extrabold transition-colors ${
                effectiveTab === 'keluar'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <ArrowUpFromLine className="h-5 w-5 shrink-0" />
              <span>Data Keluar</span>
            </button>
          </div>
        )}
      </section>

      {/* TAB 1: TARIK, COCOKKAN SHEET/KOLOM & SINKRONKAN (KHUSUS MODE ADMIN) */}
      {isAdmin && effectiveTab === 'tarik' && (
        <div className="space-y-6">
          {/* 0. SINKRONISASI DUA ARAH GOOGLE SHEET <-> APLIKASI */}
          <section className="space-y-4 rounded-3xl border-2 border-[#1A5276]/25 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="h-6 w-6 text-[#1A5276]" />
              <h2 className="text-lg font-extrabold text-slate-900">
                1. Sinkronkan Data Google Spreadsheet ↔ Aplikasi
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Tarik pembaruan manual dari Google Sheet ke aplikasi, atau kirim data aplikasi (ruangan, inventaris, cek kamar, pengajuan, opname) ke Google Spreadsheet.
              {state.lastSyncedAt && (
                <span className="ml-1 font-semibold text-emerald-700">
                  Terakhir sinkron:{' '}
                  {new Date(state.lastSyncedAt).toLocaleString('id-ID')}
                </span>
              )}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={syncingMain}
                onClick={handleSyncMain}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#1A5276] px-5 py-3 text-base font-extrabold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                <ArrowDownToLine className="h-5 w-5" />
                <span>
                  {syncingMain
                    ? 'MENARIK DARI SHEET...'
                    : 'Ambil Data Terbaru dari Sheet'}
                </span>
              </button>

              <button
                type="button"
                disabled={pushingMain}
                onClick={handlePushLocalToMainSheet}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <CloudUpload className="h-5 w-5" />
                <span>
                  {pushingMain
                    ? 'MENGIRIM KE SHEET...'
                    : 'Kirim Data Aplikasi ke Google Sheet'}
                </span>
              </button>
            </div>
          </section>

          {/* 2. UNGGAH FILE EXCEL / CSV / JSON ATAU LINK UNTUK DICOCOKKAN */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileUp className="h-6 w-6 text-emerald-700" />
                <h2 className="text-lg font-extrabold text-slate-900">
                  2. Masukkan File / Link & Cocokkan Antar Sheet / Kolom
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadSpreadsheetTemplateXlsx(
                      state.rooms,
                      state.customColumns
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-100 px-4 py-2 text-xs font-extrabold text-emerald-950 hover:bg-emerald-200"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Template Excel (.xlsx) Sama Spreadsheet</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvTemplate(
                      targetHint === 'backup_json' ? 'inventaris' : targetHint,
                      state.rooms
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Template CSV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {(
                [
                  { id: 'inventaris', label: 'Inventaris Total' },
                  { id: 'room_gi', label: 'Barang per Kamar' },
                  { id: 'pengajuan', label: 'List Pengajuan' },
                  { id: 'opname', label: 'Stok Opname' },
                  { id: 'backup_json', label: 'Backup JSON' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetHint(opt.id)}
                  className={`min-h-[46px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                    targetHint === opt.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex min-h-[64px] cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-500 bg-emerald-50/70 px-5 py-4 text-center text-base font-extrabold text-emerald-950 hover:bg-emerald-100">
              <FileSpreadsheet className="h-6 w-6 shrink-0 text-emerald-700" />
              <span>
                PILIH FILE EXCEL (.XLSX / .XLS), CSV, ATAU JSON UNTUK DICOCOKKAN
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                <Link2 className="h-4 w-4 text-[#1A5276]" />
                <span>Atau Tarik dari Link Google Sheet / CSV / Apps Script:</span>
              </div>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/... atau https://.../data.csv"
                  className="min-h-[50px] flex-1 rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 font-num text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={pulling}
                  onClick={() => handlePullUrl(externalUrl)}
                  className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#1A5276] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-blue-900 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${pulling ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {pulling ? 'MENARIK...' : 'TARIK & COCOKKAN LINK'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* PANEL PENCOCOKAN SHEET & KOLOM (MUNCUL SAAT FILE / LINK SUDAH DIMUAT) */}
          {(mappedSheets.length > 0 || directBackupPayload) && (
            <section className="animate-pop-in space-y-5 rounded-3xl border-2 border-blue-500 bg-white p-6 shadow-sm">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
                <div>
                  <div className="inline-flex items-center gap-2 text-sm font-extrabold text-blue-700">
                    <Layers className="h-5 w-5" />
                    <span>PENCOCOKAN SHEET & KOLOM ({sourceLabel})</span>
                  </div>
                  <h3 className="mt-1 text-xl font-extrabold text-slate-900">
                    Cocokkan Sheet & Kolom File Sebelum Disimpan
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReplaceMode('merge')}
                    className={`min-h-[44px] rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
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
                    className={`min-h-[44px] rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
                      replaceMode === 'replace'
                        ? 'border-amber-500 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Ganti Daftar
                  </button>
                </div>
              </div>

              {mappedSheets.length > 0 && activeSheet && (
                <>
                  {/* 1. Daftar Sheet yang ditemukan */}
                  <div className="space-y-2">
                    <div className="text-sm font-extrabold text-slate-800">
                      A. Pilih Sheet di File ({mappedSheets.length} sheet ditemukan):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mappedSheets.map((sh, idx) => {
                        const active = idx === activeSheetIdx;
                        return (
                          <div
                            key={`${sh.sheetName}-${idx}`}
                            className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-2 ${
                              active
                                ? 'border-[#1A5276] bg-blue-50'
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
                              <div className="text-sm font-extrabold text-slate-900">
                                {sh.sheetName}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-600">
                                {sh.rows.length} baris → {TARGET_LABELS[sh.target]}
                              </div>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Pengaturan Tujuan Sheet & Default Ruangan */}
                  <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-extrabold text-slate-800">
                        Tujuan Sheet &ldquo;{activeSheet.sheetName}&rdquo; di Aplikasi:
                      </label>
                      <select
                        value={activeSheet.target}
                        onChange={(e) =>
                          handleChangeSheetTarget(
                            activeSheetIdx,
                            e.target.value as SheetImportTarget
                          )
                        }
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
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
                      <label className="block text-sm font-extrabold text-slate-800">
                        Nama Ruangan / Kelompok Default (jika di file kosong):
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
                        placeholder="Contoh: Kamar 1, Gudang, atau kosongkan"
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {activeSheet.target === 'room_gi' && (
                    <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm font-bold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={alsoRegisterRoomItemsToInventaris}
                        onChange={(e) =>
                          setAlsoRegisterRoomItemsToInventaris(e.target.checked)
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>
                        Daftarkan juga barang baru tiap kamar ke Inventaris Total (Menu 1) & Hasil Pengecekan agar langsung terhubung.
                      </span>
                    </label>
                  )}

                  {/* 3. Tabel Pencocokan Kolom */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                      <Columns3 className="h-4 w-4 text-[#1A5276]" />
                      <span>
                        B. Cocokkan Kolom Sheet &ldquo;{activeSheet.sheetName}&rdquo; dengan Kolom Spreadsheet Aplikasi:
                      </span>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="bg-[#1A5276] text-left text-white">
                            <th className="px-4 py-3 font-bold">
                              Kolom Aplikasi / Spreadsheet
                            </th>
                            <th className="px-4 py-3 font-bold">
                              Kolom dari File Masuk
                            </th>
                            <th className="hidden px-4 py-3 font-bold sm:table-cell">
                              Contoh Isi Baris 1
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
                                <td className="border-t border-slate-200 px-4 py-2.5 font-bold text-slate-900">
                                  <span>{field.label}</span>
                                  {field.required && (
                                    <span className="ml-1 text-rose-600">*</span>
                                  )}
                                </td>
                                <td className="border-t border-slate-200 px-4 py-2">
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
                                    className={`min-h-[42px] w-full rounded-xl border-2 px-3 text-sm font-bold focus:outline-none ${
                                      selectedHeader
                                        ? 'border-emerald-400 bg-emerald-50/50 text-emerald-950'
                                        : 'border-slate-300 bg-white text-slate-700'
                                    }`}
                                  >
                                    <option value="">
                                      -- Tidak Dipakai / Default --
                                    </option>
                                    {activeSheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="hidden border-t border-slate-200 px-4 py-2.5 font-num text-xs font-semibold text-slate-600 sm:table-cell">
                                  {sampleVal}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {/* Ringkasan Hasil Pencocokan & Tombol Simpan */}
              {computedPayload && (
                <div className="space-y-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                    <div>
                      <h4 className="text-lg font-extrabold text-emerald-950">
                        Hasil Pencocokan Siap Disimpan
                      </h4>
                      <p className="mt-0.5 text-base font-bold text-emerald-900">
                        Terbaca: {renderPreviewCount(computedPayload)}
                      </p>
                    </div>
                  </div>

                  {computedPayload.inventaris.length > 0 && (
                    <div className="overflow-x-auto rounded-xl bg-white p-3">
                      <div className="mb-2 text-xs font-extrabold uppercase text-slate-500">
                        Pratinjau Barang Inventaris (maks. 5 baris):
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-600">
                            <th className="py-1.5 pr-3">Kelompok/Kamar</th>
                            <th className="py-1.5 pr-3">Nama Barang</th>
                            <th className="py-1.5 pr-3 text-right">Stock</th>
                            <th className="py-1.5 pr-3 text-right">Baik</th>
                            <th className="py-1.5 pr-3 text-right">Kurang</th>
                            <th className="py-1.5 text-right">Buruk</th>
                          </tr>
                        </thead>
                        <tbody>
                          {computedPayload.inventaris.slice(0, 5).map((it, idx) => (
                            <tr key={idx} className="border-b border-slate-100 last:border-0">
                              <td className="py-1.5 pr-3 font-semibold text-slate-700">
                                {it.kelompok || 'Pelayanan Residen/Klien'}
                              </td>
                              <td className="py-1.5 pr-3 font-bold text-slate-900">
                                {it.namaBarang}
                              </td>
                              <td className="font-num py-1.5 pr-3 text-right">{it.stock}</td>
                              <td className="font-num py-1.5 pr-3 text-right">{it.baik}</td>
                              <td className="font-num py-1.5 pr-3 text-right">{it.kurang}</td>
                              <td className="font-num py-1.5 text-right">{it.buruk}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {computedPayload.roomChecks.length > 0 && (
                    <div className="rounded-xl bg-white p-3 text-xs">
                      <div className="mb-1.5 font-extrabold uppercase text-slate-500">
                        Pratinjau Kamar & Barang Terbaca:
                      </div>
                      <div className="space-y-1">
                        {computedPayload.roomChecks.slice(0, 5).map((chk, idx) => (
                          <div key={idx} className="font-bold text-slate-800">
                            {chk.kamar}: {chk.items.length} jenis barang (
                            {chk.items
                              .slice(0, 3)
                              .map((x) => `${x.barang}: ${x.jumlahPasti}`)
                              .join(', ')}
                            {chk.items.length > 3 ? ', ...' : ''})
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={savingImport}
                      onClick={handleConfirmImport}
                      className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-lg font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      <span>
                        {savingImport
                          ? 'SEDANG MENYIMPAN...'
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
                      className="min-h-[56px] rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 3. INPUT BARANG PER KAMAR DENGAN TEMPLATE SPREADSHEET */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <BedDouble className="h-6 w-6 text-indigo-700" />
              <h2 className="text-lg font-extrabold text-slate-900">
                3. Input Ruangan & Barang Kamar (Template Sama dengan Spreadsheet)
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Pilih ruangan yang sudah ada atau buat ruangan baru, lalu isi daftar barangnya sesuai kolom Spreadsheet. Data langsung masuk ke Inventaris Total, Cek Kamar, dan Google Spreadsheet.
            </p>

            <form onSubmit={handleSaveQuickRoomItems} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-bold text-slate-800">
                    Pilih Kamar / Ruangan
                  </label>
                  <select
                    value={quickRoomName}
                    onChange={(e) => setQuickRoomName(e.target.value)}
                    className="mt-1.5 min-h-[50px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {state.rooms.map((rm) => (
                      <option key={rm} value={rm}>
                        {rm}
                      </option>
                    ))}
                    <option value="__new__">+ Tambah Ruangan / Kamar Baru...</option>
                  </select>
                </div>

                {quickRoomName === '__new__' && (
                  <div>
                    <label className="block text-sm font-bold text-slate-800">
                      Nama Ruangan Baru *
                    </label>
                    <input
                      type="text"
                      value={quickCustomRoom}
                      onChange={(e) => setQuickCustomRoom(e.target.value)}
                      placeholder="Contoh: Kamar 4, Ruang Tamu"
                      className="mt-1.5 min-h-[50px] w-full rounded-2xl border-2 border-amber-400 bg-amber-50/40 px-4 text-base font-bold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-300">
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#1A5276] text-center text-xs font-bold text-white">
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Inspection Date
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Nama Barang *
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Stock
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        In
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Out
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Baik
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Kurang
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Buruk
                      </th>
                      <th className="border border-[#0F3D5E] px-2.5 py-2.5">
                        Total Stock
                      </th>
                      <th className="border border-[#0F3D5E] px-2 py-2.5">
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
                          <td className="border border-slate-200 p-1.5">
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
                              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2 text-xs font-semibold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#AED6F1]/40 p-1.5">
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
                              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#FAD7A0]/50 p-1.5">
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
                                          stock: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-16 rounded-lg border border-slate-300 bg-white px-2 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 p-1.5">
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
                                          qtyIn: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-14 rounded-lg border border-slate-300 px-2 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 p-1.5">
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
                                          qtyOut: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-14 rounded-lg border border-slate-300 px-2 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#58D68D]/40 p-1.5">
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
                                          baik: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-16 rounded-lg border border-slate-300 bg-white px-2 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#F4D03F]/40 p-1.5">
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
                                          kurang: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-16 rounded-lg border border-slate-300 bg-white px-2 text-center font-bold"
                            />
                          </td>
                          <td className="border border-slate-200 bg-[#EC7063]/35 p-1.5">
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
                                          buruk: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="font-num min-h-[40px] w-16 rounded-lg border border-slate-300 bg-white px-2 text-center font-bold"
                            />
                          </td>
                          <td className="font-num border border-slate-200 bg-[#1E8449] px-3 py-2 text-center text-base font-extrabold text-white">
                            {total}
                          </td>
                          <td className="border border-slate-200 p-1.5 text-center">
                            <button
                              type="button"
                              disabled={quickRows.length <= 1}
                              onClick={() =>
                                setQuickRows((prev) =>
                                  prev.filter((x) => x.id !== row.id)
                                )
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={handleAddQuickRow}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border-2 border-blue-200 bg-blue-50 px-5 py-2.5 text-sm font-extrabold text-blue-900 hover:bg-blue-100"
                >
                  <Plus className="h-4 w-4" />
                  <span>+ Tambah Baris Barang</span>
                </button>

                <button
                  type="submit"
                  disabled={savingQuickRoom}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-base font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  <span>
                    {savingQuickRoom
                      ? 'MENYIMPAN...'
                      : `SIMPAN KE "${effectiveQuickRoom || 'RUANGAN'}" & SPREADSHEET`}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: DATA KELUAR (EKSPOR + CATAT BARANG KELUAR) */}
      {effectiveTab === 'keluar' && (
        <div className="space-y-6">
          {/* A. Ekspor File Data Keluar */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <Download className="h-6 w-6 text-emerald-700" />
              <h2 className="text-lg font-extrabold text-slate-900">
                Keluarkan / Unduh Data (Excel CSV & JSON)
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Unduh data keluar untuk laporan Excel, arsip Yayasan, atau dikirim lewat WhatsApp.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  exportInventarisCsv(state.inventaris);
                  onShowFeedback(
                    'success',
                    'DATA INVENTARIS DIUNDUH',
                    `${state.inventaris.length} barang diekspor ke file CSV Excel.`
                  );
                }}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border-2 border-blue-200 bg-blue-50/70 px-4 py-3 text-left font-extrabold text-slate-900 hover:bg-blue-100"
              >
                <div>
                  <div className="text-base">Inventaris Total (.csv)</div>
                  <div className="text-xs font-semibold text-slate-600">
                    {state.inventaris.length} barang tercatat
                  </div>
                </div>
                <Download className="h-5 w-5 shrink-0 text-[#1A5276]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  exportRoomChecksCsv(state.roomChecks);
                  onShowFeedback(
                    'success',
                    'DATA CEK KAMAR DIUNDUH',
                    `${state.roomChecks.length} laporan kamar diekspor ke CSV.`
                  );
                }}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left font-extrabold text-slate-900 hover:bg-indigo-100"
              >
                <div>
                  <div className="text-base">Cek Kamar / Room GI (.csv)</div>
                  <div className="text-xs font-semibold text-slate-600">
                    {state.roomChecks.length} riwayat pengecekan
                  </div>
                </div>
                <Download className="h-5 w-5 shrink-0 text-indigo-700" />
              </button>

              <button
                type="button"
                onClick={() => {
                  exportPengajuanCsv(state.pengajuan);
                  onShowFeedback(
                    'success',
                    'DATA PENGAJUAN DIUNDUH',
                    `${state.pengajuan.length} pengajuan diekspor ke CSV.`
                  );
                }}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border-2 border-amber-200 bg-amber-50/70 px-4 py-3 text-left font-extrabold text-slate-900 hover:bg-amber-100"
              >
                <div>
                  <div className="text-base">List Pengajuan (.csv)</div>
                  <div className="text-xs font-semibold text-slate-600">
                    {state.pengajuan.length} pengajuan beli
                  </div>
                </div>
                <Download className="h-5 w-5 shrink-0 text-amber-800" />
              </button>

              <button
                type="button"
                onClick={() => {
                  exportOpnameCsv(state.opnameEntries);
                  onShowFeedback(
                    'success',
                    'DATA STOK OPNAME DIUNDUH',
                    `${state.opnameEntries.length} catatan opname diekspor ke CSV.`
                  );
                }}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border-2 border-teal-200 bg-teal-50/70 px-4 py-3 text-left font-extrabold text-slate-900 hover:bg-teal-100"
              >
                <div>
                  <div className="text-base">Stok Opname (.csv)</div>
                  <div className="text-xs font-semibold text-slate-600">
                    {state.opnameEntries.length} log keluar/masuk
                  </div>
                </div>
                <Download className="h-5 w-5 shrink-0 text-teal-800" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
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
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-base font-extrabold text-white hover:bg-slate-800"
              >
                <Download className="h-5 w-5" />
                <span>Unduh Semua Data (.json)</span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white hover:bg-emerald-700"
              >
                <Copy className="h-5 w-5" />
                <span>Salin Ringkasan WhatsApp</span>
              </button>
            </div>
          </section>

          {/* B. Catat Data Barang Keluar (Out) */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <PackageMinus className="h-6 w-6 text-rose-600" />
              <h2 className="text-lg font-extrabold text-slate-900">
                Catat Data Barang Keluar (Inventaris Out)
              </h2>
            </div>

            {state.inventaris.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-base font-bold text-slate-700">
                Belum ada data, silakan tambah dulu ya
              </div>
            ) : (
              <form onSubmit={handleSubmitBarangKeluar} className="space-y-4">
                <div>
                  <label className="block text-base font-bold text-slate-800">
                    Pilih Barang yang Keluar
                  </label>
                  <select
                    value={selectedBarang?.id || ''}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {state.inventaris.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.namaBarang} (Stock Gudang: {it.stock})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-base font-bold text-slate-800">
                      Jumlah Keluar (Out)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={keluarQty}
                      onChange={(e) =>
                        setKeluarQty(Math.max(1, Number(e.target.value)))
                      }
                      className="font-num mt-2 min-h-[52px] w-full rounded-2xl border-2 border-rose-300 bg-rose-50/40 px-4 text-xl font-extrabold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-base font-bold text-slate-800">
                      Tanggal Keluar
                    </label>
                    <input
                      type="date"
                      value={keluarTanggal}
                      onChange={(e) => setKeluarTanggal(e.target.value)}
                      className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {selectedBarang && (
                  <div className="rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-700">
                    Sisa Stock Gudang setelah keluar:{' '}
                    <span className="font-num text-base font-extrabold text-slate-950">
                      {Math.max(0, Number(selectedBarang.stock || 0) - Number(keluarQty || 0))}
                    </span>{' '}
                    · Total Out tercatat:{' '}
                    <span className="font-num text-base font-extrabold text-rose-700">
                      {Number(selectedBarang.qtyOut || 0) + Number(keluarQty || 0)}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingKeluar}
                  className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-6 py-3.5 text-lg font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  <PackageMinus className="h-5 w-5" />
                  <span>
                    {savingKeluar
                      ? 'SEDANG MENYIMPAN...'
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
