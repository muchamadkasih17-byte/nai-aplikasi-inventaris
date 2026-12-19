import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Lock,
  MinusCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CustomColumn, InventarisItem, RoomGICheck, UploadProgressInfo } from '../types';
import { todayISO } from '../services/storageService';
import {
  computeEffectiveRoomItems,
  computeGlobalInventory,
  normalizeTextKey,
} from '../utils/inventoryHelpers';
import {
  downloadRoomTemplateXlsx,
  exportDataPerKamarXlsx,
  exportInventarisGlobalXlsx,
  parseRoomTemplateFile,
  RoomTemplateRow,
} from '../utils/dataTransfer';
import { printPdfReport } from '../utils/pdfReport';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';

type ConditionFilter = 'Semua' | 'Baik' | 'Kurang Baik' | 'Perlu Diganti';

export interface AdjustOrDeleteBarangParams {
  mode: 'kurangi' | 'hapus_sebagian' | 'hapus_total';
  ruangan: string;
  namaBarang: string;
  kurangiBaik: number;
  kurangiKurang: number;
  kurangiBuruk: number;
  hapusSemuaKamar?: boolean;
}

interface InventarisListProps {
  mode: 'per_kamar' | 'global';
  items: InventarisItem[];
  roomChecks: RoomGICheck[];
  customColumns: CustomColumn[];
  rooms: string[];
  isAdmin: boolean;
  embedded?: boolean;
  staffVisible?: boolean;
  onToggleStaffVisible?: () => void;
  onBack: () => void;
  onSwitchMode?: (nextMode: 'per_kamar' | 'global') => void;
  onSyncSheet?: () => Promise<boolean>;
  onAddNew: (defaultRoom?: string) => void;
  onQuickAddRoom?: () => void;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  onDeleteRoomsBatch?: (roomNames: string[]) => Promise<void>;
  onEdit: (item: InventarisItem) => void;
  onDelete: (item: InventarisItem) => void;
  onDeleteBatch?: (items: InventarisItem[]) => Promise<void>;
  onAdjustOrDeleteBarang?: (params: AdjustOrDeleteBarangParams) => Promise<void>;
  onUploadRoomRows?: (
    roomName: string,
    rows: RoomTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: UploadProgressInfo) => void
  ) => Promise<void>;
  onOpenVerifyRoom?: (roomName: string) => void;
  onShowFeedback?: (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => void;
}

