import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Home,
  Package,
  Plus,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { OpnameEntry, OpnameGroup, OpnameItemDef } from '../types';
import { todayISO } from '../services/storageService';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';
import { printPdfReport } from '../utils/pdfReport';

export interface NewOpnameItemMeta {
  minStock: number;
  unit: string;
  initialStock: number;
  createdAt: string;
  createdBy: string;
}

export interface AdminOpnameViewProps {
  opnameItems: OpnameItemDef[];
  entries: OpnameEntry[];
  activeUserName?: string;
  staffVisible?: boolean;
  onToggleStaffVisible?: () => void;
  backLabel?: string;
  onBack: () => void;
  onAddOpnameItem: (
    group: OpnameGroup,
    name: string,
    meta?: NewOpnameItemMeta
  ) => Promise<void>;
  onUpdateOpnameItemMeta?: (
    group: OpnameGroup,
    name: string,
    patch: { minStock?: number; unit?: string }
  ) => Promise<void>;
  onAddOpnameStock?: (entry: OpnameEntry) => Promise<boolean>;
  onSaveAllEntries: (entries: OpnameEntry[]) => Promise<boolean>;
  onValidationError: (msg: string) => void;
}

type StockStatus = 'Aman' | 'Kurang' | 'Habis';

interface ComputedStockRow {
  key: string;
  group: OpnameGroup;
  name: string;
  unit: string;
  stockAwal: number;
  totalMasuk: number;
  jumlahKeluar: number;
  stockAkhir: number;
  minStock: number;
  status: StockStatus;
}

const makeItemKey = (group: OpnameGroup, name: string) =>
  `${group}__${name.trim().toUpperCase()}`;

const getGroupLabel = (group: OpnameGroup) =>
  group === 'RESIDENT' ? 'Resident' : 'RT';

const normalizeDatePrefix = (raw: string): string => {
  const s = String(raw || '').trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
};

const getMonthStartISO = (): string => {
  const today = todayISO();
  return `${today.slice(0, 7)}-01`;
};

const getStockStatus = (stockAkhir: number, minStock: number): StockStatus => {
  if (stockAkhir <= 0) return 'Habis';
  if (minStock > 0 && stockAkhir < minStock) return 'Kurang';
  return 'Aman';
};

