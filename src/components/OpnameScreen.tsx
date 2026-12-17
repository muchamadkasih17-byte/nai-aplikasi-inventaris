import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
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

interface OpnameScreenProps {
  opnameItems: OpnameItemDef[];
  entries: OpnameEntry[];
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onSelectStockItem?: (group: OpnameGroup, itemName: string) => void;
  onAddOpnameItem: (group: OpnameGroup, name: string) => Promise<void>;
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

export const OpnameScreen: React.FC<OpnameScreenProps> = ({
  opnameItems,
  entries,
  isAdmin,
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

  const tanggal = session.tanggal;
  const namaPJ = session.namaPJ;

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

  const [group, setGroup] = useState<OpnameGroup>(() => {
    const initial = loadDailyOpnameSession();
    const firstPending = allOpnameItems.find((it) => {
      const k = makeItemKey(it.group, it.name);
      return (
        !initial.drafts[k] &&
        !initial.skippedKeys.includes(k) &&
        !initial.sentKeys.includes(k)
      );
    });
    return firstPending?.group || 'RESIDENT';
  });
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

  const [selectedItem, setSelectedItem] = useState(() => {
    const initial = loadDailyOpnameSession();
    const firstPending = allOpnameItems.find((it) => {
      const k = makeItemKey(it.group, it.name);
      return (
        !initial.drafts[k] &&
        !initial.skippedKeys.includes(k) &&
        !initial.sentKeys.includes(k)
      );
    });
    if (firstPending) return firstPending.name;
    return allOpnameItems.find((it) => it.group === 'RESIDENT')?.name || '';
  });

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

  // Total dasar dari Spreadsheet (sebelum draft hari ini)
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

  // Progres harian seluruh item opname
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
    const allHandled =
      allOpnameItems.length > 0 && remainingItems.length === 0;
    const readyToSend = allHandled && draftEntries.length > 0;

    return {
      draftedItems,
      skippedItems,
      sentItems,
      remainingItems,
      draftEntries,
      allHandled,
      readyToSend,
    };
  }, [allOpnameItems, session]);

