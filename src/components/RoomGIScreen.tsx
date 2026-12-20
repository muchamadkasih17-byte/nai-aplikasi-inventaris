import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Edit2,
  FileSpreadsheet,
  Lock,
  MessageSquareText,
  Package,
  Plus,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CekKamarTab,
  CustomColumn,
  InventarisItem,
  PengajuanItem,
  RoomGICheck,
  RoomItemCheck,
} from '../types';
import {
  loadDailyCekSession,
  loadSharedDailyOperator,
  saveDailyCekSession,
  saveSharedDailyOperator,
  todayISO,
} from '../services/storageService';
import {
  AdminEditBalancePayload,
  computeEffectiveRoomItems,
  computeGlobalInventory,
  computeRoomCardsSummary,
  determineCekKeterangan,
  formatDiscrepancyNote,
  formatTimeNowWib,
  getCheckDateStr,
  getMasterRoomStock,
  isBaselineInventarisAwalCheck,
  normalizeBersihLabel,
  normalizeDilarangLabel,
  normalizeRapiLabel,
  normalizeTextKey,
} from '../utils/inventoryHelpers';
import { RoomCardsGrid } from './RoomCardsGrid';
import { LaporanScreen } from './LaporanScreen';
import {
  AdjustOrDeleteBarangParams,
  InventarisListScreen,
} from './InventarisScreen';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';
import { RoomTemplateRow } from '../utils/dataTransfer';

