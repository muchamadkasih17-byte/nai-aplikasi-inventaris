import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  History,
  Home,
  Package,
  Plus,
  Printer,
  Search,
  Trash2,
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
    patch: { minStock?: number; unit?: string; initialStock?: number }
  ) => Promise<void>;
  onAddOpnameStock?: (entry: OpnameEntry) => Promise<boolean>;
  onUpdateOpnameEntry?: (
    oldEntry: OpnameEntry,
    updatedEntry: OpnameEntry
  ) => Promise<boolean>;
  onDeleteOpnameEntry?: (entry: OpnameEntry) => Promise<boolean>;
  onAdjustOpnameItemStock?: (params: {
    group: OpnameGroup;
    name: string;
    targetStockAkhir: number;
    currentStockAkhir: number;
    tanggal: string;
    namaAdmin: string;
    alasan: string;
    itemEntries: OpnameEntry[];
  }) => Promise<boolean>;
  onRenameOpnameItem?: (
    group: OpnameGroup,
    oldName: string,
    newName: string
  ) => Promise<void>;
  onDeleteOpnameItem?: (group: OpnameGroup, name: string) => Promise<void>;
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
  onUpdateOpnameEntry,
  onDeleteOpnameEntry,
  onAdjustOpnameItemStock,
  onRenameOpnameItem,
  onDeleteOpnameItem,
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

  // Modal Revisi Barang & Stok (Khusus Admin)
  const [reviseItemKey, setReviseItemKey] = useState<string | null>(null);
  const [reviseTab, setReviseTab] = useState<'data' | 'riwayat'>('data');
  const [reviseName, setReviseName] = useState('');
  const [reviseUnit, setReviseUnit] = useState('Pcs');
  const [reviseMinStock, setReviseMinStock] = useState('0');
  const [reviseTargetStock, setReviseTargetStock] = useState('0');
  const [reviseDate, setReviseDate] = useState(() => todayISO());
  const [reviseAdmin, setReviseAdmin] = useState(() => activeUserName);
  const [reviseReason, setReviseReason] = useState('');
  const [savingReviseItem, setSavingReviseItem] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(false);

  // Modal Revisi Transaksi Individu (Khusus Admin)
  const [editingEntry, setEditingEntry] = useState<OpnameEntry | null>(null);
  const [editEntryDate, setEditEntryDate] = useState(() => todayISO());
  const [editEntryPJ, setEditEntryPJ] = useState('');
  const [editEntryNote, setEditEntryNote] = useState('');
  const [editEntryMasuk, setEditEntryMasuk] = useState('0');
  const [editEntryKeluar, setEditEntryKeluar] = useState('0');
  const [savingEntryEdit, setSavingEntryEdit] = useState(false);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<
    string | null
  >(null);

  // Pencarian & Revisi Riwayat Transaksi Berdasarkan Tanggal
  const [startDate, setStartDate] = useState(() => getMonthStartISO());
  const [endDate, setEndDate] = useState(() => todayISO());
  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | 'RESIDENT' | 'RUMAH TANGGA'
  >('ALL');
  const [txTypeFilter, setTxTypeFilter] = useState<'ALL' | 'KELUAR' | 'MASUK'>(
    'ALL'
  );
  const [appliedFilter, setAppliedFilter] = useState<{
    startDate: string;
    endDate: string;
    category: 'ALL' | 'RESIDENT' | 'RUMAH TANGGA';
    txType: 'ALL' | 'KELUAR' | 'MASUK';
  }>(() => ({
    startDate: getMonthStartISO(),
    endDate: todayISO(),
    category: 'ALL',
    txType: 'ALL',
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

  const reviseTarget = useMemo(
    () =>
      reviseItemKey
        ? stockRows.find((r) => r.key === reviseItemKey) || null
        : null,
    [reviseItemKey, stockRows]
  );

  const reviseTargetEntries = useMemo(() => {
    if (!reviseTarget) return [];
    return entries
      .map((entry, idx) => ({
        entry,
        idx,
        normDate: normalizeDatePrefix(entry.tanggal),
      }))
      .filter(
        ({ entry }) =>
          entry.group === reviseTarget.group &&
          String(entry.kategori || '').trim().toLowerCase() ===
            reviseTarget.name.trim().toLowerCase()
      )
      .sort((a, b) => {
        if (a.normDate !== b.normDate) return b.normDate.localeCompare(a.normDate);
        return b.idx - a.idx;
      })
      .map((x) => x.entry);
  }, [entries, reviseTarget]);

  // Filtered riwayat transaksi (Masuk / Keluar / Stok Awal) untuk pencarian & revisi Admin
  const searchResults = useMemo(() => {
    const { startDate: s, endDate: e, category, txType } = appliedFilter;
    return entries
      .map((entry, idx) => ({
        entry,
        idx,
        normDate: normalizeDatePrefix(entry.tanggal),
      }))
      .filter(({ entry, normDate }) => {
        const masuk = Number(entry.stock) || 0;
        const keluar = Number(entry.jumlah) || 0;
        if (txType === 'KELUAR' && keluar <= 0) return false;
        if (txType === 'MASUK' && masuk <= 0) return false;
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

  const totalSearchMasuk = useMemo(
    () => searchResults.reduce((sum, e) => sum + (Number(e.stock) || 0), 0),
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

  const handleOpenReviseItem = (
    row: ComputedStockRow,
    tab: 'data' | 'riwayat' = 'data'
  ) => {
    setReviseItemKey(row.key);
    setReviseTab(tab);
    setReviseName(row.name);
    setReviseUnit(row.unit || 'Pcs');
    setReviseMinStock(String(row.minStock));
    setReviseTargetStock(String(row.stockAkhir));
    setReviseDate(todayISO());
    setReviseAdmin(activeUserName || 'Admin');
    setReviseReason('');
    setConfirmDeleteItem(false);
    setConfirmDeleteEntryId(null);
  };

  const handleSubmitReviseItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseTarget) return;

    const cleanName = reviseName.trim();
    if (!cleanName) {
      onValidationError('Nama barang wajib diisi.');
      return;
    }

    const nameChanged =
      cleanName.toLowerCase() !== reviseTarget.name.trim().toLowerCase() ||
      cleanName !== reviseTarget.name;

    if (
      cleanName.toLowerCase() !== reviseTarget.name.trim().toLowerCase() &&
      stockRows.some(
        (r) =>
          r.group === reviseTarget.group &&
          r.name.trim().toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      onValidationError(
        `Barang "${cleanName}" sudah ada di kategori ${getGroupLabel(reviseTarget.group)}.`
      );
      return;
    }

    const nextMin = Math.max(0, Math.floor(Number(reviseMinStock) || 0));
    const nextUnit = reviseUnit.trim() || 'Pcs';
    const nextTargetStock = Math.max(
      0,
      Math.floor(Number(reviseTargetStock) || 0)
    );
    const stockChanged = nextTargetStock !== reviseTarget.stockAkhir;
    const metaChanged =
      nextMin !== reviseTarget.minStock || nextUnit !== reviseTarget.unit;

    if (!nameChanged && !metaChanged && !stockChanged) {
      setReviseItemKey(null);
      return;
    }

    setSavingReviseItem(true);
    try {
      let currentName = reviseTarget.name;
      if (nameChanged && onRenameOpnameItem) {
        await onRenameOpnameItem(reviseTarget.group, currentName, cleanName);
        currentName = cleanName;
      }
      if (metaChanged && onUpdateOpnameItemMeta) {
        await onUpdateOpnameItemMeta(reviseTarget.group, currentName, {
          minStock: nextMin,
          unit: nextUnit,
        });
      }
      if (stockChanged && onAdjustOpnameItemStock) {
        await onAdjustOpnameItemStock({
          group: reviseTarget.group,
          name: currentName,
          targetStockAkhir: nextTargetStock,
          currentStockAkhir: reviseTarget.stockAkhir,
          tanggal: reviseDate || todayISO(),
          namaAdmin: reviseAdmin.trim() || activeUserName || 'Admin',
          alasan: reviseReason.trim(),
          itemEntries: reviseTargetEntries.map((ent) => ({
            ...ent,
            kategori: currentName,
          })),
        });
      }
      setReviseItemKey(null);
    } finally {
      setSavingReviseItem(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!reviseTarget || !onDeleteOpnameItem) return;
    setSavingReviseItem(true);
    try {
      await onDeleteOpnameItem(reviseTarget.group, reviseTarget.name);
      setReviseItemKey(null);
      setConfirmDeleteItem(false);
    } finally {
      setSavingReviseItem(false);
    }
  };

  const handleOpenEditEntry = (entry: OpnameEntry) => {
    setEditingEntry(entry);
    setEditEntryDate(normalizeDatePrefix(entry.tanggal) || todayISO());
    setEditEntryPJ(entry.namaPJ || activeUserName || 'Admin');
    setEditEntryNote(entry.keteranganSTP || '');
    setEditEntryMasuk(String(Math.max(0, Number(entry.stock) || 0)));
    setEditEntryKeluar(String(Math.max(0, Number(entry.jumlah) || 0)));
  };

  const handleSubmitEditEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !onUpdateOpnameEntry) return;
    const masuk = Math.max(0, Math.floor(Number(editEntryMasuk) || 0));
    const keluar = Math.max(0, Math.floor(Number(editEntryKeluar) || 0));
    if (!editEntryDate) {
      onValidationError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (!editEntryPJ.trim()) {
      onValidationError('Nama PJ / Admin wajib diisi.');
      return;
    }

    setSavingEntryEdit(true);
    try {
      const ok = await onUpdateOpnameEntry(editingEntry, {
        ...editingEntry,
        tanggal: editEntryDate,
        namaPJ: editEntryPJ.trim(),
        keteranganSTP: editEntryNote.trim(),
        stock: masuk,
        jumlah: keluar,
      });
      if (ok) {
        setEditingEntry(null);
      }
    } finally {
      setSavingEntryEdit(false);
    }
  };

  const handleConfirmDeleteEntry = async (entry: OpnameEntry) => {
    if (!onDeleteOpnameEntry) return;
    await onDeleteOpnameEntry(entry);
    setConfirmDeleteEntryId(null);
  };

  const getEntryBadge = (entry: OpnameEntry) => {
    const masuk = Number(entry.stock) || 0;
    const keluar = Number(entry.jumlah) || 0;
    const noteLower = String(entry.keteranganSTP || '').toLowerCase();
    if (noteLower.startsWith('revisi stok admin')) {
      return {
        label: 'Revisi Admin',
        className: 'bg-indigo-100 text-indigo-800',
      };
    }
    if (noteLower === 'stok awal' && keluar === 0) {
      return {
        label: 'Stok Awal',
        className: 'bg-sky-100 text-sky-800',
      };
    }
    if (masuk > 0 && keluar === 0) {
      return {
        label: 'Masuk',
        className: 'bg-emerald-100 text-emerald-800',
      };
    }
    if (keluar > 0 && masuk === 0) {
      return {
        label: 'Keluar',
        className: 'bg-red-100 text-red-700',
      };
    }
    return {
      label: 'Penyesuaian',
      className: 'bg-amber-100 text-amber-800',
    };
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
      txType: txTypeFilter,
    });
    setHasSearched(true);
  };

  const handleExportSearchExcel = () => {
    if (searchResults.length === 0) {
      onValidationError('Tidak ada hasil pencarian transaksi untuk diexport.');
      return;
    }
    const rows = searchResults.map((ent) => ({
      Tanggal: normalizeDatePrefix(ent.tanggal),
      'Nama Barang': ent.kategori,
      Kategori: getGroupLabel(ent.group),
      Jenis: getEntryBadge(ent).label,
      'Nama PJ': ent.namaPJ || '-',
      'Keterangan STP': ent.keteranganSTP || '-',
      'Jumlah Masuk': Number(ent.stock) || 0,
      'Jumlah Keluar': Number(ent.jumlah) || 0,
      'Stock Akhir': Number(ent.totalKeseluruhan) || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Stok');
    const tag = `${appliedFilter.startDate || 'awal'}_sd_${appliedFilter.endDate || 'akhir'}`;
    XLSX.writeFile(wb, `Riwayat_Stok_${tag}.xlsx`);
  };

  const handleExportSearchPdf = () => {
    if (searchResults.length === 0) {
      onValidationError('Tidak ada hasil pencarian transaksi untuk dicetak.');
      return;
    }
    const catLabel =
      appliedFilter.category === 'ALL'
        ? 'Semua Kategori'
        : getGroupLabel(appliedFilter.category);
    printPdfReport({
      title: 'Laporan Riwayat Transaksi Stok Opname',
      subtitle: 'Riwayat Penambahan, Pengambilan & Revisi Barang',
      filterInfo: `Periode: ${appliedFilter.startDate || '-'} s/d ${appliedFilter.endDate || '-'} | Kategori: ${catLabel}`,
      summaryCards: [
        { label: 'Total Transaksi', value: searchResults.length },
        { label: 'Total Masuk', value: totalSearchMasuk },
        { label: 'Total Keluar', value: totalSearchKeluar },
      ],
      columns: [
        { label: 'Tanggal', align: 'left' },
        { label: 'Nama Barang', align: 'left' },
        { label: 'Kategori', align: 'center' },
        { label: 'Jenis', align: 'center' },
        { label: 'Nama PJ', align: 'left' },
        { label: 'Keterangan', align: 'left' },
        { label: 'Masuk', align: 'right' },
        { label: 'Keluar', align: 'right' },
        { label: 'Sisa', align: 'right' },
      ],
      rows: searchResults.map((ent) => [
        normalizeDatePrefix(ent.tanggal),
        ent.kategori,
        getGroupLabel(ent.group),
        getEntryBadge(ent).label,
        ent.namaPJ || '-',
        ent.keteranganSTP || '-',
        Number(ent.stock) || 0,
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
            minimum, menambah stok, merevisi kesalahan input jumlah, atau
            menambahkan jenis barang baru.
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
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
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
                            <span>TAMBAH</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReviseItem(row, 'data')}
                            title="Revisi nama, satuan, stok akhir, atau riwayat transaksi barang ini"
                            className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-[11px] font-extrabold transition sm:text-xs ${
                              activeGroup === 'RESIDENT'
                                ? 'border-[#8A22A7]/40 bg-[#FAF6FC] text-[#6B1A82] hover:bg-[#EFE0F5]'
                                : 'border-[#478A16]/40 bg-[#F7F9F4] text-[#2B5B0C] hover:bg-[#D9EEBE]'
                            }`}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>REVISI</span>
                          </button>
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

      {/* RIWAYAT & REVISI TRANSAKSI STOK BERDASARKAN TANGGAL (KHUSUS ADMIN) */}
      <section className="rounded-2xl border border-[#D9EEBE] bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#2B5B0C] sm:text-lg">
              <CalendarDays className="h-5 w-5 text-[#8A22A7]" />
              <span>RIWAYAT &amp; REVISI TRANSAKSI STOK BERDASARKAN TANGGAL</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Admin dapat mencari, merevisi jumlah yang kelebihan/kekurangan,
              atau menghapus transaksi stok masuk &amp; keluar. Sisa stok
              dihitung ulang otomatis.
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
          className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5 sm:items-end"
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
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Jenis Transaksi
            </label>
            <select
              value={txTypeFilter}
              onChange={(e) =>
                setTxTypeFilter(e.target.value as 'ALL' | 'KELUAR' | 'MASUK')
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#478A16] focus:outline-none sm:text-sm"
            >
              <option value="ALL">Semua (Masuk &amp; Keluar)</option>
              <option value="KELUAR">Pengeluaran (Keluar)</option>
              <option value="MASUK">Masuk / Stok Awal</option>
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
            <strong>{searchResults.length}</strong> transaksi
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Total Masuk:{' '}
              <strong className="text-emerald-700">+{totalSearchMasuk}</strong>
            </span>
            <span>
              Total Keluar:{' '}
              <strong className="text-red-700">-{totalSearchKeluar}</strong>
            </span>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th className="px-3 py-2.5 text-left font-bold">Tanggal</th>
                <th className="px-3 py-2.5 text-left font-bold">Nama Barang</th>
                <th className="px-3 py-2.5 text-center font-bold">Kategori</th>
                <th className="px-3 py-2.5 text-center font-bold">Jenis</th>
                <th className="px-3 py-2.5 text-left font-bold">Nama PJ</th>
                <th className="px-3 py-2.5 text-left font-bold">Keterangan</th>
                <th className="px-3 py-2.5 text-right font-bold">Masuk</th>
                <th className="px-3 py-2.5 text-right font-bold">Keluar</th>
                <th className="px-3 py-2.5 text-right font-bold">Sisa</th>
                {(onUpdateOpnameEntry || onDeleteOpnameEntry) && (
                  <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {searchResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={onUpdateOpnameEntry || onDeleteOpnameEntry ? 10 : 9}
                    className="px-4 py-6 text-center text-xs font-medium text-slate-500"
                  >
                    Tidak ada transaksi barang pada rentang tanggal dan filter
                    tersebut.
                  </td>
                </tr>
              ) : (
                searchResults.map((ent) => {
                  const badge = getEntryBadge(ent);
                  const masuk = Number(ent.stock) || 0;
                  const keluar = Number(ent.jumlah) || 0;
                  const isConfirming = confirmDeleteEntryId === ent.id;
                  return (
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
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {ent.namaPJ || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {ent.keteranganSTP || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700">
                        {masuk > 0 ? `+${masuk}` : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-extrabold text-red-700">
                        {keluar > 0 ? `-${keluar}` : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-800">
                        {Number(ent.totalKeseluruhan) || 0}
                      </td>
                      {(onUpdateOpnameEntry || onDeleteOpnameEntry) && (
                        <td className="whitespace-nowrap px-3 py-2.5 text-center">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEntryId(null)}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDeleteEntry(ent)}
                                className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-red-700"
                              >
                                Hapus
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {onUpdateOpnameEntry && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditEntry(ent)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#8A22A7]/30 bg-[#FAF6FC] px-2.5 py-1 text-[11px] font-extrabold text-[#6B1A82] hover:bg-[#EFE0F5]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Revisi</span>
                                </button>
                              )}
                              {onDeleteOpnameEntry && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEntryId(ent.id)}
                                  title="Hapus transaksi ini"
                                  className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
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

      {/* MODAL REVISI BARANG & STOK (KHUSUS ADMIN) */}
      {reviseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-extrabold text-[#2B5B0C]">
                  Revisi Barang &amp; Stok (Admin)
                </h3>
                <p className="text-xs font-semibold text-slate-600">
                  {reviseTarget.name} · {getGroupLabel(reviseTarget.group)} ·
                  Sisa saat ini:{' '}
                  <strong className="text-slate-900">
                    {reviseTarget.stockAkhir} {reviseTarget.unit}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReviseItemKey(null);
                  setConfirmDeleteItem(false);
                }}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-2">
              <button
                type="button"
                onClick={() => setReviseTab('data')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-extrabold transition ${
                  reviseTab === 'data'
                    ? 'border-[#478A16] text-[#2B5B0C]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Data &amp; Koreksi Stok</span>
              </button>
              <button
                type="button"
                onClick={() => setReviseTab('riwayat')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-extrabold transition ${
                  reviseTab === 'riwayat'
                    ? 'border-[#8A22A7] text-[#6B1A82]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Riwayat Input ({reviseTargetEntries.length})</span>
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              {reviseTab === 'data' ? (
                <form onSubmit={handleSubmitReviseItem} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Nama Barang
                      </label>
                      <input
                        type="text"
                        required
                        value={reviseName}
                        onChange={(e) => setReviseName(e.target.value)}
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
                        value={reviseUnit}
                        onChange={(e) => setReviseUnit(e.target.value)}
                        placeholder="Pcs / Botol / Bungkus"
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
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
                        value={reviseMinStock}
                        onChange={(e) => setReviseMinStock(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-[#478A16] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Koreksi Jumlah Stok Akhir */}
                  <div className="rounded-2xl border border-[#D9EEBE] bg-[#F7F9F4] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-[#2B5B0C]">
                          Koreksi Jumlah Stok Akhir (Jika Lebih / Kurang)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Stock Awal: <strong>{reviseTarget.stockAwal}</strong>{' '}
                          · Masuk: <strong>+{reviseTarget.totalMasuk}</strong> ·
                          Keluar:{' '}
                          <strong>-{reviseTarget.jumlahKeluar}</strong> · Sisa
                          saat ini:{' '}
                          <strong>
                            {reviseTarget.stockAkhir} {reviseTarget.unit}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReviseTab('riwayat')}
                        className="text-[11px] font-extrabold text-[#6B1A82] underline hover:text-[#8A22A7]"
                      >
                        Ubah per transaksi →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Stok Akhir Sebenarnya ({reviseUnit || 'Pcs'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={reviseTargetStock}
                          onChange={(e) => setReviseTargetStock(e.target.value)}
                          className="min-h-[42px] w-full rounded-xl border border-[#478A16]/50 bg-white px-3 text-sm font-extrabold text-[#2B5B0C] focus:border-[#478A16] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Tanggal Revisi
                        </label>
                        <input
                          type="date"
                          required
                          value={reviseDate}
                          onChange={(e) => setReviseDate(e.target.value)}
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold focus:border-[#478A16] focus:outline-none"
                        />
                      </div>
                    </div>

                    {(() => {
                      const nextQty = Math.max(
                        0,
                        Math.floor(Number(reviseTargetStock) || 0)
                      );
                      const diff = nextQty - reviseTarget.stockAkhir;
                      return (
                        <div className="rounded-xl bg-white px-3 py-2 text-xs font-semibold border border-[#D9EEBE]">
                          Perubahan stok:{' '}
                          {diff === 0 ? (
                            <span className="text-slate-500">
                              Tidak berubah ({reviseTarget.stockAkhir})
                            </span>
                          ) : diff > 0 ? (
                            <span className="font-extrabold text-emerald-700">
                              +{diff} {reviseUnit || 'Pcs'} (
                              {reviseTarget.stockAkhir} → {nextQty})
                            </span>
                          ) : (
                            <span className="font-extrabold text-red-700">
                              {diff} {reviseUnit || 'Pcs'} (
                              {reviseTarget.stockAkhir} → {nextQty})
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Nama Admin
                        </label>
                        <input
                          type="text"
                          value={reviseAdmin}
                          onChange={(e) => setReviseAdmin(e.target.value)}
                          className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#478A16] focus:outline-none sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Alasan / Keterangan Revisi
                        </label>
                        <input
                          type="text"
                          value={reviseReason}
                          onChange={(e) => setReviseReason(e.target.value)}
                          placeholder="Contoh: Salah hitung stok awal"
                          className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-[#478A16] focus:outline-none sm:text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Danger zone: Hapus jenis barang */}
                  {onDeleteOpnameItem && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-red-800">
                        {confirmDeleteItem
                          ? `Hapus "${reviseTarget.name}" beserta seluruh riwayatnya?`
                          : 'Salah menambah jenis barang ini?'}
                      </span>
                      {confirmDeleteItem ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItem(false)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={savingReviseItem}
                            onClick={handleConfirmDeleteItem}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            Ya, Hapus Barang
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItem(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus Barang</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={() => setReviseItemKey(null)}
                      className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingReviseItem}
                      className="rounded-xl bg-[#478A16] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#3A7312] disabled:opacity-60"
                    >
                      {savingReviseItem ? 'Menyimpan...' : 'SIMPAN REVISI'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Edit atau hapus transaksi yang salah input (jumlah masuk
                    terlalu banyak/sedikit atau jumlah keluar keliru). Sisa stok
                    akan dihitung ulang otomatis secara kronologis.
                  </p>
                  {reviseTargetEntries.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-medium text-slate-500">
                      Belum ada riwayat transaksi untuk barang ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-xs">
                        <thead className="bg-slate-100 text-slate-800">
                          <tr>
                            <th className="px-3 py-2 text-left font-bold">
                              Tanggal
                            </th>
                            <th className="px-3 py-2 text-left font-bold">
                              Jenis &amp; Keterangan
                            </th>
                            <th className="px-3 py-2 text-right font-bold">
                              Masuk
                            </th>
                            <th className="px-3 py-2 text-right font-bold">
                              Keluar
                            </th>
                            <th className="px-3 py-2 text-right font-bold">
                              Sisa
                            </th>
                            <th className="px-3 py-2 text-center font-bold">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {reviseTargetEntries.map((ent) => {
                            const badge = getEntryBadge(ent);
                            const isConfirming =
                              confirmDeleteEntryId === ent.id;
                            return (
                              <tr key={ent.id} className="hover:bg-slate-50">
                                <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-700">
                                  <div>{normalizeDatePrefix(ent.tanggal)}</div>
                                  <div className="text-[10px] text-slate-500">
                                    {ent.namaPJ || '-'}
                                  </div>
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                  {ent.keteranganSTP && (
                                    <div className="mt-0.5 text-[11px] text-slate-600">
                                      {ent.keteranganSTP}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-extrabold text-emerald-700">
                                  {(Number(ent.stock) || 0) > 0
                                    ? `+${ent.stock}`
                                    : '-'}
                                </td>
                                <td className="px-3 py-2 text-right font-extrabold text-red-700">
                                  {(Number(ent.jumlah) || 0) > 0
                                    ? `-${ent.jumlah}`
                                    : '-'}
                                </td>
                                <td className="px-3 py-2 text-right font-bold text-slate-900">
                                  {Number(ent.totalKeseluruhan) || 0}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-center">
                                  {isConfirming ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteEntryId(null)
                                        }
                                        className="rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-600"
                                      >
                                        Batal
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleConfirmDeleteEntry(ent)
                                        }
                                        className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-extrabold text-white"
                                      >
                                        Hapus
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      {onUpdateOpnameEntry && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleOpenEditEntry(ent)
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#8A22A7]/30 bg-[#FAF6FC] px-2 py-1 text-[10px] font-extrabold text-[#6B1A82] hover:bg-[#EFE0F5]"
                                        >
                                          <Edit3 className="h-3 w-3" />
                                          <span>Edit</span>
                                        </button>
                                      )}
                                      {onDeleteOpnameEntry && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteEntryId(ent.id)
                                          }
                                          title="Hapus transaksi ini"
                                          className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-100"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL REVISI TRANSAKSI INDIVIDU (KHUSUS ADMIN) */}
      {editingEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#6B1A82]">
                  Revisi Transaksi Stok
                </h3>
                <p className="text-xs font-semibold text-slate-600">
                  {editingEntry.kategori} · {getGroupLabel(editingEntry.group)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEditEntry} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Jumlah Masuk
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editEntryMasuk}
                    onChange={(e) => setEditEntryMasuk(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 text-sm font-extrabold text-emerald-800 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Jumlah Keluar
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editEntryKeluar}
                    onChange={(e) => setEditEntryKeluar(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-red-300 bg-red-50/40 px-3 text-sm font-extrabold text-red-800 focus:border-red-600 focus:outline-none"
                  />
                </div>
              </div>

              {(() => {
                const oldNet =
                  (Number(editingEntry.stock) || 0) -
                  (Number(editingEntry.jumlah) || 0);
                const newNet =
                  Math.max(0, Math.floor(Number(editEntryMasuk) || 0)) -
                  Math.max(0, Math.floor(Number(editEntryKeluar) || 0));
                const delta = newNet - oldNet;
                return (
                  <div className="rounded-xl border border-[#E9D5F2] bg-[#FAF6FC] px-3 py-2 text-xs text-slate-700">
                    Dampak ke sisa stok:{' '}
                    {delta === 0 ? (
                      <strong>Tidak berubah</strong>
                    ) : delta > 0 ? (
                      <strong className="text-emerald-700">
                        +{delta} dari sebelumnya
                      </strong>
                    ) : (
                      <strong className="text-red-700">
                        {delta} dari sebelumnya
                      </strong>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tanggal Transaksi
                </label>
                <input
                  type="date"
                  required
                  value={editEntryDate}
                  onChange={(e) => setEditEntryDate(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#8A22A7] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nama PJ / Admin
                </label>
                <input
                  type="text"
                  required
                  value={editEntryPJ}
                  onChange={(e) => setEditEntryPJ(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-[#8A22A7] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={editEntryNote}
                  onChange={(e) => setEditEntryNote(e.target.value)}
                  placeholder="Contoh: Revisi salah input jumlah"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#8A22A7] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEntryEdit}
                  className="rounded-xl bg-[#8A22A7] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#701B88] disabled:opacity-60"
                >
                  {savingEntryEdit ? 'Menyimpan...' : 'SIMPAN REVISI'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
