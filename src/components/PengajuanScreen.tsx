import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  CloudUpload,
  Columns3,
  Edit3,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  Plus,
  Receipt,
  Search,
  Send,
  ShoppingCart,
  SkipForward,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { CustomColumn, PengajuanItem, PengajuanStatus } from '../types';
import {
  clearAjukanBarangSession,
  formatRupiah,
  loadAjukanBarangSession,
  saveAjukanBarangSession,
  todayISO,
} from '../services/storageService';
import { compressImageFile } from '../utils/imageCompress';
import {
  formatPengajuanStatusLabel,
  normalizeTextKey,
} from '../utils/inventoryHelpers';
import { NaiTreeLogo } from './NaiTreeLogo';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';

type V8PengajuanFilter =
  | 'ALL'
  | 'Menunggu'
  | 'Disetujui'
  | 'Ditolak'
  | 'Sudah Dibeli';

interface PengajuanListProps {
  items: PengajuanItem[];
  draftItems?: PengajuanItem[];
  isAdmin: boolean;
  activeUserName?: string;
  ownedPengajuanIds?: string[];
  allowCreate?: boolean;
  allowStatusChange?: boolean;
  showHarga?: boolean;
  staffVisible?: boolean;
  onToggleStaffVisible?: () => void;
  backLabel?: string;
  onBack: () => void;
  onAddNew: () => void;
  onAddColumn: () => void;
  onUpdateStatus: (
    item: PengajuanItem,
    nextStatus: PengajuanStatus
  ) => Promise<void>;
  onUploadNota: (item: PengajuanItem, fotoNotaDataUrl: string) => Promise<void>;
  onRemoveDraft?: (itemId: string) => void;
  onUploadDrafts?: () => Promise<boolean>;
  onValidationError: (msg: string) => void;
}

