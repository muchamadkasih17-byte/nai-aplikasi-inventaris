import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileUp,
  Link2,
  PackageMinus,
  RefreshCw,
} from 'lucide-react';
import {
  AppDataState,
  InventarisItem,
  OpnameEntry,
  PengajuanItem,
  RoomGICheck,
} from '../types';
import {
  buildWhatsappSummary,
  downloadCsvTemplate,
  exportFullBackupJson,
  exportInventarisCsv,
  exportOpnameCsv,
  exportPengajuanCsv,
  exportRoomChecksCsv,
  ImportTargetType,
  parseExternalContent,
  ParsedExternalPayload,
  pullFromExternalUrl,
} from '../utils/dataTransfer';
import { todayISO } from '../services/storageService';

interface DataTransferScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onRequestAdmin: () => void;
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

export const DataTransferScreen: React.FC<DataTransferScreenProps> = ({
  state,
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onRequestAdmin,
  onApplyImportedData,
  onRecordBarangKeluar,
  onShowFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<'tarik' | 'keluar'>(
    isAdmin ? 'tarik' : 'keluar'
  );
  const effectiveTab: 'tarik' | 'keluar' = isAdmin ? activeTab : 'keluar';

  // State Tarik Data dari Luar
  const [externalUrl, setExternalUrl] = useState('');
  const [targetHint, setTargetHint] = useState<ImportTargetType>('inventaris');
  const [replaceMode, setReplaceMode] = useState<'merge' | 'replace'>('merge');
  const [pulling, setPulling] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [previewPayload, setPreviewPayload] =
    useState<ParsedExternalPayload | null>(null);

  // State Data Keluar (Barang Keluar)
  const [selectedItemId, setSelectedItemId] = useState(
    state.inventaris[0]?.id || ''
  );
  const [keluarQty, setKeluarQty] = useState<number>(1);
  const [keluarTanggal, setKeluarTanggal] = useState(todayISO());
  const [savingKeluar, setSavingKeluar] = useState(false);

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
    const res = await pullFromExternalUrl(clean, targetHint);
    setPulling(false);

    if (!res.ok || !res.payload) {
      onShowFeedback(
        'error',
        'Gagal menarik data dari luar.',
        res.error || 'Periksa kembali link dan pastikan aksesnya terbuka.'
      );
      return;
    }
    setPreviewPayload(res.payload);
    onShowFeedback(
      'success',
      'DATA BERHASIL DITARIK',
      'Periksa ringkasan di bawah lalu klik SIMPAN & MASUKKAN DATA.'
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseExternalContent(text, targetHint, file.name);
      const count =
        parsed.inventaris.length +
        parsed.pengajuan.length +
        parsed.opnameEntries.length +
        parsed.roomChecks.length;

      if (count === 0) {
        onShowFeedback(
          'error',
          'File tidak berisi data yang terbaca.',
          'Pastikan kolom sesuai format CSV/JSON atau gunakan tombol Unduh Contoh Format CSV.'
        );
        return;
      }
      setPreviewPayload(parsed);
      onShowFeedback(
        'success',
        `FILE "${file.name}" SIAP DIMASUKKAN`,
        'Periksa jumlah data di bawah lalu klik SIMPAN & MASUKKAN DATA.'
      );
    } catch {
      onShowFeedback('error', 'Gagal membaca file tersebut.');
    }
  };

  const handleConfirmImport = async () => {
    if (!previewPayload) return;
    setSavingImport(true);
    await onApplyImportedData(previewPayload, replaceMode);
    setSavingImport(false);
    setPreviewPayload(null);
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
    if (p.inventaris.length > 0) parts.push(`${p.inventaris.length} Inventaris`);
    if (p.pengajuan.length > 0) parts.push(`${p.pengajuan.length} Pengajuan`);
    if (p.opnameEntries.length > 0)
      parts.push(`${p.opnameEntries.length} Stok Opname`);
    if (p.roomChecks.length > 0) parts.push(`${p.roomChecks.length} Cek Kamar`);
    if (p.rooms.length > 0) parts.push(`${p.rooms.length} Ruangan`);
    return parts.join(' · ') || '0 data';
  };

  const selectedBarang =
    state.inventaris.find((i) => i.id === selectedItemId) ||
    state.inventaris[0];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>
      </div>

      {/* Header & Switch Tab */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isAdmin
              ? 'Tarik Data dari Luar & Data Keluar'
              : 'Data Keluar (Ekspor Laporan)'}
          </h1>
          <p className="mt-1 text-base text-slate-600">
            {isAdmin
              ? 'Ambil data dari Google Sheet/CSV/JSON luar ke aplikasi, ekspor data keluar ke Excel (CSV), atau catat barang keluar. Penambahan barang manual di Google Spreadsheet juga otomatis tersinkron ke aplikasi.'
              : 'Unduh data keluar ke Excel (CSV) atau salin ringkasan laporan. Fitur Tarik Data dari luar khusus untuk Mode Admin.'}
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
              <span>Tarik Data Masuk</span>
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

      {/* TAB 1: TARIK DATA DARI LUAR (KHUSUS MODE ADMIN) */}
      {isAdmin && effectiveTab === 'tarik' && (
        <div className="space-y-6">
          {/* Jenis Target Data */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-extrabold text-slate-900">
              1. Pilih Tujuan Data yang Mau Ditarik
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  { id: 'inventaris', label: 'Inventaris Total' },
                  { id: 'pengajuan', label: 'List Pengajuan' },
                  { id: 'opname', label: 'Stok Opname' },
                  { id: 'backup_json', label: 'Backup JSON Penuh' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetHint(opt.id)}
                  className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-colors ${
                    targetHint === opt.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setReplaceMode('merge')}
                className={`min-h-[48px] rounded-xl border-2 px-4 py-2 text-left text-sm font-bold ${
                  replaceMode === 'merge'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <strong>Gabung (Tambah/Update):</strong> Data lama tetap aman
              </button>
              <button
                type="button"
                onClick={() => setReplaceMode('replace')}
                className={`min-h-[48px] rounded-xl border-2 px-4 py-2 text-left text-sm font-bold ${
                  replaceMode === 'replace'
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <strong>Ganti Total:</strong> Pakai data baru sebagai daftar utama
              </button>
            </div>
          </section>

          {/* A. Tarik dari Link Luar */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5">
              <Link2 className="h-6 w-6 text-[#1A5276]" />
              <h2 className="text-lg font-extrabold text-slate-900">
                2A. Tarik dari Link Luar (Google Sheet / CSV / JSON / Apps Script)
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Tempel link Google Spreadsheet publik, link file CSV, atau URL Apps Script lain, lalu klik tombol Tarik.
            </p>

            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/... atau https://.../data.csv"
              className="min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 font-num text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={pulling}
                onClick={() => handlePullUrl(externalUrl)}
                className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A5276] px-5 py-3 text-base font-extrabold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-5 w-5 ${pulling ? 'animate-spin' : ''}`}
                />
                <span>
                  {pulling ? 'SEDANG MENARIK DATA...' : 'TARIK DATA DARI LINK LUAR'}
                </span>
              </button>

              <button
                type="button"
                disabled={pulling}
                onClick={() => handlePullUrl(state.appsScriptUrl)}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-amber-300 px-5 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                <RefreshCw className="h-5 w-5" />
                <span>Tarik dari Sheet Utama</span>
              </button>
            </div>
          </section>

          {/* B. Tarik dari File CSV / JSON */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileUp className="h-6 w-6 text-emerald-700" />
                <h2 className="text-lg font-extrabold text-slate-900">
                  2B. Tarik dari File Luar (Excel CSV / JSON)
                </h2>
              </div>

              {targetHint !== 'backup_json' && (
                <button
                  type="button"
                  onClick={() => downloadCsvTemplate(targetHint)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Contoh CSV</span>
                </button>
              )}
            </div>

            <label className="flex min-h-[60px] cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50/70 px-5 py-4 text-base font-extrabold text-emerald-950 hover:bg-emerald-100">
              <FileSpreadsheet className="h-6 w-6 text-emerald-700" />
              <span>PILIH FILE CSV / JSON DARI PERANGKAT</span>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </section>

          {/* Preview & Konfirmasi Simpan */}
          {previewPayload && (
            <section className="animate-pop-in space-y-4 rounded-3xl border-2 border-emerald-500 bg-emerald-50 p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                <div>
                  <h3 className="text-lg font-extrabold text-emerald-950">
                    Data Siap Dimasukkan ({previewPayload.sourceLabel})
                  </h3>
                  <p className="mt-1 text-base font-bold text-emerald-900">
                    Ditemukan: {renderPreviewCount(previewPayload)}
                  </p>
                </div>
              </div>

              {previewPayload.inventaris.length > 0 && (
                <div className="space-y-2 rounded-2xl bg-white p-4">
                  <div className="text-xs font-extrabold uppercase text-slate-500">
                    Contoh Barang Ditemukan:
                  </div>
                  {previewPayload.inventaris.slice(0, 4).map((it, idx) => (
                    <div
                      key={`${it.namaBarang}-${idx}`}
                      className="flex items-center justify-between border-b border-slate-100 pb-1.5 text-sm last:border-0 last:pb-0"
                    >
                      <span className="font-bold text-slate-900">
                        {it.namaBarang}
                      </span>
                      <span className="font-num font-semibold text-slate-600">
                        Stock: {it.stock} · Baik: {it.baik}
                      </span>
                    </div>
                  ))}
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
                      : 'SIMPAN & MASUKKAN DATA'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={savingImport}
                  onClick={() => setPreviewPayload(null)}
                  className="min-h-[56px] rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
              </div>
            </section>
          )}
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