  const handleSaveItemToDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      onValidationError(
        'Belum ada jenis barang yang dipilih.'
      );
      return;
    }
    if (!namaPJ.trim()) {
      onValidationError('Nama PJ belum diisi, tolong diisi dulu ya.');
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
          : 'Isi angka Pemakaian Harian / Keluar atau keterangan hasil cek terlebih dahulu.'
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

    setSession((prev) => ({
      ...prev,
      drafts: nextDrafts,
      skippedKeys: nextSkipped,
      sentKeys: nextSent,
    }));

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
        `Stok Akhir: ${predictedTotal}. Lanjut ke ${nextPending.name} (${nextPending.group}).`
      );
    } else {
      onShowFeedback?.(
        'success',
        `${selectedItem} DISIMPAN DI PERANGKAT`,
        'Semua barang sudah dicatat/dilewati! Silakan kirim ke Google Spreadsheet.'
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
          ? `Lanjut ke ${nextPending.name} (${nextPending.group}).`
          : 'Semua barang sudah selesai dicatat/dilewati! Siap kirim ke Spreadsheet.'
      );
    }
  };

  const handleUploadAllToSpreadsheet = async () => {
    if (!namaPJ.trim()) {
      onValidationError('Nama PJ belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (progress.remainingItems.length > 0) {
      onValidationError(
        `Masih ada ${progress.remainingItems.length} barang yang belum dicatat atau dilewati.`
      );
      return;
    }
    if (progress.draftEntries.length === 0) {
      onValidationError(
        'Minimal 1 barang harus disimpan di perangkat sebelum dikirim ke Spreadsheet.'
      );
      return;
    }

    const normalizedEntries = progress.draftEntries.map((entry) => ({
      ...entry,
      tanggal: tanggal || todayISO(),
      namaPJ: namaPJ.trim(),
    }));

    setUploadingBatch(true);
    const ok = await onSaveAllEntries(normalizedEntries);
    setUploadingBatch(false);

    if (ok) {
      setSession((prev) => {
        const sentSet = new Set([
          ...prev.sentKeys,
          ...normalizedEntries.map((e) => makeItemKey(e.group, e.kategori)),
        ]);
        return {
          ...prev,
          drafts: {},
          sentKeys: Array.from(sentSet),
        };
      });
    }
  };

  const handleResetDailyProgress = () => {
    setSession((prev) => ({
      ...prev,
      drafts: {},
      skippedKeys: [],
      sentKeys: [],
    }));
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
      onValidationError(
        'Nama barang baru belum diisi, tolong diisi dulu ya.'
      );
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

        {/* REVISI 4: Hanya Admin dapat menambahkan jenis barang */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 sm:min-h-[50px] sm:px-5 sm:text-sm"
          >
            <Plus className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />
            <span>+ TAMBAH BARANG BARU</span>
          </button>
        )}
      </div>

      {/* Tanggal & Nama PJ (1x/hari) + Pilih Kategori & Barang */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Menu 5: Catatan Harian &amp; Stok Gudang
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {isAdmin
                ? 'Mode Admin: dapat menambah/mengubah jenis barang dan menyesuaikan Stok Awal, Masuk, serta Keluar untuk menghitung Stok Akhir.'
                : 'Mode Staff: Stok Awal gudang terkunci otomatis; silakan isi pemakaian harian / hasil cek untuk menghitung Stok Akhir.'}
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari di Stok Gudang..."
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs font-medium focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* Input Tanggal & Nama PJ 1x per hari */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 sm:text-sm">
              Tanggal Catatan (1x/Hari)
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
              Nama PJ / Petugas (1x/Hari) *
            </label>
            <input
              type="text"
              value={namaPJ}
              onChange={(e) => setNamaPJ(e.target.value)}
              placeholder="Isi 1x untuk hari ini..."
              className="mt-1 min-h-[44px] w-full rounded-xl border border-blue-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* Baris Progres Harian */}
        {allOpnameItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
            <span>
              Progres Hari Ini:{' '}
              <span className="font-num text-[#1A5276]">
                {progress.draftedItems.length +
                  progress.skippedItems.length +
                  progress.sentItems.length}
                /{allOpnameItems.length}
              </span>{' '}
              barang ·{' '}
              <span className="font-num text-emerald-700">
                {progress.draftedItems.length} di perangkat
              </span>{' '}
              ·{' '}
              <span className="font-num text-amber-700">
                {progress.skippedItems.length} dilewati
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

            {(progress.draftedItems.length > 0 ||
              progress.skippedItems.length > 0 ||
              progress.sentItems.length > 0) && (
              <button
                type="button"
                onClick={handleResetDailyProgress}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Hari Ini</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setGroup('RESIDENT')}
            className={`min-h-[56px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors ${
              group === 'RESIDENT'
                ? 'border-[#1A5276] bg-[#1A5276] text-white'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="text-sm font-extrabold sm:text-base">
              KEBUTUHAN RESIDENT
            </div>
            <div className="text-xs opacity-85">
              Untuk anak (Sabun Mandi, Shampoo, Sikat Gigi)
            </div>
          </button>

          <button
            type="button"
            onClick={() => setGroup('RUMAH TANGGA')}
            className={`min-h-[56px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors ${
              group === 'RUMAH TANGGA'
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="text-sm font-extrabold sm:text-base">
              KEBUTUHAN RUMAH TANGGA
            </div>
            <div className="text-xs opacity-85">
              Barang habis pakai (Sabun Cuci, Wipol, Antiseptik, dll)
            </div>
          </button>
        </div>

        {/* Pilihan Barang dalam Kategori */}
        {itemsInGroup.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-base font-bold text-slate-700">
            Belum ada data, silakan tambah dulu ya
          </div>
        ) : (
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
                  onClick={() => setSelectedItem(it.name)}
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
                    {isSkipped && <SkipForward className="h-3.5 w-3.5 shrink-0" />}
                    {isSent && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  </div>
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`font-num text-xs font-extrabold sm:text-sm ${
                        active ? 'text-emerald-100' : 'text-emerald-700'
                      }`}
                    >
                      Stok Akhir: {stokAkhir}
                    </span>
                    {draft && (
                      <span className="text-[10px] font-bold opacity-85">
                        Di Perangkat
                      </span>
                    )}
                    {isSkipped && (
                      <span className="text-[10px] font-bold opacity-85">
                        Lewat
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ANGKA BESAR STOK AKHIR DI GUDANG */}
      <section
        className={`rounded-2xl border-2 p-5 text-center sm:rounded-3xl sm:p-7 ${
          currentTotal <= 0
            ? 'border-rose-300 bg-rose-600 text-white'
            : 'border-emerald-700 bg-emerald-600 text-white'
        }`}
      >
        <div className="inline-flex items-center gap-2 text-sm font-bold opacity-95 sm:text-base">
          <PackageCheck className="h-5 w-5 sm:h-6 sm:w-6" />
          <span>
            STOK AKHIR DI GUDANG — {selectedItem ? selectedItem.toUpperCase() : '-'} (
            {group})
          </span>
        </div>
        <div className="font-num mt-1.5 text-5xl font-extrabold tracking-tight sm:text-6xl">
          {currentTotal}
        </div>
        {(isSelectedDrafted || isSelectedSkipped || isSelectedSent) && (
          <div className="mt-1 text-xs font-bold opacity-90">
            {isSelectedDrafted
              ? 'Status: Tersimpan di Perangkat (siap dikirim ke Spreadsheet)'
              : isSelectedSkipped
              ? 'Status: Dilewati hari ini'
              : 'Status: Sudah terkirim ke Spreadsheet hari ini'}
          </div>
        )}
      </section>

      {/* FORM INPUT CATATAN HARIAN: ADMIN vs STAFF */}
      <form
        onSubmit={handleSaveItemToDevice}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">
            Catat Harian: {selectedItem || '-'}
          </h2>

          {/* Admin-only Rename / Delete Item Category */}
          {isAdmin && selectedItem && (onRenameOpnameItem || onDeleteOpnameItem) && (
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
                      if (clean && clean !== selectedItem && onRenameOpnameItem) {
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
                    Hapus "{selectedItem}"?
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
            Keterangan STP / Hasil Cek Harian
          </label>
          <input
            type="text"
            value={keteranganSTP}
            onChange={(e) => setKeteranganSTP(e.target.value)}
            placeholder="Keterangan pemakaian harian atau catatan gudang..."
            className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium focus:border-blue-600 focus:outline-none sm:text-base"
          />
        </div>

        <div className={`grid gap-3 ${isAdmin ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {/* Stok Awal: Admin bisa edit, Staf dikunci */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 sm:text-sm">
              {!isAdmin && <Lock className="h-3.5 w-3.5 text-slate-500" />}
              <span>
                Stok Awal Gudang {isAdmin ? '(Edit Admin)' : '(Terkunci)'}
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
                className="font-num mt-1.5 min-h-[50px] w-full rounded-xl border-2 border-blue-300 bg-blue-50 px-3 text-xl font-extrabold text-[#1A5276] focus:border-blue-600 focus:bg-white focus:outline-none sm:text-2xl"
              />
            ) : (
              <div className="font-num mt-1.5 flex min-h-[50px] w-full items-center rounded-xl border border-slate-300 bg-slate-100 px-3 text-xl font-extrabold text-slate-700 sm:text-2xl">
                {baseTotal}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-orange-900 sm:text-sm">
              Pemakaian Harian / Keluar
            </label>
            <input
              type="number"
              min={0}
              value={jumlah}
              onChange={(e) => setJumlah(Math.max(0, Number(e.target.value)))}
              className="font-num mt-1.5 min-h-[50px] w-full rounded-xl border-2 border-orange-300 bg-orange-50 px-3 text-xl font-extrabold text-orange-950 focus:border-orange-500 focus:bg-white focus:outline-none sm:text-2xl"
            />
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

        <div className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-bold text-emerald-950 sm:text-sm">
              {isAdmin
                ? 'Rumus: Stok Akhir = Stok Awal - Keluar + Masuk'
                : 'Rumus: Stok Akhir = Stok Awal - Pemakaian Harian'}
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

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <button
            type="submit"
            disabled={!selectedItem}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1A5276] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 sm:rounded-2xl sm:text-base"
          >
            <HardDrive className="h-5 w-5 shrink-0" />
            <span>
              {isSelectedDrafted
                ? `PERBARUI DI PERANGKAT (${selectedItem})`
                : `SIMPAN DI PERANGKAT (${selectedItem || 'BARANG'})`}
            </span>
          </button>

          {selectedItem && (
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

      {/* REKAP OTOMATIS STOK AKHIR SEMUA KATEGORI BARANG */}
      {allOpnameItems.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
          <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
            Rekap Stok Akhir Gudang (Kolom Otomatis)
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Setiap jenis barang baru yang ditambahkan otomatis muncul sebagai kolom pada tabel rekap di bawah ini.
          </p>
          <div className="mt-2.5 max-h-[42vh] overflow-auto rounded-xl border border-slate-300">
            <table className="w-full border-collapse text-center text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#1A5276] font-bold text-white">
                  <th className="sticky top-0 left-0 z-30 border border-[#0F3D5E] bg-[#1A5276] px-2.5 py-2 text-left whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.28)]">
                    Keterangan
                  </th>
                  {allOpnameItems.map((it) => (
                    <th
                      key={makeItemKey(it.group, it.name)}
                      className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2.5 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]"
                    >
                      {it.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="sticky left-0 z-10 border border-slate-200 bg-slate-100 px-2.5 py-2 text-left font-bold text-slate-800 whitespace-nowrap">
                    Kategori
                  </td>
                  {allOpnameItems.map((it) => (
                    <td
                      key={`grp-${makeItemKey(it.group, it.name)}`}
                      className="border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-slate-600 whitespace-nowrap"
                    >
                      {it.group}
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
                          akhir <= 0 ? 'text-rose-700 bg-rose-50' : 'text-emerald-900'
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
        </section>
      )}

      {/* PANEL KIRIM KE SPREADSHEET SETELAH SEMUA BARANG SELESAI */}
      {allOpnameItems.length > 0 && (
        <section
          className={`space-y-3 rounded-2xl border-2 p-4 sm:rounded-3xl sm:p-5 ${
            progress.readyToSend
              ? 'border-emerald-500 bg-emerald-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                Kirim Hasil Catatan Harian ke Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                Data dikirim sekaligus ke Spreadsheet setelah seluruh barang dicatat atau dilewati.
              </p>
            </div>
            <div className="font-num text-xs font-extrabold text-slate-700">
              {tanggal} · PJ: {namaPJ.trim() || '(Belum diisi)'}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-white p-2.5">
              <div className="font-bold text-emerald-900">
                Siap Dikirim ({progress.draftedItems.length})
              </div>
              <div className="mt-0.5 text-slate-700">
                {progress.draftedItems.length > 0
                  ? progress.draftedItems.map((i) => i.name).join(', ')
                  : 'Belum ada barang disimpan di perangkat'}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-2.5">
              <div className="font-bold text-amber-900">
                Dilewati ({progress.skippedItems.length})
              </div>
              <div className="mt-0.5 text-slate-700">
                {progress.skippedItems.length > 0
                  ? progress.skippedItems.map((i) => i.name).join(', ')
                  : 'Tidak ada barang dilewati'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-2.5">
              <div className="font-bold text-slate-800">
                Belum Dicatat ({progress.remainingItems.length})
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {progress.remainingItems.length === 0 ? (
                  <span className="font-semibold text-emerald-700">
                    Semua barang sudah ditangani ✓
                  </span>
                ) : (
                  progress.remainingItems.map((it) => (
                    <button
                      key={makeItemKey(it.group, it.name)}
                      type="button"
                      onClick={() => {
                        setGroup(it.group);
                        setSelectedItem(it.name);
                      }}
                      className="rounded-md border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1A5276] hover:bg-blue-100"
                    >
                      {it.name}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={uploadingBatch || !progress.readyToSend}
            onClick={handleUploadAllToSpreadsheet}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold transition-colors sm:rounded-2xl sm:text-base ${
              progress.readyToSend
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-500'
            }`}
          >
            <CloudUpload className="h-5 w-5 shrink-0" />
            <span>
              {uploadingBatch
                ? `MENGIRIM ${progress.draftEntries.length} CATATAN KE SPREADSHEET...`
                : progress.remainingItems.length > 0
                ? `Catat / Lewati ${progress.remainingItems.length} Barang Tersisa Dulu`
                : progress.draftEntries.length === 0
                ? 'Catat Minimal 1 Barang Sebelum Kirim ke Spreadsheet'
                : `KIRIM SEMUA KE SPREADSHEET (${progress.draftEntries.length} BARANG)`}
            </span>
          </button>
        </section>
      )}

      {/* TABEL SPREADSHEET CATATAN HARIAN DENGAN KOP ATAS STICKY */}
      {(progress.draftEntries.length > 0 || entries.length > 0) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
          <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
            Daftar Catatan Harian &amp; Stok Akhir (Perangkat &amp; Spreadsheet)
          </h3>
          <div className="mt-2.5 max-h-[52vh] overflow-auto rounded-xl border border-slate-300">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#1A5276] font-bold text-white">
                  <th className="sticky top-0 left-0 z-30 border border-[#0F3D5E] bg-[#1A5276] px-2.5 py-2 whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.3)]">
                    Barang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Kategori
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Tanggal
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    PJ
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Stok Awal
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Keluar
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Masuk
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Stok Akhir
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-2.5 py-2 text-right whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {progress.draftEntries.map((row) => (
                  <tr
                    key={`draft-${row.id}`}
                    onClick={() => {
                      setGroup(row.group);
                      setSelectedItem(row.kategori);
                    }}
                    className="cursor-pointer border-t border-slate-200 bg-emerald-50/70 hover:bg-emerald-100/70"
                  >
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-[#D1F2EB] px-2.5 py-2 font-extrabold text-slate-950 whitespace-nowrap">
                      {row.kategori}
                    </td>
                    <td className="px-2 py-2 text-slate-700 whitespace-nowrap">
                      {row.group}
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
                ))}

                {[...entries]
                  .reverse()
                  .slice(0, 30)
                  .map((row, idx) => (
                    <tr
                      key={row.id}
                      className={`border-t border-slate-200 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                      }`}
                    >
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-[#AED6F1]/50 px-2.5 py-2 font-bold text-slate-900 whitespace-nowrap">
                        {row.kategori}
                      </td>
                      <td className="px-2 py-2 text-slate-700 whitespace-nowrap">
                        {row.group}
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
                  ))}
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
                Tambah Barang Baru ({group})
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
