import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  Check,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  HardDrive,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SkipForward,
} from 'lucide-react';
import { InventarisItem, RoomGICheck, RoomItemCheck } from '../types';
import {
  DailyRoomCheckSession,
  loadDailyCekSession,
  saveDailyCekSession,
  todayISO,
} from '../services/storageService';
import { downloadSpreadsheetTemplateXlsx } from '../utils/dataTransfer';

interface RoomGIScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onAddRoom: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onOpenImportTemplate?: () => void;
  onAddRoomItemToInventaris?: (
    roomName: string,
    item: Omit<InventarisItem, 'id' | 'nomor'>,
    alsoToInventaris: boolean
  ) => Promise<void>;
  onSaveAllChecks: (
    checks: RoomGICheck[],
    alsoSyncToInventaris?: boolean
  ) => Promise<boolean>;
  onShowFeedback?: (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => void;
  onValidationError: (msg: string) => void;
}

export const RoomGIScreen: React.FC<RoomGIScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onAddRoom,
  onSyncSheet,
  onOpenImportTemplate,
  onAddRoomItemToInventaris,
  onSaveAllChecks,
  onShowFeedback,
  onValidationError,
}) => {
  const [session, setSession] = useState<DailyRoomCheckSession>(() =>
    loadDailyCekSession()
  );

  const periode = session.tanggal;
  const petugas = session.petugas;

  const setPeriode = (nextTanggal: string) => {
    setSession((prev) => {
      const updatedDrafts: Record<string, RoomGICheck> = {};
      Object.entries(prev.drafts).forEach(([k, chk]) => {
        updatedDrafts[k] = {
          ...chk,
          periode: nextTanggal,
          tanggal: nextTanggal,
        };
      });
      return {
        ...prev,
        tanggal: nextTanggal,
        drafts: updatedDrafts,
      };
    });
  };

  const setPetugas = (nextPetugas: string) => {
    setSession((prev) => {
      const updatedDrafts: Record<string, RoomGICheck> = {};
      Object.entries(prev.drafts).forEach(([k, chk]) => {
        updatedDrafts[k] = {
          ...chk,
          petugas: nextPetugas.trim(),
        };
      });
      return {
        ...prev,
        petugas: nextPetugas,
        drafts: updatedDrafts,
      };
    });
  };

  useEffect(() => {
    saveDailyCekSession(session);
  }, [session]);

  // Pilih kamar awal yang belum dicek/dilewati bila ada
  const [selectedRoom, setSelectedRoom] = useState(() => {
    const initial = loadDailyCekSession();
    const firstPending = rooms.find(
      (r) =>
        !initial.drafts[r] &&
        !initial.skippedRooms.includes(r) &&
        !initial.sentRooms.includes(r)
    );
    return firstPending || rooms[0] || '';
  });

  const [searchItem, setSearchItem] = useState('');
  const [roomScopeOnly, setRoomScopeOnly] = useState(false);
  const [items, setItems] = useState<RoomItemCheck[]>([]);
  const [extraBarang, setExtraBarang] = useState('');
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [tplNama, setTplNama] = useState('');
  const [tplDate, setTplDate] = useState(periode || todayISO());
  const [tplStock, setTplStock] = useState<number>(1);
  const [tplIn, setTplIn] = useState<number>(0);
  const [tplOut, setTplOut] = useState<number>(0);
  const [tplBaik, setTplBaik] = useState<number>(1);
  const [tplKurang, setTplKurang] = useState<number>(0);
  const [tplBuruk, setTplBuruk] = useState<number>(0);
  const [tplAlsoInventaris, setTplAlsoInventaris] = useState(true);
  const [syncCheckToInventaris, setSyncCheckToInventaris] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [bersih, setBersih] = useState<'Ya' | 'Tidak'>('Ya');
  const [rapi, setRapi] = useState<'Ya' | 'Tidak'>('Ya');
  const [dilarang, setDilarang] = useState<'Tidak Ada' | 'Ada'>('Tidak Ada');
  const [keteranganKamar, setKeteranganKamar] = useState('');
  const [uploadingBatch, setUploadingBatch] = useState(false);

  useEffect(() => {
    setTplDate(periode || todayISO());
  }, [periode]);

  useEffect(() => {
    if (rooms.length > 0 && !rooms.includes(selectedRoom)) {
      setSelectedRoom(rooms[0]);
    }
  }, [rooms, selectedRoom]);

  // Muat draft perangkat jika kamar sudah dicek hari ini, atau ambil angka hari sebelumnya
  useEffect(() => {
    if (!selectedRoom) {
      setItems([]);
      return;
    }

    const existingDraft = session.drafts[selectedRoom];
    if (existingDraft) {
      setItems(existingDraft.items.map((x) => ({ ...x })));
      setBersih(existingDraft.bersih);
      setRapi(existingDraft.rapi);
      setDilarang(existingDraft.dilarang);
      setKeteranganKamar(existingDraft.keteranganKamar || '');
      return;
    }

    const latestRoomCheck = roomChecks.find((c) => c.kamar === selectedRoom);
    const prevMap = new Map(
      (latestRoomCheck?.items || []).map((p) => [p.barang.toLowerCase(), p])
    );

    const seen = new Set<string>();
    const nextItems: RoomItemCheck[] = [];

    inventaris.forEach((inv) => {
      const key = inv.namaBarang.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const prev = prevMap.get(key);
      const defaultInRoom =
        (inv.kelompok || '').trim().toLowerCase() ===
        selectedRoom.trim().toLowerCase()
          ? Number(inv.totalStock || inv.stock || 0)
          : 0;
      const mentah = prev ? Number(prev.jumlahPasti || 0) : defaultInRoom;
      const pasti = prev ? Number(prev.jumlahPasti || 0) : defaultInRoom;
      nextItems.push({
        barang: inv.namaBarang,
        jumlahMentah: mentah,
        jumlahPasti: pasti,
        baik: prev ? Number(prev.baik ?? pasti) : pasti,
        kurang: prev ? Number(prev.kurang || 0) : 0,
        buruk: prev ? Number(prev.buruk || 0) : 0,
      });
    });

    (latestRoomCheck?.items || []).forEach((prev) => {
      const key = prev.barang.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const pasti = Number(prev.jumlahPasti || 0);
        nextItems.push({
          barang: prev.barang,
          jumlahMentah: pasti,
          jumlahPasti: pasti,
          baik: Number(prev.baik ?? pasti),
          kurang: Number(prev.kurang || 0),
          buruk: Number(prev.buruk || 0),
        });
      }
    });

    setItems(nextItems);
    setBersih('Ya');
    setRapi('Ya');
    setDilarang('Tidak Ada');
    setKeteranganKamar('');
  }, [inventaris, selectedRoom, roomChecks, session.drafts]);

  // Hitung status progres seluruh kamar hari ini
  const progress = useMemo(() => {
    const draftedRooms = rooms.filter((r) => Boolean(session.drafts[r]));
    const skippedRooms = rooms.filter(
      (r) => !session.drafts[r] && session.skippedRooms.includes(r)
    );
    const sentRooms = rooms.filter(
      (r) =>
        !session.drafts[r] &&
        !session.skippedRooms.includes(r) &&
        session.sentRooms.includes(r)
    );
    const remainingRooms = rooms.filter(
      (r) =>
        !session.drafts[r] &&
        !session.skippedRooms.includes(r) &&
        !session.sentRooms.includes(r)
    );
    const draftChecks = draftedRooms.map((r) => session.drafts[r]);
    const allRoomsHandled =
      rooms.length > 0 && remainingRooms.length === 0;
    const readyToSend = allRoomsHandled && draftChecks.length > 0;

    return {
      draftedRooms,
      skippedRooms,
      sentRooms,
      remainingRooms,
      draftChecks,
      allRoomsHandled,
      readyToSend,
    };
  }, [rooms, session]);

  const updateRow = (
    idx: number,
    patch: Partial<RoomItemCheck>,
    recalcBaik = true
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (recalcBaik) {
          const totalBad = Number(next.kurang || 0) + Number(next.buruk || 0);
          if (totalBad > next.jumlahPasti) {
            onValidationError(
              `Jumlah Kurang + Buruk (${totalBad}) melebihi Hari Ini (${next.jumlahPasti}) pada ${next.barang}.`
            );
          }
          next.baik = Math.max(0, Number(next.jumlahPasti || 0) - totalBad);
        }
        return next;
      })
    );
  };

  const handleKlikBaik = (idx: number) => {
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, baik: row.jumlahPasti, kurang: 0, buruk: 0 }
          : row
      )
    );
  };

  const handleAddExtraItem = () => {
    if (!extraBarang.trim()) {
      onValidationError('Nama barang tambahan untuk kamar belum diisi.');
      return;
    }
    if (
      items.some(
        (i) => i.barang.toLowerCase() === extraBarang.trim().toLowerCase()
      )
    ) {
      onValidationError('Barang tersebut sudah ada di daftar cek kamar.');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        barang: extraBarang.trim(),
        jumlahMentah: 0,
        jumlahPasti: 1,
        baik: 1,
        kurang: 0,
        buruk: 0,
      },
    ]);
    setExtraBarang('');
  };

  const handleSaveTemplateItem = async () => {
    if (!tplNama.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }
    const cleanName = tplNama.trim();
    const total =
      Number(tplBaik || 0) + Number(tplKurang || 0) + Number(tplBuruk || 0);
    const pasti = total > 0 ? total : Number(tplStock || 0);

    setItems((prev) => {
      const idx = prev.findIndex(
        (x) => x.barang.toLowerCase() === cleanName.toLowerCase()
      );
      const nextRow: RoomItemCheck = {
        barang: cleanName,
        jumlahMentah: Number(tplStock || pasti),
        jumlahPasti: pasti,
        baik: Number(tplBaik || 0),
        kurang: Number(tplKurang || 0),
        buruk: Number(tplBuruk || 0),
      };
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? nextRow : x));
      }
      return [...prev, nextRow];
    });

    if (onAddRoomItemToInventaris && selectedRoom) {
      setSavingTpl(true);
      await onAddRoomItemToInventaris(
        selectedRoom,
        {
          kelompok: selectedRoom,
          inspectionDate: tplDate || periode || todayISO(),
          namaBarang: cleanName,
          stock: Number(tplStock || 0),
          tanggalMasuk: tplDate || periode || todayISO(),
          qtyIn: Number(tplIn || 0),
          tanggalKeluar: '',
          qtyOut: Number(tplOut || 0),
          baik: Number(tplBaik || 0),
          kurang: Number(tplKurang || 0),
          buruk: Number(tplBuruk || 0),
          totalStock: total,
          customValues: {},
        },
        isAdmin && tplAlsoInventaris
      );
      setSavingTpl(false);
    }

    setTplNama('');
    setTplStock(1);
    setTplIn(0);
    setTplOut(0);
    setTplBaik(1);
    setTplKurang(0);
    setTplBuruk(0);
    setShowTemplateInput(false);
  };

  const handleSyncNow = async () => {
    if (!onSyncSheet) return;
    setSyncingSheet(true);
    await onSyncSheet();
    setSyncingSheet(false);
  };

  // Simpan per kamar ke perangkat terlebih dahulu (TIDAK langsung ke Spreadsheet)
  const handleSaveRoomToDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!petugas.trim()) {
      onValidationError('Nama petugas belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (!selectedRoom) {
      onValidationError('Kamar belum dipilih, tolong pilih kamarnya dulu ya.');
      return;
    }

    const check: RoomGICheck = {
      id: session.drafts[selectedRoom]?.id || `gi-${Date.now()}`,
      periode: periode || todayISO(),
      petugas: petugas.trim(),
      kamar: selectedRoom,
      tanggal: periode || todayISO(),
      items: items.map((x) => ({ ...x })),
      bersih,
      rapi,
      dilarang,
      keteranganKamar: keteranganKamar.trim(),
    };

    const nextDrafts = {
      ...session.drafts,
      [selectedRoom]: check,
    };
    const nextSkipped = session.skippedRooms.filter((r) => r !== selectedRoom);
    const nextSent = session.sentRooms.filter((r) => r !== selectedRoom);

    setSession((prev) => ({
      ...prev,
      drafts: nextDrafts,
      skippedRooms: nextSkipped,
      sentRooms: nextSent,
    }));

    // Otomatis pindah ke kamar berikutnya yang belum dicek/dilewati
    const nextPendingRoom = rooms.find(
      (r) =>
        r !== selectedRoom &&
        !nextDrafts[r] &&
        !nextSkipped.includes(r) &&
        !nextSent.includes(r)
    );

    if (nextPendingRoom) {
      setSelectedRoom(nextPendingRoom);
      onShowFeedback?.(
        'success',
        `${selectedRoom} DISIMPAN DI PERANGKAT`,
        `Lanjut cek ${nextPendingRoom} (atau klik Lewati jika tidak dicek).`
      );
    } else {
      onShowFeedback?.(
        'success',
        `${selectedRoom} DISIMPAN DI PERANGKAT`,
        'Semua kamar sudah selesai dicek/dilewati! Silakan tekan tombol KIRIM KE SPREADSHEET di bawah.'
      );
    }
  };

  // Lewati kamar yang tidak dicek hari ini
  const handleToggleSkipRoom = (roomName: string) => {
    const isCurrentlySkipped = session.skippedRooms.includes(roomName);
    let nextSkipped: string[];
    const nextDrafts = { ...session.drafts };
    const nextSent = session.sentRooms.filter((r) => r !== roomName);

    if (isCurrentlySkipped) {
      nextSkipped = session.skippedRooms.filter((r) => r !== roomName);
    } else {
      nextSkipped = [...session.skippedRooms, roomName];
      delete nextDrafts[roomName];
    }

    setSession((prev) => ({
      ...prev,
      drafts: nextDrafts,
      skippedRooms: nextSkipped,
      sentRooms: nextSent,
    }));

    if (!isCurrentlySkipped) {
      const nextPendingRoom = rooms.find(
        (r) =>
          r !== roomName &&
          !nextDrafts[r] &&
          !nextSkipped.includes(r) &&
          !nextSent.includes(r)
      );
      if (nextPendingRoom) {
        setSelectedRoom(nextPendingRoom);
      }
      onShowFeedback?.(
        'success',
        `${roomName} DILEWATI`,
        nextPendingRoom
          ? `Lanjut ke ${nextPendingRoom}.`
          : 'Semua kamar sudah selesai dicek/dilewati! Siap kirim ke Spreadsheet.'
      );
    }
  };

  // Kirim semua hasil cek yang tersimpan di perangkat ke Google Spreadsheet
  const handleUploadAllToSpreadsheet = async () => {
    if (!petugas.trim()) {
      onValidationError('Nama petugas belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (progress.remainingRooms.length > 0) {
      onValidationError(
        `Masih ada ${progress.remainingRooms.length} kamar yang belum dicek atau dilewati (${progress.remainingRooms.join(', ')}).`
      );
      return;
    }
    if (progress.draftChecks.length === 0) {
      onValidationError(
        'Minimal 1 kamar harus dicek dan disimpan di perangkat sebelum dikirim ke Spreadsheet.'
      );
      return;
    }

    const normalizedChecks = progress.draftChecks.map((chk) => ({
      ...chk,
      periode: periode || todayISO(),
      tanggal: periode || todayISO(),
      petugas: petugas.trim(),
    }));

    setUploadingBatch(true);
    const ok = await onSaveAllChecks(
      normalizedChecks,
      isAdmin && syncCheckToInventaris
    );
    setUploadingBatch(false);

    if (ok) {
      setSession((prev) => {
        const sentSet = new Set([
          ...prev.sentRooms,
          ...normalizedChecks.map((c) => c.kamar),
        ]);
        return {
          ...prev,
          drafts: {},
          sentRooms: Array.from(sentSet),
        };
      });
    }
  };

  const handleResetDailyProgress = () => {
    setSession((prev) => ({
      ...prev,
      drafts: {},
      skippedRooms: [],
      sentRooms: [],
    }));
    if (rooms.length > 0) {
      setSelectedRoom(rooms[0]);
    }
    onShowFeedback?.(
      'success',
      'PROGRES CEK KAMAR DIRESET',
      'Semua kamar siap dicek ulang dari awal.'
    );
  };

  const roomSpecificItemNames = new Set(
    inventaris
      .filter(
        (inv) =>
          (inv.kelompok || '').trim().toLowerCase() ===
          selectedRoom.trim().toLowerCase()
      )
      .map((inv) => inv.namaBarang.toLowerCase())
  );

  const visibleItems = items
    .map((item, originalIndex) => ({ item, originalIndex }))
    .filter(({ item }) => {
      const matchSearch = item.barang
        .toLowerCase()
        .includes(searchItem.trim().toLowerCase());
      if (!matchSearch) return false;
      if (roomScopeOnly && roomSpecificItemNames.size > 0) {
        return roomSpecificItemNames.has(item.barang.toLowerCase());
      }
      return true;
    });

  const isSelectedDrafted = Boolean(session.drafts[selectedRoom]);
  const isSelectedSkipped =
    !isSelectedDrafted && session.skippedRooms.includes(selectedRoom);
  const isSelectedSent =
    !isSelectedDrafted &&
    !isSelectedSkipped &&
    session.sentRooms.includes(selectedRoom);

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      {/* Baris Tombol Atas Ringkas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[48px] sm:px-4 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-2">
          {onSyncSheet && (
            <button
              type="button"
              disabled={syncingSheet}
              onClick={handleSyncNow}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1A5276] px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-900 disabled:opacity-60 sm:min-h-[48px] sm:px-4 sm:text-sm"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncingSheet ? 'animate-spin' : ''}`}
              />
              <span>{syncingSheet ? 'SINKRON...' : 'Sinkronkan'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAddRoom}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-300 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 sm:min-h-[48px] sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>+ Ruangan</span>
          </button>
        </div>
      </div>

      {/* Form Cek Kamar Ringkas & Tabel Padat */}
      <form
        onSubmit={handleSaveRoomToDevice}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Menu 2: Cek Kamar / GI
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Isi Tanggal &amp; Petugas 1x untuk hari ini, simpan tiap kamar di perangkat (atau lewati), lalu kirim ke Spreadsheet setelah semua kamar selesai.
            </p>
          </div>
          {rooms.length > 0 && (
            <span className="font-num text-xs font-bold text-[#1A5276]">
              {selectedRoom} · {visibleItems.length} barang
            </span>
          )}
        </div>

        {/* 1. Tanggal, Petugas (cukup 1x per hari), & Pilih Kamar */}
        <div className="space-y-2 rounded-xl border border-blue-200/70 bg-blue-50/40 p-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                Tanggal Cek (Hari Ini)
              </label>
              <input
                type="date"
                value={periode}
                onChange={(e) => setPeriode(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                Nama Petugas (1x/Hari) *
              </label>
              <input
                type="text"
                value={petugas}
                onChange={(e) => setPetugas(e.target.value)}
                placeholder="Isi 1x untuk hari ini..."
                className="mt-1 min-h-[42px] w-full rounded-xl border border-blue-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-bold text-slate-700 sm:text-sm">
                Pilih Kamar / Ruangan
              </label>
              {rooms.length === 0 ? (
                <div className="mt-1 flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700">
                  Belum ada ruangan
                </div>
              ) : (
                <select
                  value={selectedRoom}
                  onChange={(e) => setSelectedRoom(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border-2 border-[#1A5276] bg-white px-2.5 text-xs font-extrabold text-slate-900 focus:outline-none sm:text-sm"
                >
                  {rooms.map((rm) => {
                    const mark = session.drafts[rm]
                      ? ' ✓ (Di Perangkat)'
                      : session.skippedRooms.includes(rm)
                      ? ' (Dilewati)'
                      : session.sentRooms.includes(rm)
                      ? ' ✓ (Terkirim)'
                      : '';
                    return (
                      <option key={rm} value={rm}>
                        {rm}
                        {mark}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </div>
          <p className="text-[11px] font-medium text-slate-600">
            Tanggal &amp; Nama Petugas otomatis dipakai sama untuk semua kamar yang dicek hari ini.
          </p>
        </div>

        {/* Progres & Pilihan Kamar Cepat Baris Horizontal */}
        {rooms.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
              <span>
                Progres Hari Ini:{' '}
                <span className="font-num text-[#1A5276]">
                  {progress.draftedRooms.length +
                    progress.skippedRooms.length +
                    progress.sentRooms.length}
                  /{rooms.length}
                </span>{' '}
                kamar ·{' '}
                <span className="font-num text-emerald-700">
                  {progress.draftedRooms.length} di perangkat
                </span>{' '}
                ·{' '}
                <span className="font-num text-amber-700">
                  {progress.skippedRooms.length} dilewati
                </span>
                {progress.sentRooms.length > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-num text-blue-700">
                      {progress.sentRooms.length} terkirim
                    </span>
                  </>
                )}
              </span>

              {(progress.draftedRooms.length > 0 ||
                progress.skippedRooms.length > 0 ||
                progress.sentRooms.length > 0) && (
                <button
                  type="button"
                  onClick={handleResetDailyProgress}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Hari Ini</span>
                </button>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {rooms.map((room) => {
                const active = selectedRoom === room;
                const hasDraft = Boolean(session.drafts[room]);
                const isSkipped = !hasDraft && session.skippedRooms.includes(room);
                const isSent =
                  !hasDraft && !isSkipped && session.sentRooms.includes(room);

                return (
                  <button
                    key={room}
                    type="button"
                    onClick={() => setSelectedRoom(room)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#1A5276] bg-[#1A5276] text-white'
                        : hasDraft
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        : isSent
                        ? 'border-blue-400 bg-blue-50 text-blue-900 hover:bg-blue-100'
                        : isSkipped
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {hasDraft || isSent ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : isSkipped ? (
                      <SkipForward className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <BedDouble className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{room}</span>
                    {isSkipped && <span className="text-[10px] opacity-80">(Lewat)</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter & Search Baris Ringkas */}
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            {roomSpecificItemNames.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setRoomScopeOnly(true)}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                    roomScopeOnly
                      ? 'border-[#1A5276] bg-[#1A5276] text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  Khusus {selectedRoom} ({roomSpecificItemNames.size})
                </button>
                <button
                  type="button"
                  onClick={() => setRoomScopeOnly(false)}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                    !roomScopeOnly
                      ? 'border-[#1A5276] bg-[#1A5276] text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  Semua ({items.length})
                </button>
              </>
            )}

            {isSelectedDrafted && (
              <span className="text-xs font-bold text-emerald-700">
                · Status {selectedRoom}: Tersimpan di Perangkat (siap kirim)
              </span>
            )}
            {isSelectedSkipped && (
              <span className="text-xs font-bold text-amber-700">
                · Status {selectedRoom}: Dilewati hari ini
              </span>
            )}
            {isSelectedSent && (
              <span className="text-xs font-bold text-blue-700">
                · Status {selectedRoom}: Sudah terkirim ke Spreadsheet hari ini
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchItem}
              onChange={(e) => setSearchItem(e.target.value)}
              placeholder="Cari barang di kamar..."
              className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs font-medium focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* TABEL HITUNG BARANG PADAT DENGAN KOP ATAS STICKY */}
        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-700">
            Belum ada data, silakan tambah dulu ya
          </div>
        ) : (
          <div className="max-h-[58vh] overflow-auto rounded-xl border border-slate-300 sm:max-h-[66vh]">
            <table className="w-full border-collapse text-center text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#1A5276] font-bold text-white">
                  <th className="sticky top-0 left-0 z-30 min-w-[115px] max-w-[155px] border border-[#0F3D5E] bg-[#1A5276] px-2.5 py-2.5 text-left whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.3)] sm:min-w-[170px]">
                    Nama Barang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Kemarin
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Hari Ini
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Baik
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Kurang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#0F3D5E] bg-[#1A5276] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#0F3D5E]">
                    Buruk
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map(({ item, originalIndex }, rIdx) => (
                  <tr
                    key={item.barang}
                    className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                  >
                    <td className="sticky left-0 z-10 min-w-[115px] max-w-[155px] border border-slate-200 bg-[#AED6F1] px-2.5 py-1.5 text-left font-extrabold text-slate-950 shadow-[2px_0_5px_-2px_rgba(15,23,42,0.14)] sm:min-w-[170px]">
                      <div className="truncate" title={item.barang}>
                        {item.barang}
                      </div>
                    </td>

                    <td className="border border-slate-200 bg-[#FAD7A0]/35 p-1">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Kemarin ${item.barang}`}
                        value={item.jumlahMentah}
                        onChange={(e) =>
                          updateRow(
                            originalIndex,
                            { jumlahMentah: Math.max(0, Number(e.target.value)) },
                            false
                          )
                        }
                        className="font-num min-h-[36px] w-12 rounded-lg border border-amber-300 bg-white px-1 text-center text-xs font-bold text-slate-900 focus:border-amber-600 focus:outline-none sm:w-16 sm:text-sm"
                      />
                    </td>

                    <td className="border border-slate-200 bg-blue-50/50 p-1">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Hari Ini ${item.barang}`}
                        value={item.jumlahPasti}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value));
                          updateRow(
                            originalIndex,
                            {
                              jumlahPasti: val,
                              baik: Math.max(0, val - item.kurang - item.buruk),
                            },
                            false
                          );
                        }}
                        className="font-num min-h-[36px] w-12 rounded-lg border-2 border-blue-400 bg-white px-1 text-center text-xs font-extrabold text-slate-950 focus:border-blue-600 focus:outline-none sm:w-16 sm:text-sm"
                      />
                    </td>

                    <td className="border border-slate-200 bg-[#58D68D]/30 p-1">
                      <button
                        type="button"
                        onClick={() => handleKlikBaik(originalIndex)}
                        title="Ketuk untuk jadikan semua Baik"
                        className={`font-num min-h-[36px] w-11 rounded-lg border px-1.5 text-xs font-extrabold transition-colors sm:w-14 sm:text-sm ${
                          item.kurang === 0 && item.buruk === 0
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-emerald-300 bg-white text-emerald-900'
                        }`}
                      >
                        {item.baik}
                      </button>
                    </td>

                    <td className="border border-slate-200 bg-[#F4D03F]/30 p-1">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Kurang ${item.barang}`}
                        value={item.kurang}
                        onChange={(e) =>
                          updateRow(originalIndex, {
                            kurang: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="font-num min-h-[36px] w-11 rounded-lg border border-amber-400 bg-white px-1 text-center text-xs font-bold text-slate-900 focus:outline-none sm:w-14 sm:text-sm"
                      />
                    </td>

                    <td className="border border-slate-200 bg-[#EC7063]/25 p-1">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Buruk ${item.barang}`}
                        value={item.buruk}
                        onChange={(e) =>
                          updateRow(originalIndex, {
                            buruk: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="font-num min-h-[36px] w-11 rounded-lg border border-rose-400 bg-white px-1 text-center text-xs font-bold text-slate-900 focus:outline-none sm:w-14 sm:text-sm"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tambah Barang ke Ruangan & Opsi Input ke Inventaris Total */}
        <div className="space-y-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={extraBarang}
              onChange={(e) => setExtraBarang(e.target.value)}
              placeholder={`Tambah barang cepat ke ${selectedRoom || 'kamar'}...`}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-blue-600 focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={handleAddExtraItem}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-blue-100 px-3.5 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-200 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah ke Kamar</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowTemplateInput((p) => !p)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-950 hover:bg-emerald-200"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>
                {showTemplateInput
                  ? 'Tutup Input Template'
                  : `+ Input Barang "${selectedRoom || 'Kamar'}" & Inventaris Total`}
              </span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => downloadSpreadsheetTemplateXlsx(rooms)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Template Excel</span>
              </button>
            )}

            {isAdmin && onOpenImportTemplate && (
              <button
                type="button"
                onClick={onOpenImportTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-900 hover:bg-blue-100"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Upload / Cocokkan Excel</span>
              </button>
            )}
          </div>

          {showTemplateInput && (
            <div className="animate-pop-in space-y-3 rounded-xl border border-[#1A5276]/30 bg-white p-3">
              <div className="text-xs font-extrabold text-[#1A5276] sm:text-sm">
                Input Barang {selectedRoom || 'Kamar'} (Sesuai Template Spreadsheet)
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                <div className="col-span-3 sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Nama Barang *
                  </label>
                  <input
                    type="text"
                    value={tplNama}
                    onChange={(e) => setTplNama(e.target.value)}
                    placeholder="Contoh: Lemari"
                    className="mt-0.5 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    Tgl Cek
                  </label>
                  <input
                    type="date"
                    value={tplDate}
                    onChange={(e) => setTplDate(e.target.value)}
                    className="mt-0.5 min-h-[38px] w-full rounded-lg border border-slate-300 px-1.5 text-[11px] font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    Stock
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={tplStock}
                    onChange={(e) =>
                      setTplStock(Math.max(0, Number(e.target.value)))
                    }
                    className="font-num mt-0.5 min-h-[38px] w-full rounded-lg border border-amber-300 bg-[#FAD7A0]/45 px-2 text-xs font-extrabold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-emerald-900">
                    Baik
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={tplBaik}
                    onChange={(e) =>
                      setTplBaik(Math.max(0, Number(e.target.value)))
                    }
                    className="font-num mt-0.5 min-h-[38px] w-full rounded-lg border border-emerald-300 bg-[#58D68D]/30 px-2 text-xs font-extrabold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-900">
                    Krg / Brk
                  </label>
                  <div className="mt-0.5 grid grid-cols-2 gap-1">
                    <input
                      type="number"
                      min={0}
                      value={tplKurang}
                      aria-label="Kurang"
                      onChange={(e) =>
                        setTplKurang(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num min-h-[38px] w-full rounded-lg border border-amber-300 bg-[#F4D03F]/30 px-1 text-center text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={tplBuruk}
                      aria-label="Buruk"
                      onChange={(e) =>
                        setTplBuruk(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num min-h-[38px] w-full rounded-lg border border-rose-300 bg-[#EC7063]/25 px-1 text-center text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={tplAlsoInventaris}
                    onChange={(e) => setTplAlsoInventaris(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>
                    Sekaligus masukkan ke Inventaris Total (Menu 1) &amp; Google Sheet
                  </span>
                </label>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-num text-xs font-extrabold text-[#1E8449]">
                  Total:{' '}
                  {Number(tplBaik || 0) +
                    Number(tplKurang || 0) +
                    Number(tplBuruk || 0)}
                </span>
                <button
                  type="button"
                  disabled={savingTpl}
                  onClick={handleSaveTemplateItem}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingTpl ? 'MENYIMPAN...' : 'SIMPAN BARANG'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bersih, Rapi, Dilarang, Keterangan — Ringkas 1 Baris */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 sm:text-xs">
                Bersih?
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setBersih('Ya')}
                  className={`min-h-[36px] rounded-lg border text-xs font-bold ${
                    bersih === 'Ya'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setBersih('Tidak')}
                  className={`min-h-[36px] rounded-lg border text-xs font-bold ${
                    bersih === 'Tidak'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Belum
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 sm:text-xs">
                Rapi?
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setRapi('Ya')}
                  className={`min-h-[36px] rounded-lg border text-xs font-bold ${
                    rapi === 'Ya'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setRapi('Tidak')}
                  className={`min-h-[36px] rounded-lg border text-xs font-bold ${
                    rapi === 'Tidak'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Belum
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 sm:text-xs">
                Dilarang?
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setDilarang('Tidak Ada')}
                  className={`min-h-[36px] rounded-lg border text-[11px] font-bold ${
                    dilarang === 'Tidak Ada'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Aman
                </button>
                <button
                  type="button"
                  onClick={() => setDilarang('Ada')}
                  className={`min-h-[36px] rounded-lg border text-[11px] font-bold ${
                    dilarang === 'Ada'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ada!
                </button>
              </div>
            </div>
          </div>

          <input
            type="text"
            value={keteranganKamar}
            onChange={(e) => setKeteranganKamar(e.target.value)}
            placeholder="Catatan keterangan kamar (opsional)..."
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-blue-600 focus:outline-none sm:text-sm"
          />
        </div>

        {/* Tombol Simpan di Perangkat + Lewati Kamar */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <button
            type="submit"
            disabled={!selectedRoom}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#1A5276] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 sm:min-h-[54px] sm:rounded-2xl sm:text-base"
          >
            <HardDrive className="h-5 w-5 shrink-0" />
            <span>
              {isSelectedDrafted
                ? `PERBARUI DI PERANGKAT (${(selectedRoom || 'KAMAR').toUpperCase()})`
                : `SIMPAN DI PERANGKAT (${(selectedRoom || 'KAMAR').toUpperCase()})`}
            </span>
          </button>

          {selectedRoom && (
            <button
              type="button"
              onClick={() => handleToggleSkipRoom(selectedRoom)}
              className={`flex min-h-[50px] items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-xs font-extrabold transition-colors sm:min-h-[54px] sm:rounded-2xl sm:text-sm ${
                isSelectedSkipped
                  ? 'border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <SkipForward className="h-4 w-4 shrink-0" />
              <span>
                {isSelectedSkipped
                  ? `Batal Lewati (${selectedRoom})`
                  : `Lewati ${selectedRoom}`}
              </span>
            </button>
          )}
        </div>
      </form>

      {/* PANEL KIRIM KE SPREADSHEET SETELAH SEMUA KAMAR SELESAI */}
      {rooms.length > 0 && (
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
                Kirim Hasil Cek ke Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                Data dikirim ke Spreadsheet sekaligus setelah seluruh kamar selesai dicek (kamar yang tidak dicek boleh dilewati).
              </p>
            </div>
            <div className="font-num text-xs font-extrabold text-slate-700">
              {periode} · Petugas: {petugas.trim() || '(Belum diisi)'}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-white p-2.5">
              <div className="font-bold text-emerald-900">
                Siap Dikirim ({progress.draftedRooms.length})
              </div>
              <div className="mt-0.5 text-slate-700">
                {progress.draftedRooms.length > 0
                  ? progress.draftedRooms.join(', ')
                  : 'Belum ada kamar disimpan di perangkat'}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-2.5">
              <div className="font-bold text-amber-900">
                Dilewati ({progress.skippedRooms.length})
              </div>
              <div className="mt-0.5 text-slate-700">
                {progress.skippedRooms.length > 0
                  ? progress.skippedRooms.join(', ')
                  : 'Tidak ada kamar dilewati'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-2.5">
              <div className="font-bold text-slate-800">
                Belum Dicek ({progress.remainingRooms.length})
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {progress.remainingRooms.length === 0 ? (
                  <span className="font-semibold text-emerald-700">
                    Semua kamar sudah ditangani ✓
                  </span>
                ) : (
                  progress.remainingRooms.map((rm) => (
                    <button
                      key={rm}
                      type="button"
                      onClick={() => setSelectedRoom(rm)}
                      className="rounded-md border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1A5276] hover:bg-blue-100"
                    >
                      {rm}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {isAdmin && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-950 sm:text-sm">
              <input
                type="checkbox"
                checked={syncCheckToInventaris}
                onChange={(e) => setSyncCheckToInventaris(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                Sekaligus perbarui barang kamar ke Inventaris Total (Menu 1) saat dikirim
              </span>
            </label>
          )}

          <button
            type="button"
            disabled={uploadingBatch || !progress.readyToSend}
            onClick={handleUploadAllToSpreadsheet}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold transition-colors sm:min-h-[56px] sm:rounded-2xl sm:text-base ${
              progress.readyToSend
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-500'
            }`}
          >
            <CloudUpload className="h-5 w-5 shrink-0" />
            <span>
              {uploadingBatch
                ? `MENGIRIM ${progress.draftChecks.length} KAMAR KE SPREADSHEET...`
                : progress.remainingRooms.length > 0
                ? `Selesaikan / Lewati ${progress.remainingRooms.length} Kamar Tersisa Dulu`
                : progress.draftChecks.length === 0
                ? 'Cek Minimal 1 Kamar Sebelum Kirim ke Spreadsheet'
                : `KIRIM SEMUA KE SPREADSHEET (${progress.draftChecks.length} KAMAR)`}
            </span>
          </button>
        </section>
      )}

      {/* RIWAYAT CEK KAMAR & DRAFT PERANGKAT DALAM TABEL RINGKAS (KOP STICKY) */}
      {(progress.draftChecks.length > 0 || roomChecks.length > 0) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
          <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
            Daftar Cek Kamar (Perangkat &amp; Spreadsheet)
          </h3>
          <div className="mt-2.5 max-h-[45vh] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="sticky top-0 z-10 bg-slate-100 px-3 py-2 font-bold shadow-[inset_0_-1px_0_#CBD5E1]">
                    Kamar
                  </th>
                  <th className="sticky top-0 z-10 bg-slate-100 px-3 py-2 font-bold shadow-[inset_0_-1px_0_#CBD5E1]">
                    Tanggal
                  </th>
                  <th className="sticky top-0 z-10 bg-slate-100 px-3 py-2 font-bold shadow-[inset_0_-1px_0_#CBD5E1]">
                    Petugas
                  </th>
                  <th className="sticky top-0 z-10 bg-slate-100 px-3 py-2 font-bold shadow-[inset_0_-1px_0_#CBD5E1]">
                    Kondisi
                  </th>
                  <th className="sticky top-0 z-10 bg-slate-100 px-3 py-2 text-right font-bold shadow-[inset_0_-1px_0_#CBD5E1]">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {progress.draftChecks.map((chk) => (
                  <tr
                    key={`draft-${chk.kamar}`}
                    onClick={() => setSelectedRoom(chk.kamar)}
                    className="cursor-pointer border-t border-slate-200 bg-emerald-50/50 hover:bg-emerald-50"
                  >
                    <td className="px-3 py-2 font-extrabold text-slate-900 whitespace-nowrap">
                      {chk.kamar}
                    </td>
                    <td className="font-num px-3 py-2 text-slate-600 whitespace-nowrap">
                      {chk.periode}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                      {chk.petugas}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      Bersih: {chk.bersih} · Rapi: {chk.rapi} · Dilarang:{' '}
                      {chk.dilarang}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-amber-700 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="h-3.5 w-3.5" />
                        <span>Di Perangkat</span>
                      </span>
                    </td>
                  </tr>
                ))}

                {roomChecks.slice(0, 8).map((chk) => (
                  <tr
                    key={chk.id}
                    className="border-t border-slate-200 bg-white"
                  >
                    <td className="px-3 py-2 font-extrabold text-slate-900 whitespace-nowrap">
                      {chk.kamar}
                    </td>
                    <td className="font-num px-3 py-2 text-slate-600 whitespace-nowrap">
                      {chk.periode}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                      {chk.petugas}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      Bersih: {chk.bersih} · Rapi: {chk.rapi} · Dilarang:{' '}
                      {chk.dilarang}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-emerald-700 whitespace-nowrap">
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
    </div>
  );
};
