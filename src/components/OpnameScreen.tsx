import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  CloudUpload,
  Edit2,
  HardDrive,
  Lock,
  PackageCheck,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Search,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { OpnameEntry, OpnameGroup, OpnameItemDef } from '../types';
import {
  DailyOpnameSession,
  loadDailyOpnameSession,
  saveDailyOpnameSession,
  saveSharedDailyOperator,
  todayISO,
} from '../services/storageService';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';
import { AdminOpnameView, NewOpnameItemMeta } from './AdminOpnameView';

interface OpnameScreenProps {
  opnameItems: OpnameItemDef[];
  entries: OpnameEntry[];
  isAdmin: boolean;
  activeUserName?: string;
  showStokAwal?: boolean;
  showOpnameRekap?: boolean;
  staffVisible?: boolean;
  onToggleStaffVisible?: () => void;
  backLabel?: string;
  onBack: () => void;
  onSelectStockItem?: (group: OpnameGroup, itemName: string) => void;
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
  onShowFeedback?: (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => void;
  onValidationError: (msg: string) => void;
}

const makeItemKey = (grp: OpnameGroup, name: string) =>
  `${grp}__${name.trim().toUpperCase()}`;

export const OpnameScreen: React.FC<OpnameScreenProps> = (props) => {
  if (props.isAdmin) {
    return (
      <AdminOpnameView
        opnameItems={props.opnameItems}
        entries={props.entries}
        activeUserName={props.activeUserName}
        staffVisible={props.staffVisible}
        onToggleStaffVisible={props.onToggleStaffVisible}
        backLabel={props.backLabel}
        onBack={props.onBack}
        onAddOpnameItem={props.onAddOpnameItem}
        onUpdateOpnameItemMeta={props.onUpdateOpnameItemMeta}
        onAddOpnameStock={props.onAddOpnameStock}
        onUpdateOpnameEntry={props.onUpdateOpnameEntry}
        onDeleteOpnameEntry={props.onDeleteOpnameEntry}
        onAdjustOpnameItemStock={props.onAdjustOpnameItemStock}
        onRenameOpnameItem={props.onRenameOpnameItem}
        onDeleteOpnameItem={props.onDeleteOpnameItem}
        onSaveAllEntries={props.onSaveAllEntries}
        onValidationError={props.onValidationError}
      />
    );
  }
  return <StaffOpnameScreen {...props} />;
};

const StaffOpnameScreen: React.FC<OpnameScreenProps> = ({
  opnameItems,
  entries,
  isAdmin,
  showStokAwal = true,
  showOpnameRekap = true,
  staffVisible = false,
  onToggleStaffVisible,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onSelectStockItem,
  onAddOpnameItem,
  onRenameOpnameItem,
  onDeleteOpnameItem,
  onSaveAllEntries,
  onShowFeedback,
  onValidationError,
}) => {
  const [session, setSession] = useState<DailyOpnameSession>(() =>
    loadDailyOpnameSession()
  );

  // Alur Simpel Mode Staff: 'pick' -> 'form' -> 'rekap' (berulang)
  const [staffStep, setStaffStep] = useState<'pick' | 'form' | 'rekap'>('pick');
  const pjInputRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const rekapRef = useRef<HTMLElement | null>(null);

  const tanggal = session.tanggal;
  const namaPJ = session.namaPJ;
  const hasNamaPJ = namaPJ.trim().length > 0;
  const checkedKeys = useMemo(
    () => session.checkedKeys || [],
    [session.checkedKeys]
  );

  const setTanggal = (nextTanggal: string) => {
    saveSharedDailyOperator({ tanggal: nextTanggal, petugas: session.namaPJ });
    setSession((prev) => {
      const updatedDrafts: Record<string, OpnameEntry> = {};
      Object.entries(prev.drafts).forEach(([k, entry]) => {
        updatedDrafts[k] = { ...entry, tanggal: nextTanggal };
      });
      return { ...prev, tanggal: nextTanggal, drafts: updatedDrafts };
    });
  };

  const setNamaPJ = (nextPJ: string) => {
    saveSharedDailyOperator({ tanggal: session.tanggal, petugas: nextPJ });
    setSession((prev) => {
      const updatedDrafts: Record<string, OpnameEntry> = {};
      Object.entries(prev.drafts).forEach(([k, entry]) => {
        updatedDrafts[k] = { ...entry, namaPJ: nextPJ.trim() };
      });
      return { ...prev, namaPJ: nextPJ, drafts: updatedDrafts };
    });
  };

  useEffect(() => {
    saveDailyOpnameSession(session);
  }, [session]);

  // Gabungkan otomatis kategori barang yang ada di master maupun di riwayat entri
  const allOpnameItems = useMemo<OpnameItemDef[]>(() => {
    const map = new Map<string, OpnameItemDef>();
    opnameItems.forEach((it) => {
      const k = makeItemKey(it.group, it.name);
      if (!map.has(k)) map.set(k, it);
    });
    entries.forEach((e) => {
      const k = makeItemKey(e.group, e.kategori);
      if (!map.has(k) && e.kategori.trim()) {
        map.set(k, { group: e.group, name: e.kategori.trim() });
      }
    });
    return Array.from(map.values());
  }, [opnameItems, entries]);

  const [group, setGroup] = useState<OpnameGroup>('RESIDENT');
  const [search, setSearch] = useState('');

  const itemsInGroup = useMemo(
    () =>
      allOpnameItems
        .filter((it) => it.group === group)
        .filter((it) =>
          it.name.toLowerCase().includes(search.trim().toLowerCase())
        ),
    [allOpnameItems, group, search]
  );

  const [selectedItem, setSelectedItem] = useState(
    () => allOpnameItems.find((it) => it.group === 'RESIDENT')?.name || ''
  );

  useEffect(() => {
    const allInGroup = allOpnameItems.filter((it) => it.group === group);
    if (
      allInGroup.length > 0 &&
      !allInGroup.some((i) => i.name === selectedItem)
    ) {
      setSelectedItem(allInGroup[0].name);
    } else if (allInGroup.length === 0 && selectedItem !== '') {
      setSelectedItem('');
    }
  }, [group, allOpnameItems, selectedItem]);

  useEffect(() => {
    if (selectedItem && onSelectStockItem) {
      onSelectStockItem(group, selectedItem);
    }
  }, [group, selectedItem, onSelectStockItem]);

  const selectedKey = selectedItem ? makeItemKey(group, selectedItem) : '';
  const activeDraft = selectedKey ? session.drafts[selectedKey] : undefined;

  const itemEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.group === group &&
          e.kategori.toLowerCase() === selectedItem.toLowerCase()
      ),
    [entries, group, selectedItem]
  );

  const baseTotal = useMemo(() => {
    if (itemEntries.length === 0) return 0;
    return itemEntries[itemEntries.length - 1].totalKeseluruhan;
  }, [itemEntries]);

  const [keteranganSTP, setKeteranganSTP] = useState('');
  const [stokAwalInput, setStokAwalInput] = useState<number>(baseTotal);
  const [jumlah, setJumlah] = useState<number>(0);
  const [stock, setStock] = useState<number>(0);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  // Ubah nama / hapus item (Khusus Admin)
  const [renamingItem, setRenamingItem] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(false);

  // Filter tanggal, pencarian PJ, & neraca stok real gudang (Khusus Admin)
  const [filterLogDate, setFilterLogDate] = useState<string>(() => todayISO());
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [logSearch, setLogSearch] = useState<string>('');
  const [realStockInputs, setRealStockInputs] = useState<Record<string, string>>(
    {}
  );

  useEffect(() => {
    setRenamingItem(false);
    setConfirmDeleteItem(false);
    if (activeDraft) {
      setKeteranganSTP(activeDraft.keteranganSTP || '');
      setStokAwalInput(Number(activeDraft.totalSebelumnya ?? baseTotal));
      setJumlah(Number(activeDraft.jumlah || 0));
      setStock(Number(activeDraft.stock || 0));
    } else {
      setKeteranganSTP('');
      setStokAwalInput(baseTotal);
      setJumlah(0);
      setStock(0);
    }
  }, [selectedKey, activeDraft, baseTotal]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');

  // Mode Staf tidak boleh mengedit jumlah awal barang (selalu memakai baseTotal)
  const effectiveStokAwal = isAdmin ? Number(stokAwalInput || 0) : baseTotal;
  const effectiveStockMasuk = isAdmin ? Number(stock || 0) : 0;
  const currentTotal = activeDraft ? activeDraft.totalKeseluruhan : baseTotal;
  const predictedTotal = Math.max(
    0,
    effectiveStokAwal - Number(jumlah || 0) + effectiveStockMasuk
  );

  const progress = useMemo(() => {
    const draftedItems = allOpnameItems.filter((it) =>
      Boolean(session.drafts[makeItemKey(it.group, it.name)])
    );
    const skippedItems = allOpnameItems.filter((it) => {
      const k = makeItemKey(it.group, it.name);
      return !session.drafts[k] && session.skippedKeys.includes(k);
    });
    const sentItems = allOpnameItems.filter((it) => {
      const k = makeItemKey(it.group, it.name);
      return (
        !session.drafts[k] &&
        !session.skippedKeys.includes(k) &&
        session.sentKeys.includes(k)
      );
    });
    const remainingItems = allOpnameItems.filter((it) => {
      const k = makeItemKey(it.group, it.name);
      return (
        !session.drafts[k] &&
        !session.skippedKeys.includes(k) &&
        !session.sentKeys.includes(k)
      );
    });
    const draftEntries = Object.values(session.drafts);

    return {
      draftedItems,
      skippedItems,
      sentItems,
      remainingItems,
      draftEntries,
    };
  }, [allOpnameItems, session]);

  const handleSelectGroup = (nextGroup: OpnameGroup) => {
    if (!isAdmin && !hasNamaPJ) {
      onValidationError(
        'Nama PJ wajib diisi terlebih dahulu sebelum memilih RESIDENT atau RT.'
      );
      pjInputRef.current?.focus();
      return;
    }
    setGroup(nextGroup);
    if (!isAdmin) {
      setStaffStep('pick');
    }
  };

  const handlePickItem = (itemName: string) => {
    if (!isAdmin && !hasNamaPJ) {
      onValidationError(
        'Nama PJ wajib diisi terlebih dahulu sebelum memilih barang.'
      );
      pjInputRef.current?.focus();
      return;
    }
    setSelectedItem(itemName);
    if (!isAdmin) {
      setStaffStep('form');
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleToggleChecklist = (key: string) => {
    setSession((prev) => {
      const current = prev.checkedKeys || [];
      const exists = current.includes(key);
      return {
        ...prev,
        checkedKeys: exists
          ? current.filter((k) => k !== key)
          : [...current, key],
      };
    });
  };

  const handleSaveItemToDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaPJ.trim()) {
      onValidationError('Nama PJ wajib diisi terlebih dahulu ya.');
      pjInputRef.current?.focus();
      return;
    }
    if (!selectedItem) {
      onValidationError('Belum ada jenis barang yang dipilih.');
      return;
    }
    const adminEditedStokAwal = isAdmin && effectiveStokAwal !== baseTotal;
    if (
      Number(jumlah || 0) === 0 &&
      effectiveStockMasuk === 0 &&
      !adminEditedStokAwal &&
      !keteranganSTP.trim()
    ) {
      onValidationError(
        isAdmin
          ? 'Isi Jumlah Keluar, Stock Masuk, penyesuaian Stok Awal, atau keterangan cek harian.'
          : 'Isi Pemakaian / Jumlah Pakai atau Keterangan buat apa terlebih dahulu.'
      );
      return;
    }

    const key = makeItemKey(group, selectedItem);
    const entry: OpnameEntry = {
      id: session.drafts[key]?.id || `op-${Date.now()}`,
      group,
      kategori: selectedItem,
      tanggal: tanggal || todayISO(),
      namaPJ: namaPJ.trim(),
      keteranganSTP: keteranganSTP.trim(),
      jumlah: Number(jumlah || 0),
      stock: effectiveStockMasuk,
      totalSebelumnya: effectiveStokAwal,
      totalKeseluruhan: predictedTotal,
      useCustomBase: adminEditedStokAwal,
    };

    const nextDrafts = { ...session.drafts, [key]: entry };
    const nextSkipped = session.skippedKeys.filter((k) => k !== key);
    const nextSent = session.sentKeys.filter((k) => k !== key);
    const nextChecked = checkedKeys.includes(key)
      ? checkedKeys
      : [...checkedKeys, key];

    setSession((prev) => ({
      ...prev,
      drafts: nextDrafts,
      skippedKeys: nextSkipped,
      sentKeys: nextSent,
      checkedKeys: nextChecked,
    }));

    if (!isAdmin) {
      setStaffStep('rekap');
      onShowFeedback?.(
        'success',
        `${selectedItem} MASUK REKAP`,
        `Pemakaian: ${entry.jumlah} · Stok Akhir: ${predictedTotal}. Silakan ceklist lalu pilih Lanjut Pilih Barang atau Simpan Final.`
      );
      window.setTimeout(() => {
        rekapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }

    const nextPending = allOpnameItems.find((it) => {
      const k = makeItemKey(it.group, it.name);
      return (
        k !== key &&
        !nextDrafts[k] &&
        !nextSkipped.includes(k) &&
        !nextSent.includes(k)
      );
    });

    if (nextPending) {
      setGroup(nextPending.group);
      setSelectedItem(nextPending.name);
      onShowFeedback?.(
        'success',
        `${selectedItem} DISIMPAN DI PERANGKAT`,
        `Stok Akhir: ${predictedTotal}. Lanjut ke ${nextPending.name} (${
          nextPending.group === 'RUMAH TANGGA' ? 'RT' : nextPending.group
        }).`
      );
    } else {
      onShowFeedback?.(
        'success',
        `${selectedItem} DISIMPAN DI PERANGKAT`,
        'Siap dikirim ke Google Spreadsheet.'
      );
    }
  };

  const handleToggleSkipItem = () => {
    if (!selectedItem) return;
    const key = makeItemKey(group, selectedItem);
    const isCurrentlySkipped = session.skippedKeys.includes(key);
    const nextDrafts = { ...session.drafts };
    const nextSent = session.sentKeys.filter((k) => k !== key);
    let nextSkipped: string[];

    if (isCurrentlySkipped) {
      nextSkipped = session.skippedKeys.filter((k) => k !== key);
    } else {
      nextSkipped = [...session.skippedKeys, key];
      delete nextDrafts[key];
    }

    setSession((prev) => ({
      ...prev,
      drafts: nextDrafts,
      skippedKeys: nextSkipped,
      sentKeys: nextSent,
    }));

    if (!isCurrentlySkipped) {
      const nextPending = allOpnameItems.find((it) => {
        const k = makeItemKey(it.group, it.name);
        return (
          k !== key &&
          !nextDrafts[k] &&
          !nextSkipped.includes(k) &&
          !nextSent.includes(k)
        );
      });
      if (nextPending) {
        setGroup(nextPending.group);
        setSelectedItem(nextPending.name);
      }
      onShowFeedback?.(
        'success',
        `${selectedItem} DILEWATI`,
        nextPending
          ? `Lanjut ke ${nextPending.name}.`
          : 'Semua barang sudah ditangani!'
      );
    }
  };

  const handleUploadAllToSpreadsheet = async () => {
    if (!namaPJ.trim()) {
      onValidationError('Nama PJ wajib diisi dulu sebelum Simpan Final.');
      pjInputRef.current?.focus();
      return;
    }
    if (progress.draftEntries.length === 0) {
      onValidationError(
        'Minimal 1 barang harus dicatat terlebih dahulu sebelum Simpan Final.'
      );
      return;
    }

    const activeCheckedEntries =
      !isAdmin && showOpnameRekap
        ? progress.draftEntries.filter((e) =>
            checkedKeys.includes(makeItemKey(e.group, e.kategori))
          )
        : progress.draftEntries;

    if (!isAdmin && showOpnameRekap && activeCheckedEntries.length === 0) {
      onValidationError(
        'Centang ceklist minimal 1 barang di Rekap Stok sebelum menekan Simpan Final.'
      );
      return;
    }

    const normalizedEntries = activeCheckedEntries.map((entry) => ({
      ...entry,
      tanggal: tanggal || todayISO(),
      namaPJ: namaPJ.trim(),
    }));

    setUploadingBatch(true);
    try {
      const ok = await onSaveAllEntries(normalizedEntries);
      if (ok) {
        setSession((prev) => {
          const sentSet = new Set([
            ...prev.sentKeys,
            ...normalizedEntries.map((e) => makeItemKey(e.group, e.kategori)),
          ]);
          const sentKeySet = new Set(
            normalizedEntries.map((e) => makeItemKey(e.group, e.kategori))
          );
          const remainingDrafts: Record<string, OpnameEntry> = {};
          Object.entries(prev.drafts).forEach(([k, v]) => {
            if (!sentKeySet.has(k)) remainingDrafts[k] = v;
          });
          return {
            ...prev,
            drafts: remainingDrafts,
            sentKeys: Array.from(sentSet),
            checkedKeys: (prev.checkedKeys || []).filter((k) => !sentKeySet.has(k)),
          };
        });
        if (!isAdmin) {
          setStaffStep('pick');
        }
      }
    } catch (err) {
      onValidationError(
        err instanceof Error
          ? `Gagal menyimpan final: ${err.message}`
          : 'Terjadi kesalahan saat menyimpan final.'
      );
    } finally {
      setUploadingBatch(false);
    }
  };

  const handleResetDailyProgress = () => {
    setSession((prev) => ({
      ...prev,
      drafts: {},
      skippedKeys: [],
      sentKeys: [],
      checkedKeys: [],
    }));
    if (!isAdmin) {
      setStaffStep('pick');
    }
    onShowFeedback?.(
      'success',
      'PROGRES CATATAN HARIAN DIRESET',
      'Semua barang siap dicatat ulang dari awal hari ini.'
    );
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleaned = newItemName.trim();
    if (!cleaned) {
      onValidationError('Nama barang baru belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (
      allOpnameItems.some(
        (i) =>
          i.group === group && i.name.toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      onValidationError('Barang tersebut sudah ada di kategori ini.');
      return;
    }
    await onAddOpnameItem(group, cleaned);
    setSelectedItem(cleaned);
    setNewItemName('');
    setShowAddModal(false);
  };

  const isSelectedDrafted = Boolean(selectedKey && session.drafts[selectedKey]);
  const isSelectedSkipped = Boolean(
    selectedKey &&
      !isSelectedDrafted &&
      session.skippedKeys.includes(selectedKey)
  );
  const isSelectedSent = Boolean(
    selectedKey &&
      !isSelectedDrafted &&
      !isSelectedSkipped &&
      session.sentKeys.includes(selectedKey)
  );

  const combinedAuditRows = useMemo(() => {
    const drafts = Object.values(session.drafts).map((row) => ({
      ...row,
      _source: 'draft' as const,
    }));
    const synced = [...entries]
      .reverse()
      .map((row) => ({ ...row, _source: 'sheet' as const }));
    return [...drafts, ...synced];
  }, [session.drafts, entries]);

  const filteredAuditRows = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return combinedAuditRows.filter((row) => {
      const rowDate = String(row.tanggal || '').slice(0, 10);
      if (!showAllDates && filterLogDate && rowDate !== filterLogDate) {
        return false;
      }
      if (q) {
        const hit =
          (row.namaPJ || '').toLowerCase().includes(q) ||
          (row.kategori || '').toLowerCase().includes(q) ||
          (row.keteranganSTP || '').toLowerCase().includes(q) ||
          (row.group || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [combinedAuditRows, showAllDates, filterLogDate, logSearch]);

  const pjIssuanceSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        tanggal: string;
        namaPJ: string;
        totalKeluar: number;
        totalMasuk: number;
        items: Array<{ nama: string; group: OpnameGroup; keluar: number; masuk: number }>;
      }
    >();
    filteredAuditRows.forEach((row) => {
      const keluar = Number(row.jumlah || 0);
      const masuk = Number(row.stock || 0);
      if (keluar <= 0 && masuk <= 0) return;
      const tgl = String(row.tanggal || '-').slice(0, 10);
      const pj = (row.namaPJ || 'Tanpa Nama PJ').trim();
      const mapKey = `${tgl}__${pj.toUpperCase()}`;
      let rec = map.get(mapKey);
      if (!rec) {
        rec = { tanggal: tgl, namaPJ: pj, totalKeluar: 0, totalMasuk: 0, items: [] };
        map.set(mapKey, rec);
      }
      rec.totalKeluar += keluar;
      rec.totalMasuk += masuk;
      rec.items.push({
        nama: row.kategori,
        group: row.group,
        keluar,
        masuk,
      });
    });
    return Array.from(map.values());
  }, [filteredAuditRows]);

  const warehouseBalanceRows = useMemo(() => {
    return allOpnameItems.map((it) => {
      const k = makeItemKey(it.group, it.name);
      const list = entries.filter(
        (e) =>
          e.group === it.group &&
          e.kategori.toLowerCase() === it.name.toLowerCase()
      );
      const draft = session.drafts[k];
      const totalKeluar =
        list.reduce((s, e) => s + Number(e.jumlah || 0), 0) +
        (draft ? Number(draft.jumlah || 0) : 0);
      const totalMasuk =
        list.reduce((s, e) => s + Number(e.stock || 0), 0) +
        (draft ? Number(draft.stock || 0) : 0);
      const stokAkhirAplikasi = draft
        ? Number(draft.totalKeseluruhan || 0)
        : list.length > 0
        ? Number(list[list.length - 1].totalKeseluruhan || 0)
        : 0;
      const stokAwal =
        list.length > 0 && list[0].totalSebelumnya !== undefined
          ? Number(list[0].totalSebelumnya)
          : Math.max(0, stokAkhirAplikasi + totalKeluar - totalMasuk);
      const rawReal = realStockInputs[k];
      const dataReal =
        rawReal === undefined || rawReal === ''
          ? stokAkhirAplikasi
          : Math.max(0, Math.round(Number(rawReal)));
      const selisih = dataReal - stokAkhirAplikasi;

      return {
        key: k,
        group: it.group,
        name: it.name,
        stokAwal,
        totalMasuk,
        totalKeluar,
        stokAkhirAplikasi,
        dataReal,
        selisih,
        isSama: selisih === 0,
      };
    });
  }, [allOpnameItems, entries, session.drafts, realStockInputs]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[50px] sm:px-5 sm:text-base"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>

        {/* REVISI 4: Hanya Admin dapat menambahkan jenis barang & mengatur tampil di Staff */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {onToggleStaffVisible && (
              <StaffVisibilityToggle
                visible={staffVisible}
                onToggle={onToggleStaffVisible}
              />
            )}
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 sm:min-h-[50px] sm:px-5 sm:text-sm"
            >
              <Plus className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />
              <span>+ TAMBAH BARANG BARU</span>
            </button>
          </div>
        )}
      </div>

      {/* LANGKAH 1 & 2: TANGGAL HARI INI, NAMA PJ WAJIB, PILIH RESIDENT / RT & PILIH BARANG */}
      <section
        ref={pickerRef}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Menu 5: Catatan Harian &amp; Stok Gudang
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {isAdmin
                ? 'Mode Admin: tambah stok masuk, tambah jenis barang baru, cari pengeluaran PJ per tanggal, dan cek neraca aplikasi vs data real gudang.'
                : 'Alur Staff: Pilih Tanggal → Ketik Nama PJ → Pilih RESIDENT / RT → Pilih Barang → Isi Pemakaian → Simpan Final.'}
            </p>
          </div>
          {(isAdmin || hasNamaPJ) && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari barang gudang..."
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs font-medium focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
          )}
        </div>

        {/* Input Tanggal Pengambilan & Nama PJ (Wajib sebelum pilih RESIDENT / RT) */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 sm:text-sm">
              1. Tanggal Pengambilan
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 sm:text-sm">
              2. Nama PJ / Pengambil (Wajib diisi dulu) *
            </label>
            <input
              ref={pjInputRef}
              type="text"
              value={namaPJ}
              onChange={(e) => setNamaPJ(e.target.value)}
              placeholder="Ketik Nama PJ sebelum pilih RESIDENT / RT..."
              className={`mt-1 min-h-[44px] w-full rounded-xl border-2 bg-white px-3 text-xs font-semibold text-slate-900 focus:outline-none sm:text-sm ${
                !isAdmin && !hasNamaPJ
                  ? 'border-amber-400 focus:border-blue-600'
                  : 'border-blue-300 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        {!isAdmin && !hasNamaPJ && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950 sm:text-sm">
            Isi <strong>Nama PJ</strong> di atas terlebih dahulu untuk membuka pilihan <strong>RESIDENT</strong> atau <strong>RT</strong>.
          </div>
        )}

        {/* Pilihan Kategori: RESIDENT atau RT */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleSelectGroup('RESIDENT')}
            className={`min-h-[56px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors ${
              !isAdmin && !hasNamaPJ
                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                : group === 'RESIDENT'
                ? 'border-[#478A16] bg-[#478A16] text-white'
                : 'border-slate-200 bg-[#F7F9F4] text-slate-800 hover:bg-[#EEF7E2]'
            }`}
          >
            <div className="text-sm font-extrabold sm:text-base">RESIDENT</div>
            <div className="text-xs opacity-85">Kebutuhan Anak</div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectGroup('RUMAH TANGGA')}
            className={`min-h-[56px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors ${
              !isAdmin && !hasNamaPJ
                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                : group === 'RUMAH TANGGA'
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="text-sm font-extrabold sm:text-base">RT</div>
            <div className="text-xs opacity-85">Rumah Tangga</div>
          </button>
        </div>

        {/* Progres Ringkas */}
        {(isAdmin || hasNamaPJ) &&
          (progress.draftEntries.length > 0 || progress.sentItems.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
              <span>
                Tercatat Hari Ini:{' '}
                <span className="font-num text-emerald-700">
                  {progress.draftEntries.length} barang di perangkat
                </span>
                {progress.sentItems.length > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-num text-blue-700">
                      {progress.sentItems.length} terkirim
                    </span>
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={handleResetDailyProgress}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Hari Ini</span>
              </button>
            </div>
          )}

        {/* Daftar Pilih Barang */}
        {(isAdmin || (hasNamaPJ && staffStep === 'pick')) && (
          <>
            {itemsInGroup.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-base font-bold text-slate-700">
                Belum ada barang di kategori {group === 'RUMAH TANGGA' ? 'RT' : 'RESIDENT'}.
              </div>
            ) : (
              <div>
                <div className="mb-2 text-xs font-extrabold text-slate-700 sm:text-sm">
                  3. Pilih Barang ({group === 'RUMAH TANGGA' ? 'RT' : 'RESIDENT'}):
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {itemsInGroup.map((it) => {
                    const key = makeItemKey(group, it.name);
                    const draft = session.drafts[key];
                    const isSkipped = !draft && session.skippedKeys.includes(key);
                    const isSent =
                      !draft && !isSkipped && session.sentKeys.includes(key);
                    const list = entries.filter(
                      (e) =>
                        e.group === group &&
                        e.kategori.toLowerCase() === it.name.toLowerCase()
                    );
                    const stokAkhir = draft
                      ? draft.totalKeseluruhan
                      : list.length > 0
                      ? list[list.length - 1].totalKeseluruhan
                      : 0;
                    const active = selectedItem === it.name;

                    return (
                      <button
                        key={it.name}
                        type="button"
                        onClick={() => handlePickItem(it.name)}
                        className={`flex min-h-[68px] flex-col items-start justify-between rounded-2xl border-2 p-3 text-left transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : draft
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                            : isSent
                            ? 'border-blue-300 bg-blue-50 text-blue-950 hover:bg-blue-100'
                            : isSkipped
                            ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                            : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-emerald-400'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-1">
                          <span className="text-xs font-extrabold sm:text-sm">
                            {it.name}
                          </span>
                          {draft && <Check className="h-4 w-4 shrink-0" />}
                          {isSkipped && (
                            <SkipForward className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {isSent && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          )}
                        </div>
                        <div className="flex w-full items-center justify-between gap-1">
                          {(isAdmin || showStokAwal) ? (
                            <span
                              className={`font-num text-xs font-extrabold sm:text-sm ${
                                active ? 'text-emerald-100' : 'text-emerald-700'
                              }`}
                            >
                              Stok Akhir: {stokAkhir}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold opacity-80">
                              Pilih barang
                            </span>
                          )}
                          {draft && (
                            <span className="text-[10px] font-bold opacity-85">
                              Sudah Dicek
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* Jika Staff di step form/rekap, tampilkan tombol cepat kembali ke Pilih Barang */}
        {!isAdmin && hasNamaPJ && staffStep !== 'pick' && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-bold text-slate-600">
              Barang aktif: <strong className="text-slate-900">{selectedItem || '-'}</strong> ({group === 'RUMAH TANGGA' ? 'RT' : 'RESIDENT'})
            </span>
            <button
              type="button"
              onClick={() => setStaffStep('pick')}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
            >
              Ganti / Pilih Barang Lain
            </button>
          </div>
        )}
      </section>

      {/* FORM INPUT CATATAN HARIAN (Admin selalu tampil; Staff tampil saat step 'form') */}
      {(isAdmin || (hasNamaPJ && staffStep === 'form')) && selectedItem && (
        <>
          {(isAdmin || showStokAwal) && (
          <section
            className={`rounded-2xl border-2 p-5 text-center sm:rounded-3xl sm:p-6 ${
              currentTotal <= 0
                ? 'border-rose-300 bg-rose-600 text-white'
                : 'border-emerald-700 bg-emerald-600 text-white'
            }`}
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold opacity-95 sm:text-base">
              <PackageCheck className="h-5 w-5 sm:h-6 sm:w-6" />
              <span>
                STOK AKHIR DI GUDANG — {selectedItem.toUpperCase()} (
                {group === 'RUMAH TANGGA' ? 'RT' : 'RESIDENT'})
              </span>
            </div>
            <div className="font-num mt-1.5 text-5xl font-extrabold tracking-tight sm:text-6xl">
              {currentTotal}
            </div>
          </section>
          )}

          <form
            ref={formRef}
            onSubmit={handleSaveItemToDevice}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">
                Catat Pemakaian: {selectedItem}
              </h2>

              {/* Admin-only Rename / Delete Item Category */}
              {isAdmin && (onRenameOpnameItem || onDeleteOpnameItem) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {renamingItem ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        placeholder="Nama baru..."
                        className="min-h-[34px] rounded-lg border border-blue-400 px-2.5 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const clean = renameDraft.trim();
                          if (
                            clean &&
                            clean !== selectedItem &&
                            onRenameOpnameItem
                          ) {
                            await onRenameOpnameItem(group, selectedItem, clean);
                            setSelectedItem(clean);
                          }
                          setRenamingItem(false);
                        }}
                        className="min-h-[34px] rounded-lg bg-emerald-600 px-2.5 text-xs font-extrabold text-white"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingItem(false)}
                        className="min-h-[34px] rounded-lg bg-slate-200 px-2 text-xs font-bold text-slate-700"
                      >
                        Batal
                      </button>
                    </div>
                  ) : confirmDeleteItem ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-rose-800">
                        Hapus &ldquo;{selectedItem}&rdquo;?
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (onDeleteOpnameItem) {
                            await onDeleteOpnameItem(group, selectedItem);
                          }
                          setConfirmDeleteItem(false);
                        }}
                        className="min-h-[32px] rounded-lg bg-rose-600 px-2.5 text-xs font-extrabold text-white"
                      >
                        Ya
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(false)}
                        className="min-h-[32px] rounded-lg bg-slate-200 px-2 text-xs font-bold text-slate-700"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <>
                      {onRenameOpnameItem && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenameDraft(selectedItem);
                            setRenamingItem(true);
                            setConfirmDeleteItem(false);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Ubah Barang</span>
                        </button>
                      )}
                      {onDeleteOpnameItem && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteItem(true);
                            setRenamingItem(false);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus Barang</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 sm:text-sm">
                Keterangan (Buat apa?)
              </label>
              <input
                type="text"
                value={keteranganSTP}
                onChange={(e) => setKeteranganSTP(e.target.value)}
                placeholder="Misal: Untuk kamar 1 / residen baru / cuci piring..."
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium focus:border-blue-600 focus:outline-none sm:text-base"
              />
            </div>

            <div
              className={`grid gap-3 ${
                isAdmin
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : showStokAwal
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {/* Stok Awal: Admin bisa edit, Staf terkunci (atau disembunyikan bila showStokAwal = false) */}
              {(isAdmin || showStokAwal) && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 sm:text-sm">
                    {!isAdmin && <Lock className="h-3.5 w-3.5 text-slate-500" />}
                    <span>
                      Stok Awal {isAdmin ? '(Edit Admin)' : '(Terkunci Admin)'}
                    </span>
                  </label>
                  {isAdmin ? (
                    <input
                      type="number"
                      min={0}
                      value={stokAwalInput}
                      onChange={(e) =>
                        setStokAwalInput(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1.5 min-h-[50px] w-full rounded-xl border-2 border-[#478A16]/40 bg-[#EEF7E2]/50 px-3 text-xl font-extrabold text-[#2B5B0C] focus:border-[#478A16] focus:bg-white focus:outline-none sm:text-2xl"
                    />
                  ) : (
                    <div className="font-num mt-1.5 flex min-h-[50px] w-full items-center rounded-xl border border-slate-300 bg-slate-100 px-3 text-xl font-extrabold text-slate-700 sm:text-2xl">
                      {baseTotal}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-orange-900 sm:text-sm">
                  Pemakaian / Jumlah Pakai
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah pakai"
                    onClick={() => setJumlah((p) => Math.max(0, Number(p || 0) - 1))}
                    className="flex h-[50px] w-12 items-center justify-center rounded-xl border-2 border-orange-300 bg-orange-50 text-xl font-extrabold text-orange-950 hover:bg-orange-100"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={jumlah}
                    onChange={(e) => setJumlah(Math.max(0, Number(e.target.value)))}
                    className="font-num min-h-[50px] w-full rounded-xl border-2 border-orange-300 bg-orange-50 px-3 text-center text-xl font-extrabold text-orange-950 focus:border-orange-500 focus:bg-white focus:outline-none sm:text-2xl"
                  />
                  <button
                    type="button"
                    aria-label="Tambah jumlah pakai"
                    onClick={() => setJumlah((p) => Number(p || 0) + 1)}
                    className="flex h-[50px] w-12 items-center justify-center rounded-xl border-2 border-orange-300 bg-orange-50 text-xl font-extrabold text-orange-950 hover:bg-orange-100"
                  >
                    +
                  </button>
                </div>
              </div>

              {isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-emerald-900 sm:text-sm">
                    Stock Masuk / Tambah (Admin)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1.5 min-h-[50px] w-full rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 text-xl font-extrabold text-emerald-950 focus:border-emerald-600 focus:bg-white focus:outline-none sm:text-2xl"
                  />
                </div>
              )}
            </div>

            {(isAdmin || showStokAwal) && (
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-bold text-emerald-950 sm:text-sm">
                    {isAdmin
                      ? 'Rumus: Stok Akhir = Stok Awal - Keluar + Masuk'
                      : 'Rumus: Stok Akhir = Stok Awal - Jumlah Pakai'}
                  </div>
                  <div className="font-num text-xs font-semibold text-emerald-800 sm:text-sm">
                    {effectiveStokAwal} - {jumlah || 0}
                    {isAdmin ? ` + ${effectiveStockMasuk}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold text-emerald-900">
                    Stok Akhir
                  </div>
                  <div className="font-num text-3xl font-extrabold text-emerald-700 sm:text-4xl">
                    {predictedTotal}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#478A16] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#2B5B0C] sm:rounded-2xl sm:text-base"
              >
                <HardDrive className="h-5 w-5 shrink-0" />
                <span>
                  {isAdmin
                    ? isSelectedDrafted
                      ? `PERBARUI DI PERANGKAT (${selectedItem})`
                      : `SIMPAN DI PERANGKAT (${selectedItem})`
                    : 'SIMPAN & LIHAT REKAP STOK'}
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleToggleSkipItem}
                  className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-xs font-extrabold transition-colors sm:rounded-2xl sm:text-sm ${
                    isSelectedSkipped
                      ? 'border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <SkipForward className="h-4 w-4 shrink-0" />
                  <span>
                    {isSelectedSkipped
                      ? `Batal Lewati (${selectedItem})`
                      : `Lewati ${selectedItem}`}
                  </span>
                </button>
              )}
            </div>
          </form>
        </>
      )}

      {/* REKAP STOK & CEKLIST + 2 TOMBOL DI BAWAH REKAP (LANJUT PILIH BARANG & SIMPAN FINAL) */}
      {(progress.draftEntries.length > 0 || (isAdmin && allOpnameItems.length > 0)) && (
          <section
            ref={rekapRef}
            className="space-y-4 rounded-2xl border-2 border-emerald-500 bg-white p-4 sm:rounded-3xl sm:p-5"
          >
            {(isAdmin || showOpnameRekap) ? (
              <>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                      Rekap Stok &amp; Ceklist Pengambilan
                    </h3>
                    <p className="text-xs text-slate-600 sm:text-sm">
                      Periksa rekap di bawah, centang ceklist barang yang sudah sesuai, lalu pilih <strong>Lanjut Pilih Barang</strong> atau <strong>Simpan Final</strong>.
                    </p>
                  </div>
                  <div className="font-num text-xs font-extrabold text-slate-700">
                    {tanggal} · PJ: {namaPJ.trim() || '(Belum diisi)'}
                  </div>
                </div>

                {/* Tabel Rekap + Ceklist */}
                {progress.draftEntries.length > 0 && (
                  <div className="max-h-[45vh] overflow-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#478A16] font-bold text-white">
                          <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2.5 py-2 text-center whitespace-nowrap">
                            Ceklist
                          </th>
                          <th className="sticky top-0 left-0 z-30 border border-[#2B5B0C] bg-[#478A16] px-2.5 py-2 whitespace-nowrap">
                            Barang
                          </th>
                          <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 whitespace-nowrap">
                            Kategori
                          </th>
                          <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2.5 py-2 whitespace-nowrap">
                            Keterangan
                          </th>
                          {(isAdmin || showStokAwal) && (
                            <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap">
                              Stok Awal
                            </th>
                          )}
                          <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap">
                            Pakai
                          </th>
                          {(isAdmin || showStokAwal) && (
                            <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap">
                              Stok Akhir
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {progress.draftEntries.map((row) => {
                          const rowKey = makeItemKey(row.group, row.kategori);
                          const isChecked = checkedKeys.includes(rowKey);
                          return (
                            <tr
                              key={`rekap-${row.id}`}
                              className={`border-t border-slate-200 ${
                                isChecked ? 'bg-emerald-50/70' : 'bg-white'
                              }`}
                            >
                              <td className="border-r border-slate-200 px-2.5 py-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleChecklist(rowKey)}
                                  aria-label={`Ceklist ${row.kategori}`}
                                  className="h-5 w-5 cursor-pointer accent-emerald-600"
                                />
                              </td>
                              <td className="sticky left-0 z-10 border-r border-slate-200 bg-[#D1F2EB] px-2.5 py-2 font-extrabold text-slate-950 whitespace-nowrap">
                                {row.kategori}
                              </td>
                              <td className="px-2 py-2 font-bold text-slate-700 whitespace-nowrap">
                                {row.group === 'RUMAH TANGGA' ? 'RT' : row.group}
                              </td>
                              <td className="px-2.5 py-2 text-slate-700">
                                {row.keteranganSTP || '-'}
                              </td>
                              {(isAdmin || showStokAwal) && (
                                <td className="font-num px-2 py-2 text-right font-semibold text-slate-700 whitespace-nowrap">
                                  {row.totalSebelumnya}
                                </td>
                              )}
                              <td className="font-num px-2 py-2 text-right font-bold text-orange-700 whitespace-nowrap">
                                {row.jumlah}
                              </td>
                              {(isAdmin || showStokAwal) && (
                                <td className="font-num px-2 py-2 text-right font-extrabold text-emerald-800 whitespace-nowrap">
                                  {row.totalKeseluruhan}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Tabel Rekap Stok Akhir Kolom Otomatis */}
                {(isAdmin || showStokAwal) && allOpnameItems.length > 0 && (
                  <div className="max-h-[34vh] overflow-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-center text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-800 font-bold text-white">
                          <th className="sticky top-0 left-0 z-30 border border-slate-700 bg-slate-800 px-2.5 py-2 text-left whitespace-nowrap">
                            Rekap Stok Akhir
                          </th>
                          {allOpnameItems.map((it) => (
                            <th
                              key={makeItemKey(it.group, it.name)}
                              className="sticky top-0 z-20 border border-slate-700 bg-slate-800 px-2.5 py-2 whitespace-nowrap"
                            >
                              {it.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="bg-white">
                          <td className="sticky left-0 z-10 border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-800 whitespace-nowrap">
                            Kategori
                          </td>
                          {allOpnameItems.map((it) => (
                            <td
                              key={`grp-${makeItemKey(it.group, it.name)}`}
                              className="border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 whitespace-nowrap"
                            >
                              {it.group === 'RUMAH TANGGA' ? 'RT' : it.group}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-emerald-50/70 font-extrabold">
                          <td className="sticky left-0 z-10 border border-slate-200 bg-[#1E8449] px-2.5 py-2 text-left text-white whitespace-nowrap">
                            Stok Akhir
                          </td>
                          {allOpnameItems.map((it) => {
                            const k = makeItemKey(it.group, it.name);
                            const draft = session.drafts[k];
                            const list = entries.filter(
                              (e) =>
                                e.group === it.group &&
                                e.kategori.toLowerCase() === it.name.toLowerCase()
                            );
                            const akhir = draft
                              ? draft.totalKeseluruhan
                              : list.length > 0
                              ? list[list.length - 1].totalKeseluruhan
                              : 0;
                            return (
                              <td
                                key={`akhir-${k}`}
                                className={`font-num border border-slate-200 px-2.5 py-2 font-extrabold whitespace-nowrap ${
                                  akhir <= 0
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'text-emerald-900'
                                }`}
                              >
                                {akhir}
                              </td>
                            );
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900">
                  {progress.draftEntries.length} barang siap dikirim ke Google Spreadsheet
                </div>
                <div className="font-num text-xs font-bold text-slate-600">
                  {tanggal} · PJ: {namaPJ.trim() || '(Belum diisi)'}
                </div>
              </div>
            )}

            {/* 2 TOMBOL DI BAWAH REKAP: LANJUT PILIH BARANG & SIMPAN FINAL */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  if (!isAdmin) {
                    setStaffStep('pick');
                  }
                  pickerRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#478A16] bg-white px-5 py-3 text-sm font-extrabold text-[#478A16] transition-colors hover:bg-blue-50 sm:rounded-2xl sm:text-base"
              >
                <Plus className="h-5 w-5 shrink-0" />
                <span>Lanjut Pilih Barang</span>
              </button>

              <button
                type="button"
                disabled={uploadingBatch || progress.draftEntries.length === 0}
                onClick={handleUploadAllToSpreadsheet}
                className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold transition-colors sm:rounded-2xl sm:text-base ${
                  progress.draftEntries.length > 0
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                <CloudUpload className="h-5 w-5 shrink-0" />
                <span>
                  {uploadingBatch
                    ? 'MENYIMPAN FINAL...'
                    : `Simpan Final (${progress.draftEntries.length})`}
                </span>
              </button>
            </div>
          </section>
        )}

      {/* KHUSUS ADMIN: PENCARIAN TANGGAL PENGELUARAN PJ & NERACA DATA REAL GUDANG */}
      {isAdmin && (
        <section className="space-y-4 rounded-2xl border-2 border-[#478A16]/25 bg-white p-4 shadow-xs sm:rounded-3xl sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                <CalendarDays className="h-5 w-5 text-[#478A16]" />
                <span>Cari Pengeluaran Barang Berdasarkan Tanggal</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Pilih tanggal untuk melihat PJ siapa saja yang mengambil/mengeluarkan barang beserta jumlahnya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllDates(false)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold ${
                  !showAllDates
                    ? 'bg-[#478A16] text-white'
                    : 'border border-slate-200 bg-[#F7F9F4] text-slate-700'
                }`}
              >
                Per Tanggal
              </button>
              <button
                type="button"
                onClick={() => setShowAllDates(true)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold ${
                  showAllDates
                    ? 'bg-[#8A22A7] text-white'
                    : 'border border-slate-200 bg-[#F7F9F4] text-slate-700'
                }`}
              >
                Semua Tanggal
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Tanggal Pengeluaran / Pengambilan
              </label>
              <input
                type="date"
                value={filterLogDate}
                disabled={showAllDates}
                onChange={(e) => {
                  setShowAllDates(false);
                  setFilterLogDate(e.target.value);
                }}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold text-slate-900 disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Cari Nama PJ / Nama Barang / Keterangan
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Ketik nama PJ atau nama barang..."
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] pl-9 pr-3 text-sm font-semibold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Ringkasan Per PJ pada Tanggal Terpilih */}
          {pjIssuanceSummary.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F7F9F4] p-4 text-center text-xs font-semibold text-slate-600 sm:text-sm">
              Belum ada catatan pengambilan atau stok masuk pada{' '}
              {showAllDates ? 'riwayat yang dicari' : `tanggal ${filterLogDate}`}.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {pjIssuanceSummary.map((pj) => (
                <div
                  key={`${pj.tanggal}-${pj.namaPJ}`}
                  className="rounded-2xl border border-[#478A16]/25 bg-[#F7F9F4] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-num text-[11px] font-bold text-[#478A16]">
                        Tanggal: {pj.tanggal}
                      </div>
                      <div className="text-sm font-extrabold text-slate-900">
                        PJ: {pj.namaPJ}
                      </div>
                    </div>
                    <div className="font-num flex gap-1.5 text-xs font-extrabold">
                      {pj.totalKeluar > 0 && (
                        <span className="rounded-lg bg-orange-100 px-2.5 py-1 text-orange-900">
                          Keluar: {pj.totalKeluar}
                        </span>
                      )}
                      {pj.totalMasuk > 0 && (
                        <span className="rounded-lg bg-[#EEF7E2] px-2.5 py-1 text-[#2B5B0C]">
                          Masuk: +{pj.totalMasuk}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    Pada tanggal <strong className="font-num">{pj.tanggal}</strong>,{' '}
                    <strong>{pj.namaPJ}</strong> telah mencatat:{' '}
                    {pj.items
                      .map((x) => {
                        const parts: string[] = [];
                        if (x.keluar > 0) parts.push(`keluar ${x.keluar}`);
                        if (x.masuk > 0) parts.push(`masuk +${x.masuk}`);
                        return `${x.nama} (${parts.join(', ')})`;
                      })
                      .join('; ')}
                    .
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Neraca Pengeluaran Aplikasi vs Data Real Gudang */}
          {warehouseBalanceRows.length > 0 && (
            <div className="border-t border-slate-200 pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                    <Scale className="h-4 w-4 text-[#8A22A7]" />
                    <span>Neraca Stok Aplikasi vs Data Real Gudang</span>
                  </h4>
                  <p className="text-xs text-slate-600">
                    Pastikan sisa stok di aplikasi sama dengan jumlah fisik nyata di gudang. Isi kolom &ldquo;Data Real Gudang&rdquo; untuk mengecek kecocokan.
                  </p>
                </div>
                <span className="font-num rounded-lg bg-[#EEF7E2] px-2.5 py-1 text-xs font-extrabold text-[#2B5B0C]">
                  {warehouseBalanceRows.filter((r) => r.isSama).length}/
                  {warehouseBalanceRows.length} Barang Sama
                </span>
              </div>
              <div className="max-h-[42vh] overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#2B5B0C] font-bold text-white">
                      <th className="px-3 py-2.5">Barang Gudang</th>
                      <th className="px-2 py-2.5">Kategori</th>
                      <th className="px-2 py-2.5 text-right">Total Masuk</th>
                      <th className="px-2 py-2.5 text-right">Total Keluar (App)</th>
                      <th className="px-2.5 py-2.5 text-right">Stok Akhir (App)</th>
                      <th className="px-2.5 py-2.5 text-center">Data Real Gudang</th>
                      <th className="px-3 py-2.5 text-center">Status Neraca</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {warehouseBalanceRows.map((row) => (
                      <tr key={`bal-${row.key}`} className="bg-white hover:bg-[#F7F9F4]">
                        <td className="px-3 py-2 font-extrabold text-slate-900">
                          {row.name}
                        </td>
                        <td className="px-2 py-2 text-xs font-bold text-slate-600">
                          {row.group === 'RUMAH TANGGA' ? 'RT' : row.group}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-[#2B5B0C]">
                          +{row.totalMasuk}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-orange-700">
                          -{row.totalKeluar}
                        </td>
                        <td className="font-num px-2.5 py-2 text-right font-extrabold text-slate-900">
                          {row.stokAkhirAplikasi}
                        </td>
                        <td className="px-2.5 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Data real ${row.name}`}
                            value={
                              realStockInputs[row.key] !== undefined
                                ? realStockInputs[row.key]
                                : String(row.stokAkhirAplikasi)
                            }
                            onChange={(e) =>
                              setRealStockInputs((prev) => ({
                                ...prev,
                                [row.key]: e.target.value,
                              }))
                            }
                            className="font-num w-20 rounded-lg border border-slate-300 bg-[#F7F9F4] px-2 py-1 text-center text-xs font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          {row.isSama ? (
                            <span className="inline-block rounded-lg bg-[#EEF7E2] px-2.5 py-1 text-[11px] font-extrabold text-[#2B5B0C]">
                              Sama / Balance
                            </span>
                          ) : (
                            <span className="font-num inline-block rounded-lg bg-[#F5EDFD] px-2.5 py-1 text-[11px] font-extrabold text-[#681882]">
                              Selisih ({row.selisih > 0 ? `+${row.selisih}` : row.selisih})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TABEL SPREADSHEET CATATAN HARIAN DENGAN KOP ATAS STICKY (Admin atau bila Staff ada riwayat) */}
      {(isAdmin || showOpnameRekap) &&
        (progress.draftEntries.length > 0 || entries.length > 0) && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                Riwayat Catatan Harian &amp; Stok Akhir
                {isAdmin && !showAllDates ? ` (${filterLogDate})` : ''}
              </h3>
              {isAdmin && (
                <span className="font-num text-xs font-bold text-slate-500">
                  Menampilkan {filteredAuditRows.length} baris
                </span>
              )}
            </div>
            <div className="mt-2.5 max-h-[48vh] overflow-auto rounded-xl border border-slate-300">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#478A16] font-bold text-white">
                    <th className="sticky top-0 left-0 z-30 border border-[#2B5B0C] bg-[#478A16] px-2.5 py-2 whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.3)]">
                      Barang
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Kategori
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Tanggal
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      PJ
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Stok Awal
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Keluar
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Masuk
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Stok Akhir
                    </th>
                    <th className="sticky top-0 z-20 border border-[#2B5B0C] bg-[#478A16] px-2.5 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#2B5B0C]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(isAdmin
                    ? filteredAuditRows
                    : [
                        ...progress.draftEntries.map((r) => ({
                          ...r,
                          _source: 'draft' as const,
                        })),
                        ...[...entries]
                          .reverse()
                          .slice(0, 30)
                          .map((r) => ({ ...r, _source: 'sheet' as const })),
                      ]
                  ).map((row, idx) =>
                    row._source === 'draft' ? (
                      <tr
                        key={`draft-${row.id}`}
                        onClick={() => handlePickItem(row.kategori)}
                        className="cursor-pointer border-t border-slate-200 bg-emerald-50/70 hover:bg-emerald-100/70"
                      >
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-[#D1F2EB] px-2.5 py-2 font-extrabold text-slate-950 whitespace-nowrap">
                          {row.kategori}
                        </td>
                        <td className="px-2 py-2 text-slate-700 whitespace-nowrap">
                          {row.group === 'RUMAH TANGGA' ? 'RT' : row.group}
                        </td>
                        <td className="font-num px-2 py-2 text-slate-700 whitespace-nowrap">
                          {row.tanggal}
                        </td>
                        <td className="px-2 py-2 font-semibold text-slate-800 whitespace-nowrap">
                          {row.namaPJ}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-semibold text-slate-700 whitespace-nowrap">
                          {row.totalSebelumnya}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-orange-700 whitespace-nowrap">
                          {row.jumlah}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-blue-700 whitespace-nowrap">
                          {row.stock}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-extrabold text-emerald-800 whitespace-nowrap">
                          {row.totalKeseluruhan}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-amber-700 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <HardDrive className="h-3.5 w-3.5" />
                            <span>Di Perangkat</span>
                          </span>
                        </td>
                      </tr>
                    ) : (
                      <tr
                        key={`${row.id}-${idx}`}
                        className={`border-t border-slate-200 ${
                          idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                        }`}
                      >
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-[#AED6F1]/50 px-2.5 py-2 font-bold text-slate-900 whitespace-nowrap">
                          {row.kategori}
                        </td>
                        <td className="px-2 py-2 text-slate-700 whitespace-nowrap">
                          {row.group === 'RUMAH TANGGA' ? 'RT' : row.group}
                        </td>
                        <td className="font-num px-2 py-2 text-slate-700 whitespace-nowrap">
                          {row.tanggal || '-'}
                        </td>
                        <td className="px-2 py-2 font-semibold text-slate-800 whitespace-nowrap">
                          {row.namaPJ || '-'}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-semibold text-slate-700 whitespace-nowrap">
                          {row.totalSebelumnya ?? '-'}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-orange-700 whitespace-nowrap">
                          {row.jumlah}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-bold text-blue-700 whitespace-nowrap">
                          {row.stock}
                        </td>
                        <td className="font-num px-2 py-2 text-right font-extrabold text-emerald-800 whitespace-nowrap">
                          {row.totalKeseluruhan}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-emerald-700 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Spreadsheet</span>
                          </span>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {isAdmin && showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-slate-900">
                Tambah Barang Baru ({group === 'RUMAH TANGGA' ? 'RT' : 'RESIDENT'})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <form onSubmit={handleSaveNewItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-base font-bold text-slate-800">
                  Nama Barang Baru
                </label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Contoh: Pembersih Kaca, Kapas"
                  className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 px-4 text-lg font-bold focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-700"
              >
                <Save className="h-5 w-5" />
                <span>SIMPAN BARANG BARU</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
