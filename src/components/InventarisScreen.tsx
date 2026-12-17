import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CloudUpload,
  Columns3,
  HardDrive,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { CustomColumn, InventarisItem } from '../types';
import {
  loadSharedDailyOperator,
  saveSharedDailyOperator,
  todayISO,
} from '../services/storageService';
import { RoomChartSeries, RoomDiagramWidget } from './RoomDiagramWidget';

type InventarisFilter = 'Semua' | 'Baik' | 'Kurang' | 'Buruk' | 'Stock Habis';

const DEFAULT_GROUP = 'Pelayanan Residen/Klien';

const GROUP_HEADER_STYLES = [
  'bg-[#D6EAF8] text-[#4B0A59] border-[#85C1E9]',
  'bg-[#D5F5E3] text-[#145A32] border-[#82E0AA]',
  'bg-[#FCF3CF] text-[#7D6608] border-[#F7DC6F]',
  'bg-[#EBDEF0] text-[#4A235A] border-[#C39BD3]',
  'bg-[#FDEBD0] text-[#784212] border-[#F8C471]',
];

interface InventarisListProps {
  items: InventarisItem[];
  draftItems?: InventarisItem[];
  customColumns: CustomColumn[];
  rooms?: string[];
  hasRoomSourceData?: boolean;
  isAdmin: boolean;
  showSummary?: boolean;
  showDiagram?: boolean;
  showStockCols?: boolean;
  backLabel?: string;
  onBack: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onPromoteRoomsToInventaris?: () => Promise<void>;
  onAddNew: () => void;
  onEdit: (item: InventarisItem) => void;
  onDelete: (item: InventarisItem) => void;
  onRemoveDraft?: (itemId: string) => void;
  onUploadDrafts?: () => Promise<boolean>;
  onAddColumn: () => void;
}

