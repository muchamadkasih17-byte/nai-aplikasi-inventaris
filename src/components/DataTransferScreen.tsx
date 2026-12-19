import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileUp,
  Layers,
  Lock,
  Upload,
} from 'lucide-react';
import { AppDataState, InventarisItem, UploadProgressInfo } from '../types';
import {
  AllRoomsTemplateRow,
  downloadAllRoomsTemplateXlsx,
  downloadRoomTemplateXlsx,
  parseAllRoomsTemplateFile,
  parseRoomTemplateFile,
  RoomTemplateRow,
} from '../utils/dataTransfer';
import { normalizeTextKey } from '../utils/inventoryHelpers';

interface DataTransferScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onRequestAdmin: () => void;
  onSyncFromMainSheet: () => Promise<boolean>;
  onPushRoomToSheet?: (
    roomName: string,
    onProgress?: (info: UploadProgressInfo) => void
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadRoomRows?: (
    roomName: string,
    rows: RoomTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: UploadProgressInfo) => void
  ) => Promise<void>;
  onUploadAllRoomsRows?: (
    rows: AllRoomsTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: UploadProgressInfo) => void
  ) => Promise<void>;
  onApplyImportedData?: unknown;
  onRecordBarangKeluar?: (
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

export const DataTransferScreen: React.FC<DataTransferScreenProps> = ({
  state,
  isAdmin,
  backLabel = 'Kembali ke Dashboard',
  onBack,
  onRequestAdmin,
  onPushRoomToSheet,
  onUploadRoomRows,
  onUploadAllRoomsRows,
  onShowFeedback,
}) => {
  // === BAGIAN A: TARIK & UPLOAD DATA PER KAMAR ===
  const [selectedRoom, setSelectedRoom] = useState<string>(state.rooms[0] || '');
  const [roomUploadMode, setRoomUploadMode] = useState<'tambah' | 'ganti'>('tambah');
  const [pullingRoom, setPullingRoom] = useState(false);
  const [pendingRoomRows, setPendingRoomRows] = useState<RoomTemplateRow[] | null>(null);
  const [pendingRoomFileName, setPendingRoomFileName] = useState('');
  const [uploadingRoom, setUploadingRoom] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [roomProgress, setRoomProgress] = useState<UploadProgressInfo | null>(null);
  const roomFileRef = useRef<HTMLInputElement | null>(null);

  // === BAGIAN B: TEMPLATE UNTUK SELURUH KAMAR ===
  const [allUploadMode, setAllUploadMode] = useState<'tambah' | 'ganti'>('tambah');
  const [pendingAllRows, setPendingAllRows] = useState<AllRoomsTemplateRow[] | null>(null);
  const [pendingAllFileName, setPendingAllFileName] = useState('');
  const [uploadingAll, setUploadingAll] = useState(false);
  const [allError, setAllError] = useState('');
  const [allProgress, setAllProgress] = useState<UploadProgressInfo | null>(null);
  const allFileRef = useRef<HTMLInputElement | null>(null);

  // Sinkronkan kamar terpilih jika daftar rooms berubah (mis. setelah hapus/upload)
  useEffect(() => {
    if (state.rooms.length === 0) {
      setSelectedRoom('');
    } else if (!state.rooms.includes(selectedRoom)) {
      setSelectedRoom(state.rooms[0]);
    }
  }, [state.rooms, selectedRoom]);

  // Preview barang di kamar yang sedang dipilih
  const selectedRoomItems = useMemo(() => {
    if (!selectedRoom) return [];
    const targetKey = normalizeTextKey(selectedRoom);
    return state.inventaris
      .filter((it) => normalizeTextKey(it.kelompok || '') === targetKey)
      .sort((a, b) => a.namaBarang.localeCompare(b.namaBarang, 'id'));
  }, [state.inventaris, selectedRoom]);

  // Ringkasan kamar baru & total kamar dari upload template seluruh kamar
  const pendingAllSummary = useMemo(() => {
    if (!pendingAllRows) return { roomCount: 0, newRooms: [] as string[], rooms: [] as string[] };
    const existingSet = new Set(state.rooms.map((r) => normalizeTextKey(r)));
    const foundMap = new Map<string, string>();
    pendingAllRows.forEach((row) => {
      const k = normalizeTextKey(row.ruangan);
      if (k && !foundMap.has(k)) foundMap.set(k, row.ruangan.trim());
    });
    const rooms = Array.from(foundMap.values());
    const newRooms = rooms.filter((r) => !existingSet.has(normalizeTextKey(r)));
    return { roomCount: rooms.length, newRooms, rooms };
  }, [pendingAllRows, state.rooms]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-12 w-12 text-red-600" />
        <h2 className="mt-3 text-xl font-extrabold text-red-700">
          Akses Ditolak, Hanya untuk Admin.
        </h2>
        <button
          type="button"
          onClick={onRequestAdmin}
          className="mt-5 min-h-[46px] rounded-2xl bg-[#478A16] px-6 text-sm font-extrabold text-white"
        >
          Masuk Mode Admin
        </button>
      </div>
    );
  }

  // Handler Bagian A: Tarik Data Kamar Ini ke Google Spreadsheet
  const handlePushRoom = async () => {
    setRoomError('');
    if (!selectedRoom) {
      setRoomError('Pilih kamar terlebih dahulu sebelum menarik data ke Spreadsheet.');
      return;
    }
    if (!onPushRoomToSheet) {
      setRoomError('Fitur sinkronisasi kamar belum tersedia.');
      return;
    }
    setPullingRoom(true);
    setRoomProgress(null);
    try {
      const res = await onPushRoomToSheet(selectedRoom, (info) =>
        setRoomProgress(info)
      );
      if (!res.ok) {
        const msg = res.error || 'Gagal mengirim data kamar ke Google Spreadsheet.';
        setRoomError(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim data kamar.';
      setRoomError(msg);
      onShowFeedback('error', 'Gagal Tarik Data Kamar', msg);
    } finally {
      setPullingRoom(false);
    }
  };

  // Handler Bagian A: Baca file Excel/CSV untuk kamar terpilih
  const handleRoomFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRoomError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!selectedRoom) {
      setRoomError('Pilih kamar terlebih dahulu sebelum mengunggah file.');
      return;
    }
    try {
      const rows = await parseRoomTemplateFile(file);
      if (rows.length === 0) {
        const msg =
          'File kosong atau format kolom tidak sesuai. Pastikan kolom berisi: Nama Barang | Baik | Kurang Baik | Perlu Diganti.';
        setRoomError(msg);
        onShowFeedback('error', 'Format File Tidak Sesuai', msg);
        return;
      }
      setPendingRoomFileName(file.name);
      setPendingRoomRows(rows);
    } catch {
      const msg = 'Gagal membaca file Excel/CSV. Pastikan file tidak rusak atau terkunci.';
      setRoomError(msg);
      onShowFeedback('error', 'Gagal Membaca File', msg);
    }
  };

  const handleConfirmRoomUpload = async () => {
    if (!pendingRoomRows || !selectedRoom || !onUploadRoomRows) return;
    setRoomError('');
    setUploadingRoom(true);
    setRoomProgress(null);
    try {
      await onUploadRoomRows(selectedRoom, pendingRoomRows, roomUploadMode, (info) =>
        setRoomProgress(info)
      );
      setPendingRoomRows(null);
      setPendingRoomFileName('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data kamar.';
      setRoomError(msg);
      onShowFeedback('error', 'Gagal Upload Data Kamar', msg);
    } finally {
      setUploadingRoom(false);
    }
  };

  // Handler Bagian B: Baca file Template SELURUH KAMAR
  const handleAllFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAllError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await parseAllRoomsTemplateFile(file);
      if (rows.length === 0) {
        const msg =
          'File kosong atau format kolom tidak sesuai. Pastikan kolom berisi: Ruangan | Nama Barang | Baik | Kurang Baik | Perlu Diganti.';
        setAllError(msg);
        onShowFeedback('error', 'Format Template Tidak Sesuai', msg);
        return;
      }
      setPendingAllFileName(file.name);
      setPendingAllRows(rows);
    } catch {
      const msg = 'Gagal membaca file Template Seluruh Kamar. Pastikan file Excel/CSV tidak rusak.';
      setAllError(msg);
      onShowFeedback('error', 'Gagal Membaca File', msg);
    }
  };

  const handleConfirmAllUpload = async () => {
    if (!pendingAllRows || !onUploadAllRoomsRows) return;
    setAllError('');
    setUploadingAll(true);
    setAllProgress(null);
    try {
      await onUploadAllRoomsRows(pendingAllRows, allUploadMode, (info) =>
        setAllProgress(info)
      );
      setPendingAllRows(null);
      setPendingAllFileName('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan Template Seluruh Kamar.';
      setAllError(msg);
      onShowFeedback('error', 'Gagal Upload Template', msg);
    } finally {
      setUploadingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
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
              Tarik &amp; Upload Data
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Dipisahkan menjadi 2 bagian jelas: Per Kamar (Bagian A) dan Template Seluruh Kamar (Bagian B).
            </p>
          </div>
        </div>
        {state.lastSyncedAt && (
          <span className="text-xs font-bold text-[#478A16]">
            Terakhir sinkron: {new Date(state.lastSyncedAt).toLocaleString('id-ID')}
          </span>
        )}
      </div>

      {/* ==================== BAGIAN A: TARIK & UPLOAD DATA PER KAMAR ==================== */}
      <section className="space-y-4 rounded-3xl border-2 border-[#478A16]/30 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
              <BedDouble className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-xl">
                Bagian A: Tarik &amp; Upload Data PER KAMAR
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                Pilih 1 kamar, lihat preview barangnya, lalu kirim ke Google Spreadsheet atau upload Excel khusus kamar ini.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedRoom}
            onClick={() => downloadRoomTemplateXlsx(selectedRoom || 'Kamar')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#478A16]/30 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Template Kamar Ini</span>
          </button>
        </div>

        {/* Dropdown Pilih Kamar + Mode Upload */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-extrabold text-slate-800 sm:text-sm">
              Pilih Kamar
            </label>
            <select
              value={selectedRoom}
              onChange={(e) => {
                setSelectedRoom(e.target.value);
                setPendingRoomRows(null);
                setRoomError('');
              }}
              className="mt-1.5 min-h-[46px] w-full rounded-2xl border-2 border-[#478A16]/30 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            >
              {state.rooms.length === 0 ? (
                <option value="">-- Belum ada kamar --</option>
              ) : (
                state.rooms.map((rm) => (
                  <option key={rm} value={rm}>
                    {rm}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-800 sm:text-sm">
              Mode Upload Kamar Ini
            </label>
            <select
              value={roomUploadMode}
              onChange={(e) => setRoomUploadMode(e.target.value as 'tambah' | 'ganti')}
              className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-slate-300 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            >
              <option value="tambah">Mode Tambah (Gabung dengan data kamar)</option>
              <option value="ganti">Mode Ganti Data Kamar (Timpa isi kamar ini)</option>
            </select>
          </div>
        </div>

        {/* Preview Tabel Barang Kamar Terpilih */}
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7F9F4] px-4 py-2.5">
            <span className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
              Preview Barang di {selectedRoom || '-'} ({selectedRoomItems.length} jenis barang)
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              Siap dikirim ke Google Spreadsheet
            </span>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#478A16] text-white">
                  <th className="sticky top-0 bg-[#478A16] px-4 py-2.5 font-extrabold">
                    Nama Barang
                  </th>
                  <th className="sticky top-0 bg-[#478A16] px-4 py-2.5 text-right font-extrabold">
                    Baik
                  </th>
                  <th className="sticky top-0 bg-[#478A16] px-4 py-2.5 text-right font-extrabold">
                    Kurang Baik
                  </th>
                  <th className="sticky top-0 bg-[#478A16] px-4 py-2.5 text-right font-extrabold">
                    Perlu Diganti
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedRoomItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center text-xs font-semibold text-slate-500"
                    >
                      Belum ada data barang di kamar &ldquo;{selectedRoom || '-'}&rdquo;. Silakan upload file Excel/CSV atau isi melalui Data Kamar.
                    </td>
                  </tr>
                ) : (
                  selectedRoomItems.map((it) => (
                    <tr key={it.id} className="bg-white hover:bg-[#F7F9F4]">
                      <td className="px-4 py-2.5 font-bold text-slate-900">
                        {it.namaBarang}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right font-extrabold text-[#478A16]">
                        {it.baik}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right font-extrabold text-amber-700">
                        {it.kurang}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right font-extrabold text-red-700">
                        {it.buruk}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {roomProgress && roomProgress.total > 0 && (() => {
          const pct = Math.round((roomProgress.current / roomProgress.total) * 100);
          const hasFail = roomProgress.failed > 0;
          const isDone = roomProgress.current >= roomProgress.total && !pullingRoom && !uploadingRoom;
          return (
            <div
              className={`space-y-2 rounded-2xl border-2 p-4 ${
                hasFail
                  ? 'border-red-300 bg-red-50'
                  : isDone
                  ? 'border-[#478A16] bg-[#EEF7E2]'
                  : 'border-[#478A16]/50 bg-[#F7F9F4]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold sm:text-sm">
                <span className={hasFail ? 'text-red-800' : 'text-[#2B5B0C]'}>
                  {roomProgress.current} data dari {roomProgress.total} data terupload ({pct}%)
                </span>
                <span className="text-[11px] font-bold text-slate-600">
                  Berhasil: {roomProgress.succeeded} • Gagal: {roomProgress.failed}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-200">
                <div
                  className={`h-full transition-all duration-300 ${
                    hasFail ? 'bg-red-500' : 'bg-[#478A16]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {roomProgress.itemLabel && !isDone && (
                <div className="text-[11px] font-semibold text-slate-600">
                  Sedang mengirim: {roomProgress.itemLabel}
                </div>
              )}
              {hasFail && roomProgress.errorMessage && (
                <div className="text-xs font-bold text-red-700">
                  Catatan gagal: {roomProgress.errorMessage}
                </div>
              )}
            </div>
          );
        })()}

        {roomError && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-red-800 sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{roomError}</span>
          </div>
        )}

        {/* Tombol Utama Bagian A */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={pullingRoom || !selectedRoom}
            onClick={handlePushRoom}
            className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] disabled:opacity-60"
          >
            <CloudUpload className="h-5 w-5" />
            <span>
              {pullingRoom ? 'MENGIRIM...' : 'TARIK DATA KAMAR INI'}
            </span>
          </button>

          <input
            ref={roomFileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleRoomFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={!selectedRoom}
            onClick={() => roomFileRef.current?.click()}
            className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#478A16] bg-[#EEF7E2] px-5 py-3 text-sm font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE] disabled:opacity-60"
          >
            <Upload className="h-5 w-5" />
            <span>UPLOAD DATA KAMAR INI</span>
          </button>
        </div>

        {/* Preview & Konfirmasi Upload Per Kamar */}
        {pendingRoomRows && (
          <div className="space-y-3 rounded-2xl border-2 border-[#478A16] bg-[#F7F9F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#2B5B0C]">
                <CheckCircle2 className="h-5 w-5 text-[#478A16]" />
                <span>
                  File &ldquo;{pendingRoomFileName}&rdquo; — {pendingRoomRows.length} barang siap diupload ke {selectedRoom} ({roomUploadMode === 'ganti' ? 'Mode Ganti Data Kamar' : 'Mode Tambah'})
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={uploadingRoom}
                  onClick={() => {
                    setPendingRoomRows(null);
                    setPendingRoomFileName('');
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={uploadingRoom}
                  onClick={handleConfirmRoomUpload}
                  className="min-h-[40px] rounded-xl bg-[#478A16] px-4 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60"
                >
                  {uploadingRoom ? 'Menyimpan...' : 'Ya, Simpan Data Kamar'}
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 font-extrabold text-slate-700">
                  <tr>
                    <th className="px-3 py-2">Nama Barang</th>
                    <th className="px-3 py-2 text-right">Baik</th>
                    <th className="px-3 py-2 text-right">Kurang Baik</th>
                    <th className="px-3 py-2 text-right">Perlu Diganti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingRoomRows.slice(0, 50).map((r, i) => (
                    <tr key={`${r.namaBarang}-${i}`}>
                      <td className="px-3 py-1.5 font-bold text-slate-900">{r.namaBarang}</td>
                      <td className="font-num px-3 py-1.5 text-right text-[#478A16]">{r.baik}</td>
                      <td className="font-num px-3 py-1.5 text-right text-amber-700">{r.kurang}</td>
                      <td className="font-num px-3 py-1.5 text-right text-red-700">{r.buruk}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* ==================== BAGIAN B: TEMPLATE UNTUK SELURUH KAMAR ==================== */}
      <section className="space-y-4 rounded-3xl border-2 border-[#8A22A7]/30 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5EDFD] text-[#8A22A7]">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#681882] sm:text-xl">
                Bagian B: Template untuk SELURUH KAMAR
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                Export semua kamar dalam 1 file Excel siap edit/salin, lalu upload kembali dengan pilihan Mode Tambah atau Mode Ganti Data Kamar.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Download Template Seluruh Kamar */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#8A22A7]/20 bg-[#F5EDFD]/40 p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#681882]">
                <FileSpreadsheet className="h-4 w-4" />
                <span>1. Download Template Semua Kamar</span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Berisi seluruh {state.rooms.length} ruangan dalam 1 sheet Excel dengan format kolom: <strong>Ruangan | Nama Barang | Baik | Kurang Baik | Perlu Diganti | Total</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadAllRoomsTemplateXlsx(state.rooms, state.inventaris)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8A22A7] px-5 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#681882] sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>DOWNLOAD TEMPLATE SELURUH KAMAR</span>
            </button>
          </div>

          {/* Upload Template Seluruh Kamar */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#8A22A7]/20 bg-[#F7F9F4] p-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#681882]">
                <FileUp className="h-4 w-4" />
                <span>2. Upload Template Seluruh Kamar</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAllUploadMode('tambah')}
                  className={`min-h-[40px] rounded-xl border-2 px-3 text-xs font-extrabold transition-colors ${
                    allUploadMode === 'tambah'
                      ? 'border-[#8A22A7] bg-[#8A22A7] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Mode Tambah
                </button>
                <button
                  type="button"
                  onClick={() => setAllUploadMode('ganti')}
                  className={`min-h-[40px] rounded-xl border-2 px-3 text-xs font-extrabold transition-colors ${
                    allUploadMode === 'ganti'
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Mode Ganti Data Kamar
                </button>
              </div>
              <p className="text-[11px] font-medium text-slate-600">
                {allUploadMode === 'tambah'
                  ? 'Mode Tambah: menggabungkan / memperbarui barang ke tiap kamar tanpa menghapus barang lain.'
                  : 'Mode Ganti Data Kamar: mengganti seluruh isi barang pada kamar-kamar yang tercantum di file.'}
              </p>
            </div>

            <input
              ref={allFileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleAllFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => allFileRef.current?.click()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#8A22A7] bg-white px-5 py-3 text-xs font-extrabold text-[#681882] hover:bg-[#F5EDFD] sm:text-sm"
            >
              <Upload className="h-4 w-4" />
              <span>UPLOAD TEMPLATE SELURUH KAMAR</span>
            </button>
          </div>
        </div>

        {allProgress && allProgress.total > 0 && (() => {
          const pct = Math.round((allProgress.current / allProgress.total) * 100);
          const hasFail = allProgress.failed > 0;
          const isDone = allProgress.current >= allProgress.total && !uploadingAll;
          return (
            <div
              className={`space-y-2 rounded-2xl border-2 p-4 ${
                hasFail
                  ? 'border-red-300 bg-red-50'
                  : isDone
                  ? 'border-[#8A22A7] bg-[#F5EDFD]'
                  : 'border-[#8A22A7]/50 bg-[#F5EDFD]/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold sm:text-sm">
                <span className={hasFail ? 'text-red-800' : 'text-[#681882]'}>
                  {allProgress.current} data dari {allProgress.total} data terupload ({pct}%)
                </span>
                <span className="text-[11px] font-bold text-slate-600">
                  Berhasil: {allProgress.succeeded} • Gagal: {allProgress.failed}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-200">
                <div
                  className={`h-full transition-all duration-300 ${
                    hasFail ? 'bg-red-500' : 'bg-[#8A22A7]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {allProgress.itemLabel && !isDone && (
                <div className="text-[11px] font-semibold text-slate-600">
                  Sedang mengirim: {allProgress.itemLabel}
                </div>
              )}
              {hasFail && allProgress.errorMessage && (
                <div className="text-xs font-bold text-red-700">
                  Catatan gagal: {allProgress.errorMessage}
                </div>
              )}
            </div>
          );
        })()}

        {allError && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-red-800 sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{allError}</span>
          </div>
        )}

        {/* Preview & Konfirmasi Upload Seluruh Kamar */}
        {pendingAllRows && (
          <div className="space-y-3 rounded-2xl border-2 border-[#8A22A7] bg-[#F5EDFD]/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#681882]">
                  <CheckCircle2 className="h-5 w-5 text-[#8A22A7]" />
                  <span>
                    File &ldquo;{pendingAllFileName}&rdquo; — {pendingAllRows.length} baris dari {pendingAllSummary.roomCount} kamar ({allUploadMode === 'ganti' ? 'Mode Ganti Data Kamar' : 'Mode Tambah'})
                  </span>
                </div>
                {pendingAllSummary.newRooms.length > 0 && (
                  <div className="text-xs font-bold text-[#2B5B0C]">
                    Kamar baru yang akan ditambahkan otomatis: {pendingAllSummary.newRooms.join(', ')} (dapat dihapus lewat tombol Hapus Kamar di Cek Kamar / Data Kamar).
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={uploadingAll}
                  onClick={() => {
                    setPendingAllRows(null);
                    setPendingAllFileName('');
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={uploadingAll}
                  onClick={handleConfirmAllUpload}
                  className="min-h-[40px] rounded-xl bg-[#8A22A7] px-4 text-xs font-extrabold text-white hover:bg-[#681882] disabled:opacity-60"
                >
                  {uploadingAll ? 'Menyimpan...' : 'Ya, Simpan Seluruh Kamar'}
                </button>
              </div>
            </div>

            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#681882] font-extrabold text-white">
                  <tr>
                    <th className="px-3 py-2">Ruangan</th>
                    <th className="px-3 py-2">Nama Barang</th>
                    <th className="px-3 py-2 text-right">Baik</th>
                    <th className="px-3 py-2 text-right">Kurang Baik</th>
                    <th className="px-3 py-2 text-right">Perlu Diganti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingAllRows.slice(0, 60).map((r, i) => (
                    <tr key={`${r.ruangan}-${r.namaBarang}-${i}`}>
                      <td className="px-3 py-1.5 font-extrabold text-[#2B5B0C]">{r.ruangan}</td>
                      <td className="px-3 py-1.5 font-bold text-slate-900">{r.namaBarang}</td>
                      <td className="font-num px-3 py-1.5 text-right text-[#478A16]">{r.baik}</td>
                      <td className="font-num px-3 py-1.5 text-right text-amber-700">{r.kurang}</td>
                      <td className="font-num px-3 py-1.5 text-right text-red-700">{r.buruk}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