export const AdminOpnameView: React.FC<AdminOpnameViewProps> = ({
  opnameItems,
  entries,
  activeUserName = 'Admin',
  staffVisible = false,
  onToggleStaffVisible,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onAddOpnameItem,
  onUpdateOpnameItemMeta,
  onAddOpnameStock,
  onSaveAllEntries,
  onValidationError,
}) => {
  const [activeGroup, setActiveGroup] = useState<OpnameGroup>('RESIDENT');
  const [itemFilter, setItemFilter] = useState('');

  // Modal Tambah Stok
  const [restockTarget, setRestockTarget] = useState<ComputedStockRow | null>(
    null
  );
  const [restockQty, setRestockQty] = useState('');
  const [restockDate, setRestockDate] = useState(() => todayISO());
  const [restockAdmin, setRestockAdmin] = useState(() => activeUserName);
  const [restockNote, setRestockNote] = useState('');
  const [savingRestock, setSavingRestock] = useState(false);

  // Modal Tambah Jenis Barang Baru
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemInitialStock, setNewItemInitialStock] = useState('0');
  const [newItemMinStock, setNewItemMinStock] = useState('5');
  const [newItemUnit, setNewItemUnit] = useState('Pcs');
  const [newItemDate, setNewItemDate] = useState(() => todayISO());
  const [newItemAdmin, setNewItemAdmin] = useState(() => activeUserName);
  const [savingNewItem, setSavingNewItem] = useState(false);

  // Modal Edit Jumlah Minimum
  const [minEditTarget, setMinEditTarget] = useState<ComputedStockRow | null>(
    null
  );
  const [minEditValue, setMinEditValue] = useState('0');
  const [minEditUnit, setMinEditUnit] = useState('Pcs');
  const [savingMinEdit, setSavingMinEdit] = useState(false);

  // Pencarian Pengeluaran Barang Berdasarkan Tanggal (Read-Only)
  const [startDate, setStartDate] = useState(() => getMonthStartISO());
  const [endDate, setEndDate] = useState(() => todayISO());
  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | 'RESIDENT' | 'RUMAH TANGGA'
  >('ALL');
  const [appliedFilter, setAppliedFilter] = useState<{
    startDate: string;
    endDate: string;
    category: 'ALL' | 'RESIDENT' | 'RUMAH TANGGA';
  }>(() => ({
    startDate: getMonthStartISO(),
    endDate: todayISO(),
    category: 'ALL',
  }));
  const [hasSearched, setHasSearched] = useState(false);

  // Build unified item list + stock summary per group
  const stockRows = useMemo<ComputedStockRow[]>(() => {
    const itemMap = new Map<string, OpnameItemDef>();
    opnameItems.forEach((it) => {
      const cleanName = it.name.trim();
      if (!cleanName) return;
      itemMap.set(makeItemKey(it.group, cleanName), {
        ...it,
        name: cleanName,
      });
    });

    const groupedEntries = new Map<
      string,
      Array<{ entry: OpnameEntry; idx: number; normDate: string }>
    >();

    entries.forEach((entry, idx) => {
      const cleanName = String(entry.kategori || '').trim();
      if (!cleanName) return;
      const key = makeItemKey(entry.group, cleanName);
      if (!itemMap.has(key)) {
        itemMap.set(key, { group: entry.group, name: cleanName });
      }
      const list = groupedEntries.get(key) ?? [];
      list.push({ entry, idx, normDate: normalizeDatePrefix(entry.tanggal) });
      groupedEntries.set(key, list);
    });

    const rows: ComputedStockRow[] = [];
    itemMap.forEach((def, key) => {
      const list = (groupedEntries.get(key) ?? []).slice().sort((a, b) => {
        if (a.normDate !== b.normDate) {
          return a.normDate.localeCompare(b.normDate);
        }
        return a.idx - b.idx;
      });

      const minStock = Math.max(0, Number(def.minStock ?? 0) || 0);
      const unit = String(def.unit || '').trim() || 'Pcs';

      if (list.length === 0) {
        const init = Math.max(0, Number(def.initialStock ?? 0) || 0);
        rows.push({
          key,
          group: def.group,
          name: def.name,
          unit,
          stockAwal: init,
          totalMasuk: 0,
          jumlahKeluar: 0,
          stockAkhir: init,
          minStock,
          status: getStockStatus(init, minStock),
        });
        return;
      }

      const totalMasuk = list.reduce(
        (sum, x) => sum + Math.max(0, Number(x.entry.stock) || 0),
        0
      );
      const jumlahKeluar = list.reduce(
        (sum, x) => sum + Math.max(0, Number(x.entry.jumlah) || 0),
        0
      );
      const first = list[0].entry;
      const last = list[list.length - 1].entry;

      const stockAkhir = Number.isFinite(Number(last.totalKeseluruhan))
        ? Math.max(0, Number(last.totalKeseluruhan))
        : Math.max(
            0,
            (Number(def.initialStock ?? 0) || 0) + totalMasuk - jumlahKeluar
          );

      const firstIsInitial =
        first.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
        (Number(first.jumlah) || 0) === 0;

      const stockAwal = firstIsInitial
        ? Math.max(0, Number(first.stock || first.totalKeseluruhan || 0))
        : Number(first.totalSebelumnya) > 0
          ? Number(first.totalSebelumnya)
          : def.initialStock !== undefined
            ? Math.max(0, Number(def.initialStock))
            : Math.max(0, stockAkhir + jumlahKeluar - totalMasuk);

      rows.push({
        key,
        group: def.group,
        name: def.name,
        unit,
        stockAwal,
        totalMasuk,
        jumlahKeluar,
        stockAkhir,
        minStock,
        status: getStockStatus(stockAkhir, minStock),
      });
    });

    return rows.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [opnameItems, entries]);

  const residentRows = useMemo(
    () => stockRows.filter((r) => r.group === 'RESIDENT'),
    [stockRows]
  );
  const rtRows = useMemo(
    () => stockRows.filter((r) => r.group === 'RUMAH TANGGA'),
    [stockRows]
  );

  const visibleRows = useMemo(() => {
    const source = activeGroup === 'RESIDENT' ? residentRows : rtRows;
    const q = itemFilter.trim().toLowerCase();
    if (!q) return source;
    return source.filter((r) => r.name.toLowerCase().includes(q));
  }, [activeGroup, itemFilter, residentRows, rtRows]);

  const residentLowCount = useMemo(
    () => residentRows.filter((r) => r.status !== 'Aman').length,
    [residentRows]
  );
  const rtLowCount = useMemo(
    () => rtRows.filter((r) => r.status !== 'Aman').length,
    [rtRows]
  );

  // Filtered pengeluaran history (read-only)
  const searchResults = useMemo(() => {
    const { startDate: s, endDate: e, category } = appliedFilter;
    return entries
      .map((entry, idx) => ({ entry, idx, normDate: normalizeDatePrefix(entry.tanggal) }))
      .filter(({ entry, normDate }) => {
        const keluar = Number(entry.jumlah) || 0;
        if (keluar <= 0) return false;
        if (category !== 'ALL' && entry.group !== category) return false;
        if (s && normDate < s) return false;
        if (e && normDate > e) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.normDate !== b.normDate) return b.normDate.localeCompare(a.normDate);
        return b.idx - a.idx;
      })
      .map((x) => x.entry);
  }, [entries, appliedFilter]);

  const totalSearchKeluar = useMemo(
    () => searchResults.reduce((sum, e) => sum + (Number(e.jumlah) || 0), 0),
    [searchResults]
  );

  const handleOpenRestock = (row: ComputedStockRow) => {
    setRestockTarget(row);
    const suggested =
      row.minStock > row.stockAkhir
        ? Math.max(1, row.minStock - row.stockAkhir)
        : 10;
    setRestockQty(String(suggested));
    setRestockDate(todayISO());
    setRestockAdmin(activeUserName || 'Admin');
    setRestockNote(
      row.status !== 'Aman' ? 'Penambahan stok di bawah minimum' : ''
    );
  };

  const handleSubmitRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = Math.floor(Number(restockQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      onValidationError('Jumlah yang ditambahkan harus lebih dari 0.');
      return;
    }
    const adminName = restockAdmin.trim();
    if (!adminName) {
      onValidationError('Nama Admin wajib diisi.');
      return;
    }
    if (!restockDate) {
      onValidationError('Tanggal Tambah wajib diisi.');
      return;
    }

    const prevTotal = restockTarget.stockAkhir;
    const newEntry: OpnameEntry = {
      id: `opn-in-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      group: restockTarget.group,
      kategori: restockTarget.name,
      tanggal: restockDate,
      namaPJ: adminName,
      keteranganSTP: restockNote.trim() || 'Tambah Stok Admin',
      jumlah: 0,
      stock: qty,
      totalSebelumnya: prevTotal,
      totalKeseluruhan: prevTotal + qty,
    };

    setSavingRestock(true);
    try {
      const ok = onAddOpnameStock
        ? await onAddOpnameStock(newEntry)
        : await onSaveAllEntries([newEntry]);
      if (ok) {
        setRestockTarget(null);
      }
    } finally {
      setSavingRestock(false);
    }
  };

  const handleOpenAddItemModal = () => {
    setNewItemName('');
    setNewItemInitialStock('0');
    setNewItemMinStock('5');
    setNewItemUnit('Pcs');
    setNewItemDate(todayISO());
    setNewItemAdmin(activeUserName || 'Admin');
    setShowAddItemModal(true);
  };

  const handleSubmitNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newItemName.trim();
    if (!cleanName) {
      onValidationError('Nama Barang Baru wajib diisi.');
      return;
    }
    const exists = stockRows.some(
      (r) =>
        r.group === activeGroup &&
        r.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) {
      onValidationError(
        `Barang "${cleanName}" sudah ada di kategori ${getGroupLabel(activeGroup)}.`
      );
      return;
    }
    const initialStock = Math.max(0, Math.floor(Number(newItemInitialStock) || 0));
    const minStock = Math.max(0, Math.floor(Number(newItemMinStock) || 0));
    const unit = newItemUnit.trim() || 'Pcs';
    const createdBy = newItemAdmin.trim() || 'Admin';

    setSavingNewItem(true);
    try {
      await onAddOpnameItem(activeGroup, cleanName, {
        initialStock,
        minStock,
        unit,
        createdAt: newItemDate || todayISO(),
        createdBy,
      });
      setShowAddItemModal(false);
    } finally {
      setSavingNewItem(false);
    }
  };

  const handleOpenMinEdit = (row: ComputedStockRow) => {
    setMinEditTarget(row);
    setMinEditValue(String(row.minStock));
    setMinEditUnit(row.unit || 'Pcs');
  };

  const handleSubmitMinEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!minEditTarget) return;
    const nextMin = Math.max(0, Math.floor(Number(minEditValue) || 0));
    const nextUnit = minEditUnit.trim() || 'Pcs';
    setSavingMinEdit(true);
    try {
      if (onUpdateOpnameItemMeta) {
        await onUpdateOpnameItemMeta(minEditTarget.group, minEditTarget.name, {
          minStock: nextMin,
          unit: nextUnit,
        });
      }
      setMinEditTarget(null);
    } finally {
      setSavingMinEdit(false);
    }
  };

  const handleRunSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      onValidationError('Tanggal Mulai tidak boleh lebih besar dari Tanggal Akhir.');
      return;
    }
    setAppliedFilter({
      startDate,
      endDate,
      category: categoryFilter,
    });
    setHasSearched(true);
  };

  const handleExportSearchExcel = () => {
    if (searchResults.length === 0) {
      onValidationError('Tidak ada hasil pencarian pengeluaran untuk diexport.');
      return;
    }
    const rows = searchResults.map((ent) => ({
      Tanggal: normalizeDatePrefix(ent.tanggal),
      'Nama Barang': ent.kategori,
      Kategori: getGroupLabel(ent.group),
      'Nama PJ': ent.namaPJ || '-',
      'Keterangan STP': ent.keteranganSTP || '-',
      'Jumlah Keluar': Number(ent.jumlah) || 0,
      'Stock Setelah Keluar': Number(ent.totalKeseluruhan) || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pengeluaran Barang');
    const tag = `${appliedFilter.startDate || 'awal'}_sd_${appliedFilter.endDate || 'akhir'}`;
    XLSX.writeFile(wb, `Pengeluaran_Stok_${tag}.xlsx`);
  };

  const handleExportSearchPdf = () => {
    if (searchResults.length === 0) {
      onValidationError('Tidak ada hasil pencarian pengeluaran untuk dicetak.');
      return;
    }
    const catLabel =
      appliedFilter.category === 'ALL'
        ? 'Semua Kategori'
        : getGroupLabel(appliedFilter.category);
    printPdfReport({
      title: 'Laporan Pengeluaran Barang Stok Opname',
      subtitle: 'Riwayat Pengambilan Barang Berdasarkan Tanggal',
      filterInfo: `Periode: ${appliedFilter.startDate || '-'} s/d ${appliedFilter.endDate || '-'} | Kategori: ${catLabel}`,
      summaryCards: [
        { label: 'Total Transaksi', value: searchResults.length },
        { label: 'Total Jumlah Keluar', value: totalSearchKeluar },
        { label: 'Kategori', value: catLabel },
      ],
      columns: [
        { label: 'Tanggal', align: 'left' },
        { label: 'Nama Barang', align: 'left' },
        { label: 'Kategori', align: 'center' },
        { label: 'Nama PJ', align: 'left' },
        { label: 'Keterangan STP', align: 'left' },
        { label: 'Jumlah Keluar', align: 'right' },
        { label: 'Stock Setelah Keluar', align: 'right' },
      ],
      rows: searchResults.map((ent) => [
        normalizeDatePrefix(ent.tanggal),
        ent.kategori,
        getGroupLabel(ent.group),
        ent.namaPJ || '-',
        ent.keteranganSTP || '-',
        Number(ent.jumlah) || 0,
        Number(ent.totalKeseluruhan) || 0,
      ]),
    });
  };

  const restockPreviewQty = Math.max(0, Math.floor(Number(restockQty) || 0));
  const restockPreviewAfter = restockTarget
    ? restockTarget.stockAkhir + restockPreviewQty
    : 0;
  const restockPreviewStatus: StockStatus = restockTarget
    ? getStockStatus(restockPreviewAfter, restockTarget.minStock)
    : 'Aman';

  const groupTag = activeGroup === 'RESIDENT' ? 'RESIDENT' : 'RT';

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>

        {onToggleStaffVisible && (
          <StaffVisibilityToggle
            visible={staffVisible}
            onToggle={onToggleStaffVisible}
          />
        )}
      </div>

      {/* Title & 2 MENU UTAMA SAJA: STOK RESIDENT & STOK RT */}
      <section className="rounded-2xl border border-[#D9EEBE] bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div className="mb-4">
          <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-2xl">
            Stok Opname (Admin)
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Pilih kategori stok untuk memantau sisa barang, mengatur jumlah
            minimum, menambah stok, atau menambahkan jenis barang baru.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setActiveGroup('RESIDENT');
              setItemFilter('');
            }}
            className={`flex items-center justify-between rounded-2xl border-2 px-5 py-4 text-left transition ${
              activeGroup === 'RESIDENT'
                ? 'border-[#478A16] bg-[#478A16] text-white shadow-md'
                : 'border-[#D9EEBE] bg-[#F7F9F4] text-[#2B5B0C] hover:border-[#478A16]/60 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  activeGroup === 'RESIDENT'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#D9EEBE] text-[#2B5B0C]'
                }`}
              >
                <Package className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide">
                  STOK RESIDENT
                </div>
                <div
                  className={`text-xs font-medium ${
                    activeGroup === 'RESIDENT'
                      ? 'text-white/90'
                      : 'text-slate-600'
                  }`}
                >
                  {residentRows.length} jenis barang
                </div>
              </div>
            </div>
            {residentLowCount > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                  activeGroup === 'RESIDENT'
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {residentLowCount} kurang
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveGroup('RUMAH TANGGA');
              setItemFilter('');
            }}
            className={`flex items-center justify-between rounded-2xl border-2 px-5 py-4 text-left transition ${
              activeGroup === 'RUMAH TANGGA'
                ? 'border-[#8A22A7] bg-[#8A22A7] text-white shadow-md'
                : 'border-[#E9D5F2] bg-[#FAF6FC] text-[#6B1A82] hover:border-[#8A22A7]/60 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  activeGroup === 'RUMAH TANGGA'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#EFE0F5] text-[#6B1A82]'
                }`}
              >
                <Home className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide">
                  STOK RT (Rumah Tangga)
                </div>
                <div
                  className={`text-xs font-medium ${
                    activeGroup === 'RUMAH TANGGA'
                      ? 'text-white/90'
                      : 'text-slate-600'
                  }`}
                >
                  {rtRows.length} jenis barang
                </div>
              </div>
            </div>
            {rtLowCount > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                  activeGroup === 'RUMAH TANGGA'
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {rtLowCount} kurang
              </span>
            )}
          </button>
        </div>

        {/* Toolbar Tabel */}
        <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
              placeholder={`Cari barang ${groupTag === 'RESIDENT' ? 'Resident' : 'RT'}...`}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs font-medium focus:border-[#478A16] focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={handleOpenAddItemModal}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition sm:text-sm ${
              activeGroup === 'RESIDENT'
                ? 'bg-[#478A16] hover:bg-[#3A7312]'
                : 'bg-[#8A22A7] hover:bg-[#701B88]'
            }`}
          >
            <Plus className="h-4 w-4" strokeWidth={2.75} />
            <span>TAMBAH JENIS BARANG BARU - {groupTag}</span>
          </button>
        </div>

        {/* Tabel Stok Resident / RT */}
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
            <thead
              className={
                activeGroup === 'RESIDENT'
                  ? 'bg-[#478A16] text-white'
                  : 'bg-[#8A22A7] text-white'
              }
            >
              <tr>
                <th className="px-4 py-3 text-left font-bold">Nama Barang</th>
                <th className="px-3 py-3 text-right font-bold">Stock Awal</th>
                <th className="px-3 py-3 text-right font-bold">Jumlah Keluar</th>
                <th className="px-3 py-3 text-right font-bold">
                  Stock Akhir / Sisa
                </th>
                <th className="px-3 py-3 text-right font-bold">
                  Jumlah Minimum
                </th>
                <th className="px-3 py-3 text-center font-bold">Status</th>
                <th className="px-4 py-3 text-center font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs font-medium text-slate-500 sm:text-sm"
                  >
                    Belum ada barang pada kategori{' '}
                    {activeGroup === 'RESIDENT'
                      ? 'Stok Resident'
                      : 'Stok RT (Rumah Tangga)'}
                    . Klik tombol{' '}
                    <strong>TAMBAH JENIS BARANG BARU - {groupTag}</strong> untuk
                    mulai menambahkan.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isUrgent = row.status !== 'Aman';
                  return (
                    <tr
                      key={row.key}
                      className={
                        row.status === 'Habis'
                          ? 'bg-red-50/70'
                          : row.status === 'Kurang'
                            ? 'bg-amber-50/60'
                            : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-4 py-3 font-bold text-slate-900">
                        <div>{row.name}</div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Satuan: {row.unit}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700">
                        {row.stockAwal}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700">
                        {row.jumlahKeluar}
                      </td>
                      <td
                        className={`px-3 py-3 text-right text-sm font-extrabold sm:text-base ${
                          row.status === 'Habis'
                            ? 'text-red-700'
                            : row.status === 'Kurang'
                              ? 'text-amber-700'
                              : 'text-[#2B5B0C]'
                        }`}
                      >
                        {row.stockAkhir}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className="font-bold text-slate-700">
                            {row.minStock}
                          </span>
                          {onUpdateOpnameItemMeta && (
                            <button
                              type="button"
                              onClick={() => handleOpenMinEdit(row)}
                              title="Ubah Jumlah Minimum"
                              className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-500 hover:border-[#478A16] hover:text-[#2B5B0C]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {row.status === 'Habis' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white">
                            <AlertTriangle className="h-3 w-3" />
                            HABIS
                          </span>
                        )}
                        {row.status === 'Kurang' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-extrabold text-red-700 ring-1 ring-red-300">
                            <AlertTriangle className="h-3 w-3" />
                            KURANG
                          </span>
                        )}
                        {row.status === 'Aman' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 ring-1 ring-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Aman
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenRestock(row)}
                          className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-[11px] font-extrabold transition sm:text-xs ${
                            isUrgent
                              ? 'bg-red-600 text-white shadow-sm hover:bg-red-700'
                              : 'border border-[#478A16]/40 bg-[#F7F9F4] text-[#2B5B0C] hover:bg-[#D9EEBE]'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
                          <span>TAMBAH STOK</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* CARI PENGELUARAN BARANG BERDASARKAN TANGGAL (READ-ONLY) */}
      <section className="rounded-2xl border border-[#D9EEBE] bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#2B5B0C] sm:text-lg">
              <CalendarDays className="h-5 w-5 text-[#8A22A7]" />
              <span>CARI PENGELUARAN BARANG BERDASARKAN TANGGAL</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Riwayat pengambilan barang (hanya baca, tidak mengubah stok).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportSearchExcel}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportSearchPdf}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#8A22A7]/40 bg-[#FAF6FC] px-3 py-1.5 text-xs font-extrabold text-[#6B1A82] hover:bg-[#EFE0F5]"
            >
              <Printer className="h-4 w-4" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={handleRunSearch}
          className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4 sm:items-end"
        >
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Tanggal Mulai
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#478A16] focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Tanggal Akhir
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#478A16] focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Kategori
            </label>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value as 'ALL' | 'RESIDENT' | 'RUMAH TANGGA'
                )
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#478A16] focus:outline-none sm:text-sm"
            >
              <option value="ALL">Semua (Resident &amp; RT)</option>
              <option value="RESIDENT">Resident</option>
              <option value="RUMAH TANGGA">RT (Rumah Tangga)</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#3A7312] sm:text-sm"
          >
            <Search className="h-4 w-4" />
            <span>CARI</span>
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            {hasSearched ? 'Hasil pencarian:' : 'Periode aktif:'}{' '}
            <strong>{appliedFilter.startDate || '-'}</strong> s/d{' '}
            <strong>{appliedFilter.endDate || '-'}</strong> ·{' '}
            <strong>{searchResults.length}</strong> transaksi keluar
          </span>
          <span>
            Total Jumlah Keluar: <strong>{totalSearchKeluar}</strong>
          </span>
        </div>

        <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th className="px-3 py-2.5 text-left font-bold">Tanggal</th>
                <th className="px-3 py-2.5 text-left font-bold">Nama Barang</th>
                <th className="px-3 py-2.5 text-center font-bold">Kategori</th>
                <th className="px-3 py-2.5 text-left font-bold">Nama PJ</th>
                <th className="px-3 py-2.5 text-left font-bold">
                  Keterangan STP
                </th>
                <th className="px-3 py-2.5 text-right font-bold">
                  Jumlah Keluar
                </th>
                <th className="px-3 py-2.5 text-right font-bold">
                  Stock Setelah Keluar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {searchResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-xs font-medium text-slate-500"
                  >
                    Tidak ada pengeluaran barang pada rentang tanggal dan
                    kategori tersebut.
                  </td>
                </tr>
              ) : (
                searchResults.map((ent) => (
                  <tr key={ent.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                      {normalizeDatePrefix(ent.tanggal)}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {ent.kategori}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          ent.group === 'RESIDENT'
                            ? 'bg-[#D9EEBE] text-[#2B5B0C]'
                            : 'bg-[#EFE0F5] text-[#6B1A82]'
                        }`}
                      >
                        {getGroupLabel(ent.group)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {ent.namaPJ || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {ent.keteranganSTP || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-red-700">
                      {Number(ent.jumlah) || 0}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-800">
                      {Number(ent.totalKeseluruhan) || 0}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MODAL TAMBAH STOK */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#2B5B0C]">
                  TAMBAH STOK
                </h3>
                <p className="text-xs font-semibold text-slate-600">
                  {restockTarget.name} · {getGroupLabel(restockTarget.group)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRestock} className="mt-4 space-y-3">
              <div className="rounded-xl border border-[#D9EEBE] bg-[#F7F9F4] p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Stock Akhir saat ini:</span>
                  <strong className="text-slate-900">
                    {restockTarget.stockAkhir} {restockTarget.unit}
                  </strong>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-600">Jumlah Minimum:</span>
                  <strong className="text-slate-900">
                    {restockTarget.minStock} {restockTarget.unit}
                  </strong>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-[#D9EEBE] pt-2">
                  <span className="font-semibold text-slate-700">
                    Setelah ditambah:
                  </span>
                  <span className="font-extrabold text-[#2B5B0C]">
                    {restockPreviewAfter} {restockTarget.unit} ·{' '}
                    {restockPreviewStatus === 'Aman'
                      ? 'Aman'
                      : restockPreviewStatus === 'Habis'
                        ? 'HABIS'
                        : 'KURANG'}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Jumlah yang Ditambahkan
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tanggal Tambah
                </label>
                <input
                  type="date"
                  required
                  value={restockDate}
                  onChange={(e) => setRestockDate(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Admin
                </label>
                <input
                  type="text"
                  required
                  value={restockAdmin}
                  onChange={(e) => setRestockAdmin(e.target.value)}
                  placeholder="Nama admin yang menambah stok"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Contoh: Pembelian bulanan / pengisian ulang"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingRestock}
                  className="rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#3A7312] disabled:opacity-60"
                >
                  {savingRestock ? 'Menyimpan...' : 'SIMPAN STOK'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH JENIS BARANG BARU */}
      {showAddItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#2B5B0C]">
                  TAMBAH JENIS BARANG BARU - {groupTag}
                </h3>
                <p className="text-xs text-slate-600">
                  Barang baru otomatis masuk ke tabel Stok {groupTag}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddItemModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewItem} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Barang Baru
                </label>
                <input
                  type="text"
                  required
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={
                    activeGroup === 'RESIDENT'
                      ? 'Contoh: Sampo, Sabun, Sikat Gigi'
                      : 'Contoh: Sabun Cuci Piring, Disinfektan'
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Kategori
                </label>
                <input
                  type="text"
                  readOnly
                  value={
                    activeGroup === 'RESIDENT'
                      ? 'Resident'
                      : 'RT (Rumah Tangga)'
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-bold text-slate-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Stock Awal
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newItemInitialStock}
                    onChange={(e) => setNewItemInitialStock(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-[#478A16] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Jumlah Minimum
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newItemMinStock}
                    onChange={(e) => setNewItemMinStock(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-[#478A16] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                    placeholder="Pcs / Botol / Bungkus"
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tanggal Input
                  </label>
                  <input
                    type="date"
                    required
                    value={newItemDate}
                    onChange={(e) => setNewItemDate(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Admin
                </label>
                <input
                  type="text"
                  required
                  value={newItemAdmin}
                  onChange={(e) => setNewItemAdmin(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddItemModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNewItem}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60 ${
                    activeGroup === 'RESIDENT'
                      ? 'bg-[#478A16] hover:bg-[#3A7312]'
                      : 'bg-[#8A22A7] hover:bg-[#701B88]'
                  }`}
                >
                  {savingNewItem ? 'Menyimpan...' : 'SIMPAN BARANG BARU'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT JUMLAH MINIMUM */}
      {minEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#2B5B0C]">
                  Atur Jumlah Minimum
                </h3>
                <p className="text-xs font-semibold text-slate-600">
                  {minEditTarget.name} · {getGroupLabel(minEditTarget.group)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMinEditTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMinEdit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Jumlah Minimum
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={minEditValue}
                  onChange={(e) => setMinEditValue(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-[#478A16] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Satuan
                </label>
                <input
                  type="text"
                  required
                  value={minEditUnit}
                  onChange={(e) => setMinEditUnit(e.target.value)}
                  placeholder="Pcs / Botol / Bungkus"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMinEditTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMinEdit}
                  className="rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#3A7312] disabled:opacity-60"
                >
                  {savingMinEdit ? 'Menyimpan...' : 'SIMPAN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