export const PengajuanListScreen: React.FC<PengajuanListProps> = ({
  items,
  draftItems = [],
  isAdmin,
  activeUserName = '',
  ownedPengajuanIds = [],
  allowCreate = true,
  allowStatusChange = true,
  showHarga = true,
  staffVisible = true,
  onToggleStaffVisible,
  backLabel = 'Kembali ke Dashboard',
  onBack,
  onAddNew,
  onAddColumn,
  onUpdateStatus,
  onUploadNota,
  onRemoveDraft,
  onUploadDrafts,
  onValidationError,
}) => {
  const [filter, setFilter] = useState<V8PengajuanFilter>('ALL');
  const [search, setSearch] = useState('');
  const [uploadingNotaId, setUploadingNotaId] = useState<string | null>(null);
  const [uploadingDrafts, setUploadingDrafts] = useState(false);

  const visibleItems = useMemo(() => {
    if (isAdmin) return items;
    const ownedSet = new Set(ownedPengajuanIds);
    const activeKey = normalizeTextKey(activeUserName);
    return items.filter(
      (item) =>
        ownedSet.has(item.id) ||
        (activeKey !== '' && normalizeTextKey(item.namaPengaju) === activeKey)
    );
  }, [activeUserName, isAdmin, items, ownedPengajuanIds]);

  const visibleDrafts = useMemo(() => {
    if (isAdmin) return draftItems;
    const ownedSet = new Set(ownedPengajuanIds);
    const activeKey = normalizeTextKey(activeUserName);
    return draftItems.filter(
      (item) =>
        ownedSet.has(item.id) ||
        (activeKey !== '' && normalizeTextKey(item.namaPengaju) === activeKey)
    );
  }, [activeUserName, draftItems, isAdmin, ownedPengajuanIds]);

  const handleUploadDraftsClick = async () => {
    if (!onUploadDrafts) return;
    setUploadingDrafts(true);
    await onUploadDrafts();
    setUploadingDrafts(false);
  };

  const filtered = visibleItems
    .filter((item) =>
      filter === 'ALL' ? true : formatPengajuanStatusLabel(item.status) === filter
    )
    .filter((item) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        item.namaBarang.toLowerCase().includes(q) ||
        (item.namaPengaju || '').toLowerCase().includes(q) ||
        (item.tanggal || '').toLowerCase().includes(q)
      );
    });

  const handleNotaFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    item: PengajuanItem
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNotaId(item.id);
    try {
      const res = await compressImageFile(file, 800, 0.7, 300);
      await onUploadNota(item, res.dataUrl);
    } catch {
      onValidationError(
        'Foto nota gagal diproses. Silakan pilih file gambar (JPG/PNG) yang valid.'
      );
    } finally {
      setUploadingNotaId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[48px] sm:px-5 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && onToggleStaffVisible && (
            <StaffVisibilityToggle
              visible={staffVisible}
              onToggle={onToggleStaffVisible}
            />
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onAddColumn}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-100 px-3 py-2 text-xs font-bold text-blue-900 hover:bg-blue-200 sm:min-h-[48px] sm:px-4 sm:text-sm"
            >
              <Columns3 className="h-4 w-4" />
              <span>+ Kolom</span>
            </button>
          )}

          {!isAdmin && allowCreate && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] sm:min-h-[48px] sm:px-5 sm:text-sm"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>Ajukan Barang</span>
            </button>
          )}
        </div>
      </div>

      {/* Header, Pencarian & Filter Status */}
      <section className="space-y-3 rounded-2xl border border-[#478A16]/20 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-2xl">
              Daftar Pengajuan Barang
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {isAdmin
                ? 'Menampilkan seluruh pengajuan. Admin dapat mengubah status Menunggu → Disetujui / Ditolak / Sudah Dibeli dan mengunggah nota.'
                : `Menampilkan usulan barang yang dibuat oleh Anda (${activeUserName || 'Staff'}).`}
            </p>
          </div>

          <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-[#F7F9F4] p-1">
            {(
              ['ALL', 'Menunggu', 'Disetujui', 'Ditolak', 'Sudah Dibeli'] as const
            ).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[36px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-[40px] sm:text-sm ${
                  filter === tab
                    ? 'bg-[#478A16] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'Semua' : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama barang, nama petugas, atau tanggal..."
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] pl-9 pr-3 text-xs font-medium focus:border-[#478A16] focus:bg-white focus:outline-none sm:min-h-[46px] sm:text-sm"
          />
        </div>
      </section>

      {/* Panel legacy draft jika masih ada */}
      {visibleDrafts.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-[#478A16] bg-[#EEF7E2]/70 p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#478A16] text-white">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  Draft Pengajuan Tersimpan ({visibleDrafts.length} item)
                </h2>
                <p className="text-xs text-slate-700">
                  Kirim draft tersimpan ke Google Spreadsheet atau lewati item yang batal diajukan.
                </p>
              </div>
            </div>

            {onUploadDrafts && (
              <button
                type="button"
                disabled={uploadingDrafts}
                onClick={handleUploadDraftsClick}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60 sm:text-sm"
              >
                <CloudUpload className="h-4 w-4 shrink-0" />
                <span>
                  {uploadingDrafts
                    ? 'MENGIRIM...'
                    : `KIRIM KE SPREADSHEET (${visibleDrafts.length})`}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleDrafts.map((d) => (
              <div
                key={d.id}
                className="inline-flex items-center gap-2 rounded-lg border border-[#478A16]/30 bg-white px-2.5 py-1 text-xs font-bold text-slate-800"
              >
                <span>
                  {d.namaBarang} ({d.jumlah} pcs · {formatRupiah(d.jumlahHarga)})
                </span>
                {onRemoveDraft && (
                  <button
                    type="button"
                    onClick={() => onRemoveDraft(d.id)}
                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-200"
                  >
                    <SkipForward className="h-3 w-3" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#478A16]/20 bg-white p-8 text-center">
          <ShoppingCart className="mx-auto mb-2 h-9 w-9 text-[#478A16]/50" />
          <p className="text-base font-bold text-slate-800 sm:text-lg">
            {visibleItems.length === 0
              ? isAdmin
                ? 'Belum ada data pengajuan barang dari Staff.'
                : 'Belum ada data pengajuan barang. Klik tombol "Ajukan Barang" untuk membuat usulan.'
              : 'Tidak ada data pengajuan yang cocok dengan filter.'}
          </p>
        </div>
      ) : (
        <>
          {/* VERSI HP & TABLET */}
          <div className="max-h-[65vh] overflow-auto rounded-2xl border border-slate-300 bg-white md:hidden">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#478A16] font-bold text-white">
                  <th className="sticky top-0 z-20 bg-[#478A16] px-2.5 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                    Barang &amp; Petugas
                  </th>
                  <th className="sticky top-0 z-20 bg-[#478A16] px-2 py-2 text-right shadow-[inset_0_-2px_0_#2B5B0C]">
                    Qty / Total
                  </th>
                  <th className="sticky top-0 z-20 bg-[#478A16] px-2.5 py-2 shadow-[inset_0_-2px_0_#2B5B0C]">
                    Status &amp; Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const displayStatus = formatPengajuanStatusLabel(item.status);
                  const statusBadge =
                    displayStatus === 'Sudah Dibeli'
                      ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                      : displayStatus === 'Disetujui'
                      ? 'bg-blue-100 text-blue-900'
                      : displayStatus === 'Ditolak'
                      ? 'bg-rose-100 text-rose-900'
                      : 'bg-amber-100 text-amber-950';
                  return (
                    <tr
                      key={item.id}
                      className={`border-t border-slate-200 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'
                      }`}
                    >
                      <td className="px-2.5 py-2 align-top">
                        <div className="font-extrabold text-slate-900">
                          {item.namaBarang}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.tanggal || '-'}
                        </div>
                        {item.namaPengaju && (
                          <div className="text-[11px] font-bold text-[#2B5B0C]">
                            Petugas: {item.namaPengaju}
                          </div>
                        )}
                        {(item.fotoBarang || item.fotoShopee || item.fotoNota) && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold text-blue-700">
                            {item.fotoBarang && (
                              <a
                                href={item.fotoBarang}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                Foto Barang
                              </a>
                            )}
                            {item.fotoShopee && (
                              <a
                                href={item.fotoShopee}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                Toko Online
                              </a>
                            )}
                            {item.fotoNota && (
                              <a
                                href={item.fotoNota}
                                target="_blank"
                                rel="noreferrer"
                                className="text-emerald-700 underline"
                              >
                                Nota
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="font-num px-2 py-2 text-right align-top whitespace-nowrap">
                        <div className="font-extrabold text-slate-900">
                          {item.jumlah} unit
                        </div>
                        {(isAdmin || showHarga) && (
                          <div className="text-[11px] font-bold text-[#478A16]">
                            {formatRupiah(item.jumlahHarga)}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 align-top">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${statusBadge}`}
                          >
                            {displayStatus}
                          </span>

                          {isAdmin &&
                            allowStatusChange &&
                            displayStatus === 'Menunggu' && (
                              <div className="flex flex-wrap gap-1">
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(item, 'Disetujui')}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-extrabold text-white"
                                >
                                  <Check className="h-3 w-3" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(item, 'Ditolak')}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-extrabold text-white"
                                >
                                  <XCircle className="h-3 w-3" />
                                  <span>Tolak</span>
                                </button>
                              </div>
                            )}

                          {isAdmin &&
                            allowStatusChange &&
                            displayStatus === 'Disetujui' && (
                              <div className="flex flex-wrap gap-1">
                                <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-amber-300 px-2 py-1 text-[11px] font-extrabold text-slate-950">
                                  <Receipt className="h-3 w-3" />
                                  <span>
                                    {uploadingNotaId === item.id
                                      ? 'Upload...'
                                      : 'Nota'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingNotaId === item.id}
                                    onChange={(e) => handleNotaFile(e, item)}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(item, 'Sudah Dibeli')
                                  }
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#478A16] px-2 py-1 text-[11px] font-extrabold text-white"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Sudah Dibeli</span>
                                </button>
                              </div>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* VERSI LAPTOP: TABEL SHEET PENGAJUAN BARANG */}
          <div className="hidden max-h-[66vh] overflow-auto rounded-2xl border border-slate-300 bg-white md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#478A16] font-bold text-white">
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap">
                    Tanggal Pengajuan
                  </th>
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap">
                    Nama Petugas
                  </th>
                  <th className="sticky top-0 left-0 z-30 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.3)]">
                    Nama Barang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 text-right whitespace-nowrap">
                    Jumlah
                  </th>
                  {(isAdmin || showHarga) && (
                    <>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 text-right whitespace-nowrap">
                        Estimasi Harga
                      </th>
                      <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 text-right whitespace-nowrap">
                        Jumlah Harga
                      </th>
                    </>
                  )}
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap">
                    Link Foto Barang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap">
                    Link Foto Toko Online
                  </th>
                  <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-3 py-3 whitespace-nowrap">
                    Status &amp; Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const displayStatus = formatPengajuanStatusLabel(item.status);
                  const statusBadge =
                    displayStatus === 'Sudah Dibeli'
                      ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                      : displayStatus === 'Disetujui'
                      ? 'bg-blue-100 text-blue-900'
                      : displayStatus === 'Ditolak'
                      ? 'bg-rose-100 text-rose-900'
                      : 'bg-amber-100 text-amber-950';
                  const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]';

                  return (
                    <tr key={item.id} className={`border-t border-slate-200 ${rowBg}`}>
                      <td className="font-num border border-slate-200 px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {item.tanggal || '-'}
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 font-semibold text-[#2B5B0C] whitespace-nowrap">
                        {item.namaPengaju || '-'}
                      </td>
                      <td className="sticky left-0 z-10 border border-slate-200 bg-[#EEF7E2] px-3 py-2.5 font-extrabold text-slate-950 whitespace-nowrap">
                        {item.namaBarang}
                      </td>
                      <td className="font-num border border-slate-200 px-3 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {item.jumlah}
                      </td>
                      {(isAdmin || showHarga) && (
                        <>
                          <td className="font-num border border-slate-200 px-3 py-2.5 text-right text-slate-700 whitespace-nowrap">
                            {formatRupiah(item.estimasiHarga)}
                          </td>
                          <td className="font-num border border-slate-200 bg-[#EEF7E2]/60 px-3 py-2.5 text-right font-extrabold text-[#2B5B0C] whitespace-nowrap">
                            {formatRupiah(item.jumlahHarga)}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-200 px-3 py-2.5 text-xs font-bold whitespace-nowrap">
                        {item.fotoBarang ? (
                          <a
                            href={item.fotoBarang}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 underline hover:text-blue-900"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Lihat Foto</span>
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-xs font-bold whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          {item.fotoShopee ? (
                            <a
                              href={item.fotoShopee}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 underline hover:text-blue-900"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Foto Toko Online</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                          {item.fotoNota && (
                            <a
                              href={item.fotoNota}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 underline"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              <span>Lihat Nota</span>
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-lg px-2 py-1 text-xs font-extrabold ${statusBadge}`}
                          >
                            {displayStatus}
                          </span>
                          {isAdmin &&
                            allowStatusChange &&
                            displayStatus === 'Menunggu' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(item, 'Disetujui')}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-blue-700"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onUpdateStatus(item, 'Ditolak')}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-rose-700"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            )}
                          {isAdmin &&
                            allowStatusChange &&
                            displayStatus === 'Disetujui' && (
                              <>
                                <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-amber-300 px-2.5 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-400">
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>
                                    {uploadingNotaId === item.id
                                      ? 'Upload...'
                                      : item.fotoNota
                                      ? 'Ganti Nota'
                                      : 'Upload Nota'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingNotaId === item.id}
                                    onChange={(e) => handleNotaFile(e, item)}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(item, 'Sudah Dibeli')
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#478A16] px-2.5 py-1 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Sudah Dibeli</span>
                                </button>
                              </>
                            )}
                          {isAdmin &&
                            allowStatusChange &&
                            displayStatus === 'Sudah Dibeli' &&
                            !item.fotoNota && (
                              <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-amber-200 px-2.5 py-1 text-xs font-extrabold text-slate-900 hover:bg-amber-300">
                                <Receipt className="h-3.5 w-3.5" />
                                <span>Susulkan Nota</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleNotaFile(e, item)}
                                  className="hidden"
                                />
                              </label>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

function cleanDriveFileToken(val: string, fallback: string): string {
  const parts = String(val || '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9-]/g, ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join('') : fallback;
}

interface PengajuanFormProps {
  existingItemNames?: string[];
  customColumns: CustomColumn[];
  backLabel?: string;
  onBack: () => void;
  onSubmitBatch: (items: PengajuanItem[]) => Promise<boolean>;
  onValidationError: (msg: string) => void;
}

export const PengajuanFormScreen: React.FC<PengajuanFormProps> = ({
  existingItemNames = [],
  customColumns,
  backLabel = 'Kembali',
  onBack,
  onSubmitBatch,
  onValidationError,
}) => {
  const pengColumns = customColumns.filter((c) => c.target === 'pengajuan');
  const initialSession = useMemo(() => loadAjukanBarangSession(), []);

  // State 8 kolom wajib berurutan dari atas ke bawah
  const [tanggal, setTanggal] = useState<string>(
    initialSession.tanggal || todayISO()
  );
  const [namaPetugas, setNamaPetugas] = useState<string>(
    initialSession.namaPetugas || ''
  );
  const [namaBarang, setNamaBarang] = useState<string>('');
  const [jumlahStr, setJumlahStr] = useState<string>('1');
  const [estimasiHargaStr, setEstimasiHargaStr] = useState<string>('');
  const [fotoBarang, setFotoBarang] = useState<string>('');
  const [fotoBarangInfo, setFotoBarangInfo] = useState<string>('');
  const [fotoShopee, setFotoShopee] = useState<string>('');
  const [fotoShopeeInfo, setFotoShopeeInfo] = useState<string>('');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  // Daftar barang sementara di form (persisten di localStorage sebelum submit final)
  const [stagedItems, setStagedItems] = useState<PengajuanItem[]>(
    initialSession.items || []
  );
  const [editingStagedId, setEditingStagedId] = useState<string | null>(null);
  const [showItemSuggestions, setShowItemSuggestions] = useState(false);

  // Popup konfirmasi / rekap sebelum submit final
  const [confirmItems, setConfirmItems] = useState<PengajuanItem[] | null>(null);
  const [submittingFinal, setSubmittingFinal] = useState(false);

  const formTopRef = useRef<HTMLDivElement | null>(null);

  // Persistensi sesi lokal setiap ada perubahan
  useEffect(() => {
    saveAjukanBarangSession({
      tanggal: tanggal || todayISO(),
      namaPetugas,
      items: stagedItems,
    });
  }, [tanggal, namaPetugas, stagedItems]);

  const jumlahNum = Number(jumlahStr || 0);
  const estimasiHargaNum = Number(estimasiHargaStr || 0);
  const jumlahHargaOtomatis =
    jumlahNum >= 1 && estimasiHargaNum > 0 ? jumlahNum * estimasiHargaNum : 0;

  const isTanggalValid = tanggal.trim() !== '';
  const isNamaPetugasValid = namaPetugas.trim() !== '';
  const isNamaBarangValid = namaBarang.trim() !== '';
  const isJumlahValid = jumlahStr.trim() !== '' && jumlahNum >= 1;
  const isHargaValid = estimasiHargaStr.trim() !== '' && estimasiHargaNum > 0;
  const isFotoBarangValid = fotoBarang.trim() !== '';
  const isFotoOnlineValid = fotoShopee.trim() !== '';

  const isCurrentItemComplete =
    isTanggalValid &&
    isNamaPetugasValid &&
    isNamaBarangValid &&
    isJumlahValid &&
    isHargaValid &&
    isFotoBarangValid &&
    isFotoOnlineValid;

  const hasPartialCurrentItem =
    namaBarang.trim() !== '' ||
    estimasiHargaStr.trim() !== '' ||
    fotoBarang.trim() !== '' ||
    fotoShopee.trim() !== '';

  const canUsulkanBarangLain = isCurrentItemComplete;

  const canSubmitUsulan =
    isTanggalValid &&
    isNamaPetugasValid &&
    (stagedItems.length === 0
      ? isCurrentItemComplete
      : !hasPartialCurrentItem || isCurrentItemComplete);

  const filteredSuggestions = useMemo(() => {
    const q = namaBarang.trim().toLowerCase();
    const unique = Array.from(
      new Set(existingItemNames.map((n) => n.trim()).filter(Boolean))
    );
    if (!q) return unique.slice(0, 8);
    return unique.filter((n) => n.toLowerCase().includes(q)).slice(0, 8);
  }, [existingItemNames, namaBarang]);

  const previewAutoFilename = useMemo(() => {
    const tglPart = tanggal || todayISO();
    const userPart = cleanDriveFileToken(namaPetugas, 'NamaPetugas');
    const itemPart = cleanDriveFileToken(namaBarang, 'NamaBarang');
    return `${tglPart}_${userPart}_${itemPart}`;
  }, [tanggal, namaPetugas, namaBarang]);

  const handleStrictNumericChange = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    setter(digitsOnly);
  };

  const handleStrictNumericKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      [
        'Backspace',
        'Delete',
        'Tab',
        'Escape',
        'Enter',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
      ].includes(e.key)
    ) {
      return;
    }
    if (!/^[0-9]$/.test(e.key)) {
      e.preventDefault();
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'barang' | 'shopee'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await compressImageFile(file, 900, 0.75, 320);
      const infoText = `Siap upload (${res.compressedSizeKB} KB)`;
      if (target === 'barang') {
        setFotoBarang(res.dataUrl);
        setFotoBarangInfo(infoText);
      } else {
        setFotoShopee(res.dataUrl);
        setFotoShopeeInfo(infoText);
      }
    } catch {
      onValidationError(
        'Foto gagal diproses. Pastikan memilih file gambar (JPG/PNG) yang valid.'
      );
    }
  };

  const clearCurrentItemFields = () => {
    setNamaBarang('');
    setJumlahStr('1');
    setEstimasiHargaStr('');
    setFotoBarang('');
    setFotoBarangInfo('');
    setFotoShopee('');
    setFotoShopeeInfo('');
    setCustomValues({});
    setEditingStagedId(null);
  };

  const buildCurrentItemPayload = (): PengajuanItem => ({
    id: editingStagedId || `peng_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tanggal: tanggal || todayISO(),
    namaPengaju: namaPetugas.trim(),
    namaBarang: namaBarang.trim(),
    jumlah: Number(jumlahStr),
    estimasiHarga: Number(estimasiHargaStr),
    jumlahHarga: Number(jumlahStr) * Number(estimasiHargaStr),
    description: '',
    fotoBarang,
    fotoShopee,
    fotoNota: '',
    status: 'Menunggu',
    customValues: { ...customValues },
  });

  const handleUsulkanBarangLain = () => {
    if (!canUsulkanBarangLain) return;
    const item = buildCurrentItemPayload();
    setStagedItems((prev) => {
      if (editingStagedId) {
        return prev.map((it) => (it.id === editingStagedId ? item : it));
      }
      return [...prev, item];
    });
    clearCurrentItemFields();
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleEditStagedItem = (item: PengajuanItem) => {
    setEditingStagedId(item.id);
    if (item.tanggal) setTanggal(item.tanggal);
    if (item.namaPengaju) setNamaPetugas(item.namaPengaju);
    setNamaBarang(item.namaBarang);
    setJumlahStr(String(Math.max(1, item.jumlah || 1)));
    setEstimasiHargaStr(item.estimasiHarga > 0 ? String(item.estimasiHarga) : '');
    setFotoBarang(item.fotoBarang || '');
    setFotoBarangInfo(item.fotoBarang ? 'Foto tersimpan' : '');
    setFotoShopee(item.fotoShopee || '');
    setFotoShopeeInfo(item.fotoShopee ? 'Foto tersimpan' : '');
    setCustomValues(item.customValues ? { ...item.customValues } : {});
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteStagedItem = (itemId: string) => {
    setStagedItems((prev) => prev.filter((it) => it.id !== itemId));
    if (editingStagedId === itemId) {
      clearCurrentItemFields();
    }
  };

  const handleOpenSubmitConfirmation = () => {
    if (!canSubmitUsulan) return;
    const cleanTgl = tanggal || todayISO();
    const cleanPetugas = namaPetugas.trim();

    let combined: PengajuanItem[] = stagedItems.map((it) => ({
      ...it,
      tanggal: cleanTgl,
      namaPengaju: cleanPetugas,
    }));

    if (isCurrentItemComplete) {
      const current = buildCurrentItemPayload();
      if (editingStagedId) {
        combined = combined.map((it) => (it.id === editingStagedId ? current : it));
      } else {
        combined.push(current);
      }
    }

    if (combined.length === 0) return;
    setConfirmItems(combined);
  };

  const handleConfirmFinalSubmit = async () => {
    if (!confirmItems || confirmItems.length === 0 || submittingFinal) return;
    setSubmittingFinal(true);
    const ok = await onSubmitBatch(confirmItems);
    setSubmittingFinal(false);
    if (ok) {
      setConfirmItems(null);
      setStagedItems([]);
      clearCurrentItemFields();
      clearAjukanBarangSession();
    }
  };

  const confirmGrandTotal = useMemo(() => {
    if (!confirmItems) return 0;
    return confirmItems.reduce((sum, it) => sum + Number(it.jumlahHarga || 0), 0);
  }, [confirmItems]);

  return (
    <div ref={formTopRef} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>
      </div>

      {/* DAFTAR BARANG SEMENTARA YANG SUDAH DIUSULKAN */}
      {stagedItems.length > 0 && (
        <section className="rounded-3xl border-2 border-[#478A16]/35 bg-[#EEF7E2] p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                Barang yang sudah diusulkan:{' '}
                {stagedItems
                  .map((it, i) => `${i + 1}. ${it.namaBarang} x ${it.jumlah}`)
                  .join(', ')}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-[#478A16]">
                Semua barang di bawah siap dikirim sekaligus saat menekan [SUBMIT USULAN].
              </p>
            </div>
            <span className="rounded-xl bg-[#478A16] px-3 py-1 text-xs font-extrabold text-white">
              {stagedItems.length} Barang
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {stagedItems.map((it, idx) => (
              <div
                key={it.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3 shadow-xs ${
                  editingStagedId === it.id
                    ? 'border-blue-500 ring-2 ring-blue-200'
                    : 'border-[#478A16]/20'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#478A16] text-xs font-extrabold text-white">
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-slate-900">
                      {it.namaBarang}{' '}
                      <span className="font-num text-[#478A16]">x {it.jumlah}</span>
                    </div>
                    <div className="font-num text-xs font-semibold text-slate-600">
                      {formatRupiah(it.estimasiHarga)} / pcs · Total:{' '}
                      <strong className="text-[#2B5B0C]">
                        {formatRupiah(it.jumlahHarga)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEditStagedItem(it)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-800 hover:bg-blue-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStagedItem(it.id)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FORM UTAMA AJUKAN BARANG (URUTAN KOLOM FIXED 1..8) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleOpenSubmitConfirmation();
        }}
        className="overflow-hidden rounded-3xl border border-[#478A16]/20 bg-white shadow-sm"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
        <div className="space-y-5 p-5 sm:p-8">
        {/* HEADER FORM: AJUKAN BARANG + LOGO NAI KECIL */}
        <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
          <div className="rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-1.5">
            <NaiTreeLogo size="sm" showText={false} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#2B5B0C] sm:text-2xl">
              AJUKAN BARANG
            </h1>
            <p className="text-xs font-semibold text-slate-600 sm:text-sm">
              Isi formulir dari atas ke bawah secara lengkap untuk mengusulkan pembelian barang.
            </p>
          </div>
        </div>

        {editingStagedId && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-900">
            <span>Sedang mengedit barang dari daftar usulan di atas.</span>
            <button
              type="button"
              onClick={clearCurrentItemFields}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-blue-700 shadow-xs"
            >
              Batal Edit
            </button>
          </div>
        )}

        {/* 1. TANGGAL PENGAJUAN */}
        <div>
          <label
            htmlFor="ajukan-tanggal"
            className="block text-sm font-extrabold text-slate-900 sm:text-base"
          >
            1. TANGGAL PENGAJUAN <span className="text-red-600">*</span>
          </label>
          <input
            id="ajukan-tanggal"
            type="date"
            required
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className="mt-1.5 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-base font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
          />
          {!isTanggalValid && (
            <p className="mt-1.5 text-xs font-bold text-red-600">
              Tanggal Pengajuan wajib diisi.
            </p>
          )}
        </div>

        {/* 2. NAMA PETUGAS */}
        <div>
          <label
            htmlFor="ajukan-petugas"
            className="block text-sm font-extrabold text-slate-900 sm:text-base"
          >
            2. NAMA PETUGAS <span className="text-red-600">*</span>
          </label>
          <input
            id="ajukan-petugas"
            type="text"
            required
            value={namaPetugas}
            onChange={(e) => setNamaPetugas(e.target.value)}
            placeholder="Ketik nama Anda (contoh: Hakiki)"
            className={`mt-1.5 min-h-[52px] w-full rounded-2xl border-2 px-4 text-base font-bold text-slate-900 focus:bg-white focus:outline-none ${
              !isNamaPetugasValid
                ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                : 'border-slate-300 bg-[#F7F9F4] focus:border-[#478A16]'
            }`}
          />
          {!isNamaPetugasValid && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-extrabold text-red-600 sm:text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Nama Petugas WAJIB diisi, tidak bisa dilewati.</span>
            </p>
          )}
        </div>

        {/* 3. NAMA BARANG */}
        <div className="relative">
          <label
            htmlFor="ajukan-barang"
            className="block text-sm font-extrabold text-slate-900 sm:text-base"
          >
            3. NAMA BARANG <span className="text-red-600">*</span>
          </label>
          <input
            id="ajukan-barang"
            type="text"
            required
            list="ajukan-barang-datalist"
            value={namaBarang}
            onFocus={() => setShowItemSuggestions(true)}
            onBlur={() => setTimeout(() => setShowItemSuggestions(false), 180)}
            onChange={(e) => {
              setNamaBarang(e.target.value);
              setShowItemSuggestions(true);
            }}
            placeholder="Contoh: Kipas Angin, Sapu, Ember"
            className="mt-1.5 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-base font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
          />
          <datalist id="ajukan-barang-datalist">
            {existingItemNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {showItemSuggestions && filteredSuggestions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {filteredSuggestions.map((itemOption) => (
                <button
                  key={itemOption}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setNamaBarang(itemOption);
                    setShowItemSuggestions(false);
                  }}
                  className="rounded-xl border border-[#478A16]/25 bg-[#EEF7E2] px-2.5 py-1 text-xs font-bold text-[#2B5B0C] hover:bg-[#D9EEBE]"
                >
                  {itemOption}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4. JUMLAH */}
        <div>
          <label
            htmlFor="ajukan-jumlah"
            className="block text-sm font-extrabold text-slate-900 sm:text-base"
          >
            4. JUMLAH <span className="text-red-600">*</span>
          </label>
          <input
            id="ajukan-jumlah"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            value={jumlahStr}
            onKeyDown={handleStrictNumericKeyDown}
            onChange={(e) => handleStrictNumericChange(e.target.value, setJumlahStr)}
            placeholder="Contoh: 2"
            className="font-num mt-1.5 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-xl font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
          />
          <p className="mt-1 text-xs font-semibold text-slate-500">
            Hanya angka, minimal 1 barang.
          </p>
        </div>

        {/* 5. ESTIMASI HARGA */}
        <div>
          <label
            htmlFor="ajukan-harga"
            className="block text-sm font-extrabold text-slate-900 sm:text-base"
          >
            5. ESTIMASI HARGA (Harga Satuan per 1 Barang){' '}
            <span className="text-red-600">*</span>
          </label>
          <input
            id="ajukan-harga"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            value={estimasiHargaStr}
            onKeyDown={handleStrictNumericKeyDown}
            onChange={(e) =>
              handleStrictNumericChange(e.target.value, setEstimasiHargaStr)
            }
            placeholder="Contoh: 150000"
            className="font-num mt-1.5 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-xl font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
          />
          <p className="font-num mt-1 text-xs font-bold text-[#478A16]">
            {estimasiHargaNum > 0
              ? `Harga satuan: ${formatRupiah(estimasiHargaNum)}`
              : 'Hanya ketik angka tanpa titik atau huruf (contoh: 150000).'}
          </p>
        </div>

        {/* 6. JUMLAH HARGA - OTOMATIS */}
        <div>
          <label
            htmlFor="ajukan-total-harga"
            className="block text-sm font-extrabold text-[#2B5B0C] sm:text-base"
          >
            6. JUMLAH HARGA (OTOMATIS)
          </label>
          <div className="mt-1.5 rounded-2xl border-2 border-[#478A16]/30 bg-[#EEF7E2] px-4 py-3.5">
            <input
              id="ajukan-total-harga"
              type="text"
              readOnly
              tabIndex={-1}
              value={formatRupiah(jumlahHargaOtomatis)}
              aria-label="Jumlah Harga Otomatis"
              className="font-num w-full cursor-not-allowed bg-transparent text-2xl font-extrabold text-[#2B5B0C] focus:outline-none"
            />
            <p className="font-num mt-0.5 text-xs font-bold text-[#478A16]">
              Otomatis: {jumlahNum || 0} x {formatRupiah(estimasiHargaNum)} ={' '}
              {formatRupiah(jumlahHargaOtomatis)}
            </p>
          </div>
        </div>

        {/* 7. FOTO BARANG */}
        <div className="rounded-2xl border-2 border-dashed border-[#478A16]/35 bg-[#F7F9F4] p-4">
          <div className="text-sm font-extrabold text-slate-900 sm:text-base">
            7. FOTO BARANG <span className="text-red-600">*</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Upload foto barang yang diajukan atau barang yang rusak (kamera / galeri).
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#478A16] px-4 py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[#2B5B0C]">
              <Camera className="h-5 w-5 shrink-0" />
              <span>Ambil Foto Kamera</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handlePhotoUpload(e, 'barang')}
                className="hidden"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#478A16] bg-white px-4 py-2.5 text-sm font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]">
              <ImageIcon className="h-5 w-5 shrink-0" />
              <span>Pilih dari Galeri</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, 'barang')}
                className="hidden"
              />
            </label>
          </div>

          {fotoBarang ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#478A16]/25 bg-white p-2.5">
              <img
                src={fotoBarang}
                alt="Preview Foto Barang"
                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-[#2B5B0C]">
                  Foto Barang Terlampir
                </div>
                <div className="truncate text-[11px] font-semibold text-slate-600">
                  Nama file Drive: {previewAutoFilename}.jpg
                </div>
                {fotoBarangInfo && (
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {fotoBarangInfo}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setFotoBarang('');
                  setFotoBarangInfo('');
                }}
                aria-label="Hapus foto barang"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs font-bold text-amber-800">
              Wajib lampirkan Foto Barang agar tombol submit aktif.
            </p>
          )}
        </div>

        {/* 8. FOTO BARANG DI TOKO ONLINE */}
        <div className="rounded-2xl border-2 border-dashed border-[#478A16]/35 bg-[#F7F9F4] p-4">
          <div className="text-sm font-extrabold text-slate-900 sm:text-base">
            8. FOTO BARANG DI TOKO ONLINE <span className="text-red-600">*</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Upload screenshot harga barang dari Shopee / Tokopedia / Lazada atau kamera.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-xs hover:bg-amber-500">
              <ImageIcon className="h-5 w-5 shrink-0" />
              <span>Upload Screenshot Toko</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, 'shopee')}
                className="hidden"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-amber-500 bg-white px-4 py-2.5 text-sm font-extrabold text-amber-900 hover:bg-amber-50">
              <Camera className="h-5 w-5 shrink-0" />
              <span>Ambil Foto Kamera</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handlePhotoUpload(e, 'shopee')}
                className="hidden"
              />
            </label>
          </div>

          {fotoShopee ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-amber-300 bg-white p-2.5">
              <img
                src={fotoShopee}
                alt="Preview Foto Toko Online"
                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-amber-900">
                  Foto Toko Online Terlampir
                </div>
                <div className="truncate text-[11px] font-semibold text-slate-600">
                  Nama file Drive: {previewAutoFilename}_ONLINE.jpg
                </div>
                {fotoShopeeInfo && (
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {fotoShopeeInfo}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setFotoShopee('');
                  setFotoShopeeInfo('');
                }}
                aria-label="Hapus foto toko online"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs font-bold text-amber-800">
              Wajib lampirkan Foto Barang di Toko Online agar tombol submit aktif.
            </p>
          )}
        </div>

        {/* Kolom tambahan opsional bila admin menambah kolom custom */}
        {pengColumns.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {pengColumns.map((col) => (
              <div key={col.id}>
                <label className="block text-sm font-bold text-slate-800">
                  {col.label}
                </label>
                <input
                  type="text"
                  value={customValues[col.id] || ''}
                  onChange={(e) =>
                    setCustomValues((prev) => ({
                      ...prev,
                      [col.id]: e.target.value,
                    }))
                  }
                  className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-sm font-semibold focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}

        {/* Pesan bantu jika ada barang setengah terisi */}
        {stagedItems.length > 0 && hasPartialCurrentItem && !isCurrentItemComplete && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950">
            <span>
              Lengkapi barang yang sedang diisi (termasuk kedua foto), atau kosongkan jika ingin langsung submit daftar barang di atas.
            </span>
            <button
              type="button"
              onClick={clearCurrentItemFields}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-amber-900 shadow-xs hover:bg-amber-100"
            >
              Kosongkan Isian Ini
            </button>
          </div>
        )}

        {/* 2 TOMBOL UTAMA DI BAWAH FORM */}
        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canUsulkanBarangLain}
            onClick={handleUsulkanBarangLain}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#8A22A7]/40 bg-[#F5EDFD] px-5 py-3 text-sm font-extrabold text-[#681882] transition-colors hover:bg-[#EBDCF9] disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 sm:text-base"
          >
            <Plus className="h-5 w-5 shrink-0" strokeWidth={2.5} />
            <span>{editingStagedId ? 'SIMPAN PERUBAHAN BARANG' : 'USULKAN BARANG LAIN'}</span>
          </button>

          <button
            type="button"
            disabled={!canSubmitUsulan}
            onClick={handleOpenSubmitConfirmation}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#478A16] to-[#7B219F] px-5 py-3 text-sm font-extrabold text-white shadow-md transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 disabled:shadow-none sm:text-base"
          >
            <Send className="h-5 w-5 shrink-0" />
            <span>
              SUBMIT USULAN
              {stagedItems.length > 0
                ? ` (${stagedItems.length + (isCurrentItemComplete ? 1 : 0)})`
                : ''}
            </span>
          </button>
        </div>
        </div>
      </form>

      {/* POP-UP KONFIRMASI / REKAP SEBELUM UPLOAD KE SPREADSHEET */}
      {confirmItems && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Pengajuan Barang"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-5"
        >
          <div className="animate-pop-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#3B7712] via-[#478A16] to-[#7B219F] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-white p-1">
                  <NaiTreeLogo size="sm" showText={false} />
                </div>
                <div>
                  <h2 className="text-base font-extrabold sm:text-lg">
                    Konfirmasi &amp; Rekap Usulan Barang
                  </h2>
                  <p className="text-xs text-[#EEF7E2]">
                    Periksa kembali seluruh usulan sebelum dikirim ke Google Spreadsheet &amp; Drive.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingFinal}
                onClick={() => setConfirmItems(null)}
                aria-label="Tutup popup"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-3.5 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Tanggal Pengajuan
                  </div>
                  <div className="font-num text-sm font-extrabold text-slate-900">
                    {confirmItems[0]?.tanggal || tanggal}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Nama Petugas
                  </div>
                  <div className="text-sm font-extrabold text-[#2B5B0C]">
                    {confirmItems[0]?.namaPengaju || namaPetugas}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#478A16] text-white">
                      <th className="px-3 py-2.5">Nama Barang</th>
                      <th className="px-3 py-2.5 text-right">Jumlah</th>
                      <th className="px-3 py-2.5 text-right">Est. Harga</th>
                      <th className="px-3 py-2.5 text-right">Jumlah Harga</th>
                      <th className="px-3 py-2.5 text-center">Foto Barang</th>
                      <th className="px-3 py-2.5 text-center">Foto Toko Online</th>
                    </tr>
                  </thead>
                  <tbody>
                    {confirmItems.map((it, idx) => (
                      <tr
                        key={it.id}
                        className={`border-t border-slate-200 ${
                          idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-extrabold text-slate-900">
                          {idx + 1}. {it.namaBarang}
                        </td>
                        <td className="font-num px-3 py-2.5 text-right font-bold text-slate-900">
                          {it.jumlah}
                        </td>
                        <td className="font-num px-3 py-2.5 text-right text-slate-700">
                          {formatRupiah(it.estimasiHarga)}
                        </td>
                        <td className="font-num px-3 py-2.5 text-right font-extrabold text-[#2B5B0C]">
                          {formatRupiah(it.jumlahHarga)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {it.fotoBarang ? (
                            <img
                              src={it.fotoBarang}
                              alt={`Foto ${it.namaBarang}`}
                              className="mx-auto h-12 w-12 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {it.fotoShopee ? (
                            <img
                              src={it.fotoShopee}
                              alt={`Harga Online ${it.namaBarang}`}
                              className="mx-auto h-12 w-12 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-[#2B5B0C] to-[#681882] px-5 py-4 text-white">
                <div className="text-sm font-bold text-[#EEF7E2]">
                  Total Jumlah Harga Semua Barang ({confirmItems.length} barang)
                </div>
                <div className="font-num text-xl font-extrabold sm:text-2xl">
                  {formatRupiah(confirmGrandTotal)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-[#F7F9F4] p-4 sm:grid-cols-2">
              <button
                type="button"
                disabled={submittingFinal}
                onClick={() => setConfirmItems(null)}
                className="flex min-h-[50px] items-center justify-center rounded-2xl border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-extrabold text-slate-800 hover:bg-slate-100 disabled:opacity-50 sm:text-base"
              >
                BATAL / CEK LAGI
              </button>
              <button
                type="button"
                disabled={submittingFinal}
                onClick={handleConfirmFinalSubmit}
                className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 py-2.5 text-sm font-extrabold text-white shadow-md hover:bg-[#2B5B0C] disabled:opacity-60 sm:text-base"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>
                  {submittingFinal ? 'MENGIRIM KE SPREADSHEET...' : 'YA, SUBMIT'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