interface RoomGIScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  pengajuan: PengajuanItem[];
  customColumns?: CustomColumn[];
  isAdmin: boolean;
  activeUserName?: string;
  defaultStaffName?: string;
  initialTab?: CekKamarTab;
  initialRoomName?: string | null;
  onTabChange?: (tab: CekKamarTab) => void;
  onClearInitialRoom?: () => void;
  onBack: () => void;
  onDoneToDashboard: () => void;
  onAddRoom: () => void;
  onRenameRoom?: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  onSyncSheet?: () => Promise<boolean>;
  onSaveQuickBarang?: (
    item: Omit<InventarisItem, 'id' | 'nomor'> & {
      id?: string;
      nomor?: number;
    }
  ) => Promise<void>;
  onEditInventarisItem?: (item: InventarisItem) => void;
  onDeleteInventarisItem?: (item: InventarisItem) => Promise<void>;
  onDeleteInventarisBatch?: (items: InventarisItem[]) => Promise<void>;
  onDeleteRoomsBatch?: (roomNames: string[]) => Promise<void>;
  onAdjustOrDeleteBarang?: (params: AdjustOrDeleteBarangParams) => Promise<void>;
  onUploadRoomRows?: (
    roomName: string,
    rows: RoomTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: import('../types').UploadProgressInfo) => void
  ) => Promise<void>;
  onSubmitChecksImmediate: (
    checks: RoomGICheck[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdminEditBalanceRow?: (
    payload: AdminEditBalancePayload
  ) => Promise<{ ok: boolean; error?: string }>;
  onApproveRoomCheck?: (
    check: RoomGICheck,
    options: {
      status: 'approved' | 'needs_review' | 'rejected';
      note?: string;
      syncMaster?: boolean;
      decision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected';
      lock?: boolean;
    }
  ) => Promise<void>;
  staffVisible?: boolean;
  onToggleStaffVisible?: () => void;
  onShowFeedback?: (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => void;
}

interface AdminCompareItemRow {
  namaBarang: string;
  masterItem?: InventarisItem;
  masterBaik: number;
  masterKurang: number;
  masterBuruk: number;
  masterTotal: number;
  hasMaster: boolean;
  staffBaik: number;
  staffKurang: number;
  staffBuruk: number;
  staffTotal: number;
  hasStaff: boolean;
  selisih: number;
  status: 'sama' | 'beda' | 'belum_dicek';
  discrepancyText?: string;
}

interface AdminRoomMatchSummary {
  roomName: string;
  checkedToday: boolean;
  latestCheck: RoomGICheck | null;
  latestDate: string;
  latestJam: string;
  latestPJ: string;
  bersih: 'Ya' | 'Belum';
  rapi: 'Ya' | 'Belum';
  dilarang: 'Aman' | 'Ada';
  catatan: string;
  masterJenisCount: number;
  masterTotalUnits: number;
  staffTotalUnits: number;
  staffBaik: number;
  staffKurang: number;
  staffBuruk: number;
  compareRows: AdminCompareItemRow[];
  mismatchCount: number;
  hasIssue: boolean;
  approvalStatus: 'pending' | 'needs_review' | 'approved' | 'rejected';
  approvalDecision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected';
  locked: boolean;
  approvedBy: string;
  approvedAt: string;
  approvalNote: string;
}

export const RoomGIScreen: React.FC<RoomGIScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  pengajuan,
  customColumns = [],
  isAdmin,
  activeUserName = 'Admin',
  defaultStaffName = '',
  initialTab = 'cek_kamar',
  initialRoomName = null,
  onTabChange,
  onClearInitialRoom,
  onBack,
  onDoneToDashboard,
  onAddRoom,
  onRenameRoom,
  onDeleteRoom,
  onSyncSheet,
  onSaveQuickBarang,
  onEditInventarisItem,
  onDeleteInventarisItem,
  onDeleteInventarisBatch,
  onDeleteRoomsBatch,
  onAdjustOrDeleteBarang,
  onUploadRoomRows,
  onSubmitChecksImmediate,
  onAdminEditBalanceRow,
  onApproveRoomCheck,
  staffVisible = true,
  onToggleStaffVisible,
  onShowFeedback,
}) => {
  const sharedOp = useMemo(() => loadSharedDailyOperator(), []);
  const savedSession = useMemo(() => loadDailyCekSession(), []);

  // Sub-Tab Menu Cek Kamar: cek_kamar | data_kamar | laporan
  const [activeTab, setActiveTab] = useState<CekKamarTab>(
    !isAdmin && (initialTab === 'laporan' || initialTab === 'data_kamar')
      ? 'cek_kamar'
      : initialTab
  );

  // Identitas PJ & Tanggal (HANYA Tanggal & Nama PJ — Tanpa No HP & Jabatan)
  const [tanggal, setTanggal] = useState<string>(sharedOp.tanggal || todayISO());
  const [namaPJ, setNamaPJ] = useState<string>(
    sharedOp.petugas || (!isAdmin && defaultStaffName ? defaultStaffName : '')
  );

  useEffect(() => {
    if (!isAdmin && defaultStaffName && !namaPJ.trim()) {
      setNamaPJ(defaultStaffName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, defaultStaffName]);

  // Kamar aktif yang sedang dibuka
  const [activeRoom, setActiveRoom] = useState<string | null>(
    initialRoomName && rooms.includes(initialRoomName) ? initialRoomName : null
  );
  const [checkUnlocked, setCheckUnlocked] = useState<boolean>(false);
  // Mode Admin: default tampilkan ringkasan cocokkan data Staff vs Master (false), bukan terkunci form cek
  const [adminEditCheckMode, setAdminEditCheckMode] = useState<boolean>(false);

  // Filter & Pencarian Khusus Admin Cek Kamar
  const [adminSummaryDate, setAdminSummaryDate] = useState<string>(todayISO());
  const [adminSearch, setAdminSearch] = useState('');
  const [adminFilter, setAdminFilter] = useState<
    'semua' | 'menunggu' | 'sudah' | 'belum' | 'selisih'
  >('semua');
  const [adminEditingRoom, setAdminEditingRoom] = useState<string | null>(null);
  const [adminEditRoomValue, setAdminEditRoomValue] = useState('');
  const [adminConfirmDeleteRoom, setAdminConfirmDeleteRoom] = useState<
    string | null
  >(null);
  const [adminDecisionError, setAdminDecisionError] = useState<string>('');

  // Modal Tambah Barang Cepat (untuk Admin di Cek Kamar / Data Per Kamar)
  const [quickBarangModalOpen, setQuickBarangModalOpen] = useState(false);
  const [quickBarangRoom, setQuickBarangRoom] = useState<string>(rooms[0] || '');
  const [quickBarangName, setQuickBarangName] = useState('');
  const [quickBarangBaik, setQuickBarangBaik] = useState(1);
  const [quickBarangKurang, setQuickBarangKurang] = useState(0);
  const [quickBarangBuruk, setQuickBarangBuruk] = useState(0);
  const [quickBarangSaving, setQuickBarangSaving] = useState(false);

  // Inline tambah barang cepat di halaman detail kamar Admin
  const [inlineRoomItemName, setInlineRoomItemName] = useState('');
  const [inlineRoomItemBaik, setInlineRoomItemBaik] = useState(1);
  const [inlineRoomItemKurang, setInlineRoomItemKurang] = useState(0);
  const [inlineRoomItemBuruk, setInlineRoomItemBuruk] = useState(0);
  const [inlineRoomItemSaving, setInlineRoomItemSaving] = useState(false);

  // Draft multi-kamar tersimpan di lokal aplikasi saja (BELUM kirim ke Sheets sebelum SUBMIT SELURUH KAMAR)
  const [pendingChecks, setPendingChecks] = useState<Record<string, RoomGICheck>>(
    savedSession.drafts || {}
  );

  // Item barang + 3 Pertanyaan wajib + Catatan temuan untuk kamar aktif
  const [items, setItems] = useState<RoomItemCheck[]>([]);
  const [bersihChoice, setBersihChoice] = useState<'Ya' | 'Belum' | null>(null);
  const [rapiChoice, setRapiChoice] = useState<'Ya' | 'Belum' | null>(null);
  const [dilarangChoice, setDilarangChoice] = useState<'Aman' | 'Ada' | null>(null);
  const [catatanTemuan, setCatatanTemuan] = useState<string>('');

  // Form tambah item baru ke kamar saat cek
  const [newItemName, setNewItemName] = useState('');
  const [newItemBaik, setNewItemBaik] = useState(1);
  const [newItemKurang, setNewItemKurang] = useState(0);
  const [newItemBuruk, setNewItemBuruk] = useState(0);

  // Modal peringatan Nama PJ & Modal konfirmasi submit
  const [showPjAlertPopup, setShowPjAlertPopup] = useState(false);
  const [showConfirmSubmitModal, setShowConfirmSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [meetingNoteDraft, setMeetingNoteDraft] = useState<string>('');
  const [approvingRoomKey, setApprovingRoomKey] = useState<string | null>(null);

  const namaPjInputRef = useRef<HTMLInputElement | null>(null);

  const isPjValid = namaPJ.trim().length > 0 && tanggal.trim().length > 0;

  const lockedActiveRoomCheck = useMemo(() => {
    if (!activeRoom) return null;
    const rKey = normalizeTextKey(activeRoom);
    const targetDate = (tanggal || todayISO()).slice(0, 10);
    return (
      roomChecks.find(
        (chk) =>
          !isBaselineInventarisAwalCheck(chk) &&
          normalizeTextKey(chk.kamar) === rKey &&
          getCheckDateStr(chk) === targetDate &&
          (chk.locked || chk.approvalStatus === 'approved')
      ) || null
    );
  }, [activeRoom, tanggal, roomChecks]);

  // Sinkronkan tab jika initialTab berubah dari navigasi luar
  useEffect(() => {
    if (!isAdmin && (initialTab === 'laporan' || initialTab === 'data_kamar')) {
      setActiveTab('cek_kamar');
    } else {
      setActiveTab(initialTab);
    }
  }, [initialTab, isAdmin]);

  useEffect(() => {
    if (initialRoomName && rooms.includes(initialRoomName)) {
      setActiveTab('cek_kamar');
      setActiveRoom(initialRoomName);
      setCheckUnlocked(false);
      setAdminEditCheckMode(false);
      onClearInitialRoom?.();
    }
  }, [initialRoomName, rooms, onClearInitialRoom]);

  // Simpan Nama PJ & Tanggal ke session harian
  useEffect(() => {
    saveSharedDailyOperator({ tanggal, petugas: namaPJ });
  }, [tanggal, namaPJ]);

  // Persist pendingChecks di localStorage agar tidak hilang saat berpindah tab/refresh
  useEffect(() => {
    saveDailyCekSession({
      tanggal: tanggal || todayISO(),
      petugas: namaPJ,
      drafts: pendingChecks,
      skippedRooms: [],
      sentRooms: [],
    });
  }, [pendingChecks, tanggal, namaPJ]);

  const effectiveRoomItems = useMemo(
    () => computeEffectiveRoomItems(inventaris, roomChecks),
    [inventaris, roomChecks]
  );

  // Daftar katalog barang unik seluruh ruangan
  const catalogNames = useMemo(() => {
    const set = new Set<string>();
    effectiveRoomItems.forEach((it) => set.add(it.namaBarang));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [effectiveRoomItems]);

  // Muat daftar barang & pertanyaan saat kamar aktif berubah
  useEffect(() => {
    if (!activeRoom) {
      setItems([]);
      setBersihChoice(null);
      setRapiChoice(null);
      setDilarangChoice(null);
      setCatatanTemuan('');
      return;
    }

    const existingPending = pendingChecks[activeRoom];
    if (existingPending) {
      setItems(existingPending.items.map((x) => ({ ...x })));
      setBersihChoice(normalizeBersihLabel(existingPending.bersih));
      setRapiChoice(normalizeRapiLabel(existingPending.rapi));
      setDilarangChoice(normalizeDilarangLabel(existingPending.dilarang));
      setCatatanTemuan(existingPending.keteranganKamar || '');
      return;
    }

    const roomEffective = effectiveRoomItems.filter(
      (it) => normalizeTextKey(it.ruangan) === normalizeTextKey(activeRoom)
    );

    const rows: RoomItemCheck[] = roomEffective.map((it) => {
      const stokAwal =
        getMasterRoomStock(inventaris, activeRoom, it.namaBarang) || it.total;
      return {
        barang: it.namaBarang,
        jumlahMentah: stokAwal,
        baik: it.baik,
        kurang: it.kurang,
        buruk: it.buruk,
        jumlahPasti: it.baik + it.kurang + it.buruk,
      };
    });

    setItems(rows);
    setBersihChoice(null);
    setRapiChoice(null);
    setDilarangChoice(null);
    setCatatanTemuan('');
  }, [activeRoom, effectiveRoomItems, inventaris, pendingChecks]);

  const roomSummaries = useMemo(
    () => computeRoomCardsSummary(rooms, inventaris, roomChecks, todayISO()),
    [rooms, inventaris, roomChecks]
  );

  const adminSummaryCards = useMemo(
    () =>
      computeRoomCardsSummary(rooms, inventaris, roomChecks, adminSummaryDate),
    [rooms, inventaris, roomChecks, adminSummaryDate]
  );

  // Data Pencocokan Admin: Data Kamar (Master) vs Hasil Cek Staff per kamar
  const adminRoomMatchCards = useMemo<AdminRoomMatchSummary[]>(() => {
    const today = todayISO();

    // Index Master items terbaru per kamar+barang
    const masterByRoom = new Map<string, Map<string, InventarisItem>>();
    inventaris.forEach((it) => {
      const rKey = normalizeTextKey(it.kelompok);
      const bKey = normalizeTextKey(it.namaBarang);
      if (!rKey || !bKey) return;
      let rMap = masterByRoom.get(rKey);
      if (!rMap) {
        rMap = new Map<string, InventarisItem>();
        masterByRoom.set(rKey, rMap);
      }
      rMap.set(bKey, it);
    });

    // Index cek terbaru per kamar (dari semua roomChecks)
    const latestCheckByRoom = new Map<string, RoomGICheck>();
    const todayCheckByRoom = new Map<string, RoomGICheck>();
    roomChecks.forEach((chk) => {
      const rKey = normalizeTextKey(chk.kamar);
      if (!rKey) return;
      const isBase = isBaselineInventarisAwalCheck(chk);
      const chkStamp = `${getCheckDateStr(chk)} ${chk.jamCek || '00:00'}`;
      const prevLatest = latestCheckByRoom.get(rKey);
      const prevIsBase = isBaselineInventarisAwalCheck(prevLatest);
      const prevStamp = prevLatest
        ? `${getCheckDateStr(prevLatest)} ${prevLatest.jamCek || '00:00'}`
        : '';
      // Cek harian asli selalu diprioritaskan di atas Inventaris Awal
      if (!prevLatest || (prevIsBase && !isBase) || (prevIsBase === isBase && chkStamp >= prevStamp)) {
        latestCheckByRoom.set(rKey, chk);
      }
      if (!isBase && getCheckDateStr(chk) === today) {
        const prevToday = todayCheckByRoom.get(rKey);
        if (!prevToday || (chk.jamCek || '') >= (prevToday.jamCek || '')) {
          todayCheckByRoom.set(rKey, chk);
        }
      }
    });

    return rooms.map((roomName) => {
      const rKey = normalizeTextKey(roomName);
      const mMap = masterByRoom.get(rKey) || new Map<string, InventarisItem>();
      const todayChk = todayCheckByRoom.get(rKey) || null;
      const latestChk = todayChk || latestCheckByRoom.get(rKey) || null;

      const staffItemMap = new Map<string, RoomItemCheck>();
      if (latestChk) {
        (latestChk.items || []).forEach((it) => {
          const bKey = normalizeTextKey(it.barang);
          if (bKey) staffItemMap.set(bKey, it);
        });
      }

      const allItemKeys = new Set<string>([
        ...Array.from(mMap.keys()),
        ...Array.from(staffItemMap.keys()),
      ]);

      const compareRows: AdminCompareItemRow[] = Array.from(allItemKeys)
        .map((bKey) => {
          const m = mMap.get(bKey);
          const s = staffItemMap.get(bKey);
          const namaBarang = m?.namaBarang || s?.barang || bKey;
          const mBaik = Number(m?.baik || 0);
          const mKurang = Number(m?.kurang || 0);
          const mBuruk = Number(m?.buruk || 0);
          const mTotal = mBaik + mKurang + mBuruk;

          const sBaik = Number(s?.baik || 0);
          const sKurang = Number(s?.kurang || 0);
          const sBuruk = Number(s?.buruk || 0);
          const sTotal = sBaik + sKurang + sBuruk;

          const selisih = latestChk ? sTotal - mTotal : 0;
          let status: AdminCompareItemRow['status'] = 'belum_dicek';
          let discrepancyText: string | undefined;
          if (latestChk) {
            if (mBaik === sBaik && mKurang === sKurang && mBuruk === sBuruk) {
              status = 'sama';
            } else {
              status = 'beda';
              discrepancyText = formatDiscrepancyNote(
                roomName,
                namaBarang,
                mBaik,
                mKurang,
                mBuruk,
                sBaik,
                sKurang,
                sBuruk
              );
            }
          }

          return {
            namaBarang,
            masterItem: m,
            masterBaik: mBaik,
            masterKurang: mKurang,
            masterBuruk: mBuruk,
            masterTotal: mTotal,
            hasMaster: Boolean(m),
            staffBaik: sBaik,
            staffKurang: sKurang,
            staffBuruk: sBuruk,
            staffTotal: sTotal,
            hasStaff: Boolean(s),
            selisih,
            status,
            discrepancyText,
          };
        })
        .sort((a, b) => a.namaBarang.localeCompare(b.namaBarang, 'id'));

      const masterTotalUnits = compareRows.reduce(
        (sum, r) => sum + (r.hasMaster ? r.masterTotal : 0),
        0
      );
      const masterJenisCount = compareRows.filter((r) => r.hasMaster).length;

      const staffBaik = latestChk
        ? compareRows.reduce((sum, r) => sum + r.staffBaik, 0)
        : 0;
      const staffKurang = latestChk
        ? compareRows.reduce((sum, r) => sum + r.staffKurang, 0)
        : 0;
      const staffBuruk = latestChk
        ? compareRows.reduce((sum, r) => sum + r.staffBuruk, 0)
        : 0;
      const staffTotalUnits = staffBaik + staffKurang + staffBuruk;

      const mismatchCount = latestChk
        ? compareRows.filter((r) => r.status === 'beda').length
        : 0;

      const bersih = normalizeBersihLabel(latestChk?.bersih);
      const rapi = normalizeRapiLabel(latestChk?.rapi);
      const dilarang = normalizeDilarangLabel(latestChk?.dilarang);
      const catatan = String(latestChk?.keteranganKamar || '').trim();
      const hasConditionIssue = Boolean(
        latestChk && (bersih === 'Belum' || rapi === 'Belum' || dilarang === 'Ada')
      );

      const approvalStatus: 'pending' | 'needs_review' | 'approved' | 'rejected' =
        latestChk?.approvalStatus ||
        (latestChk ? 'pending' : 'pending');
      const locked = Boolean(
        latestChk &&
          !isBaselineInventarisAwalCheck(latestChk) &&
          (latestChk.locked || approvalStatus === 'approved')
      );

      return {
        roomName,
        checkedToday: Boolean(todayChk),
        latestCheck: latestChk,
        latestDate: latestChk ? getCheckDateStr(latestChk) : '',
        latestJam: latestChk?.jamCek || '',
        latestPJ: latestChk?.petugas || '',
        bersih,
        rapi,
        dilarang,
        catatan,
        masterJenisCount,
        masterTotalUnits,
        staffTotalUnits,
        staffBaik,
        staffKurang,
        staffBuruk,
        compareRows,
        mismatchCount,
        hasIssue: mismatchCount > 0 || hasConditionIssue || approvalStatus === 'rejected',
        approvalStatus,
        approvalDecision: latestChk?.approvalDecision,
        locked,
        approvedBy: latestChk?.approvedBy || '',
        approvedAt: latestChk?.approvedAt || '',
        approvalNote: latestChk?.approvalNote || '',
      };
    });
  }, [rooms, inventaris, roomChecks]);

  const filteredAdminRooms = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return adminRoomMatchCards.filter((card) => {
      if (q) {
        const hitName = card.roomName.toLowerCase().includes(q);
        const hitPJ = card.latestPJ.toLowerCase().includes(q);
        const hitNote = card.catatan.toLowerCase().includes(q);
        if (!hitName && !hitPJ && !hitNote) return false;
      }
      if (adminFilter === 'menunggu') {
        return Boolean(
          card.latestCheck &&
            !card.locked &&
            card.approvalStatus !== 'approved' &&
            card.approvalStatus !== 'rejected'
        );
      }
      if (adminFilter === 'sudah') return card.checkedToday;
      if (adminFilter === 'belum') return !card.checkedToday;
      if (adminFilter === 'selisih') return card.hasIssue;
      return true;
    });
  }, [adminRoomMatchCards, adminSearch, adminFilter]);

  const activeAdminCard = useMemo(
    () =>
      activeRoom
        ? adminRoomMatchCards.find(
            (c) => normalizeTextKey(c.roomName) === normalizeTextKey(activeRoom)
          ) || null
        : null,
    [adminRoomMatchCards, activeRoom]
  );

  useEffect(() => {
    setMeetingNoteDraft(activeAdminCard?.approvalNote || '');
    setAdminDecisionError('');
  }, [activeAdminCard?.roomName, activeAdminCard?.approvalNote]);

  const handleAdminApprovalAction = async (
    card: AdminRoomMatchSummary,
    status: 'approved' | 'needs_review' | 'rejected',
    syncMaster = false,
    noteOverride?: string,
    decision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected',
    lock = false
  ) => {
    if (!card.latestCheck || !onApproveRoomCheck) return;
    if (card.locked) {
      setAdminDecisionError('Data kamar ini sudah Disetujui Admin dan terkunci.');
      return;
    }
    const finalNote = (
      noteOverride !== undefined ? noteOverride : meetingNoteDraft
    ).trim();
    if (
      (status === 'rejected' ||
        decision === 'rejected' ||
        decision === 'accepted_staff' ||
        decision === 'kept_admin') &&
      !finalNote
    ) {
      setAdminDecisionError(
        status === 'rejected' || decision === 'rejected'
          ? 'Alasan Tidak ACC wajib diisi sebelum menekan [TIDAK ACC].'
          : 'Alasan wajib diisi sebelum memilih [TERIMA DATA STAFF] atau [TETAP PAKAI DATA ADMIN].'
      );
      return;
    }
    setAdminDecisionError('');
    setApprovingRoomKey(card.roomName);
    await onApproveRoomCheck(card.latestCheck, {
      status,
      note: finalNote,
      syncMaster,
      decision,
      lock,
    });
    setApprovingRoomKey(null);
  };

  const openQuickBarangModal = (roomDefault?: string) => {
    setQuickBarangRoom(roomDefault || activeRoom || rooms[0] || '');
    setQuickBarangName('');
    setQuickBarangBaik(1);
    setQuickBarangKurang(0);
    setQuickBarangBuruk(0);
    setQuickBarangModalOpen(true);
  };

  const handleSubmitQuickBarangModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveQuickBarang) return;
    if (!quickBarangRoom.trim()) {
      onShowFeedback?.('error', 'Pilih kamar terlebih dahulu.');
      return;
    }
    if (!quickBarangName.trim()) {
      onShowFeedback?.('error', 'Nama barang wajib diisi.');
      return;
    }
    const b = Math.max(0, Math.round(Number(quickBarangBaik || 0)));
    const k = Math.max(0, Math.round(Number(quickBarangKurang || 0)));
    const r = Math.max(0, Math.round(Number(quickBarangBuruk || 0)));
    const tot = b + k + r;
    setQuickBarangSaving(true);
    await onSaveQuickBarang({
      kelompok: quickBarangRoom.trim(),
      inspectionDate: todayISO(),
      namaBarang: quickBarangName.trim(),
      stock: tot,
      tanggalMasuk: '',
      qtyIn: 0,
      tanggalKeluar: '',
      qtyOut: 0,
      baik: b,
      kurang: k,
      buruk: r,
      totalStock: tot,
      customValues: {},
      _overwriteExisting: true,
    });
    setQuickBarangSaving(false);
    setQuickBarangModalOpen(false);
  };

  const handleSaveInlineRoomBarang = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !onSaveQuickBarang) return;
    if (!inlineRoomItemName.trim()) {
      onShowFeedback?.('error', 'Ketik atau pilih nama barang terlebih dahulu.');
      return;
    }
    const b = Math.max(0, Math.round(Number(inlineRoomItemBaik || 0)));
    const k = Math.max(0, Math.round(Number(inlineRoomItemKurang || 0)));
    const r = Math.max(0, Math.round(Number(inlineRoomItemBuruk || 0)));
    const tot = b + k + r;
    setInlineRoomItemSaving(true);
    await onSaveQuickBarang({
      kelompok: activeRoom,
      inspectionDate: todayISO(),
      namaBarang: inlineRoomItemName.trim(),
      stock: tot,
      tanggalMasuk: '',
      qtyIn: 0,
      tanggalKeluar: '',
      qtyOut: 0,
      baik: b,
      kurang: k,
      buruk: r,
      totalStock: tot,
      customValues: {},
      _overwriteExisting: true,
    });
    setInlineRoomItemSaving(false);
    setInlineRoomItemName('');
    setInlineRoomItemBaik(1);
    setInlineRoomItemKurang(0);
    setInlineRoomItemBuruk(0);
  };

  // Total kamar aktif & total global proyeksi
  const roomTotals = useMemo(() => {
    const baik = items.reduce((s, it) => s + Number(it.baik || 0), 0);
    const kurang = items.reduce((s, it) => s + Number(it.kurang || 0), 0);
    const buruk = items.reduce((s, it) => s + Number(it.buruk || 0), 0);
    return { baik, kurang, buruk, total: baik + kurang + buruk };
  }, [items]);

  const projectedGlobalTotals = useMemo(() => {
    const simulatedChecks = [...roomChecks];
    const nowTime = formatTimeNowWib();
    Object.values(pendingChecks).forEach((chk) => simulatedChecks.push(chk));
    if (activeRoom) {
      simulatedChecks.push({
        id: 'preview-active',
        periode: tanggal || todayISO(),
        tanggal: tanggal || todayISO(),
        petugas: namaPJ.trim() || 'PJ',
        jamCek: nowTime,
        kamar: activeRoom,
        items,
        bersih: bersihChoice || 'Ya',
        rapi: rapiChoice || 'Ya',
        dilarang: dilarangChoice || 'Aman',
        keteranganKamar: catatanTemuan.trim(),
      });
    }
    const eff = computeEffectiveRoomItems(inventaris, simulatedChecks);
    const global = computeGlobalInventory(eff);
    return global.reduce(
      (acc, row) => ({
        baik: acc.baik + row.totalBaik,
        kurang: acc.kurang + row.totalKurang,
        buruk: acc.buruk + row.totalBuruk,
        total: acc.total + row.totalKeseluruhan,
      }),
      { baik: 0, kurang: 0, buruk: 0, total: 0 }
    );
  }, [
    roomChecks,
    pendingChecks,
    activeRoom,
    tanggal,
    namaPJ,
    items,
    inventaris,
    bersihChoice,
    rapiChoice,
    dilarangChoice,
    catatanTemuan,
  ]);

  const needsMandatoryNote =
    bersihChoice === 'Belum' ||
    rapiChoice === 'Belum' ||
    dilarangChoice === 'Ada';

  const areThreeQuestionsAnswered =
    bersihChoice !== null && rapiChoice !== null && dilarangChoice !== null;

  const isActiveRoomReady =
    isPjValid &&
    areThreeQuestionsAnswered &&
    (!needsMandatoryNote || catatanTemuan.trim().length > 0);

  const triggerPjRequiredPopup = () => {
    setShowPjAlertPopup(true);
  };

  const handleMulaiCekClick = () => {
    if (!namaPJ.trim()) {
      triggerPjRequiredPopup();
      return;
    }
    setCheckUnlocked(true);
  };

  const handleUpdateQty = (
    idx: number,
    field: 'baik' | 'kurang' | 'buruk',
    val: number
  ) => {
    if (!namaPJ.trim()) {
      triggerPjRequiredPopup();
      return;
    }
    const safeVal = Math.max(0, Math.round(Number(val || 0)));
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [field]: safeVal };
        next.jumlahPasti =
          Number(next.baik || 0) +
          Number(next.kurang || 0) +
          Number(next.buruk || 0);
        return next;
      })
    );
  };

  const handleAddItemToRoomCheck = () => {
    if (!namaPJ.trim()) {
      triggerPjRequiredPopup();
      return;
    }
    const clean = newItemName.trim();
    if (!clean) {
      onShowFeedback?.(
        'error',
        'Nama Barang Kosong',
        'Ketik atau pilih nama barang terlebih dahulu.'
      );
      return;
    }
    if (
      items.some((it) => normalizeTextKey(it.barang) === normalizeTextKey(clean))
    ) {
      onShowFeedback?.(
        'error',
        'Barang Sudah Ada',
        `"${clean}" sudah ada di daftar cek kamar ini.`
      );
      return;
    }
    const b = Math.max(0, Math.round(Number(newItemBaik || 0)));
    const k = Math.max(0, Math.round(Number(newItemKurang || 0)));
    const r = Math.max(0, Math.round(Number(newItemBuruk || 0)));
    const stokAwal = activeRoom
      ? getMasterRoomStock(inventaris, activeRoom, clean)
      : 0;

    setItems((prev) => [
      ...prev,
      {
        barang: clean,
        jumlahMentah: stokAwal,
        baik: b,
        kurang: k,
        buruk: r,
        jumlahPasti: b + k + r,
      },
    ]);
    setNewItemName('');
    setNewItemBaik(1);
    setNewItemKurang(0);
    setNewItemBuruk(0);
  };

  const validateCurrentRoomForm = (): boolean => {
    if (!namaPJ.trim()) {
      triggerPjRequiredPopup();
      return false;
    }
    if (!areThreeQuestionsAnswered) {
      onShowFeedback?.(
        'error',
        'Pertanyaan Kondisi Kamar Wajib Diisi',
        'Pilih jawaban untuk Kamar Bersih?, Kamar Rapi?, dan Ada Barang yang Dilarang?.'
      );
      return false;
    }
    if (needsMandatoryNote && !catatanTemuan.trim()) {
      onShowFeedback?.(
        'error',
        'Catatan Temuan Wajib Diisi',
        'Anda memilih Belum Bersih / Belum Rapi / Ada Barang Dilarang. Jelaskan temuannya di kotak Catatan.'
      );
      return false;
    }
    return true;
  };

  const buildCurrentCheckObj = (): RoomGICheck | null => {
    if (!activeRoom) return null;
    return {
      id: `gi-${Date.now()}-${activeRoom.replace(/\s+/g, '_')}`,
      periode: tanggal || todayISO(),
      tanggal: tanggal || todayISO(),
      petugas: namaPJ.trim(),
      jamCek: formatTimeNowWib(),
      kamar: activeRoom,
      items: items.map((it) => ({
        ...it,
        jumlahPasti:
          Number(it.baik || 0) +
          Number(it.kurang || 0) +
          Number(it.buruk || 0),
      })),
      bersih: bersihChoice || 'Ya',
      rapi: rapiChoice || 'Ya',
      dilarang: dilarangChoice || 'Aman',
      keteranganKamar: catatanTemuan.trim(),
    };
  };

  // [CEK KAMAR LAIN]: Simpan sementara di lokal aplikasi SAJA (TIDAK kirim ke Google Sheets)
  const handleSaveAndPickAnotherRoom = () => {
    if (!validateCurrentRoomForm()) return;
    const cur = buildCurrentCheckObj();
    if (cur) {
      setPendingChecks((prev) => ({ ...prev, [cur.kamar]: cur }));
      onShowFeedback?.(
        'success',
        `${cur.kamar} Disimpan Sementara`,
        'Pilih kamar berikutnya untuk dicek. Klik [SUBMIT SELURUH KAMAR] saat semua selesai.'
      );
    }
    setActiveRoom(null);
    setCheckUnlocked(false);
  };

  // [SIMPAN HASIL CEK]: Validasi & buka popup rekap konfirmasi sebelum kirim ke Sheets
  const handleClickFinishOrSubmit = () => {
    if (!isAdmin && lockedActiveRoomCheck) {
      onShowFeedback?.(
        'error',
        'Data Sudah Terkunci',
        `Hasil cek "${activeRoom}" tanggal ${tanggal} sudah Disetujui Admin dan tidak dapat diubah lagi.`
      );
      return;
    }
    if (!namaPJ.trim()) {
      triggerPjRequiredPopup();
      return;
    }
    if (activeRoom) {
      if (!validateCurrentRoomForm()) return;
    }
    if (
      (!activeRoom || items.length === 0) &&
      Object.keys(pendingChecks).length === 0
    ) {
      onShowFeedback?.(
        'error',
        'Belum Ada Barang Dicek',
        'Tambahkan atau cek minimal 1 barang di kamar sebelum simpan.'
      );
      return;
    }
    setShowConfirmSubmitModal(true);
  };

  // Gabungan seluruh kamar staged + kamar aktif untuk modal konfirmasi & submit batch
  const checksToSubmit = useMemo(() => {
    const map = { ...pendingChecks };
    if (activeRoom) {
      const cur = buildCurrentCheckObj();
      if (cur) map[activeRoom] = cur;
    }
    return Object.values(map);
  }, [
    pendingChecks,
    activeRoom,
    items,
    tanggal,
    namaPJ,
    bersihChoice,
    rapiChoice,
    dilarangChoice,
    catatanTemuan,
  ]);

  const totalCheckedUnitsToSubmit = checksToSubmit.reduce(
    (sum, chk) =>
      sum +
      chk.items.reduce(
        (s, it) =>
          s + Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0),
        0
      ),
    0
  );

  const handleConfirmSubmitYes = async () => {
    if (!namaPJ.trim()) {
      setShowConfirmSubmitModal(false);
      triggerPjRequiredPopup();
      return;
    }
    setSubmitting(true);
    const res = await onSubmitChecksImmediate(checksToSubmit);
    setSubmitting(false);

    if (res.ok) {
      setShowConfirmSubmitModal(false);
      setPendingChecks({});
      saveDailyCekSession({
        tanggal: tanggal || todayISO(),
        petugas: namaPJ,
        drafts: {},
        skippedRooms: [],
        sentRooms: [],
      });
      setActiveRoom(null);
      setCheckUnlocked(false);
      onDoneToDashboard();
    }
  };

  const handleTabSelect = (tab: CekKamarTab) => {
    if (!isAdmin && (tab === 'laporan' || tab === 'data_kamar')) {
      onShowFeedback?.(
        'error',
        'Akses Ditolak, Hanya untuk Admin.',
        'Tab Data Per Kamar dan Laporan & Balance hanya dapat dibuka oleh Admin.'
      );
      return;
    }
    if (tab !== 'cek_kamar') {
      onClearInitialRoom?.();
    }
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* MENU CEK KAMAR HEADER & TAB NAVIGASI */}
      <div className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'cek_kamar' && activeRoom) {
                  setActiveRoom(null);
                  setCheckUnlocked(false);
                  setAdminEditCheckMode(false);
                } else {
                  onBack();
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>
                {activeTab === 'cek_kamar' && activeRoom
                  ? 'Daftar Kamar'
                  : 'Dashboard'}
              </span>
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-2xl">
                {isAdmin
                  ? 'Cek Kamar & Data Per Kamar (Admin)'
                  : 'Menu Cek Kamar'}
              </h1>
              <p className="text-xs font-medium text-slate-600 sm:text-sm">
                {isAdmin
                  ? 'Bandingkan Data Per Kamar hari sebelumnya dengan hasil cek Staff. Kamar yang tidak dicek hari ini dianggap lengkap.'
                  : 'Pilih kamar yang wajib dicek, isi kondisi barang, lalu kirim seluruh kamar.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onToggleStaffVisible && (
              <StaffVisibilityToggle
                visible={staffVisible}
                onToggle={onToggleStaffVisible}
              />
            )}
            {Object.keys(pendingChecks).length > 0 &&
              activeTab === 'cek_kamar' &&
              !activeRoom && (
                <button
                  type="button"
                  onClick={handleClickFinishOrSubmit}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700 sm:text-sm"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    SUBMIT SELURUH KAMAR ({Object.keys(pendingChecks).length})
                  </span>
                </button>
              )}
            {isAdmin && activeTab === 'cek_kamar' && !activeRoom && (
              <>
                <button
                  type="button"
                  onClick={onAddRoom}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#478A16] bg-white px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2] sm:text-sm"
                >
                  <BedDouble className="h-4 w-4" />
                  <span>+ Tambah Kamar</span>
                </button>
                {onSaveQuickBarang && (
                  <button
                    type="button"
                    onClick={() => openQuickBarangModal()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#2B5B0C] sm:text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    <span>+ Tambah Barang</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* BARIS TAB NAVIGASI */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => handleTabSelect('cek_kamar')}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition-colors sm:text-sm ${
              activeTab === 'cek_kamar'
                ? 'bg-[#478A16] text-white shadow-xs'
                : 'bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
            }`}
          >
            <BedDouble className="h-4 w-4" />
            <span>
              {isAdmin ? '1. Cek Kamar & Approve' : '1. Cek Kamar'}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleTabSelect('data_kamar')}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition-colors sm:text-sm ${
                activeTab === 'data_kamar'
                  ? 'bg-[#478A16] text-white shadow-xs'
                  : 'bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
              }`}
            >
              <Package className="h-4 w-4" />
              <span>2. Data Per Kamar</span>
            </button>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleTabSelect('laporan')}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition-colors sm:text-sm ${
                activeTab === 'laporan'
                  ? 'bg-[#478A16] text-white shadow-xs'
                  : 'bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>3. Laporan &amp; Balance</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              <span>Data Per Kamar &amp; Laporan Khusus Admin</span>
            </div>
          )}
        </div>
      </div>

      {/* TAB DATA PER KAMAR TERINTEGRASI (KHUSUS ADMIN) */}
      {activeTab === 'data_kamar' && isAdmin && (
        <InventarisListScreen
          mode="per_kamar"
          items={inventaris}
          roomChecks={roomChecks}
          customColumns={customColumns}
          rooms={rooms}
          isAdmin={isAdmin}
          embedded
          onBack={() => handleTabSelect('cek_kamar')}
          onSyncSheet={onSyncSheet}
          onAddNew={(defaultRoom) => openQuickBarangModal(defaultRoom)}
          onQuickAddRoom={onAddRoom}
          onDeleteRoom={onDeleteRoom}
          onEdit={(item) => onEditInventarisItem?.(item)}
          onDelete={async (item) => {
            if (onDeleteInventarisItem) {
              await onDeleteInventarisItem(item);
            }
          }}
          onDeleteBatch={onDeleteInventarisBatch}
          onDeleteRoomsBatch={onDeleteRoomsBatch}
          onAdjustOrDeleteBarang={onAdjustOrDeleteBarang}
          onUploadRoomRows={onUploadRoomRows}
          onShowFeedback={onShowFeedback}
        />
      )}

      {/* TAB LAPORAN & HASIL BALANCE (KHUSUS ADMIN) */}
      {activeTab === 'laporan' && isAdmin && (
        <LaporanScreen
          rooms={rooms}
          inventaris={inventaris}
          roomChecks={roomChecks}
          pengajuan={pengajuan}
          isAdmin={isAdmin}
          activeUserName={activeUserName}
          embedded
          onBack={() => handleTabSelect('cek_kamar')}
          onAdminEditBalanceRow={onAdminEditBalanceRow}
        />
      )}

      {/* TAB 1: CEK KAMAR */}
      {activeTab === 'cek_kamar' && (
        <>
          {/* INFO KAMAR LAIN YANG SUDAH DISIMPAN SEMENTARA DI LOKAL */}
          {Object.keys(pendingChecks).length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-blue-300 bg-blue-50 px-4 py-3">
              <div className="text-xs font-bold text-blue-900 sm:text-sm">
                Tersimpan sementara (belum dikirim ke Sheets):{' '}
                <span className="font-extrabold">
                  {Object.keys(pendingChecks).join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClickFinishOrSubmit}
                className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
              >
                SUBMIT SELURUH KAMAR ({Object.keys(pendingChecks).length})
              </button>
            </div>
          )}

          {!activeRoom ? (
            isAdmin ? (
              /* TAMPILAN KARTU CEK KAMAR KHUSUS ADMIN: HASIL STAFF VS DATA PER KAMAR */
              <div className="space-y-4">
                {/* INFORMASI KAMAR YANG DICEK PER TANGGAL (DIPINDAHKAN DARI MENU UTAMA ADMIN) */}
                <section className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                        Informasi Kamar yang Dicek Per Tanggal
                      </h2>
                      <p className="text-xs text-slate-600">
                        Pilih tanggal untuk melihat status kamar sudah dicek atau belum.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-[#478A16]" />
                      <input
                        type="date"
                        value={adminSummaryDate}
                        onChange={(e) => setAdminSummaryDate(e.target.value)}
                        className="font-num min-h-[40px] rounded-xl border border-[#478A16]/30 bg-[#F7F9F4] px-3 text-xs font-extrabold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none sm:text-sm"
                      />
                    </div>
                  </div>
                  <RoomCardsGrid
                    summaries={adminSummaryCards}
                    onSelectRoom={(rm) => {
                      setActiveRoom(rm);
                      setAdminEditCheckMode(false);
                      setCheckUnlocked(false);
                    }}
                    showSearch={false}
                    isAdmin={isAdmin}
                    onRenameRoom={onRenameRoom}
                    onDeleteRoom={onDeleteRoom}
                    title={`Status Pengecekan Tanggal ${adminSummaryDate}`}
                  />
                </section>

                {/* Ringkasan Cepat + Filter */}
                <section className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-3">
                      <div className="text-[11px] font-bold text-slate-600">
                        Total Ruangan
                      </div>
                      <div className="font-num mt-0.5 text-2xl font-extrabold text-[#2B5B0C]">
                        {adminRoomMatchCards.length}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3">
                      <div className="text-[11px] font-bold text-blue-800">
                        Dicek Staff Hari Ini
                      </div>
                      <div className="font-num mt-0.5 text-2xl font-extrabold text-blue-700">
                        {adminRoomMatchCards.filter((c) => c.checkedToday).length}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#7EC226]/30 bg-[#EEF7E2]/70 p-3">
                      <div className="text-[11px] font-bold text-[#2B5B0C]">
                        Disetujui / Dianggap Lengkap
                      </div>
                      <div className="font-num mt-0.5 text-2xl font-extrabold text-[#478A16]">
                        {
                          adminRoomMatchCards.filter(
                            (c) =>
                              !c.checkedToday || c.approvalStatus === 'approved'
                          ).length
                        }
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#8A22A7]/25 bg-[#F5EDFD] p-3">
                      <div className="text-[11px] font-bold text-[#681882]">
                        Perlu Rapat / Selisih
                      </div>
                      <div className="font-num mt-0.5 text-2xl font-extrabold text-[#681882]">
                        {adminRoomMatchCards.filter((c) => c.hasIssue).length}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#478A16]" />
                      <input
                        type="text"
                        value={adminSearch}
                        onChange={(e) => setAdminSearch(e.target.value)}
                        placeholder="Cari nama kamar, nama petugas PJ, atau catatan..."
                        className="min-h-[44px] w-full rounded-2xl border border-[#478A16]/25 bg-[#F7F9F4] pl-10 pr-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#478A16] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1 rounded-2xl border border-[#478A16]/15 bg-[#F7F9F4] p-1">
                      <button
                        type="button"
                        onClick={() => setAdminFilter('semua')}
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                          adminFilter === 'semua'
                            ? 'bg-[#478A16] text-white'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        Semua ({adminRoomMatchCards.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('menunggu')}
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                          adminFilter === 'menunggu'
                            ? 'bg-amber-600 text-white'
                            : 'text-amber-800 hover:bg-amber-50'
                        }`}
                      >
                        Menunggu Verifikasi (
                        {
                          adminRoomMatchCards.filter(
                            (c) =>
                              c.latestCheck &&
                              !c.locked &&
                              c.approvalStatus !== 'approved' &&
                              c.approvalStatus !== 'rejected'
                          ).length
                        }
                        )
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('sudah')}
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                          adminFilter === 'sudah'
                            ? 'bg-blue-600 text-white'
                            : 'text-blue-700 hover:bg-blue-50'
                        }`}
                      >
                        Dicek Hari Ini (
                        {adminRoomMatchCards.filter((c) => c.checkedToday).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('belum')}
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                          adminFilter === 'belum'
                            ? 'bg-teal-700 text-white'
                            : 'text-teal-800 hover:bg-teal-50'
                        }`}
                      >
                        Tidak Dicek / Lengkap (
                        {adminRoomMatchCards.filter((c) => !c.checkedToday).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('selisih')}
                        className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                          adminFilter === 'selisih'
                            ? 'bg-[#8A22A7] text-white'
                            : 'text-[#681882] hover:bg-[#F5EDFD]'
                        }`}
                      >
                        Kekurangan / Kelebihan (
                        {adminRoomMatchCards.filter((c) => c.hasIssue).length})
                      </button>
                    </div>
                  </div>
                </section>

                {/* Grid Kartu Kamar Admin yang Mudah Dipahami */}
                {filteredAdminRooms.length === 0 ? (
                  <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-600">
                    Tidak ada kamar yang cocok dengan filter atau pencarian saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredAdminRooms.map((card) => {
                      const hasCheck = Boolean(card.latestCheck);
                      const isApproved =
                        hasCheck && card.approvalStatus === 'approved';
                      const isRejected =
                        hasCheck && card.approvalStatus === 'rejected';
                      const isWaiting =
                        hasCheck && !isApproved && !isRejected;
                      const needsMeeting =
                        hasCheck &&
                        !isApproved &&
                        (card.mismatchCount > 0 ||
                          card.approvalStatus === 'needs_review' ||
                          isRejected);
                      const statusBorder = isApproved
                        ? 'border-[#478A16]'
                        : isRejected
                        ? 'border-red-400'
                        : isWaiting
                        ? 'border-amber-400'
                        : 'border-slate-200';
                      return (
                        <div
                          key={card.roomName}
                          className={`flex flex-col justify-between rounded-3xl border-2 ${statusBorder} bg-white p-4 shadow-xs transition-all hover:shadow-md`}
                        >
                          <div className="space-y-3">
                            {/* Header Kartu: Status + Nama Kamar + Ubah/Hapus */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isApproved ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#478A16] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Disetujui Admin
                                    </span>
                                  ) : isRejected ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                      <AlertTriangle className="h-3 w-3" />
                                      Tidak ACC
                                    </span>
                                  ) : isWaiting ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                      Menunggu Verifikasi Admin
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF7E2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2B5B0C]">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Tidak Dicek · Dianggap Lengkap
                                    </span>
                                  )}
                                  {needsMeeting && !isRejected && (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F5EDFD] px-2 py-0.5 text-[10px] font-extrabold text-[#681882]">
                                      Tidak Balance
                                    </span>
                                  )}
                                </div>
                                <h3 className="mt-1.5 truncate text-base font-extrabold text-slate-900">
                                  {card.roomName}
                                </h3>
                              </div>

                              {(onRenameRoom || onDeleteRoom) && (
                                <div className="flex shrink-0 items-center gap-1">
                                  {onRenameRoom && (
                                    <button
                                      type="button"
                                      title={`Ubah nama ${card.roomName}`}
                                      onClick={() => {
                                        setAdminConfirmDeleteRoom(null);
                                        setAdminEditingRoom(card.roomName);
                                        setAdminEditRoomValue(card.roomName);
                                      }}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-[#F7F9F4] text-slate-600 hover:bg-[#EEF7E2]"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {onDeleteRoom && (
                                    <button
                                      type="button"
                                      title={`Hapus Kamar ${card.roomName}`}
                                      onClick={() => {
                                        setAdminEditingRoom(null);
                                        setAdminConfirmDeleteRoom(card.roomName);
                                      }}
                                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-red-300 bg-red-50 px-2.5 text-[10px] font-extrabold text-red-700 hover:bg-red-100"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>HAPUS KAMAR</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Inline Rename / Delete Kamar */}
                            {adminEditingRoom === card.roomName && onRenameRoom && (
                              <div className="space-y-1.5 rounded-2xl border border-[#478A16]/30 bg-[#F7F9F4] p-2.5">
                                <input
                                  type="text"
                                  value={adminEditRoomValue}
                                  onChange={(e) =>
                                    setAdminEditRoomValue(e.target.value)
                                  }
                                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                                />
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const next = adminEditRoomValue.trim();
                                      if (next && next !== card.roomName) {
                                        await onRenameRoom(card.roomName, next);
                                      }
                                      setAdminEditingRoom(null);
                                    }}
                                    className="flex-1 rounded-xl bg-[#478A16] py-1.5 text-xs font-extrabold text-white"
                                  >
                                    Simpan Nama
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAdminEditingRoom(null)}
                                    className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                                  >
                                    Batal
                                  </button>
                                </div>
                              </div>
                            )}

                            {adminConfirmDeleteRoom === card.roomName &&
                              onDeleteRoom && (
                                <div className="space-y-1.5 rounded-2xl border border-red-300 bg-red-50 p-2.5">
                                  <p className="text-xs font-bold text-red-900">
                                    Yakin hapus Kamar ini? Semua data barang di kamar ini akan terhapus.
                                  </p>
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteRoom(card.roomName);
                                        setAdminConfirmDeleteRoom(null);
                                      }}
                                      className="flex-1 rounded-xl bg-red-600 py-1.5 text-xs font-extrabold text-white hover:bg-red-700"
                                    >
                                      Ya, Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminConfirmDeleteRoom(null)
                                      }
                                      className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                </div>
                              )}

                            {/* Kotak Hasil Cek Staff */}
                            <div className="rounded-2xl border border-slate-200 bg-[#F7F9F4] p-3">
                              <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                                Data Cek dari Staff
                              </div>
                              {hasCheck ? (
                                <div className="mt-1.5 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-slate-800">
                                    <span>PJ: {card.latestPJ || '-'}</span>
                                    <span className="font-num text-slate-500">
                                      {card.latestDate}
                                      {card.latestJam ? ` · ${card.latestJam}` : ''}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-1 text-[11px] font-extrabold">
                                    <span
                                      className={`rounded-md px-2 py-0.5 ${
                                        card.bersih === 'Ya'
                                          ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                          : 'bg-amber-100 text-amber-900'
                                      }`}
                                    >
                                      Bersih: {card.bersih}
                                    </span>
                                    <span
                                      className={`rounded-md px-2 py-0.5 ${
                                        card.rapi === 'Ya'
                                          ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                          : 'bg-amber-100 text-amber-900'
                                      }`}
                                    >
                                      Rapi: {card.rapi}
                                    </span>
                                    <span
                                      className={`rounded-md px-2 py-0.5 ${
                                        card.dilarang === 'Aman'
                                          ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                          : 'bg-red-100 text-red-800'
                                      }`}
                                    >
                                      Dilarang: {card.dilarang}
                                    </span>
                                  </div>
                                  {card.catatan && (
                                    <div className="rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                                      Catatan: {card.catatan}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="mt-1 text-xs font-semibold text-[#2B5B0C]">
                                  Tidak dipilih pada cek Staff — dianggap barang lengkap sesuai Data Per Kamar hari ini.
                                </p>
                              )}
                            </div>

                            {/* Kotak Pencocokan Data Master vs Hasil Cek Staff */}
                            <div className="rounded-2xl border border-[#478A16]/20 bg-white p-3">
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="rounded-xl bg-[#F7F9F4] p-2">
                                  <div className="text-[10px] font-bold text-slate-500">
                                    Data Per Kamar
                                  </div>
                                  <div className="font-num mt-0.5 text-sm font-extrabold text-[#2B5B0C]">
                                    {card.masterTotalUnits} unit
                                  </div>
                                  <div className="text-[10px] font-semibold text-slate-500">
                                    {card.masterJenisCount} jenis barang
                                  </div>
                                </div>
                                <div className="rounded-xl bg-[#F7F9F4] p-2">
                                  <div className="text-[10px] font-bold text-slate-500">
                                    Hasil Cek Staff
                                  </div>
                                  <div className="font-num mt-0.5 text-sm font-extrabold text-slate-900">
                                    {hasCheck ? `${card.staffTotalUnits} unit` : 'Lengkap'}
                                  </div>
                                  <div className="font-num text-[10px] font-semibold text-slate-500">
                                    {hasCheck
                                      ? `B:${card.staffBaik} · K:${card.staffKurang} · R:${card.staffBuruk}`
                                      : 'Sesuai data kamar'}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-2">
                                {!hasCheck ? (
                                  <div className="rounded-xl bg-[#EEF7E2] px-2.5 py-1.5 text-center text-[11px] font-extrabold text-[#2B5B0C]">
                                    Dianggap Lengkap (Tidak Wajib Cek Hari Ini)
                                  </div>
                                ) : isApproved ? (
                                  <div className="rounded-xl bg-[#EEF7E2] px-2.5 py-1.5 text-center text-[11px] font-extrabold text-[#2B5B0C]">
                                    Disetujui Admin · {card.approvedBy || 'Admin'} ({card.approvedAt || '-'})
                                  </div>
                                ) : card.mismatchCount === 0 ? (
                                  <div className="rounded-xl bg-blue-50 px-2.5 py-1.5 text-center text-[11px] font-extrabold text-blue-800">
                                    Data Sama · Siap Di-Approve Admin
                                  </div>
                                ) : (
                                  <div className="rounded-xl bg-[#F5EDFD] px-2.5 py-1.5 text-center text-[11px] font-extrabold text-[#681882]">
                                    Beda {card.mismatchCount} Barang · Masuk Laporan Mingguan
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Tombol Aksi Bawah Kartu */}
                          <div className="mt-3 flex flex-wrap gap-2 pt-1">
                            {hasCheck &&
                              !card.locked &&
                              card.mismatchCount === 0 &&
                              onApproveRoomCheck && (
                                <button
                                  type="button"
                                  disabled={approvingRoomKey === card.roomName}
                                  onClick={() =>
                                    handleAdminApprovalAction(
                                      card,
                                      'approved',
                                      false,
                                      '',
                                      'approved_same',
                                      true
                                    )
                                  }
                                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl bg-[#478A16] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#2B5B0C] disabled:opacity-60"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>
                                    {approvingRoomKey === card.roomName
                                      ? 'Menyimpan...'
                                      : 'ACC'}
                                  </span>
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRoom(card.roomName);
                                setAdminEditCheckMode(false);
                                setCheckUnlocked(false);
                              }}
                              className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold shadow-xs ${
                                needsMeeting
                                  ? 'bg-[#8A22A7] text-white hover:bg-[#681882]'
                                  : isApproved || !hasCheck
                                  ? 'border border-[#478A16]/35 bg-[#F7F9F4] text-[#2B5B0C] hover:bg-[#EEF7E2]'
                                  : 'bg-[#478A16] text-white hover:bg-[#2B5B0C]'
                              }`}
                            >
                              <span>
                                {needsMeeting
                                  ? 'Rapat & ACC'
                                  : 'Lihat Detail & Cocokkan'}
                              </span>
                            </button>
                            {onSaveQuickBarang && (
                              <button
                                type="button"
                                title={`Tambah barang ke ${card.roomName}`}
                                onClick={() => openQuickBarangModal(card.roomName)}
                                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-2xl border border-[#478A16]/35 bg-[#EEF7E2] px-3 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Barang</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* TAMPILAN STAFF: KARTU 4 KE SAMPING SEDERHANA */
              <div className="rounded-3xl border border-[#478A16]/15 bg-white p-3.5 shadow-sm sm:p-6">
                <RoomCardsGrid
                  summaries={roomSummaries}
                  onSelectRoom={(rm) => {
                    setActiveRoom(rm);
                    setCheckUnlocked(false);
                  }}
                  showSearch
                  isAdmin={isAdmin}
                  onRenameRoom={onRenameRoom}
                  onDeleteRoom={onDeleteRoom}
                  title="Pilih Kamar untuk Dicek"
                />
              </div>
            )
          ) : isAdmin && !adminEditCheckMode ? (
            /* TAMPILAN DETAIL ADMIN: COCOKKAN DATA PER KAMAR VS HASIL CEK STAFF */
            <div className="space-y-5">
              {/* Header Detail Kamar Admin */}
              <section className="rounded-3xl border-2 border-[#478A16]/25 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                      <BedDouble className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-[#2B5B0C] sm:text-xl">
                          Cocokkan Data: {activeRoom}
                        </h2>
                        {activeAdminCard?.approvalStatus === 'approved' ? (
                          <span className="rounded-lg bg-[#478A16] px-2.5 py-0.5 text-xs font-extrabold text-white">
                            Disetujui Admin
                          </span>
                        ) : activeAdminCard?.approvalStatus === 'rejected' ? (
                          <span className="rounded-lg bg-red-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                            Tidak ACC
                          </span>
                        ) : activeAdminCard?.latestCheck ? (
                          <span className="rounded-lg bg-amber-500 px-2.5 py-0.5 text-xs font-extrabold text-white">
                            Menunggu Verifikasi Admin
                          </span>
                        ) : (
                          <span className="rounded-lg bg-[#EEF7E2] px-2.5 py-0.5 text-xs font-extrabold text-[#2B5B0C]">
                            Tidak Dicek · Dianggap Lengkap
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 sm:text-sm">
                        Perbandingan antara Data Per Kamar (hari sebelumnya / Master) dan hasil cek Staff.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {onDeleteRoom && (
                      <button
                        type="button"
                        onClick={() => setAdminConfirmDeleteRoom(activeRoom)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border-2 border-red-300 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 sm:text-sm"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>HAPUS KAMAR</span>
                      </button>
                    )}
                    {onSaveQuickBarang && !activeAdminCard?.locked && (
                      <button
                        type="button"
                        onClick={() => openQuickBarangModal(activeRoom)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C] sm:text-sm"
                      >
                        <Plus className="h-4 w-4" />
                        <span>+ Tambah Barang</span>
                      </button>
                    )}
                    {!activeAdminCard?.locked && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdminEditCheckMode(true);
                          if (namaPJ.trim()) setCheckUnlocked(true);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#8A22A7]/30 bg-[#F5EDFD] px-4 py-2 text-xs font-extrabold text-[#681882] hover:bg-[#EAD6FA] sm:text-sm"
                      >
                        <Edit2 className="h-4 w-4" />
                        <span>Isi / Edit Cek Kamar</span>
                      </button>
                    )}
                  </div>
                </div>

                {adminConfirmDeleteRoom === activeRoom && onDeleteRoom && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-3.5">
                    <p className="text-xs font-extrabold text-red-900 sm:text-sm">
                      Yakin hapus Kamar ini? Semua data barang di kamar ini akan terhapus.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const target = activeRoom;
                          await onDeleteRoom(target);
                          setAdminConfirmDeleteRoom(null);
                          setActiveRoom(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-red-600 px-4 text-xs font-extrabold text-white hover:bg-red-700"
                      >
                        Ya, Hapus Kamar
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminConfirmDeleteRoom(null)}
                        className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}

                {/* Info Cek Staff Terbaru */}
                <div className="mt-4 rounded-2xl border border-slate-200 bg-[#F7F9F4] p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                    Ringkasan Hasil Cek Staff
                  </div>
                  {activeAdminCard?.latestCheck ? (
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          Petugas (PJ) &amp; Waktu
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {activeAdminCard.latestPJ || '-'}
                        </div>
                        <div className="font-num text-xs font-semibold text-slate-600">
                          {activeAdminCard.latestDate}
                          {activeAdminCard.latestJam
                            ? ` · ${activeAdminCard.latestJam} WIB`
                            : ''}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          Kebersihan &amp; Kerapian
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-extrabold">
                          <span
                            className={`rounded-lg px-2.5 py-1 ${
                              activeAdminCard.bersih === 'Ya'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            Bersih: {activeAdminCard.bersih}
                          </span>
                          <span
                            className={`rounded-lg px-2.5 py-1 ${
                              activeAdminCard.rapi === 'Ya'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            Rapi: {activeAdminCard.rapi}
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          Barang Dilarang
                        </div>
                        <div className="mt-1">
                          <span
                            className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                              activeAdminCard.dilarang === 'Aman'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {activeAdminCard.dilarang}
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          Catatan Temuan Staff
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-800">
                          {activeAdminCard.catatan || 'Tidak ada catatan temuan.'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-sm font-semibold text-[#2B5B0C]">
                      Kamar ini tidak dipilih pada pengecekan Staff, sehingga hari ini dianggap barangnya sudah lengkap sesuai Data Per Kamar.
                    </p>
                  )}
                </div>

                {/* Panel Persetujuan (Approve) & Keputusan Selisih Data Admin vs Staff */}
                {activeAdminCard?.latestCheck && onApproveRoomCheck && (
                  <div
                    className={`mt-4 rounded-2xl border-2 p-4 ${
                      activeAdminCard.locked
                        ? 'border-[#478A16] bg-[#EEF7E2]/70'
                        : activeAdminCard.mismatchCount === 0
                        ? 'border-blue-300 bg-blue-50/60'
                        : 'border-[#8A22A7]/40 bg-[#F5EDFD]/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            {activeAdminCard.locked
                              ? 'Disetujui Admin'
                              : activeAdminCard.approvalStatus === 'rejected'
                              ? 'Tidak ACC — Masuk Laporan Kekurangan / Kelebihan'
                              : activeAdminCard.mismatchCount === 0
                              ? 'BALANCE / SAMA — Siap Di-ACC Admin'
                              : `TIDAK BALANCE — Ada ${activeAdminCard.mismatchCount} Barang Berbeda`}
                          </span>
                          {activeAdminCard.locked && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#478A16] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                              <Lock className="h-3 w-3" />
                              Terkunci
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-700">
                          <span>
                            Tanggal Cek:{' '}
                            <strong className="font-num text-slate-900">
                              {activeAdminCard.latestDate || '-'}
                            </strong>
                          </span>
                          <span>
                            Nama Staff:{' '}
                            <strong className="text-slate-900">
                              {activeAdminCard.latestPJ || '-'}
                            </strong>
                          </span>
                          {(activeAdminCard.locked ||
                            activeAdminCard.approvalStatus === 'rejected') && (
                            <>
                              <span>
                                Nama Admin:{' '}
                                <strong className="text-[#2B5B0C]">
                                  {activeAdminCard.approvedBy || 'Admin'}
                                </strong>
                              </span>
                              <span>
                                Tanggal {activeAdminCard.locked ? 'ACC' : 'Tidak ACC'}:{' '}
                                <strong className="font-num text-[#2B5B0C]">
                                  {activeAdminCard.approvedAt || '-'}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                        {activeAdminCard.locked && (
                          <div className="text-xs font-semibold text-[#2B5B0C]">
                            {activeAdminCard.approvalDecision === 'accepted_staff'
                              ? 'Keputusan: Terima Data Staff (Data Kamar diperbarui, masuk Inventaris Global & dikunci).'
                              : activeAdminCard.approvalDecision === 'kept_admin'
                              ? 'Keputusan: Tetap Pakai Data Admin (Data Kamar dipertahankan & dikunci).'
                              : 'Keputusan: BALANCE / SAMA — Disetujui Admin (dikunci & masuk Inventaris Global).'}
                            {activeAdminCard.approvalNote
                              ? ` · Alasan: "${activeAdminCard.approvalNote}"`
                              : ''}
                          </div>
                        )}
                        {activeAdminCard.approvalStatus === 'rejected' &&
                          !activeAdminCard.locked && (
                            <div className="text-xs font-bold text-red-700">
                              Data TIDAK masuk Inventaris Global. Tercatat di Laporan Kekurangan / Kelebihan Mingguan.
                              {activeAdminCard.approvalNote
                                ? ` · Alasan Admin: "${activeAdminCard.approvalNote}"`
                                : ''}
                            </div>
                          )}
                      </div>

                      {!activeAdminCard.locked &&
                        activeAdminCard.mismatchCount === 0 && (
                          <button
                            type="button"
                            disabled={approvingRoomKey === activeRoom}
                            onClick={() =>
                              handleAdminApprovalAction(
                                activeAdminCard,
                                'approved',
                                false,
                                '',
                                'approved_same',
                                true
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#478A16] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] disabled:opacity-60 sm:text-sm"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {approvingRoomKey === activeRoom
                                ? 'Menyimpan...'
                                : 'ACC'}
                            </span>
                          </button>
                        )}
                    </div>

                    {!activeAdminCard.locked && activeAdminCard.mismatchCount > 0 && (
                      <div className="mt-3 space-y-3 border-t border-[#8A22A7]/20 pt-3">
                        <div className="rounded-xl border border-red-200 bg-white p-3">
                          <div className="text-xs font-extrabold text-red-700">
                            Detail Kekurangan / Kelebihan (otomatis masuk Laporan Mingguan):
                          </div>
                          <ul className="mt-1.5 space-y-1 text-xs font-bold text-slate-800">
                            {activeAdminCard.compareRows
                              .filter((r) => r.status === 'beda')
                              .map((r) => (
                                <li
                                  key={r.namaBarang}
                                  className="rounded-lg bg-red-50 px-2.5 py-1.5 text-red-900"
                                >
                                  {r.discrepancyText}
                                </li>
                              ))}
                          </ul>
                        </div>

                        <div>
                          <label className="block text-xs font-extrabold text-[#681882]">
                            Alasan Tidak ACC / Keputusan Admin * (Wajib diisi)
                          </label>
                          <textarea
                            rows={2}
                            value={meetingNoteDraft}
                            onChange={(e) => {
                              setMeetingNoteDraft(e.target.value);
                              if (adminDecisionError) setAdminDecisionError('');
                            }}
                            placeholder="Tuliskan alasan Tidak ACC atau hasil pengecekan..."
                            className="mt-1 w-full rounded-xl border border-[#8A22A7]/35 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#8A22A7] focus:outline-none sm:text-sm"
                          />
                          {adminDecisionError && (
                            <p className="mt-1 text-xs font-extrabold text-red-600">
                              {adminDecisionError}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={approvingRoomKey === activeRoom}
                            onClick={() =>
                              handleAdminApprovalAction(
                                activeAdminCard,
                                'rejected',
                                false,
                                meetingNoteDraft,
                                'rejected',
                                false
                              )
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
                          >
                            <X className="h-4 w-4" />
                            <span>
                              {approvingRoomKey === activeRoom
                                ? 'Menyimpan...'
                                : 'TIDAK ACC'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={approvingRoomKey === activeRoom}
                            onClick={() =>
                              handleAdminApprovalAction(
                                activeAdminCard,
                                'approved',
                                true,
                                meetingNoteDraft,
                                'accepted_staff',
                                true
                              )
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#2B5B0C] disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>TERIMA DATA STAFF</span>
                          </button>
                          <button
                            type="button"
                            disabled={approvingRoomKey === activeRoom}
                            onClick={() =>
                              handleAdminApprovalAction(
                                activeAdminCard,
                                'approved',
                                false,
                                meetingNoteDraft,
                                'kept_admin',
                                true
                              )
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-[#8A22A7] bg-white px-4 py-2 text-xs font-extrabold text-[#681882] hover:bg-[#F5EDFD] disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>TETAP PAKAI DATA ADMIN</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Tabel Perbandingan Barang: Data Admin vs Data Staff */}
              <section className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-sm sm:p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                      Perbandingan Data Admin vs Data Staff: {activeRoom}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Data dibandingkan persis per kondisi (Baik / Kurang Baik / Perlu Diganti).
                    </p>
                  </div>
                  <div className="font-num flex flex-wrap gap-2 text-xs font-extrabold">
                    <span className="rounded-xl bg-[#EEF7E2] px-3 py-1.5 text-[#2B5B0C]">
                      Data Admin: {activeAdminCard?.masterTotalUnits || 0} unit
                    </span>
                    <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-blue-800">
                      Data Staff:{' '}
                      {activeAdminCard?.latestCheck
                        ? `${activeAdminCard.staffTotalUnits} unit`
                        : 'Belum Dicek'}
                    </span>
                  </div>
                </div>

                {!activeAdminCard || activeAdminCard.compareRows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F7F9F4] p-6 text-center text-sm font-semibold text-slate-600">
                    Belum ada barang yang tercatat di kamar {activeRoom}. Gunakan formulir tambah barang cepat di bawah untuk memasukkan barang pertama.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#2B5B0C] text-white">
                          <th className="px-3.5 py-3">Nama Barang</th>
                          <th className="px-3.5 py-3 text-center">
                            Data Awal / Data Admin
                          </th>
                          <th className="px-3.5 py-3 text-center">
                            Data Staff
                          </th>
                          <th className="px-3.5 py-3 text-center">
                            Selisih
                          </th>
                          <th className="px-3.5 py-3 text-center">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeAdminCard.compareRows.map((row) => {
                          const diffTotal = row.staffTotal - row.masterTotal;
                          const diffLabel =
                            !activeAdminCard.latestCheck
                              ? '-'
                              : diffTotal < 0
                              ? `${diffTotal} (Kekurangan ${Math.abs(diffTotal)})`
                              : diffTotal > 0
                              ? `+${diffTotal} (Kelebihan ${diffTotal})`
                              : row.status === 'beda'
                              ? '0 (Beda Kondisi)'
                              : '0';
                          return (
                            <tr
                              key={row.namaBarang}
                              className={
                                row.status === 'beda'
                                  ? 'bg-red-50/40 hover:bg-red-50/70'
                                  : 'bg-white hover:bg-[#F7F9F4]'
                              }
                            >
                              <td className="px-3.5 py-3 font-extrabold text-slate-900">
                                <div>{row.namaBarang}</div>
                                {!row.hasMaster && (
                                  <span className="mt-0.5 inline-block rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                                    Temuan Baru Staff
                                  </span>
                                )}
                                {row.status === 'beda' && row.discrepancyText && (
                                  <div className="mt-1 text-[11px] font-bold text-red-700">
                                    {row.discrepancyText}
                                  </div>
                                )}
                              </td>

                              <td className="px-3.5 py-3 text-center">
                                {row.hasMaster ? (
                                  <div className="font-num space-y-0.5">
                                    <div className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                                      Total: {row.masterTotal}
                                    </div>
                                    <div className="text-[11px] font-semibold text-slate-500">
                                      B:{row.masterBaik} · K:{row.masterKurang} · G:{row.masterBuruk}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs font-semibold text-slate-400">
                                    0 (B:0 · K:0 · G:0)
                                  </span>
                                )}
                              </td>

                              <td className="px-3.5 py-3 text-center">
                                {activeAdminCard.latestCheck ? (
                                  <div className="font-num space-y-0.5">
                                    <div className="text-xs font-extrabold text-slate-900 sm:text-sm">
                                      Total: {row.staffTotal}
                                    </div>
                                    <div className="text-[11px] font-semibold text-slate-500">
                                      B:{row.staffBaik} · K:{row.staffKurang} · G:{row.staffBuruk}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs font-semibold text-slate-400">
                                    -
                                  </span>
                                )}
                              </td>

                              <td className="px-3.5 py-3 text-center">
                                <span
                                  className={`font-num inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                                    !activeAdminCard.latestCheck
                                      ? 'text-slate-400'
                                      : diffTotal < 0
                                      ? 'bg-red-100 text-red-800'
                                      : diffTotal > 0
                                      ? 'bg-blue-100 text-blue-800'
                                      : row.status === 'beda'
                                      ? 'bg-[#F5EDFD] text-[#681882]'
                                      : 'bg-[#EEF7E2] text-[#2B5B0C]'
                                  }`}
                                >
                                  {diffLabel}
                                </span>
                              </td>

                              <td className="px-3.5 py-3 text-center">
                                {row.status === 'belum_dicek' && (
                                  <span className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                                    Belum Dicek
                                  </span>
                                )}
                                {row.status === 'sama' && (
                                  <span className="inline-block rounded-lg bg-[#EEF7E2] px-3 py-1 text-xs font-extrabold text-[#2B5B0C]">
                                    BALANCE / SAMA
                                  </span>
                                )}
                                {row.status === 'beda' && (
                                  <span className="inline-block rounded-lg bg-red-100 px-3 py-1 text-xs font-extrabold text-red-800">
                                    {diffTotal < 0
                                      ? 'Kekurangan'
                                      : diffTotal > 0
                                      ? 'Kelebihan'
                                      : 'Beda Kondisi'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Tambah Barang Cepat Langsung di Kamar Ini */}
                {onSaveQuickBarang && (
                  <form
                    onSubmit={handleSaveInlineRoomBarang}
                    className="mt-4 rounded-2xl border border-[#478A16]/25 bg-[#F7F9F4] p-4"
                  >
                    <div className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                      + Tambah Barang Cepat ke {activeRoom} (Langsung Masuk Data Kamar &amp; Global)
                    </div>
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-6">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600">
                          Nama Barang
                        </label>
                        <input
                          type="text"
                          list="katalog-barang-nai-admin"
                          value={inlineRoomItemName}
                          onChange={(e) => setInlineRoomItemName(e.target.value)}
                          placeholder="Ketik atau pilih nama barang..."
                          className="mt-0.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:outline-none"
                        />
                        <datalist id="katalog-barang-nai-admin">
                          {catalogNames.map((nm) => (
                            <option key={nm} value={nm} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#2B5B0C]">
                          Baik
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={inlineRoomItemBaik}
                          onChange={(e) =>
                            setInlineRoomItemBaik(Math.max(0, Number(e.target.value)))
                          }
                          className="font-num mt-0.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-amber-800">
                          Kurang Baik
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={inlineRoomItemKurang}
                          onChange={(e) =>
                            setInlineRoomItemKurang(
                              Math.max(0, Number(e.target.value))
                            )
                          }
                          className="font-num mt-0.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-red-700">
                          Rusak
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={inlineRoomItemBuruk}
                          onChange={(e) =>
                            setInlineRoomItemBuruk(Math.max(0, Number(e.target.value)))
                          }
                          className="font-num mt-0.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          type="submit"
                          disabled={inlineRoomItemSaving}
                          className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#478A16] px-3 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60"
                        >
                          <Save className="h-4 w-4" />
                          <span>
                            {inlineRoomItemSaving ? 'Menyimpan...' : 'Simpan Barang'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              {isAdmin && adminEditCheckMode && (
                <div className="flex items-center justify-between rounded-2xl border border-[#8A22A7]/25 bg-[#F5EDFD] px-4 py-3">
                  <span className="text-xs font-extrabold text-[#681882] sm:text-sm">
                    Mode Input / Edit Cek Kamar Manual untuk {activeRoom}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAdminEditCheckMode(false)}
                    className="rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#681882] shadow-xs hover:bg-[#EAD6FA]"
                  >
                    Kembali ke Ringkasan Cocokkan
                  </button>
                </div>
              )}
              {!isAdmin && lockedActiveRoomCheck && (
                <div className="flex items-center gap-3 rounded-2xl border-2 border-[#478A16] bg-[#EEF7E2] px-4 py-3.5 text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                  <Lock className="h-5 w-5 shrink-0" />
                  <div>
                    Hasil cek {activeRoom} tanggal {tanggal} sudah{' '}
                    <strong>Disetujui Admin</strong>
                    {lockedActiveRoomCheck.approvedBy
                      ? ` (${lockedActiveRoomCheck.approvedBy} · ${lockedActiveRoomCheck.approvedAt || '-'})`
                      : ''}{' '}
                    dan terkunci. Tidak dapat diubah lagi.
                  </div>
                </div>
              )}
              {/* BLOK 1: TANGGAL & NAMA PJ (HANYA 2 FIELD — TANPA NO HP & JABATAN) */}
              <section className="rounded-3xl border-2 border-[#478A16]/25 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF7E2] text-[#478A16]">
                      <BedDouble className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                        1. Tanggal &amp; Nama PJ ({activeRoom})
                      </h2>
                      <p className="text-xs text-slate-600">
                        Isi Tanggal dan Nama PJ yang melakukan pengecekan (wajib diisi).
                      </p>
                    </div>
                  </div>
                  {isPjValid && (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-[#EEF7E2] px-3 py-1 text-xs font-extrabold text-[#2B5B0C]">
                      <CheckCircle2 className="h-4 w-4" />
                      Identitas Lengkap
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 sm:text-sm">
                      <CalendarDays className="h-4 w-4 text-[#478A16]" />
                      <span>Tanggal Cek *</span>
                    </label>
                    <input
                      type="date"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 sm:text-sm">
                      <UserCheck className="h-4 w-4 text-[#478A16]" />
                      <span>Nama PJ * (Wajib Diisi)</span>
                    </label>
                    <input
                      ref={namaPjInputRef}
                      type="text"
                      value={namaPJ}
                      onChange={(e) => {
                        setNamaPJ(e.target.value);
                        if (!e.target.value.trim()) setCheckUnlocked(false);
                      }}
                      placeholder="Ketik nama lengkap PJ yang mengecek..."
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border-2 px-3.5 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                        namaPJ.trim()
                          ? 'border-[#478A16]/50 bg-white focus:border-[#478A16]'
                          : 'border-red-400 bg-red-50/50 focus:border-red-600'
                      }`}
                    />
                    {!namaPJ.trim() && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs font-extrabold text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>Nama PJ WAJIB diisi, tidak bisa dilewati.</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleMulaiCekClick}
                    aria-disabled={!namaPJ.trim()}
                    className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold transition-colors sm:text-base ${
                      !namaPJ.trim()
                        ? 'cursor-not-allowed border-2 border-red-300 bg-red-100 text-red-700'
                        : checkUnlocked
                        ? 'bg-[#EEF7E2] text-[#2B5B0C] ring-2 ring-[#478A16]'
                        : 'bg-[#478A16] text-white shadow-sm hover:bg-[#2B5B0C]'
                    }`}
                  >
                    {!namaPJ.trim() ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" />
                    )}
                    <span>{checkUnlocked ? 'CEK KAMAR AKTIF' : 'MULAI CEK'}</span>
                  </button>

                  {!namaPJ.trim() && (
                    <span className="text-xs font-bold text-red-600">
                      Isi Nama PJ di atas untuk membuka pengisian barang &amp; tombol submit.
                    </span>
                  )}
                </div>
              </section>

              {/* BLOK 2: DAFTAR BARANG & KONDISI */}
              <section
                className={`rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-sm transition-opacity sm:p-6 ${
                  !namaPJ.trim() || !checkUnlocked ? 'opacity-75' : 'opacity-100'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                      2. Cek Barang di {activeRoom}
                    </h2>
                    <p className="text-xs text-slate-600 sm:text-sm">
                      Isi jumlah nyata di lapangan: <strong>Baik</strong>,{' '}
                      <strong>Kurang Baik</strong>, dan{' '}
                      <strong>Perlu Diganti / Rusak</strong>.
                      {!isAdmin && (
                        <span className="ml-1 font-bold text-[#2B5B0C]">
                          (Stok sebelumnya disembunyikan agar hasil hitung objektif.)
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {!namaPJ.trim() || !checkUnlocked ? (
                  <div className="mt-4 rounded-2xl border-2 border-dashed border-slate-300 bg-[#F7F9F4] p-6 text-center">
                    <Lock className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-sm font-extrabold text-slate-800">
                      {!namaPJ.trim()
                        ? 'Nama PJ belum diisi'
                        : 'Klik tombol [MULAI CEK] di atas untuk mengisi jumlah barang'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {/* Form tambah barang di kamar ini */}
                    <div className="rounded-2xl border border-[#478A16]/25 bg-[#F7F9F4] p-3.5 sm:p-4">
                      <div className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
                        + Tambah / Pilih Barang untuk Dicek di {activeRoom}
                      </div>
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-6">
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            list="katalog-barang-nai"
                            value={newItemName}
                            onChange={(e) => setNewItemName(e.target.value)}
                            placeholder="Ketik atau pilih nama barang..."
                            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:outline-none"
                          />
                          <datalist id="katalog-barang-nai">
                            {catalogNames.map((nm) => (
                              <option key={nm} value={nm} />
                            ))}
                          </datalist>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#2B5B0C]">
                            Baik
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={newItemBaik}
                            onChange={(e) => setNewItemBaik(Number(e.target.value))}
                            className="font-num min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-amber-800">
                            Kurang Baik
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={newItemKurang}
                            onChange={(e) => setNewItemKurang(Number(e.target.value))}
                            className="font-num min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-red-700">
                            Perlu Diganti
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={newItemBuruk}
                            onChange={(e) => setNewItemBuruk(Number(e.target.value))}
                            className="font-num min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold"
                          />
                        </div>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={handleAddItemToRoomCheck}
                            className="min-h-[42px] w-full rounded-xl bg-[#478A16] px-3 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
                          >
                            + Tambah
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Daftar Barang di Kamar */}
                    {items.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-600">
                        Kamar ini belum memiliki barang tercatat. Tambahkan barang di atas jika ada barang fisik di {activeRoom}, atau lanjutkan mengisi 3 pertanyaan kondisi kamar di bawah.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {items.map((it, idx) => {
                          const totalHasil =
                            Number(it.baik || 0) +
                            Number(it.kurang || 0) +
                            Number(it.buruk || 0);
                          const selisih = totalHasil - Number(it.jumlahMentah || 0);
                          const ket = determineCekKeterangan(
                            selisih,
                            Number(it.buruk || 0)
                          );
                          return (
                            <div
                              key={`${it.barang}-${idx}`}
                              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                                    {it.barang}
                                  </h3>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                    <span>
                                      Total Dicek:{' '}
                                      <strong className="font-num text-[#2B5B0C]">
                                        {totalHasil}
                                      </strong>
                                    </span>
                                    {/* Mode Staff TIDAK menampilkan Stok Awal, Selisih, atau Keterangan */}
                                    {isAdmin && (
                                      <>
                                        <span>·</span>
                                        <span>
                                          Stok Awal:{' '}
                                          <strong className="font-num text-slate-900">
                                            {it.jumlahMentah}
                                          </strong>
                                        </span>
                                        <span>·</span>
                                        <span>
                                          Selisih:{' '}
                                          <strong
                                            className={`font-num ${
                                              selisih === 0
                                                ? 'text-[#478A16]'
                                                : selisih > 0
                                                ? 'text-blue-700'
                                                : 'text-red-700'
                                            }`}
                                          >
                                            {selisih > 0 ? `+${selisih}` : selisih}
                                          </strong>
                                        </span>
                                        <span
                                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                                            ket === 'Sama'
                                              ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                              : ket === 'Bertambah'
                                              ? 'bg-blue-100 text-blue-800'
                                              : ket === 'Rusak'
                                              ? 'bg-amber-100 text-amber-900'
                                              : 'bg-red-100 text-red-800'
                                          }`}
                                        >
                                          {ket}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-3 grid grid-cols-3 gap-2">
                                <div className="rounded-xl border border-[#7EC226]/40 bg-[#EEF7E2]/60 p-2">
                                  <label className="block text-[11px] font-extrabold text-[#2B5B0C]">
                                    Baik
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={it.baik}
                                    onChange={(e) =>
                                      handleUpdateQty(idx, 'baik', Number(e.target.value))
                                    }
                                    className="font-num mt-1 min-h-[42px] w-full rounded-lg border border-[#478A16]/30 bg-white px-2.5 text-base font-extrabold text-[#2B5B0C] focus:border-[#478A16] focus:outline-none"
                                  />
                                </div>

                                <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-2">
                                  <label className="block text-[11px] font-extrabold text-amber-900">
                                    Kurang Baik
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={it.kurang}
                                    onChange={(e) =>
                                      handleUpdateQty(
                                        idx,
                                        'kurang',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="font-num mt-1 min-h-[42px] w-full rounded-lg border border-amber-300 bg-white px-2.5 text-base font-extrabold text-amber-900 focus:border-amber-600 focus:outline-none"
                                  />
                                </div>

                                <div className="rounded-xl border border-red-300 bg-red-50/70 p-2">
                                  <label className="block text-[11px] font-extrabold text-red-900">
                                    Perlu Diganti / Rusak
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={it.buruk}
                                    onChange={(e) =>
                                      handleUpdateQty(
                                        idx,
                                        'buruk',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="font-num mt-1 min-h-[42px] w-full rounded-lg border border-red-300 bg-white px-2.5 text-base font-extrabold text-red-900 focus:border-red-600 focus:outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* BLOK 3: 3 PERTANYAAN WAJIB KAMAR + KOTAK CATATAN TEMUAN */}
                    <div className="space-y-4 rounded-3xl border-2 border-[#478A16]/25 bg-[#F7F9F4] p-4 sm:p-5">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                          3. Pemeriksaan Kebersihan, Kerapian &amp; Catatan Kamar *
                        </h3>
                        <p className="text-xs text-slate-600">
                          Ketiga pertanyaan wajib dipilih sebelum dapat lanjut ke kamar lain atau submit.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {/* Kamar Bersih? */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <div className="text-xs font-extrabold text-slate-800">
                            Kamar Bersih? *
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setBersihChoice('Ya')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                bersihChoice === 'Ya'
                                  ? 'border-[#478A16] bg-[#478A16] text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
                              }`}
                            >
                              YA
                            </button>
                            <button
                              type="button"
                              onClick={() => setBersihChoice('Belum')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                bersihChoice === 'Belum'
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-amber-50'
                              }`}
                            >
                              BELUM
                            </button>
                          </div>
                        </div>

                        {/* Kamar Rapi? */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <div className="text-xs font-extrabold text-slate-800">
                            Kamar Rapi? *
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setRapiChoice('Ya')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                rapiChoice === 'Ya'
                                  ? 'border-[#478A16] bg-[#478A16] text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
                              }`}
                            >
                              YA
                            </button>
                            <button
                              type="button"
                              onClick={() => setRapiChoice('Belum')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                rapiChoice === 'Belum'
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-amber-50'
                              }`}
                            >
                              BELUM
                            </button>
                          </div>
                        </div>

                        {/* Ada Barang yang Dilarang? */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <div className="text-xs font-extrabold text-slate-800">
                            Ada Barang yang Dilarang? *
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setDilarangChoice('Aman')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                dilarangChoice === 'Aman'
                                  ? 'border-[#478A16] bg-[#478A16] text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]'
                              }`}
                            >
                              AMAN
                            </button>
                            <button
                              type="button"
                              onClick={() => setDilarangChoice('Ada')}
                              className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold transition-colors ${
                                dilarangChoice === 'Ada'
                                  ? 'border-red-600 bg-red-600 text-white'
                                  : 'border-slate-200 bg-[#F7F9F4] text-slate-700 hover:bg-red-50'
                              }`}
                            >
                              ADA
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Kotak Catatan Temuan */}
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                          <MessageSquareText className="h-4 w-4 text-[#478A16]" />
                          <span>
                            Catatan Temuan di Kamar{' '}
                            {needsMandatoryNote ? (
                              <span className="text-red-600">* (WAJIB diisi karena ada temuan)</span>
                            ) : (
                              <span className="font-semibold text-slate-500">(Opsional jika bersih, rapi &amp; aman)</span>
                            )}
                          </span>
                        </label>
                        <textarea
                          rows={3}
                          value={catatanTemuan}
                          onChange={(e) => setCatatanTemuan(e.target.value)}
                          placeholder="Tuliskan temuan kondisi kamar, kebersihan, barang terlarang, atau kerusakan..."
                          className={`mt-1.5 w-full rounded-2xl border-2 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                            needsMandatoryNote && !catatanTemuan.trim()
                              ? 'border-red-400 focus:border-red-600'
                              : 'border-slate-200 focus:border-[#478A16]'
                          }`}
                        />
                      </div>
                    </div>

                    {/* RINGKASAN HASIL CEK KAMAR & GLOBAL */}
                    <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                      <div className="rounded-2xl border border-[#478A16]/30 bg-[#EEF7E2]/70 p-4">
                        <div className="text-xs font-extrabold text-[#2B5B0C]">
                          Total Kondisi Barang: {activeRoom}
                        </div>
                        <div className="font-num mt-1 text-2xl font-extrabold text-[#2B5B0C]">
                          {roomTotals.total} unit
                        </div>
                        <div className="font-num mt-1 flex flex-wrap gap-3 text-xs font-bold">
                          <span className="text-[#2B5B0C]">Baik: {roomTotals.baik}</span>
                          <span className="text-amber-800">
                            Kurang Baik: {roomTotals.kurang}
                          </span>
                          <span className="text-red-800">
                            Perlu Diganti: {roomTotals.buruk}
                          </span>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="rounded-2xl border border-slate-200 bg-[#F7F9F4] p-4">
                          <div className="text-xs font-extrabold text-slate-700">
                            Proyeksi Total Global Keseluruhan
                          </div>
                          <div className="font-num mt-1 text-2xl font-extrabold text-slate-900">
                            {projectedGlobalTotals.total} unit
                          </div>
                          <div className="font-num mt-1 flex flex-wrap gap-3 text-xs font-bold">
                            <span className="text-[#2B5B0C]">
                              Baik: {projectedGlobalTotals.baik}
                            </span>
                            <span className="text-amber-800">
                              Kurang Baik: {projectedGlobalTotals.kurang}
                            </span>
                            <span className="text-red-800">
                              Perlu Diganti: {projectedGlobalTotals.buruk}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TOMBOL AKSI: [CEK KAMAR LAIN] & [SUBMIT SELURUH KAMAR] */}
                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleSaveAndPickAnotherRoom}
                    aria-disabled={!isActiveRoomReady}
                    className={`inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition-colors ${
                      !isActiveRoomReady
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                        : 'border-[#478A16] bg-white text-[#2B5B0C] hover:bg-[#EEF7E2]'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>CEK KAMAR LAIN (Simpan Sementara)</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isAdmin && Boolean(lockedActiveRoomCheck)}
                    onClick={handleClickFinishOrSubmit}
                    aria-disabled={!isActiveRoomReady && Object.keys(pendingChecks).length === 0}
                    className={`inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold shadow-sm transition-colors disabled:opacity-50 ${
                      !namaPJ.trim() || (!isActiveRoomReady && Object.keys(pendingChecks).length === 0)
                        ? 'cursor-not-allowed bg-red-100 text-red-700 ring-1 ring-red-300'
                        : 'bg-[#478A16] text-white hover:bg-[#2B5B0C]'
                    }`}
                  >
                    {!namaPJ.trim() || (!isAdmin && lockedActiveRoomCheck) ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>SIMPAN HASIL CEK</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* POPUP WAJIB ISI NAMA PJ */}
      {showPjAlertPopup && (
        <div
          onClick={() => setShowPjAlertPopup(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-red-400 bg-white p-6 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-lg font-extrabold text-slate-900">
              Isi Nama PJ dulu untuk lanjut cek.
            </h3>
            <p className="mt-1.5 text-xs font-medium text-slate-600">
              Nama PJ wajib diisi agar petugas penanggung jawab tercatat di Spreadsheet.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowPjAlertPopup(false);
                window.setTimeout(() => namaPjInputRef.current?.focus(), 60);
              }}
              className="mt-5 min-h-[46px] w-full rounded-2xl bg-red-600 px-4 text-sm font-extrabold text-white hover:bg-red-700"
            >
              Isi Nama PJ Sekarang
            </button>
          </div>
        </div>
      )}

      {/* POPUP REKAP KONFIRMASI SUBMIT SELURUH KAMAR */}
      {showConfirmSubmitModal && (
        <div
          onClick={() => !submitting && setShowConfirmSubmitModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-4xl overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#478A16] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold sm:text-lg">
                  Yakin submit hasil cek?
                </h3>
                <p className="text-xs text-emerald-100">
                  Periksa seluruh kamar yang akan dikirim ke Google Spreadsheet &amp; Google Drive.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmSubmitModal(false)}
                className="rounded-lg p-1 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[78vh] space-y-4 overflow-y-auto p-5 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-[#F7F9F4] p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500 font-bold block">Tanggal</span>
                  <span className="font-num font-extrabold text-slate-900">
                    {tanggal || todayISO()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">Nama PJ</span>
                  <span className="font-extrabold text-slate-900">{namaPJ.trim()}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">Jumlah Kamar</span>
                  <span className="font-num font-extrabold text-[#2B5B0C]">
                    {checksToSubmit.length} kamar
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">Total Barang Dicek</span>
                  <span className="font-num font-extrabold text-[#478A16]">
                    {totalCheckedUnitsToSubmit} unit
                  </span>
                </div>
              </div>

              {/* Tabel Rekap Lengkap Termasuk Stok Awal, Selisih, Keterangan & Kondisi Kamar */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#2B5B0C] text-white">
                      <th className="px-3 py-2.5">Ruangan</th>
                      <th className="px-3 py-2.5">Nama Barang</th>
                      <th className="px-3 py-2.5 text-right">Stok Awal</th>
                      <th className="px-3 py-2.5 text-right">Baik</th>
                      <th className="px-3 py-2.5 text-right">Krg Baik</th>
                      <th className="px-3 py-2.5 text-right">Rusak</th>
                      <th className="px-3 py-2.5 text-right">Selisih</th>
                      <th className="px-3 py-2.5 text-center">Keterangan</th>
                      <th className="px-3 py-2.5">Kondisi Kamar &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {checksToSubmit.flatMap((chk) => {
                      if (chk.items.length === 0) {
                        return [
                          <tr key={chk.kamar} className="bg-white">
                            <td className="px-3 py-2 font-bold text-[#2B5B0C]">
                              {chk.kamar}
                            </td>
                            <td colSpan={7} className="px-3 py-2 text-slate-500 italic">
                              Tidak ada item barang
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              B:{chk.bersih} | R:{chk.rapi} | L:{chk.dilarang}
                              {chk.keteranganKamar ? ` · ${chk.keteranganKamar}` : ''}
                            </td>
                          </tr>,
                        ];
                      }
                      return chk.items.map((it, idx) => {
                        const tot =
                          Number(it.baik || 0) +
                          Number(it.kurang || 0) +
                          Number(it.buruk || 0);
                        const sel = tot - Number(it.jumlahMentah || 0);
                        const ket = determineCekKeterangan(sel, Number(it.buruk || 0));
                        return (
                          <tr key={`${chk.kamar}-${it.barang}-${idx}`} className="bg-white">
                            <td className="px-3 py-2 font-bold text-[#2B5B0C]">
                              {chk.kamar}
                            </td>
                            <td className="px-3 py-2 font-bold text-slate-900">
                              {it.barang}
                            </td>
                            <td className="font-num px-3 py-2 text-right font-semibold">
                              {it.jumlahMentah}
                            </td>
                            <td className="font-num px-3 py-2 text-right font-bold text-[#478A16]">
                              {it.baik}
                            </td>
                            <td className="font-num px-3 py-2 text-right font-bold text-amber-700">
                              {it.kurang}
                            </td>
                            <td className="font-num px-3 py-2 text-right font-bold text-red-700">
                              {it.buruk}
                            </td>
                            <td
                              className={`font-num px-3 py-2 text-right font-extrabold ${
                                sel === 0
                                  ? 'text-[#478A16]'
                                  : sel > 0
                                  ? 'text-blue-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {sel > 0 ? `+${sel}` : sel}
                            </td>
                            <td className="px-3 py-2 text-center font-extrabold">
                              {ket}
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              B:{chk.bersih} | R:{chk.rapi} | L:{chk.dilarang}
                              {chk.keteranganKamar ? ` · ${chk.keteranganKamar}` : ''}
                            </td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-slate-600">
                Hasil cek akan langsung dikirim ke Google Spreadsheet dan masuk ke Sistem Admin dengan status awal:{' '}
                <strong className="text-amber-700">&ldquo;Menunggu Verifikasi Admin&rdquo;</strong>.
              </p>

              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmSubmitModal(false)}
                  className="min-h-[48px] flex-1 rounded-2xl border-2 border-slate-300 bg-white px-4 text-sm font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  BATAL / CEK LAGI
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmitYes}
                  className="min-h-[48px] flex-1 rounded-2xl bg-[#478A16] px-4 text-sm font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] disabled:opacity-60"
                >
                  {submitting ? 'MENYIMPAN...' : 'YA, SIMPAN HASIL CEK'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH BARANG CEPAT (MUDAH UNTUK ADMIN) */}
      {quickBarangModalOpen && (
        <div
          onClick={() => !quickBarangSaving && setQuickBarangModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-md overflow-hidden rounded-3xl border border-[#478A16]/25 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-gradient-to-r from-[#2B5B0C] via-[#478A16] to-[#8A22A7] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  Tambah Barang Per Kamar
                </h3>
                <p className="text-xs text-[#EEF7E2]">
                  Otomatis masuk Data Per Kamar &amp; Inventaris Global.
                </p>
              </div>
              <button
                type="button"
                disabled={quickBarangSaving}
                onClick={() => setQuickBarangModalOpen(false)}
                className="rounded-lg p-1 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitQuickBarangModal} className="space-y-4 p-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-800">
                  1. Pilih Kamar / Ruangan *
                </label>
                <select
                  value={quickBarangRoom}
                  onChange={(e) => setQuickBarangRoom(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-2xl border-2 border-[#478A16]/30 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                >
                  {rooms.map((rm) => (
                    <option key={rm} value={rm}>
                      {rm}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800">
                  2. Nama Barang *
                </label>
                <input
                  type="text"
                  list="katalog-barang-quick-modal"
                  value={quickBarangName}
                  onChange={(e) => setQuickBarangName(e.target.value)}
                  placeholder="Contoh: Kasur Busa / Kursi / Kipas Angin..."
                  required
                  autoFocus
                  className="mt-1 min-h-[46px] w-full rounded-2xl border-2 border-slate-200 bg-[#F7F9F4] px-3.5 text-sm font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
                <datalist id="katalog-barang-quick-modal">
                  {catalogNames.map((nm) => (
                    <option key={nm} value={nm} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-extrabold text-slate-800">
                  3. Jumlah Kondisi Barang
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-[#7EC226]/40 bg-[#EEF7E2]/60 p-2">
                    <label className="block text-[11px] font-extrabold text-[#2B5B0C]">
                      Baik
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={quickBarangBaik}
                      onChange={(e) =>
                        setQuickBarangBaik(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[40px] w-full rounded-lg border border-[#478A16]/30 bg-white px-2.5 text-sm font-extrabold text-[#2B5B0C]"
                    />
                  </div>
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-2">
                    <label className="block text-[11px] font-extrabold text-amber-900">
                      Krg Baik
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={quickBarangKurang}
                      onChange={(e) =>
                        setQuickBarangKurang(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[40px] w-full rounded-lg border border-amber-300 bg-white px-2.5 text-sm font-extrabold text-amber-900"
                    />
                  </div>
                  <div className="rounded-xl border border-red-300 bg-red-50 p-2">
                    <label className="block text-[11px] font-extrabold text-red-900">
                      Rusak
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={quickBarangBuruk}
                      onChange={(e) =>
                        setQuickBarangBuruk(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[40px] w-full rounded-lg border border-red-300 bg-white px-2.5 text-sm font-extrabold text-red-900"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#EEF7E2] px-4 py-2.5 text-xs font-extrabold text-[#2B5B0C]">
                <span>Total Otomatis:</span>
                <span className="font-num text-lg">
                  {Math.max(0, quickBarangBaik) +
                    Math.max(0, quickBarangKurang) +
                    Math.max(0, quickBarangBuruk)}{' '}
                  unit
                </span>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={quickBarangSaving}
                  onClick={() => setQuickBarangModalOpen(false)}
                  className="min-h-[46px] flex-1 rounded-2xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={quickBarangSaving}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#478A16] px-4 text-xs font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{quickBarangSaving ? 'Menyimpan...' : 'Simpan Barang'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
