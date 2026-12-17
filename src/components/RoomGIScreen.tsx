import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  CloudUpload,
  Download,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  FolderCheck,
  HardDrive,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SkipForward,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { InventarisItem, RoomGICheck, RoomItemCheck } from '../types';
import {
  DailyRoomCheckSession,
  loadDailyCekSession,
  saveDailyCekSession,
  saveSharedDailyOperator,
  todayISO,
} from '../services/storageService';
import { downloadSpreadsheetTemplateXlsx } from '../utils/dataTransfer';

type RoomCheckStep = 'identitas' | 'pilih_kamar' | 'cek_aset' | 'daftar_kamar';
type ListFilter = 'semua' | 'sudah' | 'belum';

interface RoomGIScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  isAdmin: boolean;
  showRoomItemQty?: boolean;
  allowStaffAddRoomItem?: boolean;
  showConditionChecks?: boolean;
  backLabel?: string;
  onBack: () => void;
  onAddRoom: () => void;
  onRenameRoom?: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  onSyncSheet?: () => Promise<boolean>;
  onOpenImportTemplate?: () => void;
  onAddRoomItemToInventaris?: (
    roomName: string,
    item: Omit<InventarisItem, 'id' | 'nomor'>,
    alsoToInventaris: boolean
  ) => Promise<void>;
  onSaveAllChecks: (
    checks: RoomGICheck[],
    alsoSyncToInventaris?: boolean,
    skippedRooms?: string[]
  ) => Promise<{ ok: boolean; driveFileUrl?: string; driveFileName?: string }>;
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
  showRoomItemQty = true,
  allowStaffAddRoomItem = true,
  showConditionChecks = true,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onAddRoom,
  onRenameRoom,
  onDeleteRoom,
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
  const [step, setStep] = useState<RoomCheckStep>('identitas');
  const [roomSearch, setRoomSearch] = useState('');
  const [listFilter, setListFilter] = useState<ListFilter>('semua');
  const [lastDriveReport, setLastDriveReport] = useState<{
    url?: string;
    name?: string;
    savedAt: string;
    count: number;
  } | null>(null);

  const petugasInputRef = useRef<HTMLInputElement | null>(null);

  const periode = session.tanggal;
  const petugas = session.petugas;
  const hasPetugas = petugas.trim().length > 0;

  const setPeriode = (nextTanggal: string) => {
    saveSharedDailyOperator({ tanggal: nextTanggal, petugas: session.petugas });
    setSession((prev) => {
      const dateChanged = Boolean(nextTanggal && nextTanggal !== prev.tanggal);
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
        sentRooms: dateChanged ? [] : prev.sentRooms,
        skippedRooms: dateChanged ? [] : prev.skippedRooms,
      };
    });
  };

  const setPetugas = (nextPetugas: string) => {
    saveSharedDailyOperator({ tanggal: session.tanggal, petugas: nextPetugas });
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
  const [showFinalConfirmModal, setShowFinalConfirmModal] = useState(false);
  const [roomPickerFilter, setRoomPickerFilter] =
    useState<ListFilter>('semua');
  const [showPastHistory, setShowPastHistory] = useState(false);
  const [expandedDraftRooms, setExpandedDraftRooms] = useState<
    Record<string, boolean>
  >({});

  // Admin ubah nama / hapus ruangan inline
  const [managingRoom, setManagingRoom] = useState<string | null>(null);
  const [renamingRoom, setRenamingRoom] = useState(false);
  const [renameRoomDraft, setRenameRoomDraft] = useState('');
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);

  // Swipe horizontal khusus bagian bawah pada langkah cek aset
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    insideWideTable: boolean;
  } | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setTplDate(periode || todayISO());
  }, [periode]);

  useEffect(() => {
    if (rooms.length > 0 && !rooms.includes(selectedRoom)) {
      setSelectedRoom(rooms[0]);
    }
    setRenamingRoom(false);
    setConfirmDeleteRoom(false);
  }, [rooms, selectedRoom]);

  useEffect(() => {
    activeChipRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedRoom, step]);

  // Muat draft perangkat jika kamar sudah dicek hari ini, atau ambil angka hari sebelumnya
  useEffect(() => {
    if (!selectedRoom) {
      setItems([]);
      return;
    }

    const existingDraft = session.drafts[selectedRoom];
    if (existingDraft) {
      setItems(
        existingDraft.items.map((x) => {
          const b = Math.max(0, Number(x.baik || 0));
          const k = Math.max(0, Number(x.kurang || 0));
          const r = Math.max(0, Number(x.buruk || 0));
          return {
            ...x,
            baik: b,
            kurang: k,
            buruk: r,
            jumlahPasti: b + k + r,
          };
        })
      );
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

    [...inventaris].reverse().forEach((inv) => {
      const key = inv.namaBarang.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const prev = prevMap.get(key);
      const defaultInRoom =
        (inv.kelompok || '').trim().toLowerCase() ===
        selectedRoom.trim().toLowerCase()
          ? Number(inv.totalStock || inv.stock || 0)
          : 0;
      const mentah = prev
        ? Number(prev.jumlahPasti || prev.baik + prev.kurang + prev.buruk || 0)
        : defaultInRoom;
      const baik = prev ? Math.max(0, Number(prev.baik ?? mentah)) : mentah;
      const kurang = prev ? Math.max(0, Number(prev.kurang || 0)) : 0;
      const buruk = prev ? Math.max(0, Number(prev.buruk || 0)) : 0;
      nextItems.push({
        barang: inv.namaBarang,
        jumlahMentah: mentah,
        baik,
        kurang,
        buruk,
        jumlahPasti: baik + kurang + buruk,
      });
    });

    (latestRoomCheck?.items || []).forEach((prev) => {
      const key = prev.barang.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const baik = Math.max(0, Number(prev.baik ?? prev.jumlahPasti ?? 0));
        const kurang = Math.max(0, Number(prev.kurang || 0));
        const buruk = Math.max(0, Number(prev.buruk || 0));
        const total = baik + kurang + buruk;
        nextItems.push({
          barang: prev.barang,
          jumlahMentah: Number(prev.jumlahPasti || total),
          baik,
          kurang,
          buruk,
          jumlahPasti: total,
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
    const checkedTotalCount = draftedRooms.length + sentRooms.length;
    const readyToSend = draftChecks.length > 0;

    return {
      draftedRooms,
      skippedRooms,
      sentRooms,
      remainingRooms,
      draftChecks,
      checkedTotalCount,
      readyToSend,
    };
  }, [rooms, session]);

  const requireIdentity = (): boolean => {
    if (!periode) {
      onValidationError('Tanggal cek belum diisi.');
      return false;
    }
    if (!petugas.trim()) {
      onValidationError(
        'Nama petugas wajib diisi terlebih dahulu sebelum memilih kamar.'
      );
      setStep('identitas');
      window.setTimeout(() => petugasInputRef.current?.focus(), 60);
      return false;
    }
    return true;
  };

  const handleGoToStep = (targetStep: RoomCheckStep) => {
    if (targetStep === 'identitas') {
      setStep('identitas');
      return;
    }
    if (!requireIdentity()) return;
    if (targetStep === 'cek_aset' && !selectedRoom) {
      setStep('pilih_kamar');
      return;
    }
    setStep(targetStep);
  };

  const handleStartPilihKamar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireIdentity()) return;
    setStep('pilih_kamar');
  };

  const handleOpenRoomToCheck = (roomName: string) => {
    if (!requireIdentity()) return;
    setSelectedRoom(roomName);
    setManagingRoom(null);
    setRenamingRoom(false);
    setConfirmDeleteRoom(false);
    setStep('cek_aset');
  };

  // Rumus: Baik + Kurang + Buruk -> Jumlah Total = Baik + Kurang + Buruk
  const updateConditionRow = (
    idx: number,
    patch: Partial<
      Pick<RoomItemCheck, 'baik' | 'kurang' | 'buruk' | 'jumlahMentah'>
    >
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const nextMentah =
          isAdmin && patch.jumlahMentah !== undefined
            ? Math.max(0, Number(patch.jumlahMentah || 0))
            : row.jumlahMentah;
        const nextBaik =
          patch.baik !== undefined
            ? Math.max(0, Number(patch.baik || 0))
            : Number(row.baik || 0);
        const nextKurang =
          patch.kurang !== undefined
            ? Math.max(0, Number(patch.kurang || 0))
            : Number(row.kurang || 0);
        const nextBuruk =
          patch.buruk !== undefined
            ? Math.max(0, Number(patch.buruk || 0))
            : Number(row.buruk || 0);
        return {
          ...row,
          jumlahMentah: nextMentah,
          baik: nextBaik,
          kurang: nextKurang,
          buruk: nextBuruk,
          jumlahPasti: nextBaik + nextKurang + nextBuruk,
        };
      })
    );
  };

  const handleAddExtraItem = () => {
    const clean = extraBarang.trim();
    if (!clean) {
      onValidationError('Nama barang tambahan untuk kamar belum diisi.');
      return;
    }
    if (items.some((i) => i.barang.toLowerCase() === clean.toLowerCase())) {
      onValidationError('Barang tersebut sudah ada di daftar cek kamar.');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        barang: clean,
        jumlahMentah: 0,
        baik: 1,
        kurang: 0,
        buruk: 0,
        jumlahPasti: 1,
      },
    ]);
    setExtraBarang('');
    onShowFeedback?.(
      'success',
      `BARANG DITAMBAHKAN KE ${selectedRoom || 'KAMAR'}`,
      `"${clean}" sudah masuk ke tabel kamar. Sesuaikan jumlah Baik/Sedang/Buruk lalu simpan kamar.`
    );
  };

  const handleSaveTemplateItem = async () => {
    if (!tplNama.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }
    const cleanName = tplNama.trim();
    const baikVal = Math.max(0, Number(tplBaik || 0));
    const kurangVal = Math.max(0, Number(tplKurang || 0));
    const burukVal = Math.max(0, Number(tplBuruk || 0));
    const total = baikVal + kurangVal + burukVal;

    setItems((prev) => {
      const idx = prev.findIndex(
        (x) => x.barang.toLowerCase() === cleanName.toLowerCase()
      );
      const nextRow: RoomItemCheck = {
        barang: cleanName,
        jumlahMentah: isAdmin ? Math.max(0, Number(tplStock || 0)) : 0,
        baik: baikVal,
        kurang: kurangVal,
        buruk: burukVal,
        jumlahPasti: total,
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
          stock: isAdmin ? Math.max(0, Number(tplStock || 0)) : total,
          tanggalMasuk: tplDate || periode || todayISO(),
          qtyIn: 0,
          tanggalKeluar: '',
          qtyOut: 0,
          baik: baikVal,
          kurang: kurangVal,
          buruk: burukVal,
          totalStock: total,
          customValues: {},
        },
        isAdmin && tplAlsoInventaris
      );
      setSavingTpl(false);
    }

    setTplNama('');
    setTplStock(1);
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

  const handleStepRoom = (delta: -1 | 1) => {
    if (rooms.length <= 1) return;
    const idx = rooms.indexOf(selectedRoom);
    const currentIdx = idx >= 0 ? idx : 0;
    const nextIdx = (currentIdx + delta + rooms.length) % rooms.length;
    setSelectedRoom(rooms[nextIdx]);
  };

  const handleLowerTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const scrollParent = target?.closest('[data-room-table-scroll="true"]');
    const insideWideTable = Boolean(
      scrollParent && scrollParent.scrollWidth > scrollParent.clientWidth + 4
    );
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      insideWideTable,
    };
  };

  const handleLowerTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.insideWideTable || e.changedTouches.length !== 1) {
      return;
    }
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      handleStepRoom(dx < 0 ? 1 : -1);
    }
  };

  const saveCurrentRoomDraft = (): boolean => {
    if (!requireIdentity()) return false;
    if (!selectedRoom) {
      onValidationError('Kamar belum dipilih, tolong pilih kamarnya dulu ya.');
      return false;
    }

    const normalizedItems = items.map((x) => {
      const b = Math.max(0, Number(x.baik || 0));
      const k = Math.max(0, Number(x.kurang || 0));
      const r = Math.max(0, Number(x.buruk || 0));
      return {
        ...x,
        baik: b,
        kurang: k,
        buruk: r,
        jumlahPasti: b + k + r,
      };
    });

    const check: RoomGICheck = {
      id: session.drafts[selectedRoom]?.id || `gi-${Date.now()}`,
      periode: periode || todayISO(),
      petugas: petugas.trim(),
      kamar: selectedRoom,
      tanggal: periode || todayISO(),
      items: normalizedItems,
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

    setExpandedDraftRooms((prev) => ({
      ...prev,
      [selectedRoom]: false,
    }));

    return true;
  };

  const handleRoomAction = (mode: 'prev' | 'next' | 'final') => {
    if (!saveCurrentRoomDraft()) return;

    if (mode === 'final') {
      setStep('daftar_kamar');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (rooms.length > 1) {
      const idx = rooms.indexOf(selectedRoom);
      const currentIdx = idx >= 0 ? idx : 0;
      const delta = mode === 'prev' ? -1 : 1;
      const nextIdx = (currentIdx + delta + rooms.length) % rooms.length;
      setSelectedRoom(rooms[nextIdx]);
    } else {
      onShowFeedback?.(
        'success',
        `CEK ${selectedRoom.toUpperCase()} TERSIMPAN`,
        'Hasil cek kamar tersimpan. Tekan Final untuk melihat Status Kamar.'
      );
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveRoomToDevice = (e: React.FormEvent) => {
    e.preventDefault();
    handleRoomAction('next');
  };

  const handleToggleSkipRoom = (roomName: string, goToList = false) => {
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

    if (goToList) {
      setStep('daftar_kamar');
    }

    onShowFeedback?.(
      'success',
      isCurrentlySkipped ? `${roomName} BATAL DILEWATI` : `${roomName} DILEWATI`,
      isCurrentlySkipped
        ? `${roomName} kembali masuk daftar belum dicek.`
        : `${roomName} ditandai dilewati sementara.`
    );
  };

  const handleSimpanFinalToDrive = async () => {
    if (!requireIdentity()) return;
    if (progress.draftChecks.length === 0) {
      onValidationError(
        'Minimal 1 kamar harus dicek terlebih dahulu sebelum Simpan Final.'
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
    const result = await onSaveAllChecks(
      normalizedChecks,
      isAdmin && syncCheckToInventaris,
      progress.skippedRooms
    );
    setUploadingBatch(false);

    if (result.ok) {
      setShowFinalConfirmModal(false);
      setLastDriveReport({
        url: result.driveFileUrl,
        name: result.driveFileName,
        savedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        count: normalizedChecks.length,
      });
      setExpandedDraftRooms({});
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
    setLastDriveReport(null);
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

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (q && !r.toLowerCase().includes(q)) return false;
      const isChecked =
        Boolean(session.drafts[r]) || session.sentRooms.includes(r);
      if (roomPickerFilter === 'belum') return !isChecked;
      if (roomPickerFilter === 'sudah') return isChecked;
      return true;
    });
  }, [rooms, roomSearch, roomPickerFilter, session.drafts, session.sentRooms]);

  const roomStatusList = useMemo(() => {
    return rooms.map((room) => {
      const draft = session.drafts[room];
      const isSkipped = !draft && session.skippedRooms.includes(room);
      const isSent = !draft && !isSkipped && session.sentRooms.includes(room);
      const latestSaved = roomChecks.find((c) => c.kamar === room);
      const status: 'draft' | 'sent' | 'skipped' | 'belum' = draft
        ? 'draft'
        : isSent
        ? 'sent'
        : isSkipped
        ? 'skipped'
        : 'belum';
      return {
        room,
        status,
        draft,
        latestSaved,
      };
    });
  }, [rooms, session, roomChecks]);

  const visibleRoomStatusList = useMemo(() => {
    if (listFilter === 'sudah') {
      return roomStatusList.filter(
        (x) => x.status === 'draft' || x.status === 'sent'
      );
    }
    if (listFilter === 'belum') {
      return roomStatusList.filter(
        (x) => x.status === 'belum' || x.status === 'skipped'
      );
    }
    return roomStatusList;
  }, [roomStatusList, listFilter]);

  const isSelectedDrafted = Boolean(session.drafts[selectedRoom]);
  const isSelectedSkipped =
    !isSelectedDrafted && session.skippedRooms.includes(selectedRoom);
  const isSelectedSent =
    !isSelectedDrafted &&
    !isSelectedSkipped &&
    session.sentRooms.includes(selectedRoom);

  const currentRoomIdx = rooms.indexOf(selectedRoom);

  const renderAdminRoomManager = (targetRoom: string) => {
    if (!isAdmin || !targetRoom || (!onRenameRoom && !onDeleteRoom)) {
      return null;
    }
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
        {renamingRoom ? (
          <div className="flex w-full flex-wrap items-center gap-2">
            <input
              type="text"
              value={renameRoomDraft}
              onChange={(e) => setRenameRoomDraft(e.target.value)}
              placeholder="Nama ruangan baru..."
              className="min-h-[40px] flex-1 rounded-lg border border-[#661278] bg-white px-3 text-xs font-bold text-slate-900 focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                const nextName = renameRoomDraft.trim();
                if (!nextName) {
                  onValidationError('Nama ruangan tidak boleh kosong.');
                  return;
                }
                if (nextName !== targetRoom && onRenameRoom) {
                  await onRenameRoom(targetRoom, nextName);
                  setSelectedRoom(nextName);
                  setManagingRoom(nextName);
                }
                setRenamingRoom(false);
              }}
              className="min-h-[40px] rounded-lg bg-[#588F0D] px-3.5 text-xs font-extrabold text-white hover:bg-[#46720A]"
            >
              Simpan Nama
            </button>
            <button
              type="button"
              onClick={() => setRenamingRoom(false)}
              className="min-h-[40px] rounded-lg bg-slate-200 px-3 text-xs font-bold text-slate-700"
            >
              Batal
            </button>
          </div>
        ) : confirmDeleteRoom ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-rose-900">
              Hapus ruangan &ldquo;{targetRoom}&rdquo;?
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (onDeleteRoom) {
                    await onDeleteRoom(targetRoom);
                  }
                  setConfirmDeleteRoom(false);
                  setManagingRoom(null);
                }}
                className="min-h-[38px] rounded-lg bg-rose-600 px-3 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteRoom(false)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Kelola Ruangan (Admin): <strong>{targetRoom}</strong>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {onRenameRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteRoom(false);
                    setRenameRoomDraft(targetRoom);
                    setRenamingRoom(true);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Ubah Nama</span>
                </button>
              )}
              {onDeleteRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setRenamingRoom(false);
                    setConfirmDeleteRoom(true);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Ruangan</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      {/* ==================== HEADER DIAM & NAVIGASI 4 LANGKAH ==================== */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:px-4 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="whitespace-nowrap">{backLabel}</span>
          </button>

          <div className="flex flex-wrap gap-2">
            {onSyncSheet && (
              <button
                type="button"
                disabled={syncingSheet}
                onClick={handleSyncNow}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#661278] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#4B0A59] disabled:opacity-60 sm:px-4 sm:text-sm"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncingSheet ? 'animate-spin' : ''}`}
                />
                <span className="whitespace-nowrap">
                  {syncingSheet ? 'SINKRON...' : 'Sinkronkan'}
                </span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={onAddRoom}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#78B81E] px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#669F16] sm:px-4 sm:text-sm"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span className="whitespace-nowrap">+ Ruangan</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Cek Kamar / GI
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 sm:text-sm">
              <span className="font-num font-semibold text-slate-700">
                {periode || todayISO()}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Petugas:{' '}
                <strong className="text-slate-900">
                  {petugas.trim() || 'Belum diisi'}
                </strong>
              </span>
              {rooms.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-num font-bold text-[#661278]">
                    {progress.checkedTotalCount}/{rooms.length} kamar dicek
                  </span>
                </>
              )}
            </div>
          </div>

          {(progress.draftedRooms.length > 0 ||
            progress.skippedRooms.length > 0 ||
            progress.sentRooms.length > 0) && (
            <button
              type="button"
              onClick={handleResetDailyProgress}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">Reset Hari Ini</span>
            </button>
          )}
        </div>

        {/* Bar 4 Langkah Urut */}
        <div
          role="tablist"
          aria-label="Tahapan Cek Kamar"
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1.5 sm:grid-cols-4"
        >
          {(
            [
              { key: 'identitas', label: '1. Identitas & Tanggal' },
              { key: 'pilih_kamar', label: '2. Pilih Kamar' },
              { key: 'cek_aset', label: '3. Isi Kamar' },
              {
                key: 'daftar_kamar',
                label: `4. Status Kamar (${progress.draftChecks.length})`,
              },
            ] as const
          ).map((item) => {
            const active = step === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleGoToStep(item.key)}
                className={`min-h-[42px] truncate rounded-lg px-2.5 py-2 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
                  active
                    ? 'bg-[#661278] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== LANGKAH 1: AWAL ISI TANGGAL & NAMA ==================== */}
      {step === 'identitas' && (
        <form
          onSubmit={handleStartPilihKamar}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6"
        >
          <div>
            <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">
              Isi Tanggal &amp; Nama Petugas
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Isi tanggal pemeriksaan dan nama petugas hari ini satu kali sebelum memilih kamar yang akan dicek.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cek-kamar-tanggal"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-800 sm:text-sm"
              >
                <CalendarDays className="h-4 w-4 text-[#661278]" />
                <span>Tanggal Cek (Hari Ini) *</span>
              </label>
              <input
                id="cek-kamar-tanggal"
                type="date"
                value={periode}
                onChange={(e) => setPeriode(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 focus:border-[#661278] focus:bg-white focus:outline-none sm:text-base"
              />
            </div>

            <div>
              <label
                htmlFor="cek-kamar-petugas"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-800 sm:text-sm"
              >
                <UserCheck className="h-4 w-4 text-[#661278]" />
                <span>Nama Petugas *</span>
              </label>
              <input
                id="cek-kamar-petugas"
                ref={petugasInputRef}
                type="text"
                value={petugas}
                onChange={(e) => setPetugas(e.target.value)}
                placeholder="Ketik nama petugas yang mengecek..."
                className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-[#661278]/40 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#661278] focus:bg-white focus:outline-none sm:text-base"
              />
            </div>
          </div>

          {rooms.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 sm:text-sm">
              <span>
                Status hari ini:{' '}
                <strong className="font-num text-[#661278]">
                  {progress.draftedRooms.length} siap konfirmasi final
                </strong>
                {progress.sentRooms.length > 0 && (
                  <>
                    {' · '}
                    <strong className="font-num text-blue-700">
                      {progress.sentRooms.length} sudah terupload
                    </strong>
                  </>
                )}
                {' · '}
                <span className="font-num">
                  {progress.remainingRooms.length + progress.skippedRooms.length} belum dicek
                </span>
              </span>
              {progress.draftChecks.length > 0 && hasPetugas && (
                <button
                  type="button"
                  onClick={() => setStep('daftar_kamar')}
                  className="font-extrabold text-[#661278] underline hover:text-[#4B0A59]"
                >
                  Lihat Status Kamar &amp; Final
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#661278] px-6 py-3.5 text-sm font-extrabold text-white transition-colors hover:bg-[#4B0A59] sm:rounded-2xl sm:text-base"
          >
            <span>Lanjut Pilih Kamar</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
      )}

      {/* ==================== LANGKAH 2: PILIH KAMAR ==================== */}
      {step === 'pilih_kamar' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">
                Pilih Kamar yang Akan Diisi
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Ketuk salah satu kamar untuk mulai mengisi. Kamar yang belum dicek hari ini tetap bisa diisi kapan saja.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStep('identitas')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">Ubah Identitas</span>
              </button>

              <button
                type="button"
                onClick={() => setStep('daftar_kamar')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#661278] bg-[#F7EFFA] px-3.5 py-2 text-xs font-extrabold text-[#661278] hover:bg-[#EFE1F5]"
              >
                <ClipboardList className="h-4 w-4" />
                <span className="whitespace-nowrap">
                  Status Kamar ({progress.checkedTotalCount}/{rooms.length})
                </span>
              </button>
            </div>
          </div>

          {progress.sentRooms.length > 0 &&
            progress.remainingRooms.length + progress.skippedRooms.length > 0 && (
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 sm:flex-row sm:items-center">
                <p className="text-xs font-bold text-amber-950 sm:text-sm">
                  {progress.sentRooms.length} kamar sudah dikonfirmasi final hari ini. Masih ada{' '}
                  <span className="font-num underline">
                    {progress.remainingRooms.length + progress.skippedRooms.length} kamar belum dicek
                  </span>{' '}
                  — silakan ketuk kamar yang terlewat untuk cek susulan.
                </p>
                {roomPickerFilter !== 'belum' && (
                  <button
                    type="button"
                    onClick={() => setRoomPickerFilter('belum')}
                    className="min-h-[36px] shrink-0 rounded-lg bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700 whitespace-nowrap"
                  >
                    Tampilkan Belum Dicek
                  </button>
                )}
              </div>
            )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="Cari nama kamar / ruangan..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm font-medium text-slate-900 focus:border-[#661278] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { key: 'semua', label: `Semua (${rooms.length})` },
                  {
                    key: 'belum',
                    label: `Belum (${
                      progress.remainingRooms.length +
                      progress.skippedRooms.length
                    })`,
                  },
                  {
                    key: 'sudah',
                    label: `Sudah (${progress.checkedTotalCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoomPickerFilter(tab.key)}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                    roomPickerFilter === tab.key
                      ? 'bg-white text-[#661278] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {rooms.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-700">
              Belum ada kamar / ruangan terdaftar.{' '}
              {isAdmin && 'Klik "+ Ruangan" di atas untuk menambahkan.'}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs font-bold text-slate-600 sm:text-sm">
              Tidak ada kamar yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRooms.map((room) => {
                const draft = session.drafts[room];
                const isSkipped = !draft && session.skippedRooms.includes(room);
                const isSent =
                  !draft && !isSkipped && session.sentRooms.includes(room);
                const isSelected = selectedRoom === room;

                return (
                  <div
                    key={room}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${
                      draft
                        ? 'border-emerald-400 bg-emerald-50/50'
                        : isSent
                        ? 'border-blue-300 bg-blue-50/40'
                        : isSkipped
                        ? 'border-amber-300 bg-amber-50/50'
                        : isSelected
                        ? 'border-[#661278] bg-[#F7EFFA]/50'
                        : 'border-slate-200 bg-white hover:border-[#661278]/50 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenRoomToCheck(room)}
                      className="flex w-full items-start justify-between gap-2 text-left"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <BedDouble className="h-4 w-4 shrink-0 text-[#661278]" />
                          <span className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                            {room}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-600">
                          {draft ? (
                            <span className="text-emerald-800">
                              Sudah diisi · Siap Konfirmasi Final
                            </span>
                          ) : isSent ? (
                            <span className="text-blue-800">
                              Sudah terupload hari ini (Ketuk jika ingin cek lagi)
                            </span>
                          ) : isSkipped ? (
                            <span className="text-amber-800">
                              Dilewati · Ketuk untuk isi sekarang
                            </span>
                          ) : (
                            <span>Belum dicek · Ketuk untuk mulai</span>
                          )}
                        </div>
                      </div>

                      <span className="mt-0.5 shrink-0 text-slate-500">
                        {draft || isSent ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : isSkipped ? (
                          <SkipForward className="h-5 w-5 text-amber-600" />
                        ) : (
                          <ChevronRight className="h-5 w-5 text-[#661278]" />
                        )}
                      </span>
                    </button>

                    {isAdmin && (onRenameRoom || onDeleteRoom) && (
                      <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200/70 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (managingRoom === room) {
                              setManagingRoom(null);
                              setRenamingRoom(false);
                              setConfirmDeleteRoom(false);
                            } else {
                              setSelectedRoom(room);
                              setManagingRoom(room);
                              setRenamingRoom(false);
                              setConfirmDeleteRoom(false);
                            }
                          }}
                          className="text-[11px] font-bold text-slate-500 hover:text-[#661278]"
                        >
                          {managingRoom === room ? 'Tutup Kelola' : 'Kelola Ruangan'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isAdmin && managingRoom && renderAdminRoomManager(managingRoom)}

          {progress.draftChecks.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setStep('daftar_kamar')}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#588F0D] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#46720A] sm:rounded-2xl sm:text-base"
              >
                <ClipboardList className="h-5 w-5 shrink-0" />
                <span>
                  Lanjut Status Kamar &amp; Final ({progress.draftChecks.length} Kamar)
                </span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* ==================== LANGKAH 3: CEK ASET DI DALAM KAMAR ==================== */}
      {step === 'cek_aset' && (
        <>
          {/* Header Kamar Statis (tidak ikut swipe) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('pilih_kamar')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:text-sm"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span className="whitespace-nowrap">Pilih Kamar Lain</span>
                </button>
                <div>
                  <h2 className="text-base font-extrabold text-[#661278] sm:text-xl">
                    {selectedRoom || 'Pilih Kamar'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {isAdmin || showRoomItemQty
                      ? 'Isi jumlah Baik, Sedang, dan Buruk — Jumlah Total dihitung otomatis.'
                      : 'Isi kondisi Baik, Sedang, dan Buruk untuk setiap aset di kamar ini.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedRoom && (
                  <button
                    type="button"
                    onClick={() => handleToggleSkipRoom(selectedRoom, false)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                      isSelectedSkipped
                        ? 'border-amber-500 bg-amber-100 text-amber-950'
                        : 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span className="whitespace-nowrap">
                      {isSelectedSkipped ? 'Batal Lewati' : 'Lewati'}
                    </span>
                  </button>
                )}
                {rooms.length > 0 && (
                  <span className="font-num text-xs font-bold text-slate-600 sm:text-sm">
                    Kamar {currentRoomIdx + 1}/{rooms.length}
                    {(isAdmin || showRoomItemQty) &&
                      ` · ${visibleItems.length} barang`}
                  </span>
                )}
              </div>
            </div>

            {isAdmin && selectedRoom && renderAdminRoomManager(selectedRoom)}
          </div>

          {/* Area Bawah: Bisa Digeser (Swipe Horizontal) untuk pindah kamar cepat */}
          <div
            onTouchStart={handleLowerTouchStart}
            onTouchEnd={handleLowerTouchEnd}
            className="space-y-4 sm:space-y-5"
          >
            {rooms.length > 1 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:rounded-3xl sm:p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-600 sm:text-xs">
                    Geser area bawah atau ketuk kamar untuk pindah cepat ({currentRoomIdx + 1}/{rooms.length})
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepRoom(-1)}
                      aria-label="Kamar sebelumnya"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span className="hidden sm:inline">Sebelumnya</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepRoom(1)}
                      aria-label="Kamar berikutnya"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <span className="hidden sm:inline">Berikutnya</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-1">
                  {rooms.map((room) => {
                    const active = selectedRoom === room;
                    const hasDraft = Boolean(session.drafts[room]);
                    const isSkipped =
                      !hasDraft && session.skippedRooms.includes(room);
                    const isSent =
                      !hasDraft &&
                      !isSkipped &&
                      session.sentRooms.includes(room);

                    return (
                      <button
                        key={room}
                        ref={active ? activeChipRef : undefined}
                        type="button"
                        onClick={() => {
                          setSelectedRoom(room);
                        }}
                        className={`inline-flex min-h-[38px] shrink-0 snap-center items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#661278] bg-[#661278] text-white'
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
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <form
              onSubmit={handleSaveRoomToDevice}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-6"
            >
              {/* Filter & Search Baris Ringkas */}
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-1.5">
                  {roomSpecificItemNames.size > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRoomScopeOnly(true)}
                        className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${
                          roomScopeOnly
                            ? 'border-[#661278] bg-[#661278] text-white'
                            : 'border-slate-300 bg-slate-50 text-slate-700'
                        }`}
                      >
                        Khusus {selectedRoom}
                        {(isAdmin || showRoomItemQty) &&
                          ` (${roomSpecificItemNames.size})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRoomScopeOnly(false)}
                        className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${
                          !roomScopeOnly
                            ? 'border-[#661278] bg-[#661278] text-white'
                            : 'border-slate-300 bg-slate-50 text-slate-700'
                        }`}
                      >
                        Semua
                        {isAdmin || showRoomItemQty
                          ? ` (${items.length})`
                          : ''}
                      </button>
                    </>
                  )}

                  {isSelectedDrafted && (
                    <span className="text-xs font-bold text-emerald-700">
                      · Sudah dicek di perangkat (siap Simpan Final)
                    </span>
                  )}
                  {isSelectedSkipped && (
                    <span className="text-xs font-bold text-amber-700">
                      · Ditandai dilewati hari ini
                    </span>
                  )}
                  {isSelectedSent && (
                    <span className="text-xs font-bold text-blue-700">
                      · Sudah terkirim ke Drive &amp; Sheet hari ini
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
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs font-medium focus:border-[#661278] focus:bg-white focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {/* TABEL CEK ASET DENGAN KOP ATAS STICKY */}
              {items.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-700">
                  Belum ada data aset di kamar ini. Tambahkan jenis barang di bawah jika ada.
                </div>
              ) : (
                <div
                  data-room-table-scroll="true"
                  className="max-h-[58vh] overflow-auto rounded-xl border border-slate-300 sm:max-h-[64vh]"
                >
                  <table className="w-full border-collapse text-center text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-[#661278] font-bold text-white">
                        <th className="sticky top-0 left-0 z-30 min-w-[115px] max-w-[160px] border border-[#4B0A59] bg-[#661278] px-2.5 py-2.5 text-left whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.3)] sm:min-w-[175px]">
                          Nama Aset
                        </th>
                        <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                          Baik
                        </th>
                        <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                          Sedang
                        </th>
                        <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-1.5 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                          Buruk
                        </th>
                        {(isAdmin || showRoomItemQty) && (
                          <>
                            <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                              Jumlah Total
                            </th>
                            <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2.5 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                              Jumlah Hari Sebelumnya
                            </th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleItems.map(({ item, originalIndex }, rIdx) => {
                        const jumlahTotal =
                          Number(item.baik || 0) +
                          Number(item.kurang || 0) +
                          Number(item.buruk || 0);
                        return (
                          <tr
                            key={item.barang}
                            className={
                              rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                            }
                          >
                            <td className="sticky left-0 z-10 min-w-[115px] max-w-[160px] border border-slate-200 bg-[#AED6F1] px-2.5 py-1.5 text-left font-extrabold text-slate-950 shadow-[2px_0_5px_-2px_rgba(15,23,42,0.14)] sm:min-w-[175px]">
                              <div className="truncate" title={item.barang}>
                                {item.barang}
                              </div>
                            </td>

                            {/* Baik */}
                            <td className="border border-slate-200 bg-[#58D68D]/25 p-1">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Kurangi Baik ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      baik: Math.max(
                                        0,
                                        Number(item.baik || 0) - 1
                                      ),
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-emerald-300 bg-white text-xs font-extrabold text-emerald-900 hover:bg-emerald-50"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`Baik ${item.barang}`}
                                  value={item.baik}
                                  onChange={(e) =>
                                    updateConditionRow(originalIndex, {
                                      baik: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  className="font-num h-8 w-10 rounded-md border border-emerald-400 bg-white px-0.5 text-center text-xs font-extrabold text-emerald-950 focus:outline-none sm:w-12 sm:text-sm"
                                />
                                <button
                                  type="button"
                                  aria-label={`Tambah Baik ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      baik: Number(item.baik || 0) + 1,
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-emerald-300 bg-white text-xs font-extrabold text-emerald-900 hover:bg-emerald-50"
                                >
                                  +
                                </button>
                              </div>
                            </td>

                            {/* Sedang */}
                            <td className="border border-slate-200 bg-[#F4D03F]/25 p-1">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Kurangi Sedang ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      kurang: Math.max(
                                        0,
                                        Number(item.kurang || 0) - 1
                                      ),
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-amber-300 bg-white text-xs font-extrabold text-amber-900 hover:bg-amber-50"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`Sedang ${item.barang}`}
                                  value={item.kurang}
                                  onChange={(e) =>
                                    updateConditionRow(originalIndex, {
                                      kurang: Math.max(
                                        0,
                                        Number(e.target.value)
                                      ),
                                    })
                                  }
                                  className="font-num h-8 w-10 rounded-md border border-amber-400 bg-white px-0.5 text-center text-xs font-bold text-slate-900 focus:outline-none sm:w-12 sm:text-sm"
                                />
                                <button
                                  type="button"
                                  aria-label={`Tambah Sedang ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      kurang: Number(item.kurang || 0) + 1,
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-amber-300 bg-white text-xs font-extrabold text-amber-900 hover:bg-amber-50"
                                >
                                  +
                                </button>
                              </div>
                            </td>

                            {/* Buruk */}
                            <td className="border border-slate-200 bg-[#EC7063]/20 p-1">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Kurangi Buruk ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      buruk: Math.max(
                                        0,
                                        Number(item.buruk || 0) - 1
                                      ),
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-rose-300 bg-white text-xs font-extrabold text-rose-900 hover:bg-rose-50"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`Buruk ${item.barang}`}
                                  value={item.buruk}
                                  onChange={(e) =>
                                    updateConditionRow(originalIndex, {
                                      buruk: Math.max(
                                        0,
                                        Number(e.target.value)
                                      ),
                                    })
                                  }
                                  className="font-num h-8 w-10 rounded-md border border-rose-400 bg-white px-0.5 text-center text-xs font-bold text-slate-900 focus:outline-none sm:w-12 sm:text-sm"
                                />
                                <button
                                  type="button"
                                  aria-label={`Tambah Buruk ${item.barang}`}
                                  onClick={() =>
                                    updateConditionRow(originalIndex, {
                                      buruk: Number(item.buruk || 0) + 1,
                                    })
                                  }
                                  className="flex h-8 w-7 items-center justify-center rounded-md border border-rose-300 bg-white text-xs font-extrabold text-rose-900 hover:bg-rose-50"
                                >
                                  +
                                </button>
                              </div>
                            </td>

                            {/* Jumlah Total & Jumlah Hari Sebelumnya */}
                            {(isAdmin || showRoomItemQty) && (
                              <>
                                <td className="border border-slate-200 bg-blue-50/70 px-2 py-1">
                                  <div className="font-num inline-flex min-h-[34px] min-w-[44px] items-center justify-center rounded-lg border border-blue-300 bg-white px-2 text-xs font-extrabold text-[#661278] sm:text-sm">
                                    {jumlahTotal}
                                  </div>
                                </td>

                                <td className="border border-slate-200 bg-[#FAD7A0]/35 p-1">
                                  {isAdmin ? (
                                    <input
                                      type="number"
                                      min={0}
                                      aria-label={`Jumlah Hari Sebelumnya ${item.barang}`}
                                      value={item.jumlahMentah}
                                      onChange={(e) =>
                                        updateConditionRow(originalIndex, {
                                          jumlahMentah: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        })
                                      }
                                      className="font-num min-h-[34px] w-14 rounded-lg border border-amber-300 bg-white px-1 text-center text-xs font-bold text-slate-900 focus:border-amber-600 focus:outline-none sm:w-16 sm:text-sm"
                                    />
                                  ) : (
                                    <span className="font-num inline-flex min-h-[34px] w-12 items-center justify-center rounded-lg bg-white/80 px-1 text-xs font-bold text-slate-700 sm:w-16 sm:text-sm">
                                      {item.jumlahMentah}
                                    </span>
                                  )}
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tambah Jenis Barang Baru yang Ditemukan di Kamar */}
              {(isAdmin || allowStaffAddRoomItem) && (
                <div className="space-y-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={extraBarang}
                      onChange={(e) => setExtraBarang(e.target.value)}
                      placeholder={`Tambah jenis barang baru ditemukan di ${
                        selectedRoom || 'kamar'
                      }...`}
                      className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#661278] focus:outline-none sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleAddExtraItem}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-100 px-3.5 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-200 sm:text-sm"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="whitespace-nowrap">
                        Tambah Barang Kamar
                      </span>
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
                          ? 'Tutup Form Barang Baru'
                          : isAdmin
                          ? `+ Input Barang "${
                              selectedRoom || 'Kamar'
                            }" & Inventaris Total`
                          : `+ Input Jenis Barang Baru (${
                              selectedRoom || 'Kamar'
                            })`}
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
                    <div className="space-y-3 rounded-xl border border-[#661278]/30 bg-white p-3">
                      <div className="text-xs font-extrabold text-[#661278] sm:text-sm">
                        Tambah Jenis Barang Baru di {selectedRoom || 'Kamar'} (Total = Baik + Sedang + Buruk)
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
                        {isAdmin && (
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
                              Stock Awal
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
                        )}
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
                            Sdg / Brk
                          </label>
                          <div className="mt-0.5 grid grid-cols-2 gap-1">
                            <input
                              type="number"
                              min={0}
                              value={tplKurang}
                              aria-label="Sedang"
                              onChange={(e) =>
                                setTplKurang(
                                  Math.max(0, Number(e.target.value))
                                )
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
                            onChange={(e) =>
                              setTplAlsoInventaris(e.target.checked)
                            }
                            className="h-4 w-4 accent-emerald-600"
                          />
                          <span>
                            Sekaligus masukkan ke Inventaris Total (Menu 1) &amp; Google Sheet
                          </span>
                        </label>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-num text-xs font-extrabold text-[#1E8449]">
                          {(isAdmin || showRoomItemQty) &&
                            `Jumlah Total: ${
                              Number(tplBaik || 0) +
                              Number(tplKurang || 0) +
                              Number(tplBuruk || 0)
                            }`}
                        </span>
                        <button
                          type="button"
                          disabled={savingTpl}
                          onClick={handleSaveTemplateItem}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>
                            {savingTpl ? 'MENYIMPAN...' : 'SIMPAN BARANG'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bersih, Rapi, Dilarang, Keterangan */}
              {(isAdmin || showConditionChecks) && (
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
                          className={`min-h-[38px] rounded-lg border text-xs font-bold ${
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
                          className={`min-h-[38px] rounded-lg border text-xs font-bold ${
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
                          className={`min-h-[38px] rounded-lg border text-xs font-bold ${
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
                          className={`min-h-[38px] rounded-lg border text-xs font-bold ${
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
                          className={`min-h-[38px] rounded-lg border text-[11px] font-bold ${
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
                          className={`min-h-[38px] rounded-lg border text-[11px] font-bold ${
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
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#661278] focus:outline-none sm:text-sm"
                  />
                </div>
              )}

              {/* Tiga Tombol Utama: Sebelumnya, Selanjutnya (Simpan & Lanjut), dan Final (Simpan & Status Kamar) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={!selectedRoom || rooms.length <= 1}
                  onClick={() => handleRoomAction('prev')}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#661278] bg-white px-4 py-3 text-sm font-extrabold text-[#661278] transition-colors hover:bg-[#F7EFFA] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[54px] sm:rounded-2xl sm:text-base"
                >
                  <ChevronLeft className="h-5 w-5 shrink-0" />
                  <span>Sebelumnya</span>
                </button>

                <button
                  type="submit"
                  disabled={!selectedRoom}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-[#661278] px-4 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#4B0A59] disabled:opacity-60 sm:min-h-[54px] sm:rounded-2xl sm:text-base"
                >
                  <span>Selanjutnya</span>
                  <ChevronRight className="h-5 w-5 shrink-0" />
                </button>

                <button
                  type="button"
                  disabled={!selectedRoom}
                  onClick={() => handleRoomAction('final')}
                  className="col-span-2 flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#588F0D] px-4 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#46720A] disabled:opacity-60 sm:col-span-1 sm:min-h-[54px] sm:rounded-2xl sm:text-base"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>Final</span>
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      {/* ==================== LANGKAH 4: STATUS KAMAR (UBAH / ISI LAGI / SELESAIKAN FINAL) ==================== */}
      {step === 'daftar_kamar' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Banner Sukses Upload + Pengingat jika masih ada kamar yang lupa dicek */}
          {lastDriveReport && (
            <div className="space-y-3">
              <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:rounded-3xl">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <FolderCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-950 sm:text-base">
                      Konfirmasi Final Berhasil ({lastDriveReport.count} Kamar)
                    </h3>
                    <p className="mt-0.5 text-xs text-emerald-900 sm:text-sm">
                      Tersimpan ke Spreadsheet &amp; Google Drive pada pukul{' '}
                      {lastDriveReport.savedAt}
                      {lastDriveReport.name ? ` · ${lastDriveReport.name}` : ''}.
                    </p>
                  </div>
                </div>
                {lastDriveReport.url && (
                  <a
                    href={lastDriveReport.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    <span>Buka di Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              {progress.remainingRooms.length + progress.skippedRooms.length >
                0 && (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                    <div>
                      <p className="text-xs font-extrabold text-amber-950 sm:text-sm">
                        Masih ada{' '}
                        {progress.remainingRooms.length +
                          progress.skippedRooms.length}{' '}
                        kamar belum dicek hari ini
                      </p>
                      <p className="mt-0.5 text-xs text-amber-900">
                        {[...progress.remainingRooms, ...progress.skippedRooms].join(
                          ', '
                        )}
                        . Jika ada yang terlewat, tekan Isi Lagi untuk mengecek kamar tersebut.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomPickerFilter('belum');
                      setStep('pilih_kamar');
                    }}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#661278] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4B0A59] whitespace-nowrap"
                  >
                    <BedDouble className="h-4 w-4" />
                    <span>Isi Lagi Kamar Belum Dicek</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Panel Ringkas Status Kamar */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">
                  Status Kamar
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                  Periksa status kamar di bawah, lalu pilih <strong>Selesaikan Final</strong>, <strong>Isi Lagi</strong>, atau <strong>Ubah</strong>.
                </p>
              </div>

              <div className="font-num text-xs font-bold text-slate-600 sm:text-sm">
                {periode} · {petugas.trim() || '-'}
              </div>
            </div>

            {/* 3 Angka Status (bisa diklik untuk filter cepat) */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setListFilter('sudah')}
                className={`rounded-xl border p-3 text-center transition-colors ${
                  listFilter === 'sudah'
                    ? 'border-emerald-500 bg-emerald-100/70'
                    : 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/50'
                }`}
              >
                <div className="text-xs font-bold text-emerald-900">
                  Sudah Dicek
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-emerald-700 sm:text-2xl">
                  {progress.draftedRooms.length + progress.sentRooms.length}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setListFilter('belum')}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center transition-colors hover:bg-amber-100/50"
              >
                <div className="text-xs font-bold text-amber-900">
                  Dilewati
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-amber-700 sm:text-2xl">
                  {progress.skippedRooms.length}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setListFilter('belum')}
                className={`rounded-xl border p-3 text-center transition-colors ${
                  listFilter === 'belum'
                    ? 'border-[#661278] bg-[#F7EFFA]'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="text-xs font-bold text-slate-700">
                  Belum Dicek
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-[#661278] sm:text-2xl">
                  {progress.remainingRooms.length}
                </div>
              </button>
            </div>

            {/* Filter Daftar Kamar */}
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { key: 'semua', label: `Semua (${rooms.length})` },
                  {
                    key: 'sudah',
                    label: `Sudah Dicek (${progress.checkedTotalCount})`,
                  },
                  {
                    key: 'belum',
                    label: `Belum Dicek (${
                      progress.remainingRooms.length +
                      progress.skippedRooms.length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setListFilter(tab.key)}
                  className={`min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap sm:flex-none ${
                    listFilter === tab.key
                      ? 'bg-white text-[#661278] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tabel Tunggal Status & Keterangan Semua Kamar */}
            {rooms.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-sm font-bold text-slate-700">
                Belum ada kamar terdaftar.
              </div>
            ) : (
              <div className="max-h-[44vh] overflow-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#661278] text-white">
                      <th className="sticky top-0 z-10 bg-[#661278] px-3 py-2.5 font-bold">
                        Kamar
                      </th>
                      <th className="sticky top-0 z-10 bg-[#661278] px-3 py-2.5 font-bold">
                        Status
                      </th>
                      <th className="sticky top-0 z-10 bg-[#661278] px-3 py-2.5 font-bold">
                        Keterangan Diisi
                      </th>
                      <th className="sticky top-0 z-10 bg-[#661278] px-3 py-2.5 text-right font-bold">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRoomStatusList.map(
                      ({ room, status, draft, latestSaved }) => (
                        <tr
                          key={room}
                          className={`border-t border-slate-200 ${
                            status === 'draft'
                              ? 'bg-emerald-50/45'
                              : status === 'sent'
                              ? 'bg-blue-50/35'
                              : status === 'skipped'
                              ? 'bg-amber-50/35'
                              : 'bg-white'
                          }`}
                        >
                          <td className="px-3 py-2.5 font-extrabold text-slate-900 whitespace-nowrap">
                            {room}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {status === 'draft' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                                <HardDrive className="h-3.5 w-3.5" />
                                <span>Siap Upload Final</span>
                              </span>
                            ) : status === 'sent' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-blue-800">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Terupload</span>
                              </span>
                            ) : status === 'skipped' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                                <SkipForward className="h-3.5 w-3.5" />
                                <span>Dilewati</span>
                              </span>
                            ) : (
                              <span className="font-bold text-rose-700">
                                Belum Dicek
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {draft ? (
                              <div className="space-y-0.5">
                                <div className="whitespace-nowrap">
                                  {draft.items.length} aset
                                  {(isAdmin || showConditionChecks) &&
                                    ` · Bersih: ${draft.bersih} · Rapi: ${draft.rapi} · Dilarang: ${draft.dilarang}`}
                                </div>
                                {draft.keteranganKamar && (
                                  <div className="text-[11px] font-semibold text-slate-800">
                                    Catatan: {draft.keteranganKamar}
                                  </div>
                                )}
                              </div>
                            ) : latestSaved ? (
                              <div className="space-y-0.5 whitespace-nowrap">
                                <span>
                                  {latestSaved.periode} · {latestSaved.petugas || '-'}
                                  {(isAdmin || showConditionChecks) &&
                                    ` · Bersih: ${latestSaved.bersih}`}
                                </span>
                                {latestSaved.keteranganKamar && (
                                  <div className="text-[11px] font-semibold text-slate-700">
                                    Catatan: {latestSaved.keteranganKamar}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="whitespace-nowrap">
                                Belum ada catatan hari ini
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenRoomToCheck(room)}
                                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-extrabold transition-colors ${
                                  status === 'draft'
                                    ? 'border border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100'
                                    : status === 'sent'
                                    ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                    : 'bg-[#661278] text-white hover:bg-[#4B0A59]'
                                }`}
                              >
                                {status === 'draft'
                                  ? 'Ubah'
                                  : status === 'sent'
                                  ? 'Ubah'
                                  : progress.sentRooms.length > 0
                                  ? 'Isi Susulan'
                                  : 'Isi Kamar'}
                              </button>
                              {status !== 'draft' && status !== 'sent' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleSkipRoom(room, false)
                                  }
                                  className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  {status === 'skipped'
                                    ? 'Batal Lewat'
                                    : 'Lewati'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* TIGA TOMBOL UTAMA DI STATUS KAMAR: UBAH, ISI LAGI, SELESAIKAN FINAL */}
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3">
              <button
                type="button"
                disabled={rooms.length === 0}
                onClick={() => {
                  const targetRoom =
                    progress.draftedRooms[progress.draftedRooms.length - 1] ||
                    selectedRoom ||
                    rooms[0];
                  if (targetRoom) {
                    handleOpenRoomToCheck(targetRoom);
                  }
                }}
                className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-950 transition-colors hover:bg-amber-100 disabled:opacity-50 sm:min-h-[54px] sm:rounded-2xl sm:text-base"
              >
                <Edit2 className="h-4 w-4 shrink-0" />
                <span>Ubah</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (
                    progress.draftChecks.length === 0 &&
                    progress.remainingRooms.length +
                      progress.skippedRooms.length >
                      0
                  ) {
                    setRoomPickerFilter('belum');
                  } else {
                    setRoomPickerFilter('semua');
                  }
                  setStep('pilih_kamar');
                }}
                className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#661278] bg-[#F7EFFA] px-4 py-3 text-sm font-extrabold text-[#661278] transition-colors hover:bg-[#EFE1F5] sm:min-h-[54px] sm:rounded-2xl sm:text-base"
              >
                <BedDouble className="h-5 w-5 shrink-0" />
                <span>Isi Lagi</span>
              </button>

              <button
                type="button"
                disabled={uploadingBatch || !progress.readyToSend}
                onClick={() => setShowFinalConfirmModal(true)}
                className={`col-span-2 flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition-colors sm:col-span-1 sm:min-h-[54px] sm:rounded-2xl sm:text-base ${
                  progress.readyToSend
                    ? 'bg-[#588F0D] text-white hover:bg-[#46720A]'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                <CloudUpload className="h-5 w-5 shrink-0" />
                <span>
                  {progress.draftChecks.length === 0
                    ? 'Selesaikan Final'
                    : `Selesaikan Final (${progress.draftChecks.length})`}
                </span>
              </button>
            </div>
          </section>

          {/* Riwayat Terupload Sebelumnya (Opsional, Ringkas) */}
          {roomChecks.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-5">
              <button
                type="button"
                onClick={() => setShowPastHistory((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  Riwayat Tersimpan Sebelumnya ({roomChecks.length})
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#661278]">
                  <span>{showPastHistory ? 'Tutup' : 'Lihat'}</span>
                  {showPastHistory ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {showPastHistory && (
                <div className="mt-3 max-h-[36vh] overflow-auto rounded-xl border border-slate-200">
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
                          Keterangan
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {roomChecks.slice(0, 15).map((chk) => (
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
                          <td className="px-3 py-2 text-slate-600">
                            Bersih: {chk.bersih} · Rapi: {chk.rapi} · Dilarang:{' '}
                            {chk.dilarang}
                            {chk.keteranganKamar
                              ? ` · Catatan: ${chk.keteranganKamar}`
                              : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== POP-UP KONFIRMASI CEK FINAL (KETERANGAN KAMAR YANG DIISI) ==================== */}
      {showFinalConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-konfirmasi-final-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl">
            {/* Header Modal */}
            <div className="flex items-start justify-between gap-3 bg-[#661278] px-4 py-3.5 text-white sm:px-6 sm:py-4">
              <div>
                <h3
                  id="modal-konfirmasi-final-title"
                  className="text-base font-extrabold sm:text-lg"
                >
                  Konfirmasi Cek Final
                </h3>
                <p className="mt-0.5 text-xs text-purple-100 sm:text-sm">
                  {periode || todayISO()} · Petugas: {petugas.trim() || '-'} ·{' '}
                  {progress.draftChecks.length} kamar siap upload
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingBatch}
                onClick={() => setShowFinalConfirmModal(false)}
                aria-label="Tutup konfirmasi"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Isi Modal: Ringkasan Keterangan Setiap Kamar yang Diisi */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              <p className="text-xs font-semibold text-slate-600 sm:text-sm">
                Berikut ringkasan keterangan kamar yang sudah diisi. Jika ada yang salah tekan <strong>Edit</strong>; jika sudah sesuai tekan <strong>Betul — Upload Final</strong>.
              </p>

              <div className="space-y-2.5">
                {progress.draftChecks.map((chk) => {
                  const totalBaik = chk.items.reduce(
                    (s, it) => s + Number(it.baik || 0),
                    0
                  );
                  const totalKurang = chk.items.reduce(
                    (s, it) => s + Number(it.kurang || 0),
                    0
                  );
                  const totalBuruk = chk.items.reduce(
                    (s, it) => s + Number(it.buruk || 0),
                    0
                  );
                  const totalAll = totalBaik + totalKurang + totalBuruk;
                  const isExpanded = Boolean(expandedDraftRooms[chk.kamar]);

                  return (
                    <div
                      key={chk.kamar}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <BedDouble className="h-4 w-4 shrink-0 text-[#661278]" />
                            <span className="text-sm font-extrabold text-slate-900">
                              {chk.kamar}
                            </span>
                          </div>

                          {(isAdmin || showConditionChecks) && (
                            <div className="text-xs font-semibold text-slate-700">
                              Bersih: <strong>{chk.bersih}</strong> · Rapi:{' '}
                              <strong>{chk.rapi}</strong> · Barang Dilarang:{' '}
                              <strong>{chk.dilarang}</strong>
                            </div>
                          )}

                          <div className="text-xs text-slate-700">
                            <span className="font-bold">Keterangan kamar:</span>{' '}
                            {chk.keteranganKamar ? (
                              <span className="font-semibold text-slate-900">
                                {chk.keteranganKamar}
                              </span>
                            ) : (
                              <span className="italic text-slate-500">
                                Tidak ada catatan tambahan
                              </span>
                            )}
                          </div>

                          <div className="font-num text-xs text-slate-600">
                            {chk.items.length} aset
                            {(isAdmin || showRoomItemQty) &&
                              ` · Baik: ${totalBaik} · Sedang: ${totalKurang} · Buruk: ${totalBuruk} · Total: ${totalAll}`}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <button
                            type="button"
                            disabled={uploadingBatch}
                            onClick={() => {
                              setShowFinalConfirmModal(false);
                              handleOpenRoomToCheck(chk.kamar);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2.5 text-xs font-extrabold text-amber-950 hover:bg-amber-100"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDraftRooms((prev) => ({
                                ...prev,
                                [chk.kamar]: !isExpanded,
                              }))
                            }
                            className="text-[11px] font-bold text-[#661278] hover:underline"
                          >
                            {isExpanded ? 'Tutup rincian' : 'Lihat rincian aset'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full border-collapse text-left text-[11px]">
                            <thead>
                              <tr className="bg-slate-100 text-slate-700">
                                <th className="px-2.5 py-1.5 font-bold">Aset</th>
                                <th className="px-2 py-1.5 text-center font-bold">
                                  Baik
                                </th>
                                <th className="px-2 py-1.5 text-center font-bold">
                                  Sedang
                                </th>
                                <th className="px-2 py-1.5 text-center font-bold">
                                  Buruk
                                </th>
                                {(isAdmin || showRoomItemQty) && (
                                  <th className="px-2 py-1.5 text-center font-bold">
                                    Total
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {chk.items.map((it) => (
                                <tr
                                  key={it.barang}
                                  className="border-t border-slate-100"
                                >
                                  <td className="px-2.5 py-1 font-semibold text-slate-800">
                                    {it.barang}
                                  </td>
                                  <td className="font-num px-2 py-1 text-center font-bold text-emerald-700">
                                    {it.baik}
                                  </td>
                                  <td className="font-num px-2 py-1 text-center font-bold text-amber-700">
                                    {it.kurang}
                                  </td>
                                  <td className="font-num px-2 py-1 text-center font-bold text-rose-700">
                                    {it.buruk}
                                  </td>
                                  {(isAdmin || showRoomItemQty) && (
                                    <td className="font-num px-2 py-1 text-center font-extrabold text-slate-900">
                                      {it.jumlahPasti}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {progress.remainingRooms.length + progress.skippedRooms.length >
                0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Catatan:</strong> Masih ada{' '}
                  {progress.remainingRooms.length + progress.skippedRooms.length}{' '}
                  kamar yang belum dicek hari ini (
                  {[...progress.remainingRooms, ...progress.skippedRooms].join(
                    ', '
                  )}
                  ). Jika ada yang terlupa, Anda tetap bisa mengecek kamar tersebut setelah konfirmasi final ini.
                </div>
              )}

              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs font-bold text-emerald-950">
                  <input
                    type="checkbox"
                    checked={syncCheckToInventaris}
                    onChange={(e) =>
                      setSyncCheckToInventaris(e.target.checked)
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>
                    Sekaligus perbarui barang kamar ke Inventaris Total (Menu 1)
                  </span>
                </label>
              )}
            </div>

            {/* Footer Aksi Modal */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <button
                type="button"
                disabled={uploadingBatch}
                onClick={() => setShowFinalConfirmModal(false)}
                className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-50 sm:text-sm"
              >
                Kembali / Cek Lagi
              </button>

              <button
                type="button"
                disabled={uploadingBatch || !progress.readyToSend}
                onClick={handleSimpanFinalToDrive}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#588F0D] px-4 text-xs font-extrabold text-white hover:bg-[#46720A] disabled:opacity-60 sm:text-sm"
              >
                <CloudUpload className="h-4 w-4 shrink-0" />
                <span>
                  {uploadingBatch
                    ? 'MENGUPLOAD KE DRIVE & SHEET...'
                    : `Betul — Upload Final (${progress.draftChecks.length} Kamar)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