export const InventarisListScreen: React.FC<InventarisListProps> = ({
  items,
  draftItems = [],
  customColumns,
  rooms = [],
  hasRoomSourceData = false,
  isAdmin,
  showSummary = true,
  showDiagram = true,
  showStockCols = true,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onSyncSheet,
  onPromoteRoomsToInventaris,
  onAddNew,
  onEdit,
  onDelete,
  onRemoveDraft,
  onUploadDrafts,
  onAddColumn,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InventarisFilter>('Semua');
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string>('');
  const [syncing, setSyncing] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [uploadingDrafts, setUploadingDrafts] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] =
    useState<InventarisItem | null>(null);

  const draftIdSet = useMemo(
    () => new Set(draftItems.map((d) => d.id)),
    [draftItems]
  );

  const handleUploadDraftsClick = async () => {
    if (!onUploadDrafts) return;
    setUploadingDrafts(true);
    await onUploadDrafts();
    setUploadingDrafts(false);
  };

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const handlePromoteRooms = async () => {
    if (!onPromoteRoomsToInventaris) return;
    setPromoting(true);
    await onPromoteRoomsToInventaris();
    setPromoting(false);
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

  const roomChartSeries = useMemo<RoomChartSeries[]>(() => {
    const map = new Map<string, InventarisItem[]>();
    items.forEach((it) => {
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

    return entries.map(([name, grpItems]) => {
      let baik = 0;
      let kurang = 0;
      let buruk = 0;
      let totalUnit = 0;
      grpItems.forEach((it) => {
        const b = Number(it.baik || 0);
        const k = Number(it.kurang || 0);
        const br = Number(it.buruk || 0);
        const condSum = b + k + br;
        baik += b;
        kurang += k;
        buruk += br;
        totalUnit += condSum > 0 ? condSum : Number(it.totalStock || it.stock || 0);
      });
      return {
        name,
        jenisCount: grpItems.length,
        totalUnit,
        baik,
        kurang,
        buruk,
      };
    });
  }, [items, rooms]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const grp = (it.kelompok || '').trim() || DEFAULT_GROUP;
      if (selectedRoomFilter && grp !== selectedRoomFilter) {
        return false;
      }

      const matchSearch =
        !q ||
        it.namaBarang.toLowerCase().includes(q) ||
        grp.toLowerCase().includes(q);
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
  }, [items, search, statusFilter, selectedRoomFilter]);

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

  const canShowSummary = isAdmin || showSummary;
  const canShowDiagram = isAdmin || showDiagram;
  const canShowStockCols = isAdmin || showStockCols;

  // Jumlah total kolom untuk colspan baris judul kelompok
  const totalTableCols =
    6 + (canShowStockCols ? 5 : 0) + invColumns.length + (isAdmin ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Baris Kembali & Tombol Tambah */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[50px] sm:px-5 sm:text-base"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-2">
          {onSyncSheet && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#661278] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#4B0A59] disabled:opacity-60 sm:min-h-[50px] sm:px-4 sm:text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'SINKRON...' : 'Sinkronkan Sheet'}</span>
            </button>
          )}

          {isAdmin && hasRoomSourceData && onPromoteRoomsToInventaris && (
            <button
              type="button"
              disabled={promoting}
              onClick={handlePromoteRooms}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-200 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60 sm:min-h-[50px] sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>
                {promoting ? 'MENGAMBIL...' : 'Tarik dari Data Ruangan'}
              </span>
            </button>
          )}

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onAddColumn}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-100 px-3 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-200 sm:min-h-[50px] sm:px-4 sm:text-sm"
              >
                <Columns3 className="h-4 w-4" />
                <span>+ Kolom</span>
              </button>

              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 sm:min-h-[50px] sm:px-5 sm:text-sm"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span>+ Barang Baru</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Header, 3 Kotak Ringkasan, Search Box & Filter Cepat */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Menu 1: Inventaris Total (Tabel Spreadsheet)
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {isAdmin
                ? 'Sinkron dengan Google Spreadsheet. Geser tabel ke samping di HP untuk lihat semua kolom.'
                : 'Mode Staff: tampilan sama persis dengan Spreadsheet. Hanya Admin yang bisa mengubah data.'}
            </p>
          </div>

          {canShowSummary && (
            <div className="grid grid-cols-3 gap-2 lg:min-w-[330px]">
              <div className="rounded-xl border border-blue-200 bg-[#AED6F1]/50 px-2.5 py-1.5 text-center">
                <div className="text-[11px] font-bold text-slate-700 sm:text-xs">
                  Total Barang
                </div>
                <div className="font-num text-lg font-extrabold text-[#661278] sm:text-2xl">
                  {summary.totalBarang}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-300 bg-[#58D68D]/35 px-2.5 py-1.5 text-center">
                <div className="text-[11px] font-bold text-emerald-950 sm:text-xs">
                  Total Baik
                </div>
                <div className="font-num text-lg font-extrabold text-[#1E8449] sm:text-2xl">
                  {summary.totalBaik}
                </div>
              </div>
              <div className="rounded-xl border border-rose-300 bg-[#FADBD8] px-2.5 py-1.5 text-center">
                <div className="text-[11px] font-bold text-rose-950 sm:text-xs">
                  Total Buruk
                </div>
                <div className="font-num text-lg font-extrabold text-[#C0392B] sm:text-2xl">
                  {summary.totalBuruk}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Search Box & Filter Cepat */}
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:max-w-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang atau ruangan..."
              aria-label="Cari di Inventaris"
              className="min-h-[42px] w-full rounded-xl border-2 border-[#661278] bg-slate-50 px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none sm:min-h-[46px] sm:text-sm"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { key: 'Semua', label: `Semua (${items.length})` },
                { key: 'Baik', label: `Baik (${summary.countBaik})` },
                { key: 'Kurang', label: `Kurang (${summary.countKurang})` },
                { key: 'Buruk', label: `Buruk (${summary.countBuruk})` },
                { key: 'Stock Habis', label: `Habis (${summary.countHabis})` },
              ] as const
            ).map((f) => {
              const active = statusFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`min-h-[36px] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors whitespace-nowrap sm:min-h-[40px] sm:px-3 ${
                    active
                      ? 'border-[#661278] bg-[#661278] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* DIAGRAM INVENTARIS PER RUANGAN (PILIH BATANG / KURVA / LINGKARAN / MENDATAR) */}
      {canShowDiagram && roomChartSeries.length > 0 && (
        <div className="space-y-2">
          <RoomDiagramWidget
            title="Diagram Inventaris per Ruangan"
            data={roomChartSeries}
            defaultType="bar"
            activeRoomName={selectedRoomFilter || undefined}
            onSelectRoom={(rm) =>
              setSelectedRoomFilter((prev) => (prev === rm ? '' : rm))
            }
          />
          {selectedRoomFilter && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#661278]/30 bg-[#F7EFFA] px-3.5 py-2 text-xs font-bold text-[#661278]">
              <span>Menampilkan tabel khusus ruangan: {selectedRoomFilter}</span>
              <button
                type="button"
                onClick={() => setSelectedRoomFilter('')}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#661278] shadow-xs hover:bg-slate-50"
              >
                Tampilkan Semua Ruangan
              </button>
            </div>
          )}
        </div>
      )}

      {/* PANEL DRAFT PERANGKAT: SIMPAN DI PERANGKAT DULU, KIRIM BATCH KE SPREADSHEET */}
      {isAdmin && draftItems.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  Draft Tersimpan di Perangkat ({draftItems.length} barang)
                </h2>
                <p className="text-xs text-slate-700">
                  Input/perubahan disimpan di perangkat dulu. Lewati barang yang belum jadi dikirim, lalu kirim semua ke Spreadsheet.
                </p>
              </div>
            </div>

            {onUploadDrafts && (
              <button
                type="button"
                disabled={uploadingDrafts}
                onClick={handleUploadDraftsClick}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 sm:text-sm"
              >
                <CloudUpload className="h-4 w-4 shrink-0" />
                <span>
                  {uploadingDrafts
                    ? 'MENGIRIM...'
                    : `KIRIM SEMUA KE SPREADSHEET (${draftItems.length})`}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {draftItems.map((d) => (
              <div
                key={d.id}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800"
              >
                <span>
                  {d.namaBarang} ({d.kelompok || DEFAULT_GROUP})
                </span>
                {onRemoveDraft && (
                  <button
                    type="button"
                    onClick={() => onRemoveDraft(d.id)}
                    title="Lewati / keluarkan dari antrean kirim"
                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-200"
                  >
                    <SkipForward className="h-3 w-3" />
                    <span>Lewati</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TABEL SPREADSHEET INVENTARIS TOTAL (HP & LAPTOP SAMA-SAMA TABEL PADAT, TANPA KARTU) */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-bold text-slate-800 sm:text-xl">
            {items.length === 0
              ? 'Belum ada data, silakan tambah dulu ya'
              : 'Belum ada barang yang cocok dengan pencarian atau filter.'}
          </p>
          {isAdmin && items.length === 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {hasRoomSourceData && onPromoteRoomsToInventaris && (
                <button
                  type="button"
                  disabled={promoting}
                  onClick={handlePromoteRooms}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  <span>
                    {promoting
                      ? 'MEMASUKKAN...'
                      : 'Masukkan Data Barang per Ruangan ke Inventaris Total'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>+ Tambah Barang Baru</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <section className="space-y-2">
          <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-300 bg-white shadow-sm sm:max-h-[68vh] sm:rounded-2xl">
            <table className="w-full min-w-[780px] border-collapse text-xs sm:text-sm md:min-w-[980px] md:text-base">
              <thead>
                <tr className="bg-[#661278] text-center font-bold text-white">
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                    Inspection Date
                  </th>
                  <th className="sticky top-0 left-0 z-30 min-w-[110px] max-w-[140px] border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[3px_2px_6px_-2px_rgba(15,23,42,0.28)] md:min-w-[130px] md:max-w-[180px] md:px-3 md:py-3">
                    Nama Barang
                  </th>
                  {canShowStockCols && (
                    <>
                      <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                        Stock
                      </th>
                      <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                        Tgl Masuk
                      </th>
                      <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                        In
                      </th>
                      <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                        Tgl Keluar
                      </th>
                      <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                        Out
                      </th>
                    </>
                  )}
                  {invColumns.map((col) => (
                    <th
                      key={col.id}
                      className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3"
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                    Baik
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                    Kurang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-3 md:py-3">
                    Buruk
                  </th>
                  <th
                    className={`sticky top-0 z-30 w-[56px] min-w-[56px] border border-[#4B0A59] bg-[#661278] px-1.5 py-2 text-center font-bold whitespace-nowrap shadow-[-3px_2px_6px_-2px_rgba(15,23,42,0.28)] md:w-[86px] md:min-w-[86px] md:px-3 md:py-3 ${
                      isAdmin ? 'right-[76px] md:right-[184px]' : 'right-0'
                    }`}
                  >
                    Total
                  </th>
                  {isAdmin && (
                    <th className="sticky top-0 right-0 z-30 w-[76px] min-w-[76px] border border-[#4B0A59] bg-[#661278] px-1.5 py-2 text-center font-bold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:w-[184px] md:min-w-[184px] md:px-2 md:py-3">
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
                          className={`border border-slate-300 px-2.5 py-2 text-left text-xs font-extrabold sm:text-sm md:px-3 md:py-2.5 md:text-base ${groupHeaderClass}`}
                        >
                          <div className="sticky left-2.5 inline-flex items-center gap-2">
                            <span>{groupName}</span>
                            <span className="font-num rounded bg-white/75 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-800">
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
                              className={`border border-slate-300 px-2 py-2 text-center font-medium text-slate-800 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                            >
                              {item.inspectionDate || '-'}
                            </td>

                            {/* 2. Nama Barang (Sticky Kiri + #AED6F1) */}
                            <td className="sticky left-0 z-10 min-w-[110px] max-w-[140px] border border-slate-300 bg-[#AED6F1] px-2 py-2 text-left font-extrabold text-slate-950 shadow-[3px_0_6px_-2px_rgba(15,23,42,0.18)] md:min-w-[130px] md:max-w-[180px] md:px-3 md:py-3">
                              <div className="flex items-center gap-1">
                                <span className="break-words">{item.namaBarang}</span>
                                {draftIdSet.has(item.id) && (
                                  <span className="rounded bg-amber-200 px-1 py-0.5 text-[10px] font-extrabold text-amber-950">
                                    Draft
                                  </span>
                                )}
                                {hasBuruk && (
                                  <AlertCircle
                                    className="h-3.5 w-3.5 shrink-0 text-rose-700 md:h-4 md:w-4"
                                    aria-label="Ada barang kondisi buruk"
                                  />
                                )}
                              </div>
                            </td>

                            {canShowStockCols && (
                              <>
                                {/* 3. Stock (#FAD7A0, jika 0 = Merah "HABIS") */}
                                <td
                                  className={`font-num border border-slate-300 px-2 py-2 text-center whitespace-nowrap md:px-3 md:py-3 ${
                                    isStockHabis
                                      ? 'bg-[#DC2626] font-extrabold text-white'
                                      : 'bg-[#FAD7A0] font-bold text-slate-950'
                                  }`}
                                >
                                  {isStockHabis ? 'HABIS' : item.stock}
                                </td>

                                {/* 4. Tanggal Masuk */}
                                <td
                                  className={`border border-slate-300 px-2 py-2 text-center font-medium text-slate-800 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                                >
                                  {item.tanggalMasuk || '-'}
                                </td>

                                {/* 5. In */}
                                <td
                                  className={`font-num border border-slate-300 px-2 py-2 text-center font-semibold text-slate-900 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                                >
                                  {item.qtyIn}
                                </td>

                                {/* 6. Tanggal Keluar */}
                                <td
                                  className={`border border-slate-300 px-2 py-2 text-center font-medium text-slate-800 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                                >
                                  {item.tanggalKeluar || '-'}
                                </td>

                                {/* 7. Out */}
                                <td
                                  className={`font-num border border-slate-300 px-2 py-2 text-center font-semibold text-slate-900 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                                >
                                  {item.qtyOut}
                                </td>
                              </>
                            )}

                            {/* Kolom Tambahan Dinamis */}
                            {invColumns.map((col) => (
                              <td
                                key={col.id}
                                className={`border border-slate-300 px-2 py-2 text-left font-medium text-slate-900 whitespace-nowrap md:px-3 md:py-3 ${baseRowBg}`}
                              >
                                {item.customValues?.[col.id] || '-'}
                              </td>
                            ))}

                            {/* 8. Baik (#58D68D) */}
                            <td className="font-num border border-slate-300 bg-[#58D68D] px-2 py-2 text-center font-extrabold text-slate-950 whitespace-nowrap md:px-3 md:py-3">
                              {item.baik}
                            </td>

                            {/* 9. Kurang (#F4D03F) */}
                            <td className="font-num border border-slate-300 bg-[#F4D03F] px-2 py-2 text-center font-extrabold text-slate-950 whitespace-nowrap md:px-3 md:py-3">
                              {item.kurang}
                            </td>

                            {/* 10. Buruk (#EC7063 tulisan putih) */}
                            <td className="font-num border border-slate-300 bg-[#EC7063] px-2 py-2 text-center font-extrabold text-white whitespace-nowrap md:px-3 md:py-3">
                              {item.buruk}
                            </td>

                            {/* 11. Total Stock (#1E8449) */}
                            <td
                              className={`font-num sticky z-10 w-[56px] min-w-[56px] border border-slate-300 bg-[#1E8449] px-1.5 py-2 text-center text-sm font-extrabold text-white whitespace-nowrap shadow-[-3px_0_6px_-2px_rgba(15,23,42,0.18)] md:w-[86px] md:min-w-[86px] md:px-3 md:py-3 md:text-xl ${
                                isAdmin ? 'right-[76px] md:right-[184px]' : 'right-0'
                              }`}
                            >
                              {totalStock}
                            </td>

                            {/* Tombol Edit & Hapus — Hanya di Mode Admin */}
                            {isAdmin && (
                              <td
                                className={`sticky right-0 z-10 w-[76px] min-w-[76px] border border-slate-300 px-1 py-1.5 md:w-[184px] md:min-w-[184px] md:px-2 md:py-2 ${baseRowBg}`}
                              >
                                <div className="flex flex-row justify-center gap-1 md:gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onEdit(item)}
                                    aria-label={`Edit ${item.namaBarang}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 md:h-auto md:min-h-[40px] md:w-auto md:flex-1 md:gap-1.5 md:rounded-xl md:px-3 md:py-2 md:text-sm md:font-extrabold"
                                  >
                                    <Pencil className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" />
                                    <span className="hidden md:inline">Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteItem(item)}
                                    aria-label={`Hapus ${item.namaBarang}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white hover:bg-rose-700 md:h-auto md:min-h-[40px] md:w-auto md:flex-1 md:gap-1.5 md:rounded-xl md:px-3 md:py-2 md:text-sm md:font-extrabold"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" />
                                    <span className="hidden md:inline">Hapus</span>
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
  const sharedOp = loadSharedDailyOperator();
  const invColumns = customColumns.filter((c) => c.target === 'inventaris');
  const groupChoices = Array.from(new Set([DEFAULT_GROUP, ...rooms]));

  const [kelompok, setKelompok] = useState(
    initialItem?.kelompok?.trim() || DEFAULT_GROUP
  );
  const [namaBarang, setNamaBarang] = useState(initialItem?.namaBarang ?? '');
  const [inspectionDate, setInspectionDate] = useState(
    initialItem?.inspectionDate || sharedOp.tanggal || today
  );
  const [petugas, setPetugas] = useState(sharedOp.petugas || '');
  const [stock, setStock] = useState<number>(initialItem?.stock ?? 0);
  const [tanggalMasuk, setTanggalMasuk] = useState(
    initialItem?.tanggalMasuk || sharedOp.tanggal || today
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

  const handleDateChange = (nextDate: string) => {
    setInspectionDate(nextDate);
    saveSharedDailyOperator({ tanggal: nextDate, petugas });
  };

  const handlePetugasChange = (nextPetugas: string) => {
    setPetugas(nextPetugas);
    saveSharedDailyOperator({ tanggal: inspectionDate, petugas: nextPetugas });
  };

  const totalStock =
    Number(baik || 0) + Number(kurang || 0) + Number(buruk || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBarang.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }

    setSaving(true);
    const isSameDateEdit =
      Boolean(initialItem) &&
      (initialItem?.inspectionDate || '') === (inspectionDate || '');
    const payload: InventarisItem = {
      id: isSameDateEdit && initialItem ? initialItem.id : `inv-${Date.now()}`,
      nomor: isSameDateEdit && initialItem ? initialItem.nomor : nextNomor,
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
      _overwriteExisting: isSameDateEdit,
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

        {/* Tanggal Cek & Petugas (1x untuk hari ini) + Nama Barang */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-bold text-slate-800">
              Tanggal Cek / Inspection Date (1x/Hari)
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-800">
              Nama Petugas (1x/Hari)
            </label>
            <input
              type="text"
              value={petugas}
              onChange={(e) => handlePetugasChange(e.target.value)}
              placeholder="Otomatis sama untuk semua kartu hari ini"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-blue-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-base"
            />
          </div>
        </div>

        {/* Nama Barang */}
        <div>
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
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-[#661278] px-6 py-4 text-lg font-extrabold text-white transition-colors hover:bg-[#4B0A59] disabled:opacity-60 sm:text-xl"
        >
          <HardDrive className="h-6 w-6" />
          <span>{saving ? 'MENYIMPAN...' : 'SIMPAN DI PERANGKAT'}</span>
        </button>
      </form>
    </div>
  );
};