export const InventarisListScreen: React.FC<InventarisListProps> = ({
  mode,
  items,
  roomChecks: _roomChecks,
  rooms,
  isAdmin,
  embedded = false,
  staffVisible,
  onToggleStaffVisible,
  onBack,
  onSyncSheet,
  onAddNew,
  onQuickAddRoom,
  onDeleteRoom,
  onDeleteRoomsBatch,
  onEdit,
  onDelete,
  onDeleteBatch,
  onAdjustOrDeleteBarang,
  onUploadRoomRows,
  onOpenVerifyRoom,
  onShowFeedback,
}) => {
  const [search, setSearch] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [condFilter, setCondFilter] = useState<ConditionFilter>('Semua');
  const [syncing, setSyncing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<InventarisItem | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<string | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const [expandedGlobalItem, setExpandedGlobalItem] = useState<string | null>(null);

  // Centang Pilih Banyak Barang (Admin)
  const [selectedItemKeys, setSelectedItemKeys] = useState<Set<string>>(() => new Set());
  const [showConfirmDeleteBatch, setShowConfirmDeleteBatch] = useState(false);
  const [deletingBatch, setDeletingBatch] = useState(false);

  // Modal Pilih Kamar yang Mau Dihapus (Admin)
  const [showDeleteRoomsModal, setShowDeleteRoomsModal] = useState(false);
  const [selectedRoomsToDelete, setSelectedRoomsToDelete] = useState<Set<string>>(() => new Set());
  const [deletingRoomsBatch, setDeletingRoomsBatch] = useState(false);

  // Upload Excel Per Kamar
  const [uploadRoom, setUploadRoom] = useState<string>(rooms[0] || '');
  const [uploadMode, setUploadMode] = useState<'tambah' | 'ganti'>('tambah');
  const [pendingUploadRows, setPendingUploadRows] = useState<RoomTemplateRow[] | null>(null);
  const [pendingUploadFileName, setPendingUploadFileName] = useState('');
  const [uploadingExcel, setUploadingExcel] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal [PILIH BARANG] (Admin: Kurangi Jumlah / Hapus Sebagian / Hapus Total)
  const [pilihModalOpen, setPilihModalOpen] = useState(false);
  const [pilihRoom, setPilihRoom] = useState<string>('');
  const [pilihItemName, setPilihItemName] = useState<string>('');
  const [pilihActionMode, setPilihActionMode] = useState<
    'kurangi' | 'hapus_sebagian' | 'hapus_total'
  >('kurangi');
  const [kurangiBaik, setKurangiBaik] = useState<number>(0);
  const [kurangiKurang, setKurangiKurang] = useState<number>(0);
  const [kurangiBuruk, setKurangiBuruk] = useState<number>(0);
  const [hapusCondition, setHapusCondition] = useState<'baik' | 'kurang' | 'buruk'>('baik');
  const [hapusSebagianQty, setHapusSebagianQty] = useState<number>(1);
  const [hapusSemuaKamar, setHapusSemuaKamar] = useState<boolean>(false);
  const [submittingPilih, setSubmittingPilih] = useState(false);

  // Data Awal seluruh kamar (Master) ditarik langsung menjadi Inventaris Global
  const effectiveRoomItems = useMemo(
    () => computeEffectiveRoomItems(items, []),
    [items]
  );

  const globalItems = useMemo(
    () => computeGlobalInventory(effectiveRoomItems),
    [effectiveRoomItems]
  );

  const roomStatsMap = useMemo(() => {
    const map = new Map<string, { jenis: number; total: number; rusak: number }>();
    rooms.forEach((rm) => {
      map.set(normalizeTextKey(rm), { jenis: 0, total: 0, rusak: 0 });
    });
    effectiveRoomItems.forEach((it) => {
      const k = normalizeTextKey(it.ruangan);
      const cur = map.get(k) || { jenis: 0, total: 0, rusak: 0 };
      cur.jenis += 1;
      cur.total += it.total;
      cur.rusak += it.buruk;
      map.set(k, cur);
    });
    return map;
  }, [rooms, effectiveRoomItems]);

  const filteredPerKamar = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveRoomItems.filter((it) => {
      if (
        selectedRoom &&
        normalizeTextKey(it.ruangan) !== normalizeTextKey(selectedRoom)
      ) {
        return false;
      }
      if (
        q &&
        !it.namaBarang.toLowerCase().includes(q) &&
        !it.ruangan.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (condFilter === 'Baik' && it.baik <= 0) return false;
      if (condFilter === 'Kurang Baik' && it.kurang <= 0) return false;
      if (condFilter === 'Perlu Diganti' && it.buruk <= 0) return false;
      return true;
    });
  }, [effectiveRoomItems, selectedRoom, search, condFilter]);

  const filteredGlobal = useMemo(() => {
    const q = search.trim().toLowerCase();
    return globalItems.filter((it) => {
      if (q && !it.namaBarang.toLowerCase().includes(q)) return false;
      if (condFilter === 'Baik' && it.totalBaik <= 0) return false;
      if (condFilter === 'Kurang Baik' && it.totalKurang <= 0) return false;
      if (condFilter === 'Perlu Diganti' && it.totalBuruk <= 0) return false;
      return true;
    });
  }, [globalItems, search, condFilter]);

  const globalTotals = useMemo(
    () =>
      globalItems.reduce(
        (acc, it) => ({
          baik: acc.baik + it.totalBaik,
          kurang: acc.kurang + it.totalKurang,
          buruk: acc.buruk + it.totalBuruk,
          total: acc.total + it.totalKeseluruhan,
        }),
        { baik: 0, kurang: 0, buruk: 0, total: 0 }
      ),
    [globalItems]
  );

  // Item yang sedang dipilih di modal [PILIH BARANG]
  const activePilihRoomItems = useMemo(() => {
    if (!pilihRoom) return effectiveRoomItems;
    return effectiveRoomItems.filter(
      (it) => normalizeTextKey(it.ruangan) === normalizeTextKey(pilihRoom)
    );
  }, [effectiveRoomItems, pilihRoom]);

  const activePilihItem = useMemo(() => {
    if (!pilihItemName) return null;
    if (pilihRoom) {
      return (
        effectiveRoomItems.find(
          (it) =>
            normalizeTextKey(it.ruangan) === normalizeTextKey(pilihRoom) &&
            normalizeTextKey(it.namaBarang) === normalizeTextKey(pilihItemName)
        ) || null
      );
    }
    return (
      effectiveRoomItems.find(
        (it) => normalizeTextKey(it.namaBarang) === normalizeTextKey(pilihItemName)
      ) || null
    );
  }, [effectiveRoomItems, pilihRoom, pilihItemName]);

  const activePilihGlobalRow = useMemo(() => {
    if (!pilihItemName) return null;
    return (
      globalItems.find(
        (g) => normalizeTextKey(g.namaBarang) === normalizeTextKey(pilihItemName)
      ) || null
    );
  }, [globalItems, pilihItemName]);

  if (!isAdmin && mode === 'per_kamar') {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-12 w-12 text-red-600" />
        <h2 className="mt-3 text-xl font-extrabold text-red-700">
          Akses Ditolak, Hanya untuk Admin.
        </h2>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 min-h-[46px] rounded-2xl bg-[#478A16] px-6 text-sm font-extrabold text-white"
        >
          Kembali ke Dashboard
        </button>
      </div>
    );
  }

  const openPilihBarangModal = (prefillRoom?: string, prefillBarang?: string, globalAllRooms = false) => {
    const firstRoomItem = effectiveRoomItems[0];
    const targetRoom = prefillRoom || selectedRoom || firstRoomItem?.ruangan || rooms[0] || '';
    const itemsInRoom = effectiveRoomItems.filter(
      (it) => normalizeTextKey(it.ruangan) === normalizeTextKey(targetRoom)
    );
    const targetBarang =
      prefillBarang ||
      itemsInRoom[0]?.namaBarang ||
      effectiveRoomItems[0]?.namaBarang ||
      '';

    setPilihRoom(globalAllRooms ? '' : targetRoom);
    setPilihItemName(targetBarang);
    setPilihActionMode('kurangi');
    setKurangiBaik(0);
    setKurangiKurang(0);
    setKurangiBuruk(0);
    setHapusCondition('baik');
    setHapusSebagianQty(1);
    setHapusSemuaKamar(globalAllRooms);
    setPilihModalOpen(true);
  };

  const handleConfirmPilihBarang = async () => {
    if (!onAdjustOrDeleteBarang) return;
    if (!pilihItemName) {
      onShowFeedback?.('error', 'Pilih Barang', 'Silakan pilih nama barang terlebih dahulu.');
      return;
    }

    const effectiveRoom =
      pilihRoom ||
      (activePilihGlobalRow?.rooms[0]?.ruangan ?? '');

    if (pilihActionMode !== 'hapus_total' && !effectiveRoom) {
      onShowFeedback?.(
        'error',
        'Pilih Ruangan Spesifik',
        'Untuk mengurangi jumlah atau hapus sebagian, pilih salah satu ruangan tempat barang berada.'
      );
      return;
    }

    if (pilihActionMode === 'kurangi' && kurangiBaik === 0 && kurangiKurang === 0 && kurangiBuruk === 0) {
      onShowFeedback?.(
        'error',
        'Jumlah Pengurangan Kosong',
        'Masukkan minimal 1 jumlah yang akan dikurangi.'
      );
      return;
    }

    if (pilihActionMode === 'hapus_sebagian' && hapusSebagianQty <= 0) {
      onShowFeedback?.('error', 'Jumlah Hapus Tidak Valid', 'Masukkan jumlah minimal 1.');
      return;
    }

    let payloadKurangiBaik = kurangiBaik;
    let payloadKurangiKurang = kurangiKurang;
    let payloadKurangiBuruk = kurangiBuruk;
    if (pilihActionMode === 'hapus_sebagian') {
      payloadKurangiBaik = hapusCondition === 'baik' ? hapusSebagianQty : 0;
      payloadKurangiKurang = hapusCondition === 'kurang' ? hapusSebagianQty : 0;
      payloadKurangiBuruk = hapusCondition === 'buruk' ? hapusSebagianQty : 0;
    }

    setSubmittingPilih(true);
    await onAdjustOrDeleteBarang({
      mode: pilihActionMode,
      ruangan: effectiveRoom,
      namaBarang: pilihItemName,
      kurangiBaik: payloadKurangiBaik,
      kurangiKurang: payloadKurangiKurang,
      kurangiBuruk: payloadKurangiBuruk,
      hapusSemuaKamar: pilihActionMode === 'hapus_total' && (hapusSemuaKamar || !pilihRoom),
    });
    setSubmittingPilih(false);
    setPilihModalOpen(false);
  };

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const handleSelectExcelFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!uploadRoom) {
      onShowFeedback?.(
        'error',
        'Pilih Ruangan Terlebih Dahulu',
        'Setiap barang dari Excel wajib masuk ke ruangan tertentu.'
      );
      return;
    }
    const rows = await parseRoomTemplateFile(file);
    if (rows.length === 0) {
      onShowFeedback?.(
        'error',
        'File Kosong / Format Tidak Sesuai',
        'Pastikan kolom file berisi: Nama Barang | Baik | Kurang Baik | Perlu Diganti.'
      );
      return;
    }
    setPendingUploadFileName(file.name);
    setPendingUploadRows(rows);
  };

  const handleConfirmUploadRows = async () => {
    if (!pendingUploadRows || !uploadRoom || !onUploadRoomRows) return;
    setUploadingExcel(true);
    setUploadProgress(null);
    await onUploadRoomRows(uploadRoom, pendingUploadRows, uploadMode, (info) =>
      setUploadProgress(info)
    );
    setUploadingExcel(false);
    setPendingUploadRows(null);
  };

  const makeRowKey = (ruangan: string, namaBarang: string) =>
    `${normalizeTextKey(ruangan)}__${normalizeTextKey(namaBarang)}`;

  const selectedItemsList = useMemo(() => {
    if (selectedItemKeys.size === 0) return [] as InventarisItem[];
    return effectiveRoomItems
      .filter((row) => selectedItemKeys.has(makeRowKey(row.ruangan, row.namaBarang)))
      .map((row, idx): InventarisItem =>
        row.sourceItem || {
          id: row.id,
          nomor: idx + 1,
          kelompok: row.ruangan,
          inspectionDate: row.tanggalUpdate,
          namaBarang: row.namaBarang,
          stock: row.total,
          tanggalMasuk: '',
          qtyIn: 0,
          tanggalKeluar: '',
          qtyOut: 0,
          baik: row.baik,
          kurang: row.kurang,
          buruk: row.buruk,
          totalStock: row.total,
        }
      );
  }, [effectiveRoomItems, selectedItemKeys]);

  const allFilteredSelected =
    filteredPerKamar.length > 0 &&
    filteredPerKamar.every((row) =>
      selectedItemKeys.has(makeRowKey(row.ruangan, row.namaBarang))
    );

  const toggleSelectAllFiltered = () => {
    setSelectedItemKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredPerKamar.forEach((row) =>
          next.delete(makeRowKey(row.ruangan, row.namaBarang))
        );
      } else {
        filteredPerKamar.forEach((row) =>
          next.add(makeRowKey(row.ruangan, row.namaBarang))
        );
      }
      return next;
    });
  };

  const toggleSelectRow = (ruangan: string, namaBarang: string) => {
    const key = makeRowKey(ruangan, namaBarang);
    setSelectedItemKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleConfirmDeleteSelectedItems = async () => {
    if (selectedItemsList.length === 0) return;
    setDeletingBatch(true);
    try {
      if (onDeleteBatch) {
        await onDeleteBatch(selectedItemsList);
      } else {
        for (const it of selectedItemsList) {
          onDelete(it);
        }
      }
      setSelectedItemKeys(new Set());
      setShowConfirmDeleteBatch(false);
    } finally {
      setDeletingBatch(false);
    }
  };

  const toggleSelectRoomToDelete = (roomName: string) => {
    setSelectedRoomsToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(roomName)) next.delete(roomName);
      else next.add(roomName);
      return next;
    });
  };

  const handleConfirmDeleteSelectedRooms = async () => {
    const targets = Array.from(selectedRoomsToDelete);
    if (targets.length === 0) return;
    setDeletingRoomsBatch(true);
    try {
      if (onDeleteRoomsBatch) {
        await onDeleteRoomsBatch(targets);
      } else if (onDeleteRoom) {
        for (const rm of targets) {
          await onDeleteRoom(rm);
        }
      }
      if (
        selectedRoom &&
        targets.some((rm) => normalizeTextKey(rm) === normalizeTextKey(selectedRoom))
      ) {
        setSelectedRoom('');
      }
      setSelectedRoomsToDelete(new Set());
      setShowDeleteRoomsModal(false);
    } finally {
      setDeletingRoomsBatch(false);
    }
  };

  const handleExportPdf = () => {
    if (mode === 'per_kamar') {
      printPdfReport({
        title: 'LAPORAN DATA INVENTARIS PER KAMAR',
        subtitle: `Filter Ruangan: ${selectedRoom || 'Semua Ruangan'}`,
        summaryCards: [
          { label: 'Total Baris', value: String(filteredPerKamar.length) },
          {
            label: 'Total Baik',
            value: String(filteredPerKamar.reduce((s, r) => s + r.baik, 0)),
          },
          {
            label: 'Kurang Baik',
            value: String(filteredPerKamar.reduce((s, r) => s + r.kurang, 0)),
          },
          {
            label: 'Perlu Diganti',
            value: String(filteredPerKamar.reduce((s, r) => s + r.buruk, 0)),
          },
        ],
        columns: [
          { label: 'No', align: 'center' },
          { label: 'Ruangan' },
          { label: 'Nama Barang' },
          { label: 'Baik', align: 'right' },
          { label: 'Kurang Baik', align: 'right' },
          { label: 'Perlu Diganti / Rusak', align: 'right' },
          { label: 'Total', align: 'right' },
        ],
        rows: filteredPerKamar.map((r, i) => [
          i + 1,
          r.ruangan,
          r.namaBarang,
          r.baik,
          r.kurang,
          r.buruk,
          r.total,
        ]),
      });
    } else {
      printPdfReport({
        title: 'LAPORAN INVENTARIS GLOBAL KESELURUHAN',
        subtitle: 'Penjumlahan otomatis seluruh barang dari semua ruangan',
        summaryCards: [
          { label: 'Jenis Barang', value: String(filteredGlobal.length) },
          { label: 'Total Baik', value: String(globalTotals.baik) },
          { label: 'Kurang Baik', value: String(globalTotals.kurang) },
          { label: 'Total Global', value: String(globalTotals.total) },
        ],
        columns: [
          { label: 'No', align: 'center' },
          { label: 'Nama Barang' },
          { label: 'Total Baik', align: 'right' },
          { label: 'Total Kurang Baik', align: 'right' },
          { label: 'Total Perlu Diganti / Rusak', align: 'right' },
          { label: 'Total Keseluruhan', align: 'right' },
        ],
        rows: filteredGlobal.map((r, i) => [
          i + 1,
          r.namaBarang,
          r.totalBaik,
          r.totalKurang,
          r.totalBuruk,
          r.totalKeseluruhan,
        ]),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3">
          {!embedded && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Dashboard</span>
            </button>
          )}
          <div>
            <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-2xl">
              {mode === 'per_kamar'
                ? 'Data Inventaris Per Kamar'
                : 'Inventaris Global (Otomatis dari Data Awal Kamar)'}
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              {mode === 'per_kamar'
                ? 'Setiap barang wajib masuk ruangan tertentu. Data ini otomatis dicocokkan dengan hasil cek Staff.'
                : 'Rekap tabel Spreadsheet gabungan otomatis dari data awal seluruh kamar, beserta menu tambah barang ke salah satu kamar.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && !embedded && onToggleStaffVisible && (
            <StaffVisibilityToggle
              visible={staffVisible}
              onToggle={onToggleStaffVisible}
            />
          )}

          {isAdmin && onSyncSheet && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#478A16]/30 bg-[#EEF7E2] px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE]"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Sinkron...' : 'Sync Spreadsheet'}</span>
            </button>
          )}

          {isAdmin && onAdjustOrDeleteBarang && effectiveRoomItems.length > 0 && (
            <button
              type="button"
              onClick={() => openPilihBarangModal(selectedRoom || undefined, undefined, mode === 'global')}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border-2 border-amber-500 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 sm:text-sm"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>PILIH BARANG</span>
            </button>
          )}

          {isAdmin && mode === 'per_kamar' && onQuickAddRoom && (
            <button
              type="button"
              onClick={onQuickAddRoom}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#478A16] bg-white px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2] sm:text-sm"
            >
              <BedDouble className="h-4 w-4" />
              <span>+ Tambah Kamar</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onAddNew(selectedRoom || undefined)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#2B5B0C] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>
                {mode === 'global' ? 'TAMBAH BARANG DI KAMAR' : 'TAMBAH BARANG'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* RINGKASAN GLOBAL */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#478A16]/20 bg-white p-4">
          <div className="text-xs font-bold text-slate-500">Total Keseluruhan</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-[#2B5B0C]">
            {globalTotals.total}
          </div>
        </div>
        <div className="rounded-2xl border border-[#7EC226]/30 bg-[#EEF7E2]/70 p-4">
          <div className="text-xs font-bold text-[#2B5B0C]">Total Baik</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-[#478A16]">
            {globalTotals.baik}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <div className="text-xs font-bold text-amber-800">Total Kurang Baik</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-amber-800">
            {globalTotals.kurang}
          </div>
        </div>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4">
          <div className="text-xs font-bold text-red-800">Total Perlu Diganti</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-red-700">
            {globalTotals.buruk}
          </div>
        </div>
      </div>

      {/* KARTU KAMAR 3 BERDERET (KHUSUS MODE DATA PER KAMAR) */}
      {mode === 'per_kamar' && (
        <section className="rounded-3xl border border-[#478A16]/20 bg-white p-3.5 shadow-xs sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                Daftar Ruangan ({rooms.length} Kamar) — Klik Kartu untuk Filter
              </h2>
              <p className="text-[11px] text-slate-500 sm:text-xs">
                Tampilan 3 kartu berderet ke samping. Klik ulang kartu aktif untuk tampilkan semua ruangan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (onDeleteRoomsBatch || onDeleteRoom) && rooms.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoomsToDelete(new Set(selectedRoom ? [selectedRoom] : []));
                    setShowDeleteRoomsModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-red-300 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Pilih Kamar Hapus</span>
                </button>
              )}
              {selectedRoom && (
                <>
                  {isAdmin && onOpenVerifyRoom && (
                    <button
                      type="button"
                      onClick={() => onOpenVerifyRoom(selectedRoom)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#478A16] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
                    >
                      <span>Verifikasi / ACC {selectedRoom}</span>
                    </button>
                  )}
                  {isAdmin && onDeleteRoom && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRoom(selectedRoom)}
                      className="inline-flex items-center gap-1 rounded-xl border-2 border-red-300 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>HAPUS KAMAR</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedRoom('')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#478A16] bg-[#EEF7E2] px-3 py-1.5 text-xs font-extrabold text-[#2B5B0C]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Tampilkan Semua Kamar</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            {rooms.map((rm) => {
              const st = roomStatsMap.get(normalizeTextKey(rm)) || {
                jenis: 0,
                total: 0,
                rusak: 0,
              };
              const active =
                selectedRoom &&
                normalizeTextKey(selectedRoom) === normalizeTextKey(rm);
              return (
                <div
                  key={rm}
                  className={`flex min-h-[82px] flex-col justify-between rounded-2xl border-2 p-2.5 text-left transition-all sm:min-h-[96px] sm:p-3.5 ${
                    active
                      ? 'border-[#478A16] bg-[#EEF7E2] shadow-sm ring-2 ring-[#478A16]/25'
                      : 'border-slate-200 bg-[#F7F9F4] hover:border-[#7EC226] hover:bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedRoom(active ? '' : rm)}
                    className="flex flex-1 flex-col justify-between text-left"
                  >
                    <div className="flex w-full items-start justify-between gap-1">
                      <span className="line-clamp-2 text-[11px] font-extrabold leading-tight text-slate-900 sm:text-sm">
                        {rm}
                      </span>
                      <BedDouble
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#478A16]' : 'text-slate-400'
                        }`}
                      />
                    </div>
                    <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-1 text-[10px] font-bold sm:text-xs">
                      <span className="font-num text-[#2B5B0C]">
                        {st.total} unit
                      </span>
                      {st.rusak > 0 ? (
                        <span className="font-num rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-extrabold text-red-700">
                          Rusak: {st.rusak}
                        </span>
                      ) : (
                        <span className="text-slate-500">{st.jenis} jenis</span>
                      )}
                    </div>
                  </button>
                  {isAdmin && onDeleteRoom && (
                    <div className="mt-2 flex justify-end border-t border-slate-200/70 pt-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteRoom(rm);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[10px] font-extrabold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>HAPUS KAMAR</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TEMPLATE & UPLOAD EXCEL PER KAMAR (KHUSUS MODE PER KAMAR) */}
      {mode === 'per_kamar' && onUploadRoomRows && (
        <section className="rounded-3xl border border-[#478A16]/20 bg-[#F7F9F4] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                <FileSpreadsheet className="h-5 w-5 text-[#478A16]" />
                <span>Download Template &amp; Upload Excel Per Kamar</span>
              </h2>
              <p className="text-xs text-slate-600">
                Format Excel: Nama Barang | Baik | Kurang Baik | Perlu Diganti. Otomatis masuk ke kamar terpilih &amp; update Data Global.
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                1. Pilih Ruangan *
              </label>
              <select
                value={uploadRoom}
                onChange={(e) => setUploadRoom(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
              >
                {rooms.map((rm) => (
                  <option key={rm} value={rm}>
                    {rm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                2. Mode Upload
              </label>
              <select
                value={uploadMode}
                onChange={(e) =>
                  setUploadMode(e.target.value as 'tambah' | 'ganti')
                }
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
              >
                <option value="tambah">Mode Tambah (Gabung/Update)</option>
                <option value="ganti">Mode Ganti Data Kamar (Timpa)</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => downloadRoomTemplateXlsx(uploadRoom || 'Kamar')}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#478A16] bg-white px-3 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]"
              >
                <Download className="h-4 w-4" />
                <span>Download Template</span>
              </button>
            </div>

            <div className="flex items-end">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleSelectExcelFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-3 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Excel Kamar</span>
              </button>
            </div>
          </div>

          {uploadProgress && uploadProgress.total > 0 && (() => {
            const pct = Math.round((uploadProgress.current / uploadProgress.total) * 100);
            const hasFail = uploadProgress.failed > 0;
            const isDone = uploadProgress.current >= uploadProgress.total && !uploadingExcel;
            return (
              <div
                className={`mt-3 space-y-2 rounded-2xl border-2 p-3.5 ${
                  hasFail
                    ? 'border-red-300 bg-red-50'
                    : isDone
                    ? 'border-[#478A16] bg-[#EEF7E2]'
                    : 'border-[#478A16]/50 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                  <span className={hasFail ? 'text-red-800' : 'text-[#2B5B0C]'}>
                    {uploadProgress.current} data dari {uploadProgress.total} data terupload ({pct}%)
                  </span>
                  <span className="text-[11px] font-bold text-slate-600">
                    Berhasil: {uploadProgress.succeeded} • Gagal: {uploadProgress.failed}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      hasFail ? 'bg-red-500' : 'bg-[#478A16]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {hasFail && uploadProgress.errorMessage && (
                  <div className="text-[11px] font-bold text-red-700">
                    Catatan gagal: {uploadProgress.errorMessage}
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* FILTER & EXPORT BAR */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'per_kamar'
                  ? 'Cari barang atau ruangan...'
                  : 'Cari nama barang global...'
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] pl-9 pr-3 text-sm font-semibold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>

          {mode === 'per_kamar' && (
            <select
              value={selectedRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold text-slate-800"
            >
              <option value="">Semua Ruangan ({rooms.length})</option>
              {rooms.map((rm) => (
                <option key={rm} value={rm}>
                  {rm}
                </option>
              ))}
            </select>
          )}

          <select
            value={condFilter}
            onChange={(e) => setCondFilter(e.target.value as ConditionFilter)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold text-slate-800"
          >
            <option value="Semua">Semua Kondisi</option>
            <option value="Baik">Ada Baik</option>
            <option value="Kurang Baik">Ada Kurang Baik</option>
            <option value="Perlu Diganti">Ada Perlu Diganti</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (mode === 'per_kamar') {
                exportDataPerKamarXlsx(
                  filteredPerKamar,
                  selectedRoom || 'Semua_Ruangan'
                );
              } else {
                exportInventarisGlobalXlsx(filteredGlobal);
              }
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#478A16] bg-[#EEF7E2] px-3.5 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE]"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* TABEL DATA */}
      {mode === 'per_kamar' ? (
        <div className="space-y-3">
          {isAdmin && selectedItemKeys.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-red-300 bg-red-50 px-4 py-3 shadow-xs">
              <span className="text-xs font-extrabold text-red-900 sm:text-sm">
                {selectedItemKeys.size} barang dipilih untuk dihapus
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedItemKeys(new Set())}
                  className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Batal Pilih
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmDeleteBatch(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-extrabold text-white hover:bg-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Barang Terpilih ({selectedItemKeys.size})</span>
                </button>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[#478A16] text-xs font-extrabold uppercase text-white">
                    {isAdmin && (
                      <th className="w-11 px-3 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          title="Pilih Semua Barang"
                          aria-label="Pilih Semua Barang"
                          className="h-4 w-4 cursor-pointer rounded accent-[#2B5B0C]"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3.5">Ruangan</th>
                    <th className="px-4 py-3.5">Nama Barang</th>
                    <th className="px-4 py-3.5 text-right">Baik</th>
                    <th className="px-4 py-3.5 text-right">Kurang Baik</th>
                    <th className="px-4 py-3.5 text-right">Perlu Diganti / Rusak</th>
                    <th className="px-4 py-3.5 text-right">Total</th>
                    <th className="px-4 py-3.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPerKamar.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isAdmin ? 8 : 7}
                        className="px-4 py-10 text-center text-sm font-semibold text-slate-500"
                      >
                        Belum ada data barang. Klik &ldquo;+ Tambah Barang&rdquo; atau upload Template Excel per kamar.
                      </td>
                    </tr>
                  ) : (
                    filteredPerKamar.map((row, idx) => {
                      const rowKey = makeRowKey(row.ruangan, row.namaBarang);
                      const isChecked = selectedItemKeys.has(rowKey);
                      const editableItem: InventarisItem = row.sourceItem || {
                        id: row.id,
                        nomor: idx + 1,
                        kelompok: row.ruangan,
                        inspectionDate: row.tanggalUpdate,
                        namaBarang: row.namaBarang,
                        stock: row.total,
                        tanggalMasuk: '',
                        qtyIn: 0,
                        tanggalKeluar: '',
                        qtyOut: 0,
                        baik: row.baik,
                        kurang: row.kurang,
                        buruk: row.buruk,
                        totalStock: row.total,
                      };
                      return (
                        <tr
                          key={`${row.ruangan}-${row.namaBarang}`}
                          className={isChecked ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-[#F7F9F4]'}
                        >
                          {isAdmin && (
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectRow(row.ruangan, row.namaBarang)}
                                aria-label={`Pilih ${row.namaBarang} di ${row.ruangan}`}
                                className="h-4 w-4 cursor-pointer rounded accent-red-600"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3 font-bold text-[#2B5B0C]">
                            <div className="flex items-center gap-1.5">
                              <BedDouble className="h-4 w-4 shrink-0 text-[#478A16]" />
                              <span>{row.ruangan}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {row.namaBarang}
                          </td>
                        <td className="font-num px-4 py-3 text-right font-extrabold text-[#478A16]">
                          {row.baik}
                        </td>
                        <td className="font-num px-4 py-3 text-right font-extrabold text-amber-700">
                          {row.kurang}
                        </td>
                        <td className="font-num px-4 py-3 text-right font-extrabold text-red-700">
                          {row.buruk}
                        </td>
                        <td className="font-num px-4 py-3 text-right font-extrabold text-slate-900">
                          {row.total}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-center gap-1.5">
                            {onAdjustOrDeleteBarang && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPilihBarangModal(row.ruangan, row.namaBarang, false)
                                }
                                title="Kurangi Jumlah / Hapus Sebagian / Hapus Total"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                              >
                                <MinusCircle className="h-3.5 w-3.5" />
                                <span>Kurangi / Pilih</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEdit(editableItem)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-[#EEF7E2]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(editableItem)}
                              className="inline-flex h-8 items-center rounded-lg border border-red-200 bg-white px-2 text-xs font-bold text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
          </div>
        </div>
      ) : (
        /* TABEL INVENTARIS GLOBAL (OTOMATIS) */
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#2B5B0C] text-xs font-extrabold uppercase text-white">
                  <th className="px-4 py-3.5">Nama Barang</th>
                  <th className="px-4 py-3.5 text-right">Total Baik</th>
                  <th className="px-4 py-3.5 text-right">Total Kurang Baik</th>
                  <th className="px-4 py-3.5 text-right">
                    Total Perlu Diganti / Rusak
                  </th>
                  <th className="px-4 py-3.5 text-right">Total Keseluruhan</th>
                  <th className="px-4 py-3.5 text-center">Sebaran &amp; Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGlobal.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm font-semibold text-slate-500"
                    >
                      Belum ada data global. Tambahkan barang melalui menu Data Per Kamar.
                    </td>
                  </tr>
                ) : (
                  filteredGlobal.map((g) => {
                    const isExpanded = expandedGlobalItem === g.namaBarang;
                    return (
                      <React.Fragment key={g.namaBarang}>
                        <tr className="hover:bg-[#F7F9F4]">
                          <td className="px-4 py-3 font-extrabold text-slate-900">
                            <div className="flex items-center gap-2">
                              <Package className="h-4 w-4 shrink-0 text-[#478A16]" />
                              <span>{g.namaBarang}</span>
                            </div>
                          </td>
                          <td className="font-num px-4 py-3 text-right font-extrabold text-[#478A16]">
                            {g.totalBaik}
                          </td>
                          <td className="font-num px-4 py-3 text-right font-extrabold text-amber-700">
                            {g.totalKurang}
                          </td>
                          <td className="font-num px-4 py-3 text-right font-extrabold text-red-700">
                            {g.totalBuruk}
                          </td>
                          <td className="font-num px-4 py-3 text-right text-base font-extrabold text-[#2B5B0C]">
                            {g.totalKeseluruhan}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedGlobalItem(
                                    isExpanded ? null : g.namaBarang
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F7F9F4] px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-[#EEF7E2]"
                              >
                                <span>{g.rooms.length} ruang</span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {isAdmin && onAdjustOrDeleteBarang && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPilihBarangModal(
                                      g.rooms[0]?.ruangan || '',
                                      g.namaBarang,
                                      false
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                  <span>Atur / Hapus</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[#F7F9F4]">
                            <td colSpan={6} className="px-6 py-3">
                              <div className="flex flex-wrap gap-2">
                                {g.rooms.map((rm) => (
                                  <div
                                    key={rm.ruangan}
                                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                  >
                                    <div>
                                      <span className="font-extrabold text-[#2B5B0C]">
                                        {rm.ruangan}:
                                      </span>{' '}
                                      <span className="font-num font-bold text-slate-900">
                                        {rm.total}
                                      </span>{' '}
                                      <span className="font-num text-[11px] text-slate-500">
                                        (B:{rm.baik} / K:{rm.kurang} / G:{rm.buruk})
                                      </span>
                                    </div>
                                    {isAdmin && onAdjustOrDeleteBarang && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openPilihBarangModal(
                                            rm.ruangan,
                                            g.namaBarang,
                                            false
                                          )
                                        }
                                        className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-200"
                                      >
                                        Atur
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL [PILIH BARANG] ADMIN (Kurangi Jumlah / Hapus Sebagian / Hapus Total) */}
      {pilihModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#2B5B0C] px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-[#D9EEBE]" />
                <h3 className="text-base font-extrabold">
                  Atur / Kurangi / Hapus Barang (Admin)
                </h3>
              </div>
              <button
                type="button"
                disabled={submittingPilih}
                onClick={() => setPilihModalOpen(false)}
                className="rounded-xl p-1 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[80vh] space-y-4 overflow-y-auto p-5 text-sm">
              {/* Pilih Ruangan & Barang */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">
                    Ruangan / Kamar
                  </label>
                  <select
                    value={pilihRoom}
                    onChange={(e) => {
                      const nextRoom = e.target.value;
                      setPilihRoom(nextRoom);
                      if (nextRoom) {
                        const firstInRoom = effectiveRoomItems.find(
                          (it) => normalizeTextKey(it.ruangan) === normalizeTextKey(nextRoom)
                        );
                        if (firstInRoom) setPilihItemName(firstInRoom.namaBarang);
                        setHapusSemuaKamar(false);
                      }
                    }}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-900"
                  >
                    {pilihActionMode === 'hapus_total' && (
                      <option value="">-- Semua Ruangan (Hapus Global) --</option>
                    )}
                    {rooms.map((rm) => (
                      <option key={rm} value={rm}>
                        {rm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700">
                    Nama Barang *
                  </label>
                  <select
                    value={pilihItemName}
                    onChange={(e) => setPilihItemName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-900"
                  >
                    {(pilihRoom ? activePilihRoomItems : globalItems).length === 0 ? (
                      <option value="">-- Tidak ada barang --</option>
                    ) : pilihRoom ? (
                      activePilihRoomItems.map((it) => (
                        <option key={`${it.ruangan}-${it.namaBarang}`} value={it.namaBarang}>
                          {it.namaBarang} (Total: {it.total})
                        </option>
                      ))
                    ) : (
                      globalItems.map((g) => (
                        <option key={g.namaBarang} value={g.namaBarang}>
                          {g.namaBarang} (Global: {g.totalKeseluruhan})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Info Stok Terkini */}
              {(activePilihItem || activePilihGlobalRow) && (
                <div className="rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-3 text-xs">
                  <div className="font-extrabold text-[#2B5B0C]">
                    Stok Saat Ini{' '}
                    {pilihRoom && activePilihItem
                      ? `di ${activePilihItem.ruangan}`
                      : '(Global Semua Kamar)'}
                    :
                  </div>
                  <div className="font-num mt-1.5 grid grid-cols-4 gap-2 text-center font-bold">
                    <div className="rounded-xl bg-[#EEF7E2] p-2 text-[#2B5B0C]">
                      <div>Baik</div>
                      <div className="text-base font-extrabold">
                        {pilihRoom && activePilihItem
                          ? activePilihItem.baik
                          : activePilihGlobalRow?.totalBaik ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-amber-100 p-2 text-amber-900">
                      <div>Krg Baik</div>
                      <div className="text-base font-extrabold">
                        {pilihRoom && activePilihItem
                          ? activePilihItem.kurang
                          : activePilihGlobalRow?.totalKurang ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-red-100 p-2 text-red-900">
                      <div>Rusak</div>
                      <div className="text-base font-extrabold">
                        {pilihRoom && activePilihItem
                          ? activePilihItem.buruk
                          : activePilihGlobalRow?.totalBuruk ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white p-2 text-slate-900 border border-slate-200">
                      <div>Total</div>
                      <div className="text-base font-extrabold">
                        {pilihRoom && activePilihItem
                          ? activePilihItem.total
                          : activePilihGlobalRow?.totalKeseluruhan ?? 0}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Pilih Jenis Aksi */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                  Pilih Aksi Admin
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPilihActionMode('kurangi');
                      if (!pilihRoom && activePilihGlobalRow?.rooms[0]?.ruangan) {
                        setPilihRoom(activePilihGlobalRow.rooms[0].ruangan);
                      }
                    }}
                    className={`min-h-[42px] rounded-xl border-2 px-2 py-2 text-xs font-extrabold transition-colors ${
                      pilihActionMode === 'kurangi'
                        ? 'border-[#478A16] bg-[#EEF7E2] text-[#2B5B0C]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Kurangi Jumlah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPilihActionMode('hapus_sebagian');
                      if (!pilihRoom && activePilihGlobalRow?.rooms[0]?.ruangan) {
                        setPilihRoom(activePilihGlobalRow.rooms[0].ruangan);
                      }
                    }}
                    className={`min-h-[42px] rounded-xl border-2 px-2 py-2 text-xs font-extrabold transition-colors ${
                      pilihActionMode === 'hapus_sebagian'
                        ? 'border-amber-600 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Hapus Sebagian
                  </button>
                  <button
                    type="button"
                    onClick={() => setPilihActionMode('hapus_total')}
                    className={`min-h-[42px] rounded-xl border-2 px-2 py-2 text-xs font-extrabold transition-colors ${
                      pilihActionMode === 'hapus_total'
                        ? 'border-red-600 bg-red-50 text-red-700'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Hapus Total
                  </button>
                </div>
              </div>

              {/* Form sesuai aksi */}
              {pilihActionMode === 'kurangi' && activePilihItem && (
                <div className="space-y-3 rounded-2xl border border-slate-200 p-3.5">
                  <div className="text-xs font-bold text-slate-700">
                    Masukkan jumlah yang akan dikurangi dari kondisi berikut:
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-extrabold text-[#2B5B0C]">
                        Kurangi Baik
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={activePilihItem.baik}
                        value={kurangiBaik}
                        onChange={(e) =>
                          setKurangiBaik(
                            Math.min(activePilihItem.baik, Math.max(0, Number(e.target.value)))
                          )
                        }
                        className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-amber-900">
                        Kurangi Krg Baik
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={activePilihItem.kurang}
                        value={kurangiKurang}
                        onChange={(e) =>
                          setKurangiKurang(
                            Math.min(activePilihItem.kurang, Math.max(0, Number(e.target.value)))
                          )
                        }
                        className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-red-900">
                        Kurangi Rusak
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={activePilihItem.buruk}
                        value={kurangiBuruk}
                        onChange={(e) =>
                          setKurangiBuruk(
                            Math.min(activePilihItem.buruk, Math.max(0, Number(e.target.value)))
                          )
                        }
                        className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#EEF7E2] px-3 py-2 text-xs font-bold text-[#2B5B0C]">
                    Sisa setelah dikurangi: Baik {Math.max(0, activePilihItem.baik - kurangiBaik)}, Krg Baik{' '}
                    {Math.max(0, activePilihItem.kurang - kurangiKurang)}, Rusak{' '}
                    {Math.max(0, activePilihItem.buruk - kurangiBuruk)} (Total{' '}
                    {Math.max(0, activePilihItem.total - kurangiBaik - kurangiKurang - kurangiBuruk)})
                  </div>
                </div>
              )}

              {pilihActionMode === 'hapus_sebagian' && activePilihItem && (
                <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/50 p-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-extrabold text-amber-900">
                        Kondisi yang Dihapus Sebagian
                      </label>
                      <select
                        value={hapusCondition}
                        onChange={(e) =>
                          setHapusCondition(e.target.value as 'baik' | 'kurang' | 'buruk')
                        }
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold"
                      >
                        <option value="baik">Baik (Stok: {activePilihItem.baik})</option>
                        <option value="kurang">Kurang Baik (Stok: {activePilihItem.kurang})</option>
                        <option value="buruk">Perlu Diganti / Rusak (Stok: {activePilihItem.buruk})</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-extrabold text-amber-900">
                        Jumlah Dihapus
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(
                          1,
                          hapusCondition === 'baik'
                            ? activePilihItem.baik
                            : hapusCondition === 'kurang'
                            ? activePilihItem.kurang
                            : activePilihItem.buruk
                        )}
                        value={hapusSebagianQty}
                        onChange={(e) => setHapusSebagianQty(Math.max(1, Number(e.target.value)))}
                        className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm font-extrabold"
                      />
                    </div>
                  </div>
                </div>
              )}

              {pilihActionMode === 'hapus_total' && (
                <div className="space-y-2 rounded-2xl border-2 border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
                  <p className="font-extrabold">
                    Barang <strong>{pilihItemName || '-'}</strong> akan dihapus total dari{' '}
                    <strong>
                      {!pilihRoom || hapusSemuaKamar
                        ? 'SELURUH RUANGAN (Global)'
                        : `ruangan ${pilihRoom}`}
                    </strong>
                    !
                  </p>
                  {pilihRoom && (
                    <label className="flex items-center gap-2 font-bold">
                      <input
                        type="checkbox"
                        checked={hapusSemuaKamar}
                        onChange={(e) => setHapusSemuaKamar(e.target.checked)}
                        className="h-4 w-4 accent-red-600"
                      />
                      <span>Sekaligus hapus barang ini di semua kamar lainnya</span>
                    </label>
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={submittingPilih}
                  onClick={() => setPilihModalOpen(false)}
                  className="min-h-[46px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-700"
                >
                  BATAL
                </button>
                <button
                  type="button"
                  disabled={submittingPilih || !pilihItemName}
                  onClick={handleConfirmPilihBarang}
                  className={`min-h-[46px] flex-1 rounded-2xl text-sm font-extrabold text-white disabled:opacity-50 ${
                    pilihActionMode === 'hapus_total'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-[#478A16] hover:bg-[#2B5B0C]'
                  }`}
                >
                  {submittingPilih
                    ? 'MENYIMPAN...'
                    : pilihActionMode === 'hapus_total'
                    ? 'HAPUS TOTAL'
                    : 'SIMPAN PERUBAHAN'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI UPLOAD EXCEL */}
      {pendingUploadRows && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#478A16] px-5 py-4 text-white">
              <h3 className="text-base font-extrabold">
                Konfirmasi Upload Data Excel Kamar
              </h3>
              <button
                type="button"
                disabled={uploadingExcel}
                onClick={() => setPendingUploadRows(null)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-sm">
              <div className="rounded-2xl bg-[#F7F9F4] p-3.5 text-xs font-semibold text-slate-700 space-y-1">
                <div>
                  File: <strong>{pendingUploadFileName}</strong>
                </div>
                <div>
                  Ruangan Tujuan: <strong className="text-[#2B5B0C]">{uploadRoom}</strong>
                </div>
                <div>
                  Jumlah Baris Barang: <strong>{pendingUploadRows.length} item</strong>
                </div>
                <div>
                  Mode Upload:{' '}
                  <strong className={uploadMode === 'ganti' ? 'text-red-700' : 'text-[#478A16]'}>
                    {uploadMode === 'ganti'
                      ? 'Mode Ganti Data Kamar (Hapus data lama kamar ini lalu isi baru)'
                      : 'Mode Tambah (Tambahkan/perbarui barang di kamar ini)'}
                  </strong>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-bold text-slate-700">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Nama Barang</th>
                      <th className="px-2.5 py-1.5 text-right">Baik</th>
                      <th className="px-2.5 py-1.5 text-right">Kurang Baik</th>
                      <th className="px-2.5 py-1.5 text-right">Perlu Diganti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingUploadRows.map((r, i) => (
                      <tr key={i}>
                        <td className="px-2.5 py-1.5 font-semibold">{r.namaBarang}</td>
                        <td className="font-num px-2.5 py-1.5 text-right">{r.baik}</td>
                        <td className="font-num px-2.5 py-1.5 text-right">{r.kurang}</td>
                        <td className="font-num px-2.5 py-1.5 text-right">{r.buruk}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={uploadingExcel}
                  onClick={() => setPendingUploadRows(null)}
                  className="min-h-[46px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-700"
                >
                  BATAL
                </button>
                <button
                  type="button"
                  disabled={uploadingExcel}
                  onClick={handleConfirmUploadRows}
                  className="min-h-[46px] flex-1 rounded-2xl bg-[#478A16] text-sm font-extrabold text-white hover:bg-[#2B5B0C]"
                >
                  {uploadingExcel ? 'MENYIMPAN...' : 'YA, UPLOAD SEKARANG'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS BARANG */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-red-300 bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-slate-900">
              Hapus Barang?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Barang <strong>{confirmDelete.namaBarang}</strong> di ruangan{' '}
              <strong>{confirmDelete.kelompok}</strong> akan dihapus dan Data Global otomatis diperbarui.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(confirmDelete);
                  setConfirmDelete(null);
                }}
                className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-extrabold text-white hover:bg-red-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL KONFIRMASI HAPUS KAMAR */}
      {confirmDeleteRoom && onDeleteRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-red-300 bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-slate-900">
              Hapus Kamar: {confirmDeleteRoom}
            </h3>
            <p className="mt-2 text-sm font-semibold text-red-900">
              Yakin hapus Kamar ini? Semua data barang di kamar ini akan terhapus.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={deletingRoom}
                onClick={() => setConfirmDeleteRoom(null)}
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingRoom}
                onClick={async () => {
                  setDeletingRoom(true);
                  await onDeleteRoom(confirmDeleteRoom);
                  if (
                    selectedRoom &&
                    normalizeTextKey(selectedRoom) ===
                      normalizeTextKey(confirmDeleteRoom)
                  ) {
                    setSelectedRoom('');
                  }
                  setDeletingRoom(false);
                  setConfirmDeleteRoom(null);
                }}
                className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-extrabold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingRoom ? 'Menghapus...' : 'Ya, Hapus Kamar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS BANYAK BARANG TERCENTANG */}
      {showConfirmDeleteBatch && selectedItemsList.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-red-300 bg-white shadow-2xl">
            <div className="border-b border-red-100 bg-red-50 px-5 py-4">
              <h3 className="text-base font-extrabold text-red-900 sm:text-lg">
                Hapus {selectedItemsList.length} Barang Terpilih?
              </h3>
              <p className="mt-1 text-xs font-semibold text-red-800">
                Data barang di bawah ini akan dihapus permanen dan Inventaris Global otomatis diperbarui.
              </p>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-3">
              <ul className="divide-y divide-slate-100 text-xs sm:text-sm">
                {selectedItemsList.map((it) => (
                  <li
                    key={`${it.kelompok}-${it.namaBarang}`}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{it.namaBarang}</div>
                      <div className="text-[11px] font-semibold text-[#2B5B0C]">
                        {it.kelompok || '-'}
                      </div>
                    </div>
                    <span className="font-num text-xs font-extrabold text-slate-600">
                      {it.totalStock} unit
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
              <button
                type="button"
                disabled={deletingBatch}
                onClick={() => setShowConfirmDeleteBatch(false)}
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingBatch}
                onClick={handleConfirmDeleteSelectedItems}
                className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-extrabold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingBatch
                  ? 'Menghapus...'
                  : `Ya, Hapus (${selectedItemsList.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PILIH KAMAR YANG MAU DIHAPUS */}
      {showDeleteRoomsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop-in flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-red-300 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-red-100 bg-red-50 px-5 py-4">
              <div>
                <h3 className="text-base font-extrabold text-red-900 sm:text-lg">
                  Pilih Kamar yang Mau Dihapus
                </h3>
                <p className="mt-1 text-xs font-semibold text-red-800">
                  Centang 1 atau beberapa kamar. Perhatian: seluruh data barang di dalam kamar yang dipilih juga akan ikut terhapus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteRoomsModal(false)}
                className="rounded-xl p-1.5 text-red-700 hover:bg-red-100"
                aria-label="Tutup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-2.5 text-xs font-bold">
              <span className="text-slate-700">
                Terpilih: <strong className="text-red-700">{selectedRoomsToDelete.size}</strong> dari {rooms.length} kamar
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRoomsToDelete(new Set(rooms))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-50"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRoomsToDelete(new Set())}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-50"
                >
                  Batal Semua
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3">
              <div className="space-y-2">
                {rooms.map((rm) => {
                  const st = roomStatsMap.get(normalizeTextKey(rm)) || {
                    jenis: 0,
                    total: 0,
                    rusak: 0,
                  };
                  const checked = selectedRoomsToDelete.has(rm);
                  return (
                    <label
                      key={rm}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 transition-colors ${
                        checked
                          ? 'border-red-400 bg-red-50'
                          : 'border-slate-200 bg-[#F7F9F4] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectRoomToDelete(rm)}
                          className="h-4 w-4 cursor-pointer rounded accent-red-600"
                        />
                        <span className="text-sm font-extrabold text-slate-900">
                          {rm}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-600">
                        {st.jenis} jenis / {st.total} unit
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
              <button
                type="button"
                disabled={deletingRoomsBatch}
                onClick={() => setShowDeleteRoomsModal(false)}
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingRoomsBatch || selectedRoomsToDelete.size === 0}
                onClick={handleConfirmDeleteSelectedRooms}
                className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingRoomsBatch
                  ? 'Menghapus...'
                  : `Hapus ${selectedRoomsToDelete.size} Kamar Terpilih`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface InventarisFormProps {
  initialItem?: InventarisItem | null;
  defaultRoom?: string;
  rooms: string[];
  existingItemNames?: string[];
  customColumns: CustomColumn[];
  onCancel: () => void;
  onSave: (
    item: Omit<InventarisItem, 'id' | 'nomor'> & {
      id?: string;
      nomor?: number;
    }
  ) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const InventarisFormScreen: React.FC<InventarisFormProps> = ({
  initialItem,
  defaultRoom,
  rooms,
  existingItemNames = [],
  onCancel,
  onSave,
  onValidationError,
}) => {
  const [ruangan, setRuangan] = useState(
    initialItem?.kelompok || defaultRoom || rooms[0] || ''
  );
  const [namaBarang, setNamaBarang] = useState(initialItem?.namaBarang || '');
  const [baik, setBaik] = useState(initialItem ? Number(initialItem.baik || 0) : 1);
  const [kurang, setKurang] = useState(
    initialItem ? Number(initialItem.kurang || 0) : 0
  );
  const [buruk, setBuruk] = useState(
    initialItem ? Number(initialItem.buruk || 0) : 0
  );
  const [tanggalUpdate, setTanggalUpdate] = useState(
    initialItem?.inspectionDate || todayISO()
  );
  const [saving, setSaving] = useState(false);

  const totalAuto = Math.max(0, baik) + Math.max(0, kurang) + Math.max(0, buruk);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruangan.trim()) {
      onValidationError('Ruangan wajib dipilih. Tidak ada barang tanpa kamar.');
      return;
    }
    if (!namaBarang.trim()) {
      onValidationError('Nama Barang wajib diisi.');
      return;
    }
    setSaving(true);
    await onSave({
      id: initialItem?.id,
      nomor: initialItem?.nomor,
      kelompok: ruangan.trim(),
      inspectionDate: tanggalUpdate || todayISO(),
      namaBarang: namaBarang.trim(),
      stock: totalAuto,
      tanggalMasuk: initialItem?.tanggalMasuk || '',
      qtyIn: initialItem?.qtyIn || 0,
      tanggalKeluar: initialItem?.tanggalKeluar || '',
      qtyOut: initialItem?.qtyOut || 0,
      baik: Math.max(0, baik),
      kurang: Math.max(0, kurang),
      buruk: Math.max(0, buruk),
      totalStock: totalAuto,
      customValues: initialItem?.customValues || {},
      _overwriteExisting: true,
    });
    setSaving(false);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3 rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali</span>
        </button>
        <div>
          <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-xl">
            {initialItem ? 'Edit Barang Kamar' : 'Tambah Barang Baru Per Kamar'}
          </h1>
          <p className="text-xs text-slate-600">
            Cukup pilih kamar, ketik/pilih nama barang, lalu isi jumlah kondisinya.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-[#478A16]/20 bg-white p-5 shadow-sm sm:p-6"
      >
        <div>
          <label className="block text-xs font-extrabold text-slate-800 sm:text-sm">
            1. Pilih Ruangan / Kamar *
          </label>
          <select
            value={ruangan}
            onChange={(e) => setRuangan(e.target.value)}
            required
            className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-[#478A16]/30 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
          >
            {rooms.map((rm) => (
              <option key={rm} value={rm}>
                {rm}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-extrabold text-slate-800 sm:text-sm">
              2. Nama Barang *
            </label>
            <input
              type="text"
              list="inventaris-item-catalog"
              value={namaBarang}
              onChange={(e) => setNamaBarang(e.target.value)}
              placeholder="Ketik atau pilih: Kasur / Lemari / Kursi..."
              required
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
            {existingItemNames.length > 0 && (
              <datalist id="inventaris-item-catalog">
                {existingItemNames.map((nm) => (
                  <option key={nm} value={nm} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-800 sm:text-sm">
              Tanggal Update
            </label>
            <input
              type="date"
              value={tanggalUpdate}
              onChange={(e) => setTanggalUpdate(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="text-xs font-extrabold text-slate-800 sm:text-sm">
          3. Jumlah Berdasarkan Kondisi Barang
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#7EC226]/40 bg-[#EEF7E2]/60 p-3">
            <label className="block text-xs font-extrabold text-[#2B5B0C]">
              Baik
            </label>
            <input
              type="number"
              min={0}
              value={baik}
              onChange={(e) => setBaik(Math.max(0, Number(e.target.value)))}
              className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-[#478A16]/30 bg-white px-3 text-base font-extrabold text-[#2B5B0C]"
            />
          </div>

          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3">
            <label className="block text-xs font-extrabold text-amber-900">
              Kurang Baik
            </label>
            <input
              type="number"
              min={0}
              value={kurang}
              onChange={(e) => setKurang(Math.max(0, Number(e.target.value)))}
              className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-base font-extrabold text-amber-900"
            />
          </div>

          <div className="rounded-2xl border border-red-300 bg-red-50 p-3">
            <label className="block text-xs font-extrabold text-red-900">
              Perlu Diganti
            </label>
            <input
              type="number"
              min={0}
              value={buruk}
              onChange={(e) => setBuruk(Math.max(0, Number(e.target.value)))}
              className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-red-300 bg-white px-3 text-base font-extrabold text-red-900"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-[#EEF7E2] px-4 py-3">
          <span className="text-sm font-extrabold text-[#2B5B0C]">
            Total Otomatis (Baik + Kurang Baik + Perlu Diganti):
          </span>
          <span className="font-num text-2xl font-extrabold text-[#2B5B0C]">
            {totalAuto}
          </span>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-700"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-5 text-sm font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan & Update Global'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
