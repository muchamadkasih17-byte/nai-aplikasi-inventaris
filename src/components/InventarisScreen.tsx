import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Columns3,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { CustomColumn, InventarisItem } from '../types';
import { todayISO } from '../services/storageService';

type InventarisFilter = 'Semua' | 'Baik' | 'Kurang' | 'Buruk' | 'Stock Habis';

const DEFAULT_GROUP = 'Pelayanan Residen/Klien';

const GROUP_HEADER_STYLES = [
  'bg-[#D6EAF8] text-[#154360] border-[#85C1E9]',
  'bg-[#D5F5E3] text-[#145A32] border-[#82E0AA]',
  'bg-[#FCF3CF] text-[#7D6608] border-[#F7DC6F]',
  'bg-[#EBDEF0] text-[#4A235A] border-[#C39BD3]',
  'bg-[#FDEBD0] text-[#784212] border-[#F8C471]',
];

interface InventarisListProps {
  items: InventarisItem[];
  customColumns: CustomColumn[];
  rooms?: string[];
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onAddNew: () => void;
  onEdit: (item: InventarisItem) => void;
  onDelete: (item: InventarisItem) => void;
  onAddColumn: () => void;
}

export const InventarisListScreen: React.FC<InventarisListProps> = ({
  items,
  customColumns,
  rooms = [],
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onSyncSheet,
  onAddNew,
  onEdit,
  onDelete,
  onAddColumn,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InventarisFilter>('Semua');
  const [syncing, setSyncing] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] =
    useState<InventarisItem | null>(null);

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const invColumns = customColumns.filter((c) => c.target === 'inventaris');

  // Ringkasan otomatis: [Total Barang] [Total Baik] [Total Buruk]
  const summary = useMemo(() => {
    const totalBarang = items.length;
    const totalBaik = items.reduce((sum, it) => sum + Number(it.baik || 0), 0);
    const totalBuruk = items.reduce((sum, it) => sum + Number(it.buruk || 0), 0);
    const countBaik = items.filter(
      (it) => it.baik > 0 && it.kurang === 0 && it.buruk === 0
    ).length;
    const countKurang = items.filter((it) => it.kurang > 0).length;
    const countBuruk = items.filter((it) => it.buruk > 0).length;
    const countHabis = items.filter((it) => Number(it.stock || 0) === 0).length;
    return {
      totalBarang,
      totalBaik,
      totalBuruk,
      countBaik,
      countKurang,
      countBuruk,
      countHabis,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const matchSearch =
        !q ||
        it.namaBarang.toLowerCase().includes(q) ||
        (it.kelompok || DEFAULT_GROUP).toLowerCase().includes(q);
      if (!matchSearch) return false;

      if (statusFilter === 'Baik') {
        return it.baik > 0 && it.kurang === 0 && it.buruk === 0;
      }
      if (statusFilter === 'Kurang') {
        return it.kurang > 0;
      }
      if (statusFilter === 'Buruk') {
        return it.buruk > 0;
      }
      if (statusFilter === 'Stock Habis') {
        return Number(it.stock || 0) === 0;
      }
      return true;
    });
  }, [items, search, statusFilter]);

  // Kelompokkan berdasarkan kelompok seperti di Spreadsheet: "Pelayanan Residen/Klien", "Kamar 1", "Kamar 2", dll
  const groupedItems = useMemo(() => {
    const map = new Map<string, InventarisItem[]>();
    filtered.forEach((it) => {
      const grp = (it.kelompok || '').trim() || DEFAULT_GROUP;
      const list = map.get(grp) || [];
      list.push(it);
      map.set(grp, list);
    });

    const preferredOrder = [DEFAULT_GROUP, ...rooms];
    const entries = Array.from(map.entries());
    entries.sort(([a], [b]) => {
      const idxA = preferredOrder.findIndex(
        (p) => p.toLowerCase() === a.toLowerCase()
      );
      const idxB = preferredOrder.findIndex(
        (p) => p.toLowerCase() === b.toLowerCase()
      );
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b, 'id');
    });
    return entries;
  }, [filtered, rooms]);

  // Jumlah total kolom untuk colspan baris judul kelompok
  const totalTableCols = 11 + invColumns.length + (isAdmin ? 1 : 0);

  return (
    <div className="space-y-5">
      {/* Baris Kembali & Tombol Tambah (Besar dan Jelas) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-3">
          {onSyncSheet && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-[#1A5276] px-5 py-3 text-base font-extrabold text-white hover:bg-blue-900 disabled:opacity-60"
            >
              <RefreshCw className={`h-5 w-5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'SINKRON...' : 'Sinkronkan Sheet'}</span>
            </button>
          )}

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onAddColumn}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-blue-100 px-5 py-3 text-base font-extrabold text-blue-900 hover:bg-blue-200"
              >
                <Columns3 className="h-5 w-5" />
                <span>+ TAMBAH KOLOM BARU</span>
              </button>

              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-base font-extrabold text-white hover:bg-emerald-700"
              >
                <Plus className="h-5 w-5" strokeWidth={2.5} />
                <span>+ TAMBAH BARANG BARU</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Header, 3 Kotak Ringkasan, Search Box & Filter Cepat */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Menu 1: Inventaris Total (Tabel Seperti Spreadsheet)
            </h1>
            <p className="mt-1 text-base text-slate-600">
              {isAdmin
                ? 'Data di tabel ini langsung sinkron dengan Google Spreadsheet. Total Stock = Baik + Kurang + Buruk.'
                : 'Mode Staff: tampilan sama persis dengan Spreadsheet. Hanya Admin yang bisa mengubah data.'}
            </p>
          </div>

          {/* 3 Kotak Ringkasan Kecil: [Total Barang] [Total Baik] [Total Buruk] */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:min-w-[360px]">
            <div className="rounded-2xl border-2 border-blue-200 bg-[#AED6F1]/50 px-3 py-2.5 text-center">
              <div className="text-xs font-bold text-slate-700 sm:text-sm">
                Total Barang
              </div>
              <div className="font-num text-2xl font-extrabold text-[#1A5276] sm:text-3xl">
                {summary.totalBarang}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-emerald-300 bg-[#58D68D]/35 px-3 py-2.5 text-center">
              <div className="text-xs font-bold text-emerald-950 sm:text-sm">
                Total Baik
              </div>
              <div className="font-num text-2xl font-extrabold text-[#1E8449] sm:text-3xl">
                {summary.totalBaik}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-rose-300 bg-[#FADBD8] px-3 py-2.5 text-center">
              <div className="text-xs font-bold text-rose-950 sm:text-sm">
                Total Buruk
              </div>
              <div className="font-num text-2xl font-extrabold text-[#C0392B] sm:text-3xl">
                {summary.totalBuruk}
              </div>
            </div>
          </div>
        </div>

        {/* Search Box & Filter Cepat */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:max-w-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔍 Cari di Inventaris..."
              aria-label="Cari di Inventaris"
              className="min-h-[52px] w-full rounded-2xl border-2 border-[#1A5276] bg-slate-50 px-4 text-base font-semibold text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'Semua', label: `Semua (${items.length})` },
                { key: 'Baik', label: `Baik (${summary.countBaik})` },
                { key: 'Kurang', label: `Kurang (${summary.countKurang})` },
                { key: 'Buruk', label: `Buruk (${summary.countBuruk})` },
                { key: 'Stock Habis', label: `Stock Habis (${summary.countHabis})` },
              ] as const
            ).map((f) => {
              const active = statusFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`min-h-[44px] rounded-xl border-2 px-3.5 py-2 text-sm font-extrabold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#1A5276] bg-[#1A5276] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* VERSI HP (LAYAR KECIL): 1 BARANG = 1 KARTU, TANPA SCROLL KIRI-KANAN */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-xl font-bold text-slate-800">
            {items.length === 0
              ? 'Belum ada data, silakan tambah dulu ya'
              : 'Belum ada barang yang cocok dengan pencarian atau filter.'}
          </p>
          {isAdmin && (
            <p className="mt-2 text-base text-slate-600">
              Tekan tombol hijau &ldquo;+ TAMBAH BARANG BARU&rdquo; di atas untuk mulai mencatat barang.
            </p>
          )}
        </div>
      ) : (
        <>
          <section className="space-y-5 md:hidden">
            {groupedItems.map(([groupName, groupRows], groupIdx) => {
              const groupHeaderClass =
                GROUP_HEADER_STYLES[groupIdx % GROUP_HEADER_STYLES.length];

              return (
                <div key={groupName} className="space-y-3">
                  <div
                    className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-base font-extrabold ${groupHeaderClass}`}
                  >
                    <span>{groupName}</span>
                    <span className="font-num rounded-lg bg-white/80 px-2.5 py-0.5 text-xs font-extrabold text-slate-800">
                      {groupRows.length} barang
                    </span>
                  </div>

                  <div className="space-y-3">
                    {groupRows.map((item) => {
                      const totalStock =
                        Number(item.baik || 0) +
                        Number(item.kurang || 0) +
                        Number(item.buruk || 0);
                      const hasBuruk = Number(item.buruk || 0) > 0;
                      const isStockHabis = Number(item.stock || 0) === 0;

                      return (
                        <article
                          key={item.id}
                          className={`overflow-hidden rounded-2xl border-2 shadow-sm ${
                            hasBuruk
                              ? 'border-rose-300 bg-[#FADBD8]/50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          {/* Nama Barang (#AED6F1) + Total Stock (#1E8449) */}
                          <div className="flex items-stretch justify-between border-b border-slate-200">
                            <div className="flex flex-1 items-center gap-2 bg-[#AED6F1] px-4 py-3">
                              <span className="text-lg font-extrabold text-slate-950">
                                {item.namaBarang}
                              </span>
                              {hasBuruk && (
                                <AlertCircle
                                  className="h-5 w-5 shrink-0 text-rose-700"
                                  aria-label="Ada barang kondisi buruk"
                                />
                              )}
                            </div>
                            <div className="flex min-w-[92px] flex-col items-center justify-center bg-[#1E8449] px-3 py-2 text-white">
                              <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-100">
                                Total
                              </span>
                              <span className="font-num text-2xl font-extrabold leading-tight">
                                {totalStock}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-3 p-4">
                            {/* Baris Stock & Kondisi */}
                            <div className="grid grid-cols-4 gap-2 text-center">
                              <div
                                className={`rounded-xl border border-slate-200 px-2 py-2 ${
                                  isStockHabis
                                    ? 'bg-[#DC2626] text-white'
                                    : 'bg-[#FAD7A0] text-slate-950'
                                }`}
                              >
                                <div className="text-[11px] font-bold">Stock</div>
                                <div className="font-num text-lg font-extrabold">
                                  {isStockHabis ? 'HABIS' : item.stock}
                                </div>
                              </div>

                              <div className="rounded-xl border border-slate-200 bg-[#58D68D] px-2 py-2 text-slate-950">
                                <div className="text-[11px] font-bold">Baik</div>
                                <div className="font-num text-lg font-extrabold">
                                  {item.baik}
                                </div>
                              </div>

                              <div className="rounded-xl border border-slate-200 bg-[#F4D03F] px-2 py-2 text-slate-950">
                                <div className="text-[11px] font-bold">Kurang</div>
                                <div className="font-num text-lg font-extrabold">
                                  {item.kurang}
                                </div>
                              </div>

                              <div className="rounded-xl border border-slate-200 bg-[#EC7063] px-2 py-2 text-white">
                                <div className="text-[11px] font-bold">Buruk</div>
                                <div className="font-num text-lg font-extrabold">
                                  {item.buruk}
                                </div>
                              </div>
                            </div>

                            {/* Tombol Edit & Hapus Besar — Hanya Mode Admin */}
                            {isAdmin && (
                              <div className="grid grid-cols-2 gap-2.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => onEdit(item)}
                                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-base font-extrabold text-white hover:bg-blue-700"
                                >
                                  <Pencil className="h-4 w-4" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteItem(item)}
                                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-base font-extrabold text-white hover:bg-rose-700"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* VERSI LAPTOP (LAYAR BESAR): TABEL SPREADSHEET INVENTARIS TOTAL LENGKAP */}
          <section className="hidden space-y-2 md:block">
            <div className="overflow-x-auto rounded-2xl border border-slate-300 bg-white shadow-sm">
              <table className="w-full min-w-[980px] border-collapse text-sm sm:text-base">
                <thead>
                  <tr className="bg-[#1A5276] text-center font-bold text-white">
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Inspection Date
                    </th>
                    <th className="sticky left-0 z-20 min-w-[130px] border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap shadow-[3px_0_6px_-2px_rgba(15,23,42,0.28)]">
                      Nama Barang
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Stock
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Tanggal Masuk
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      In
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Tanggal Keluar
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Out
                    </th>
                    {invColumns.map((col) => (
                      <th
                        key={col.id}
                        className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap"
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Baik
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Kurang
                    </th>
                    <th className="border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap">
                      Buruk
                    </th>
                    <th
                      className={`sticky z-20 w-[86px] min-w-[86px] border border-[#0F3D5E] bg-[#1A5276] px-3 py-3.5 text-center font-bold whitespace-nowrap shadow-[-3px_0_6px_-2px_rgba(15,23,42,0.28)] ${
                        isAdmin ? 'right-[184px]' : 'right-0'
                      }`}
                    >
                      Total Stock
                    </th>
                    {isAdmin && (
                      <th className="sticky right-0 z-20 w-[184px] min-w-[184px] border border-[#0F3D5E] bg-[#1A5276] px-2 py-3.5 text-center font-bold whitespace-nowrap">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {groupedItems.map(([groupName, groupRows], groupIdx) => {
                    const groupHeaderClass =
                      GROUP_HEADER_STYLES[groupIdx % GROUP_HEADER_STYLES.length];

                    return (
                      <React.Fragment key={groupName}>
                        {/* Baris Judul Kelompok Berwarna seperti di Spreadsheet */}
                        <tr className={`border-y-2 ${groupHeaderClass}`}>
                          <td
                            colSpan={totalTableCols}
                            className={`border border-slate-300 px-3 py-2.5 text-left text-base font-extrabold ${groupHeaderClass}`}
                          >
                            <div className="sticky left-3 inline-flex items-center gap-2">
                              <span>{groupName}</span>
                              <span className="font-num rounded-lg bg-white/75 px-2 py-0.5 text-xs font-extrabold text-slate-800">
                                {groupRows.length} barang
                              </span>
                            </div>
                          </td>
                        </tr>

                        {groupRows.map((item, rIdx) => {
                          const totalStock =
                            Number(item.baik || 0) +
                            Number(item.kurang || 0) +
                            Number(item.buruk || 0);
                          const hasBuruk = Number(item.buruk || 0) > 0;
                          const isStockHabis = Number(item.stock || 0) === 0;
                          const baseRowBg = hasBuruk
                            ? 'bg-[#FADBD8]'
                            : rIdx % 2 === 0
                            ? 'bg-white'
                            : 'bg-[#F8F9FA]';

                          return (
                            <tr
                              key={item.id}
                              className={`${baseRowBg} transition-colors`}
                            >
                              {/* 1. Inspection Date */}
                              <td
                                className={`border border-slate-300 px-3 py-3 text-center font-medium text-slate-800 whitespace-nowrap ${baseRowBg}`}
                              >
                                {item.inspectionDate || '-'}
                              </td>

                              {/* 2. Nama Barang (Freeze / Sticky Kiri + Biru Muda #AED6F1) */}
                              <td className="sticky left-0 z-10 min-w-[130px] max-w-[180px] border border-slate-300 bg-[#AED6F1] px-3 py-3 text-left font-extrabold text-slate-950 shadow-[3px_0_6px_-2px_rgba(15,23,42,0.18)]">
                                <div className="flex items-center gap-1.5">
                                  <span className="break-words">{item.namaBarang}</span>
                                  {hasBuruk && (
                                    <AlertCircle
                                      className="h-4 w-4 shrink-0 text-rose-700"
                                      aria-label="Ada barang kondisi buruk"
                                    />
                                  )}
                                </div>
                              </td>

                              {/* 3. Stock (Oranye Muda #FAD7A0, jika 0 = Merah "HABIS") */}
                              <td
                                className={`font-num border border-slate-300 px-3 py-3 text-center whitespace-nowrap ${
                                  isStockHabis
                                    ? 'bg-[#DC2626] font-extrabold text-white'
                                    : 'bg-[#FAD7A0] font-bold text-slate-950'
                                }`}
                              >
                                {isStockHabis ? 'HABIS' : item.stock}
                              </td>

                              {/* 4. Tanggal Masuk */}
                              <td
                                className={`border border-slate-300 px-3 py-3 text-center font-medium text-slate-800 whitespace-nowrap ${baseRowBg}`}
                              >
                                {item.tanggalMasuk || '-'}
                              </td>

                              {/* 5. In */}
                              <td
                                className={`font-num border border-slate-300 px-3 py-3 text-center font-semibold text-slate-900 whitespace-nowrap ${baseRowBg}`}
                              >
                                {item.qtyIn}
                              </td>

                              {/* 6. Tanggal Keluar */}
                              <td
                                className={`border border-slate-300 px-3 py-3 text-center font-medium text-slate-800 whitespace-nowrap ${baseRowBg}`}
                              >
                                {item.tanggalKeluar || '-'}
                              </td>

                              {/* 7. Out */}
                              <td
                                className={`font-num border border-slate-300 px-3 py-3 text-center font-semibold text-slate-900 whitespace-nowrap ${baseRowBg}`}
                              >
                                {item.qtyOut}
                              </td>

                              {/* Kolom Tambahan Dinamis */}
                              {invColumns.map((col) => (
                                <td
                                  key={col.id}
                                  className={`border border-slate-300 px-3 py-3 text-left font-medium text-slate-900 whitespace-nowrap ${baseRowBg}`}
                                >
                                  {item.customValues?.[col.id] || '-'}
                                </td>
                              ))}

                              {/* 8. Baik (#58D68D) */}
                              <td className="font-num border border-slate-300 bg-[#58D68D] px-3 py-3 text-center font-extrabold text-slate-950 whitespace-nowrap">
                                {item.baik}
                              </td>

                              {/* 9. Kurang (#F4D03F) */}
                              <td className="font-num border border-slate-300 bg-[#F4D03F] px-3 py-3 text-center font-extrabold text-slate-950 whitespace-nowrap">
                                {item.kurang}
                              </td>

                              {/* 10. Buruk (#EC7063 tulisan putih) */}
                              <td className="font-num border border-slate-300 bg-[#EC7063] px-3 py-3 text-center font-extrabold text-white whitespace-nowrap">
                                {item.buruk}
                              </td>

                              {/* 11. Total Stock (Freeze / Sticky Kanan + Hijau Tua #1E8449, putih, tebal, lebih besar) */}
                              <td
                                className={`font-num sticky z-10 w-[86px] min-w-[86px] border border-slate-300 bg-[#1E8449] px-3 py-3 text-center text-xl font-extrabold text-white whitespace-nowrap shadow-[-3px_0_6px_-2px_rgba(15,23,42,0.18)] ${
                                  isAdmin ? 'right-[184px]' : 'right-0'
                                }`}
                              >
                                {totalStock}
                              </td>

                              {/* Tombol Edit & Hapus Besar — Hanya di Mode Admin */}
                              {isAdmin && (
                                <td
                                  className={`sticky right-0 z-10 w-[184px] min-w-[184px] border border-slate-300 px-2 py-2 ${baseRowBg}`}
                                >
                                  <div className="flex flex-row gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onEdit(item)}
                                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-extrabold text-white hover:bg-blue-700"
                                    >
                                      <Pencil className="h-4 w-4 shrink-0" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteItem(item)}
                                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-sm font-extrabold text-white hover:bg-rose-700"
                                    >
                                      <Trash2 className="h-4 w-4 shrink-0" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Keterangan Warna Spreadsheet */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs font-bold text-slate-700 sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#AED6F1]" />
          <span>Nama Barang</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#FAD7A0]" />
          <span>Stock</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#DC2626]" />
          <span>Stock = 0 (HABIS)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#58D68D]" />
          <span>Baik</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#F4D03F]" />
          <span>Kurang</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#EC7063]" />
          <span>Buruk</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-[#1E8449]" />
          <span>Total Stock</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded border border-rose-300 bg-[#FADBD8]" />
          <span>Peringatan (Buruk &gt; 0)</span>
        </span>
      </div>

      {/* Dialog Konfirmasi Hapus */}
      {isAdmin && confirmDeleteItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <Trash2 className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-2xl font-extrabold text-slate-900">
              Hapus Barang Ini?
            </h3>
            <p className="mt-2 text-base text-slate-600">
              Barang{' '}
              <strong className="text-slate-900">
                {confirmDeleteItem.namaBarang}
              </strong>{' '}
              akan dihapus dari daftar dan dari Google Spreadsheet.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[52px] rounded-2xl bg-slate-100 px-4 py-3 text-base font-bold text-slate-800 hover:bg-slate-200"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(confirmDeleteItem);
                  setConfirmDeleteItem(null);
                }}
                className="min-h-[52px] rounded-2xl bg-rose-600 px-4 py-3 text-base font-bold text-white hover:bg-rose-700"
              >
                YA, HAPUS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface InventarisFormProps {
  initialItem: InventarisItem | null;
  nextNomor: number;
  customColumns: CustomColumn[];
  rooms?: string[];
  backLabel?: string;
  onBack: () => void;
  onSave: (item: InventarisItem) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const InventarisFormScreen: React.FC<InventarisFormProps> = ({
  initialItem,
  nextNomor,
  customColumns,
  rooms = [],
  backLabel = 'Kembali ke Daftar Barang',
  onBack,
  onSave,
  onValidationError,
}) => {
  const today = todayISO();
  const invColumns = customColumns.filter((c) => c.target === 'inventaris');
  const groupChoices = Array.from(new Set([DEFAULT_GROUP, ...rooms]));

  const [kelompok, setKelompok] = useState(
    initialItem?.kelompok?.trim() || DEFAULT_GROUP
  );
  const [namaBarang, setNamaBarang] = useState(initialItem?.namaBarang ?? '');
  const [inspectionDate, setInspectionDate] = useState(
    initialItem?.inspectionDate ?? today
  );
  const [stock, setStock] = useState<number>(initialItem?.stock ?? 0);
  const [tanggalMasuk, setTanggalMasuk] = useState(
    initialItem?.tanggalMasuk ?? today
  );
  const [qtyIn, setQtyIn] = useState<number>(initialItem?.qtyIn ?? 0);
  const [tanggalKeluar, setTanggalKeluar] = useState(
    initialItem?.tanggalKeluar ?? ''
  );
  const [qtyOut, setQtyOut] = useState<number>(initialItem?.qtyOut ?? 0);
  const [baik, setBaik] = useState<number>(initialItem?.baik ?? 0);
  const [kurang, setKurang] = useState<number>(initialItem?.kurang ?? 0);
  const [buruk, setBuruk] = useState<number>(initialItem?.buruk ?? 0);
  const [customValues, setCustomValues] = useState<Record<string, string>>(
    initialItem?.customValues ?? {}
  );
  const [saving, setSaving] = useState(false);

  const totalStock =
    Number(baik || 0) + Number(kurang || 0) + Number(buruk || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBarang.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }

    setSaving(true);
    const payload: InventarisItem = {
      id: initialItem?.id ?? `inv-${Date.now()}`,
      nomor: initialItem?.nomor ?? nextNomor,
      kelompok: kelompok.trim() || DEFAULT_GROUP,
      inspectionDate,
      namaBarang: namaBarang.trim(),
      stock: Number(stock || 0),
      tanggalMasuk,
      qtyIn: Number(qtyIn || 0),
      tanggalKeluar,
      qtyOut: Number(qtyOut || 0),
      baik: Number(baik || 0),
      kurang: Number(kurang || 0),
      buruk: Number(buruk || 0),
      totalStock,
      customValues,
    };
    await onSave(payload);
    setSaving(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
      >
        <ArrowLeft className="h-5 w-5" />
        <span>{backLabel}</span>
      </button>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {initialItem ? 'Edit Data Barang' : 'Tambah Barang Baru'}
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Isi kotak di bawah dengan jelas, lalu tekan tombol hijau Simpan di paling bawah.
          </p>
        </div>

        {/* Kelompok di Tabel */}
        <div>
          <label className="block text-base font-bold text-slate-800">
            Kelompok / Bagian
          </label>
          <select
            value={groupChoices.includes(kelompok) ? kelompok : '__custom__'}
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                setKelompok(e.target.value);
              }
            }}
            className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {groupChoices.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {/* Nama Barang & Tanggal Cek */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-base font-bold text-slate-800">
              Nama Barang *
            </label>
            <input
              type="text"
              value={namaBarang}
              onChange={(e) => setNamaBarang(e.target.value)}
              placeholder="Contoh: Kasur Busa, Lemari, Kipas Angin"
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-4 text-lg font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Tanggal Cek (Inspection Date)
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Stock & Barang Masuk / Keluar */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Stock Gudang
            </label>
            <input
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-amber-200 bg-amber-50/60 px-4 text-xl font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Jumlah Masuk (In)
            </label>
            <input
              type="number"
              min={0}
              value={qtyIn}
              onChange={(e) => setQtyIn(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Tanggal Masuk
            </label>
            <input
              type="date"
              value={tanggalMasuk}
              onChange={(e) => setTanggalMasuk(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Jumlah Keluar (Out)
            </label>
            <input
              type="number"
              min={0}
              value={qtyOut}
              onChange={(e) => setQtyOut(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-base font-bold text-slate-800">
              Tanggal Keluar (isi jika ada barang keluar)
            </label>
            <input
              type="date"
              value={tanggalKeluar}
              onChange={(e) => setTanggalKeluar(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Kondisi Baik, Kurang, Buruk */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="text-lg font-extrabold text-slate-900">
            Kondisi Barang di Lapangan
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-base font-bold text-emerald-900">
                Kondisi Baik
              </label>
              <input
                type="number"
                min={0}
                value={baik}
                onChange={(e) => setBaik(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 text-2xl font-extrabold text-emerald-950 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-orange-900">
                Kondisi Kurang
              </label>
              <input
                type="number"
                min={0}
                value={kurang}
                onChange={(e) => setKurang(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-orange-300 bg-orange-50 px-4 text-2xl font-extrabold text-orange-950 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-rose-900">
                Kondisi Buruk
              </label>
              <input
                type="number"
                min={0}
                value={buruk}
                onChange={(e) => setBuruk(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 text-2xl font-extrabold text-rose-950 focus:border-rose-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-2xl bg-emerald-700 px-6 py-4 text-white">
            <span className="text-lg font-bold">
              Total Stock Otomatis (Baik + Kurang + Buruk)
            </span>
            <span className="font-num text-3xl font-extrabold">
              {totalStock}
            </span>
          </div>
        </div>

        {/* Kolom Tambahan Dinamis */}
        {invColumns.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              Kolom Tambahan
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {invColumns.map((col) => (
                <div key={col.id}>
                  <label className="block text-base font-bold text-slate-800">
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
                    placeholder={`Isi ${col.label}...`}
                    className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-extrabold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-6 w-6" />
          <span>{saving ? 'SEDANG MENYIMPAN...' : 'SIMPAN DATA BARANG'}</span>
        </button>
      </form>
    </div>
  );
};
