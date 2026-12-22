/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BedDouble,
  CalendarDays,
  Home,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingCart,
  X,
} from 'lucide-react';
import {
  AppDataState,
  AppPreferences,
  CekKamarTab,
  CustomColumn,
  InventarisItem,
  MenuScreen,
  OpnameEntry,
  OpnameGroup,
  OpnameItemDef,
  PengajuanItem,
  PengajuanStatus,
  RoomGICheck,
  StaffFeatureConfig,
  UploadProgressInfo,
} from './types';
import {
  addOwnedPengajuanId,
  AdminAuthConfig,
  clearStaffSession,
  fetchCekKamar,
  fetchConfig,
  fetchHasilCek,
  fetchInventaris,
  fetchPengajuan,
  fetchStock,
  getInitialState,
  LEGACY_API_URL,
  loadAdminAuthConfig,
  loadAppPreferences,
  loadDailyCekSession,
  loadDailyOpnameSession,
  loadOwnedPengajuanIds,
  loadPengajuanDrafts,
  loadStaffFeatureConfig,
  loadStaffSession,
  postToAppsScript,
  pullFromAppsScript,
  saveAdminAuthConfig,
  saveAppPreferences,
  saveDailyCekSession,
  saveDailyOpnameSession,
  saveLocalState,
  savePengajuanDrafts,
  saveStaffFeatureConfig,
  saveStaffSession,
  StaffSession,
  todayISO,
} from './services/storageService';
import { FeedbackBanner, FeedbackMessage } from './components/FeedbackBanner';
import { NaiTreeLogo } from './components/NaiTreeLogo';
import { HomeScreen } from './components/HomeScreen';
import {
  AdjustOrDeleteBarangParams,
  InventarisFormScreen,
  InventarisListScreen,
} from './components/InventarisScreen';
import { RoomGIScreen } from './components/RoomGIScreen';
import {
  PengajuanFormScreen,
  PengajuanListScreen,
} from './components/PengajuanScreen';
import { OpnameScreen } from './components/OpnameScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { DataTransferScreen } from './components/DataTransferScreen';
import {
  AddColumnModal,
  AddRoomModal,
  InitialRoomItemInput,
} from './components/QuickModals';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import { StaffLoginModal } from './components/StaffLoginModal';
import {
  AllRoomsTemplateRow,
  ParsedExternalPayload,
  RoomTemplateRow,
} from './utils/dataTransfer';
import {
  AdminEditBalancePayload,
  computeEffectiveRoomItems,
  isBaselineInventarisAwalCheck,
  normalizeTextKey,
  syncBaselineRoomChecks,
} from './utils/inventoryHelpers';

const SCREEN_LABELS: Record<MenuScreen, string> = {
  home: 'Dashboard',
  data_kamar: 'Data Per Kamar',
  inventaris: 'Inventaris Global',
  inventaris_form: 'Form Barang Ruangan',
  room_gi: 'Cek Kamar & Laporan',
  cek_barang: 'Cek Barang',
  hasil_cek: 'Hasil Pengecekan Kamar',
  laporan: 'Laporan',
  pengajuan: 'List Pengajuan',
  pengajuan_form: 'Ajukan Barang',
  opname: 'Stok Opname',
  data_transfer: 'Tarik & Upload Data',
  settings: 'Pengaturan Akun',
};

const ADMIN_ONLY_SCREENS = new Set<MenuScreen>([
  'data_kamar',
  'inventaris_form',
  'cek_barang',
  'hasil_cek',
  'laporan',
  'data_transfer',
  'settings',
]);

export default function App() {
  const [state, setState] = useState<AppDataState>(() => getInitialState());
  const [historyStack, setHistoryStack] = useState<MenuScreen[]>(['home']);
  const screen = historyStack[historyStack.length - 1];
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAuth, setAdminAuth] = useState<AdminAuthConfig>(() =>
    loadAdminAuthConfig()
  );
  const [staffConfig, setStaffConfig] = useState<StaffFeatureConfig>(() =>
    loadStaffFeatureConfig()
  );
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(() =>
    loadAppPreferences()
  );
  const [ownedPengajuanIds, setOwnedPengajuanIds] = useState<string[]>(() =>
    loadOwnedPengajuanIds()
  );
  const [cekKamarInitialTab, setCekKamarInitialTab] =
    useState<CekKamarTab>('cek_kamar');
  const [staffSession, setStaffSession] = useState<StaffSession | null>(() =>
    loadStaffSession()
  );
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showStaffLoginModal, setShowStaffLoginModal] = useState(
    () => !loadStaffSession()
  );
  const [showStaffCheckPopup, setShowStaffCheckPopup] = useState(true);

  const [initialRoomToCheck, setInitialRoomToCheck] = useState<string | null>(null);
  const [editingInventaris, setEditingInventaris] =
    useState<InventarisItem | null>(null);
  const [defaultInventarisRoom, setDefaultInventarisRoom] = useState<
    string | undefined
  >(undefined);
  const [pengajuanDrafts, setPengajuanDrafts] = useState<PengajuanItem[]>(() =>
    loadPengajuanDrafts()
  );
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [navLoadingLabel, setNavLoadingLabel] = useState<string | null>(null);
  const [mobileAdminMenuOpen, setMobileAdminMenuOpen] = useState(false);

  const historyStackRef = useRef<MenuScreen[]>(historyStack);
  const showAdminModalRef = useRef(showAdminModal);
  const showAddColumnModalRef = useRef(showAddColumnModal);
  const showAddRoomModalRef = useRef(showAddRoomModal);
  const exitArmedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const navLoadIdRef = useRef(0);

  historyStackRef.current = historyStack;
  showAdminModalRef.current = showAdminModal;
  showAddColumnModalRef.current = showAddColumnModal;
  showAddRoomModalRef.current = showAddRoomModal;

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Pastikan setiap data kamar yang masuk (termasuk data lama/hasil pull) selalu punya entri Cek Kamar Pertama (Inventaris Awal)
  useEffect(() => {
    setState((prev) => {
      const nextChecks = syncBaselineRoomChecks(prev.inventaris, prev.roomChecks);
      if (nextChecks === prev.roomChecks) return prev;
      return { ...prev, roomChecks: nextChecks };
    });
  }, [state.inventaris]);

  useEffect(() => {
    savePengajuanDrafts(pengajuanDrafts);
  }, [pengajuanDrafts]);

  const applyRemoteData = useCallback((remoteData: Partial<AppDataState>) => {
    setState((prev) => {
      const nextInventaris =
        remoteData.inventaris !== undefined
          ? remoteData.inventaris
          : prev.inventaris;
      const baseChecks =
        remoteData.roomChecks !== undefined
          ? remoteData.roomChecks
          : prev.roomChecks;
      return {
        ...prev,
        inventaris: nextInventaris,
        customColumns:
          remoteData.customColumns !== undefined
            ? remoteData.customColumns
            : prev.customColumns,
        rooms:
          remoteData.rooms !== undefined && remoteData.rooms.length > 0
            ? remoteData.rooms
            : prev.rooms,
        roomChecks: syncBaselineRoomChecks(nextInventaris, baseChecks),
      hasilCekData:
        remoteData.hasilCekData !== undefined
          ? remoteData.hasilCekData
          : prev.hasilCekData,
      pengajuan:
        remoteData.pengajuan !== undefined
          ? remoteData.pengajuan
          : prev.pengajuan,
      opnameItems:
        remoteData.opnameItems !== undefined
          ? remoteData.opnameItems.map((remoteItem) => {
              const localMatch = prev.opnameItems.find(
                (loc) =>
                  loc.group === remoteItem.group &&
                  loc.name.trim().toLowerCase() ===
                    remoteItem.name.trim().toLowerCase()
              );
              if (!localMatch) return remoteItem;
              return {
                ...localMatch,
                ...remoteItem,
                minStock:
                  remoteItem.minStock !== undefined
                    ? remoteItem.minStock
                    : localMatch.minStock,
                unit: remoteItem.unit || localMatch.unit,
                initialStock:
                  remoteItem.initialStock !== undefined
                    ? remoteItem.initialStock
                    : localMatch.initialStock,
                createdAt: remoteItem.createdAt || localMatch.createdAt,
                createdBy: remoteItem.createdBy || localMatch.createdBy,
              };
            })
          : prev.opnameItems,
      opnameEntries:
        remoteData.opnameEntries !== undefined
          ? remoteData.opnameEntries
          : prev.opnameEntries,
      lastSyncedAt: new Date().toISOString(),
      };
    });
  }, []);

  // Muat data terbaru dari Google Apps Script saat dibuka & kembali ke tab
  // (lewati auto-pull dari URL lama agar 13 kamar kosong & pengajuan bersih tidak tertimpa data lama 17 kamar)
  useEffect(() => {
    const activeUrl = (state.appsScriptUrl || '').trim();
    if (!activeUrl || activeUrl === LEGACY_API_URL) {
      return;
    }

    let cancelled = false;
    let lastAutoSync = Date.now();

    pullFromAppsScript(activeUrl).then((res) => {
      if (!cancelled && res.ok && res.data) {
        applyRemoteData(res.data);
      }
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastAutoSync < 15000) return;
      lastAutoSync = now;
      pullFromAppsScript(activeUrl).then((res) => {
        if (!cancelled && res.ok && res.data) {
          applyRemoteData(res.data);
        }
      });
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncMenuFromApi = useCallback(
    async (target: MenuScreen) => {
      const url = (state.appsScriptUrl || '').trim();
      if (!url || url === LEGACY_API_URL) return;
      if (target === 'home' || target === 'laporan') {
        const res = await pullFromAppsScript(url);
        if (res.ok && res.data) applyRemoteData(res.data);
      } else if (target === 'data_kamar' || target === 'inventaris') {
        const [inv, cek] = await Promise.all([
          fetchInventaris(url),
          fetchCekKamar(url),
        ]);
        applyRemoteData({
          ...(inv.ok
            ? {
                inventaris: inv.items ?? [],
                ...(inv.customColumns ? { customColumns: inv.customColumns } : {}),
              }
            : {}),
          ...(cek.ok ? { roomChecks: cek.roomChecks ?? [] } : {}),
        });
      } else if (target === 'room_gi') {
        const [cfg, inv, cek, hasil, peng] = await Promise.all([
          fetchConfig(url),
          fetchInventaris(url),
          fetchCekKamar(url),
          fetchHasilCek(url),
          fetchPengajuan(url),
        ]);
        applyRemoteData({
          ...(cfg.ok && cfg.rooms ? { rooms: cfg.rooms } : {}),
          ...(inv.ok ? { inventaris: inv.items ?? [] } : {}),
          ...(cek.ok ? { roomChecks: cek.roomChecks ?? [] } : {}),
          ...(hasil.ok ? { hasilCekData: hasil.hasilCekData ?? null } : {}),
          ...(peng.ok ? { pengajuan: peng.items ?? [] } : {}),
        });
      } else if (target === 'cek_barang' || target === 'hasil_cek') {
        const [inv, cek, hasil] = await Promise.all([
          fetchInventaris(url),
          fetchCekKamar(url),
          fetchHasilCek(url),
        ]);
        applyRemoteData({
          ...(inv.ok ? { inventaris: inv.items ?? [] } : {}),
          ...(cek.ok ? { roomChecks: cek.roomChecks ?? [] } : {}),
          ...(hasil.ok ? { hasilCekData: hasil.hasilCekData ?? null } : {}),
        });
      } else if (target === 'pengajuan') {
        const res = await fetchPengajuan(url);
        if (res.ok) {
          applyRemoteData({ pengajuan: res.items ?? [] });
        }
      } else if (target === 'opname') {
        const [cfg, stockRes] = await Promise.all([
          fetchConfig(url),
          fetchStock(url),
        ]);
        applyRemoteData({
          ...(cfg.ok && cfg.opnameItems ? { opnameItems: cfg.opnameItems } : {}),
          ...(stockRes.ok ? { opnameEntries: stockRes.entries ?? [] } : {}),
        });
      }
    },
    [applyRemoteData, state.appsScriptUrl]
  );

  const handleSelectStockItem = useCallback(
    async (group: OpnameGroup, itemName: string) => {
      const jenis = `${group} - ${itemName.toUpperCase()}`;
      const res = await fetchStock(state.appsScriptUrl, jenis);
      if (res.ok && res.entries && res.entries.length > 0) {
        setState((prev) => {
          const others = prev.opnameEntries.filter(
            (e) =>
              !(
                e.group === group &&
                e.kategori.toLowerCase() === itemName.toLowerCase()
              )
          );
          return {
            ...prev,
            opnameEntries: [...others, ...res.entries!],
          };
        });
      }
    },
    [state.appsScriptUrl]
  );

  const showFeedback = useCallback(
    (type: 'success' | 'error', title: string, detail?: string) => {
      setFeedback({ type, title, detail });
      if (type === 'error') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const goBack = useCallback((fromPopState = false) => {
    if (showAdminModalRef.current) {
      setShowAdminModal(false);
      if (fromPopState) {
        window.history.pushState({ nawasenaSentinel: true }, '');
      }
      return;
    }
    if (showAddColumnModalRef.current) {
      setShowAddColumnModal(false);
      if (fromPopState) {
        window.history.pushState({ nawasenaSentinel: true }, '');
      }
      return;
    }
    if (showAddRoomModalRef.current) {
      setShowAddRoomModal(false);
      if (fromPopState) {
        window.history.pushState({ nawasenaSentinel: true }, '');
      }
      return;
    }

    const stack = historyStackRef.current;
    if (stack.length > 1) {
      const current = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      if (current === 'inventaris_form') {
        setEditingInventaris(null);
        setDefaultInventarisRoom(undefined);
      }
      if (current === 'room_gi') {
        setInitialRoomToCheck(null);
      }
      historyStackRef.current = nextStack;
      setHistoryStack(nextStack);
      setFeedback(null);
      navLoadIdRef.current += 1;
      setNavLoadingLabel(null);
      exitArmedRef.current = false;
      setExitConfirmVisible(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (fromPopState) {
        window.history.pushState({ nawasenaSentinel: true }, '');
      }
      return;
    }

    if (!exitArmedRef.current) {
      exitArmedRef.current = true;
      setExitConfirmVisible(true);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitArmedRef.current = false;
        setExitConfirmVisible(false);
      }, 2500);
      window.history.pushState({ nawasenaSentinel: true }, '');
      return;
    }

    exitArmedRef.current = false;
    setExitConfirmVisible(false);
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    if (fromPopState) {
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const currentState = window.history.state as
      | { nawasenaGuard?: boolean; nawasenaSentinel?: boolean }
      | null;
    if (!currentState?.nawasenaGuard && !currentState?.nawasenaSentinel) {
      window.history.replaceState({ nawasenaGuard: true }, '');
      window.history.pushState({ nawasenaSentinel: true }, '');
    } else if (currentState?.nawasenaGuard) {
      window.history.pushState({ nawasenaSentinel: true }, '');
    }

    const handlePopState = () => {
      goBack(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [goBack]);

  const canStaffAccess = useCallback(
    (target: MenuScreen, cfg: StaffFeatureConfig = staffConfig): boolean => {
      if (ADMIN_ONLY_SCREENS.has(target)) return false;
      if (target === 'inventaris') return cfg.showInventaris;
      if (target === 'room_gi') return cfg.showRoomGi;
      if (target === 'opname') return cfg.showOpname;
      if (target === 'pengajuan') return cfg.showPengajuan;
      if (target === 'pengajuan_form') return cfg.allowStaffCreatePengajuan;
      return true;
    },
    [staffConfig]
  );

  const navigate = useCallback(
    (next: MenuScreen) => {
      if (isAdmin && next === 'pengajuan_form') {
        showFeedback('error', 'Menu Ajukan Barang hanya tersedia di menu Staff.');
        return;
      }

      if (!isAdmin && !canStaffAccess(next)) {
        showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
        return;
      }

      let resolvedNext: MenuScreen = next;
      if (next === 'cek_barang' || next === 'hasil_cek' || next === 'laporan') {
        setInitialRoomToCheck(null);
        setCekKamarInitialTab('laporan');
        resolvedNext = 'room_gi';
      } else if (next === 'data_kamar') {
        setInitialRoomToCheck(null);
        setCekKamarInitialTab('cek_kamar');
        resolvedNext = 'data_kamar';
      } else if (next === 'room_gi') {
        setCekKamarInitialTab('cek_kamar');
      }

      setFeedback(null);
      setMobileAdminMenuOpen(false);
      exitArmedRef.current = false;
      setExitConfirmVisible(false);

      if (resolvedNext === 'home') {
        setEditingInventaris(null);
        setDefaultInventarisRoom(undefined);
        setInitialRoomToCheck(null);
        navLoadIdRef.current += 1;
        setNavLoadingLabel(null);
        const rootStack: MenuScreen[] = ['home'];
        historyStackRef.current = rootStack;
        setHistoryStack(rootStack);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        void syncMenuFromApi('home');
        return;
      }

      const currentStack = historyStackRef.current;
      const currentScreen = currentStack[currentStack.length - 1];
      if (resolvedNext !== currentScreen) {
        const nextStack = [...currentStack, resolvedNext];
        historyStackRef.current = nextStack;
        setHistoryStack(nextStack);
      }

      if (
        !(window.history.state as { nawasenaSentinel?: boolean } | null)
          ?.nawasenaSentinel
      ) {
        window.history.pushState({ nawasenaSentinel: true }, '');
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });

      const loadId = ++navLoadIdRef.current;
      setNavLoadingLabel(SCREEN_LABELS[resolvedNext] || 'Halaman');
      void Promise.all([
        new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
        Promise.race([
          syncMenuFromApi(resolvedNext),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
        ]),
      ]).finally(() => {
        if (navLoadIdRef.current === loadId) {
          setNavLoadingLabel(null);
        }
      });
    },
    [canStaffAccess, isAdmin, showFeedback, syncMenuFromApi]
  );

  const prevScreen: MenuScreen =
    historyStack.length > 1 ? historyStack[historyStack.length - 2] : 'home';
  const backButtonLabel = `Kembali ke ${SCREEN_LABELS[prevScreen]}`;

  const handleUpdateAdminAuth = (next: AdminAuthConfig) => {
    setAdminAuth(next);
    saveAdminAuthConfig(next);
  };

  const handleUpdateStaffConfig = (next: StaffFeatureConfig) => {
    setStaffConfig(next);
    saveStaffFeatureConfig(next);
  };

  const handleToggleStaffFeature = useCallback(
    (key: keyof StaffFeatureConfig) => {
      const nextVal = !staffConfig[key];
      const next = { ...staffConfig, [key]: nextVal };
      setStaffConfig(next);
      saveStaffFeatureConfig(next);
      showFeedback(
        'success',
        nextVal
          ? 'Menu Ditampilkan di Mode Staff'
          : 'Menu Disembunyikan dari Mode Staff',
        'Pengaturan tampilan menu Staff langsung diterapkan.'
      );
    },
    [showFeedback, staffConfig]
  );

  const handleUpdateAppPrefs = (next: AppPreferences) => {
    setAppPrefs(next);
    saveAppPreferences(next);
  };

  const handleEnterAdminSuccess = (adminName?: string) => {
    setIsAdmin(true);
    setShowAdminModal(false);
    setShowStaffLoginModal(false);
    setShowStaffCheckPopup(false);
    if (screen === 'pengajuan_form') {
      const rootStack: MenuScreen[] = ['home'];
      historyStackRef.current = rootStack;
      setHistoryStack(rootStack);
    }
    const activeName = adminName || adminAuth.activeAdminName || 'Admin';
    showFeedback(
      'success',
      `Mode Admin Aktif (${activeName})`,
      'Akses penuh terbuka: Cek Kamar, Data Kamar, Stok Opname, List Pengajuan, Tarik & Upload Data, dan Pengaturan Akun.'
    );
  };

  const handleStaffLoginSuccess = (user: {
    id: string;
    name: string;
    code: string;
  }) => {
    const nextSession: StaffSession = {
      id: user.id,
      name: user.name,
      code: user.code,
      loggedInAt: todayISO(),
    };
    saveStaffSession(nextSession);
    setStaffSession(nextSession);
    setShowStaffLoginModal(false);
    setShowStaffCheckPopup(true);
    showFeedback(
      'success',
      'Login Staff Berhasil',
      `Selamat datang, ${nextSession.name} (${nextSession.code}). Silakan buka menu Cek Kamar.`
    );
  };

  const handleStaffLogout = () => {
    clearStaffSession();
    setStaffSession(null);
    setShowStaffLoginModal(true);
    setShowStaffCheckPopup(false);
    const rootStack: MenuScreen[] = ['home'];
    historyStackRef.current = rootStack;
    setHistoryStack(rootStack);
  };

  const handleExitAdmin = () => {
    setIsAdmin(false);
    setMobileAdminMenuOpen(false);
    setFeedback(null);
    if (!staffSession) {
      setShowStaffLoginModal(true);
      setShowStaffCheckPopup(false);
    } else {
      setShowStaffCheckPopup(true);
    }
    if (!canStaffAccess(screen)) {
      const rootStack: MenuScreen[] = ['home'];
      historyStackRef.current = rootStack;
      setHistoryStack(rootStack);
    }
  };

  // --- SIMPAN / EDIT / HAPUS BARANG PER KAMAR (LANGSUNG SYNC KE SPREADSHEET) ---
  const handleSaveInventarisImmediate = async (
    draft: Omit<InventarisItem, 'id' | 'nomor'> & {
      id?: string;
      nomor?: number;
    },
    options?: { stayOnScreen?: boolean }
  ) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    const roomClean = (draft.kelompok || '').trim();
    const itemClean = (draft.namaBarang || '').trim();
    if (!roomClean) {
      showFeedback('error', 'Ruangan wajib dipilih. Tidak ada barang tanpa kamar.');
      return;
    }
    if (!itemClean) {
      showFeedback('error', 'Nama Barang wajib diisi.');
      return;
    }

    const total =
      Math.max(0, Number(draft.baik || 0)) +
      Math.max(0, Number(draft.kurang || 0)) +
      Math.max(0, Number(draft.buruk || 0));

    let savedItem: InventarisItem | null = null;
    setState((prev) => {
      const existingById = draft.id
        ? prev.inventaris.find((i) => i.id === draft.id)
        : undefined;
      const existingByRoomItem = !existingById
        ? prev.inventaris.find(
            (i) =>
              normalizeTextKey(i.kelompok || '') === normalizeTextKey(roomClean) &&
              normalizeTextKey(i.namaBarang) === normalizeTextKey(itemClean)
          )
        : undefined;
      const target = existingById || existingByRoomItem;
      const nextNomor =
        target?.nomor ||
        draft.nomor ||
        (prev.inventaris.length > 0
          ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
          : 1);

      savedItem = {
        ...draft,
        id: target?.id || draft.id || `inv_${Date.now()}`,
        nomor: nextNomor,
        kelompok: roomClean,
        namaBarang: itemClean,
        stock: total,
        totalStock: total,
        baik: Math.max(0, Number(draft.baik || 0)),
        kurang: Math.max(0, Number(draft.kurang || 0)),
        buruk: Math.max(0, Number(draft.buruk || 0)),
        inspectionDate: draft.inspectionDate || todayISO(),
        _overwriteExisting: Boolean(target),
      };

      const nextList = target
        ? prev.inventaris.map((i) => (i.id === target.id ? savedItem! : i))
        : [...prev.inventaris, savedItem!];

      return {
        ...prev,
        inventaris: nextList,
        roomChecks: syncBaselineRoomChecks(nextList, prev.roomChecks),
        rooms: prev.rooms.some(
          (r) => normalizeTextKey(r) === normalizeTextKey(roomClean)
        )
          ? prev.rooms
          : [...prev.rooms, roomClean],
      };
    });

    if (savedItem) {
      const res = await postToAppsScript(state.appsScriptUrl, {
        action: 'addBarangBaru',
        item: savedItem,
        ...(savedItem as InventarisItem),
        customColumns: state.customColumns,
      });

      showFeedback(
        'success',
        res.synced
          ? 'Data Berhasil Disimpan ke Spreadsheet'
          : 'Data Barang Tersimpan di Aplikasi',
        `"${itemClean}" di ${roomClean} (Total ${total} unit) tersimpan sebagai Inventaris Awal & Cek Kamar Pertama di Inventaris Total/Global, Cek Kamar & Hasil Pengecekan Room GI.`
      );
    }

    setEditingInventaris(null);
    setDefaultInventarisRoom(undefined);
    if (!options?.stayOnScreen) {
      setHistoryStack((prev) => {
        const base =
          prev[prev.length - 1] === 'inventaris_form' ? prev.slice(0, -1) : prev;
        const prevTail = base[base.length - 1];
        const targetScreen: MenuScreen =
          prevTail === 'inventaris' || prevTail === 'room_gi'
            ? prevTail
            : 'data_kamar';
        const nextStack: MenuScreen[] =
          prevTail === targetScreen ? base : [...base, targetScreen];
        historyStackRef.current = nextStack;
        return nextStack;
      });
    }
  };

  const handleDeleteInventaris = async (item: InventarisItem) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    const roomKey = normalizeTextKey(item.kelompok || '');
    const itemKey = normalizeTextKey(item.namaBarang);

    setState((prev) => {
      const nextInventaris = prev.inventaris.filter(
        (i) =>
          !(
            i.id === item.id ||
            (normalizeTextKey(i.kelompok || '') === roomKey &&
              normalizeTextKey(i.namaBarang) === itemKey)
          )
      );
      const nextChecks = prev.roomChecks.map((chk) =>
        normalizeTextKey(chk.kamar) === roomKey
          ? {
              ...chk,
              items: (chk.items || []).filter(
                (it) => normalizeTextKey(it.barang) !== itemKey
              ),
            }
          : chk
      );
      return {
        ...prev,
        inventaris: nextInventaris,
        roomChecks: syncBaselineRoomChecks(nextInventaris, nextChecks),
      };
    });

    await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteBarang',
      kelompok: item.kelompok || '',
      namaBarang: item.namaBarang,
      nomor: item.nomor,
    });

    showFeedback(
      'success',
      'Barang Berhasil Dihapus',
      `"${item.namaBarang}" (${item.kelompok || '-'}) dihapus dan Data Global otomatis diperbarui.`
    );
  };

  const handleDeleteInventarisBatch = async (itemsToDelete: InventarisItem[]) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    if (itemsToDelete.length === 0) return;

    const idSet = new Set(itemsToDelete.map((it) => it.id));
    const keySet = new Set(
      itemsToDelete.map(
        (it) =>
          `${normalizeTextKey(it.kelompok || '')}__${normalizeTextKey(it.namaBarang)}`
      )
    );
    const roomItemMap = new Map<string, Set<string>>();
    itemsToDelete.forEach((it) => {
      const rk = normalizeTextKey(it.kelompok || '');
      const ik = normalizeTextKey(it.namaBarang);
      if (!roomItemMap.has(rk)) roomItemMap.set(rk, new Set());
      roomItemMap.get(rk)!.add(ik);
    });

    setState((prev) => {
      const nextInventaris = prev.inventaris.filter((i) => {
        if (idSet.has(i.id)) return false;
        const key = `${normalizeTextKey(i.kelompok || '')}__${normalizeTextKey(i.namaBarang)}`;
        return !keySet.has(key);
      });
      const nextChecks = prev.roomChecks.map((chk) => {
        const delSet = roomItemMap.get(normalizeTextKey(chk.kamar));
        if (!delSet) return chk;
        return {
          ...chk,
          items: (chk.items || []).filter(
            (it) => !delSet.has(normalizeTextKey(it.barang))
          ),
        };
      });
      return {
        ...prev,
        inventaris: nextInventaris,
        roomChecks: syncBaselineRoomChecks(nextInventaris, nextChecks),
      };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteBarangBatch',
      items: itemsToDelete.map((it) => ({
        kelompok: it.kelompok || '',
        namaBarang: it.namaBarang,
        nomor: it.nomor,
      })),
    });

    if (syncRes.synced) {
      showFeedback(
        'success',
        `${itemsToDelete.length} Barang Berhasil Dihapus`,
        'Data terpilih dihapus dari aplikasi & Spreadsheet, Inventaris Global otomatis diperbarui.'
      );
    } else {
      showFeedback(
        'error',
        `${itemsToDelete.length} Barang Dihapus Lokal — Gagal Sinkron`,
        syncRes.message || 'Periksa URL Apps Script atau koneksi internet.'
      );
    }
  };

  const handleAdjustOrDeleteBarang = async (params: AdjustOrDeleteBarangParams) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }

    const itemKey = normalizeTextKey(params.namaBarang);
    const roomKey = normalizeTextKey(params.ruangan);

    if (params.mode === 'hapus_total') {
      const removedTargets: Array<{ kelompok: string; namaBarang: string; nomor?: number }> = [];
      const effectiveRows = computeEffectiveRoomItems(state.inventaris, state.roomChecks);
      effectiveRows.forEach((row) => {
        if (normalizeTextKey(row.namaBarang) !== itemKey) return;
        if (!params.hapusSemuaKamar && normalizeTextKey(row.ruangan) !== roomKey) return;
        removedTargets.push({
          kelompok: row.ruangan,
          namaBarang: row.namaBarang,
          nomor: row.sourceItem?.nomor,
        });
      });

      setState((prev) => ({
        ...prev,
        inventaris: prev.inventaris.filter((i) => {
          if (normalizeTextKey(i.namaBarang) !== itemKey) return true;
          if (params.hapusSemuaKamar) return false;
          return normalizeTextKey(i.kelompok || '') !== roomKey;
        }),
        roomChecks: prev.roomChecks.map((chk) => {
          if (!params.hapusSemuaKamar && normalizeTextKey(chk.kamar) !== roomKey) {
            return chk;
          }
          return {
            ...chk,
            items: (chk.items || []).filter(
              (it) => normalizeTextKey(it.barang) !== itemKey
            ),
          };
        }),
      }));

      for (const target of removedTargets) {
        await postToAppsScript(state.appsScriptUrl, {
          action: 'deleteBarang',
          kelompok: target.kelompok,
          namaBarang: target.namaBarang,
          nomor: target.nomor,
        });
      }

      showFeedback(
        'success',
        'Barang Dihapus Total',
        params.hapusSemuaKamar
          ? `"${params.namaBarang}" dihapus total dari seluruh ruangan & Data Global.`
          : `"${params.namaBarang}" dihapus total dari ${params.ruangan} & Data Global.`
      );
      return;
    }

    const effective = computeEffectiveRoomItems(state.inventaris, state.roomChecks).find(
      (r) =>
        normalizeTextKey(r.ruangan) === roomKey &&
        normalizeTextKey(r.namaBarang) === itemKey
    );
    if (!effective) return;

    const nextBaik = Math.max(0, effective.baik - Math.max(0, params.kurangiBaik));
    const nextKurang = Math.max(0, effective.kurang - Math.max(0, params.kurangiKurang));
    const nextBuruk = Math.max(0, effective.buruk - Math.max(0, params.kurangiBuruk));
    const nextTotal = nextBaik + nextKurang + nextBuruk;
    const today = todayISO();

    let updatedItem: InventarisItem | null = null;
    setState((prev) => {
      const existing = prev.inventaris.find(
        (i) =>
          normalizeTextKey(i.kelompok || '') === roomKey &&
          normalizeTextKey(i.namaBarang) === itemKey
      );
      const nextNomor =
        existing?.nomor ||
        (prev.inventaris.length > 0
          ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
          : 1);

      updatedItem = {
        id: existing?.id || `inv_adj_${Date.now()}`,
        nomor: nextNomor,
        kelompok: effective.ruangan,
        inspectionDate: today,
        namaBarang: effective.namaBarang,
        stock: nextTotal,
        tanggalMasuk: existing?.tanggalMasuk || today,
        qtyIn: existing?.qtyIn ?? 0,
        tanggalKeluar: today,
        qtyOut:
          Number(existing?.qtyOut || 0) +
          Math.max(0, effective.total - nextTotal),
        baik: nextBaik,
        kurang: nextKurang,
        buruk: nextBuruk,
        totalStock: nextTotal,
        customValues: existing?.customValues || {},
        _overwriteExisting: Boolean(existing),
      };

      const nextInventaris = existing
        ? prev.inventaris.map((i) => (i.id === existing.id ? updatedItem! : i))
        : [...prev.inventaris, updatedItem!];

      const nextRoomChecks = prev.roomChecks.map((chk) => {
        if (normalizeTextKey(chk.kamar) !== roomKey) return chk;
        const chkDate = String(chk.tanggal || chk.periode || '').slice(0, 10);
        if (chkDate < effective.tanggalUpdate) return chk;
        return {
          ...chk,
          items: (chk.items || []).map((it) =>
            normalizeTextKey(it.barang) === itemKey
              ? {
                  ...it,
                  baik: nextBaik,
                  kurang: nextKurang,
                  buruk: nextBuruk,
                  qty: nextTotal,
                  kondisi:
                    nextBuruk > 0 ? 'Buruk' : nextKurang > 0 ? 'Kurang' : 'Baik',
                }
              : it
          ),
        };
      });

      return {
        ...prev,
        inventaris: nextInventaris,
        roomChecks: nextRoomChecks,
      };
    });

    if (updatedItem) {
      await postToAppsScript(state.appsScriptUrl, {
        action: 'addBarangBaru',
        item: updatedItem,
        ...(updatedItem as InventarisItem),
        customColumns: state.customColumns,
      });
    }

    showFeedback(
      'success',
      'Data Berhasil Disimpan ke Spreadsheet',
      `Jumlah "${effective.namaBarang}" di ${effective.ruangan} diperbarui menjadi ${nextTotal} unit (Baik: ${nextBaik}, Kurang: ${nextKurang}, Rusak: ${nextBuruk}).`
    );
  };

  // --- HELPER: UPLOAD INVENTARIS PER CHUNK DENGAN PROGRES REAL-TIME ---
  const uploadInventarisInChunks = async (
    roomsToEnsure: string[],
    itemsToUpload: InventarisItem[],
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<{ succeeded: number; failed: number; total: number; errorMessage?: string }> => {
    const total = itemsToUpload.length;
    if (total === 0) {
      const res = await postToAppsScript(state.appsScriptUrl, {
        action: 'importDataBatch',
        rooms: roomsToEnsure,
        inventaris: [],
        customColumns: state.customColumns,
      });
      return res.synced
        ? { succeeded: 0, failed: 0, total: 0 }
        : { succeeded: 0, failed: 1, total: 0, errorMessage: res.message };
    }

    const chunkSize = total <= 10 ? 1 : 5;
    let succeeded = 0;
    let failed = 0;
    let lastError: string | undefined;

    onProgress?.({
      current: 0,
      total,
      succeeded: 0,
      failed: 0,
      itemLabel: itemsToUpload[0]?.namaBarang || '',
    });

    for (let i = 0; i < total; i += chunkSize) {
      const chunk = itemsToUpload.slice(i, i + chunkSize);
      const isFirstChunk = i === 0;
      const isLastChunk = i + chunkSize >= total;
      const current = Math.min(i + chunk.length, total);

      const syncRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'importDataBatch',
        ...(isFirstChunk ? { rooms: roomsToEnsure } : {}),
        inventaris: chunk,
        customColumns: state.customColumns,
        skipPostSync: !isLastChunk,
      });

      if (syncRes.synced) {
        succeeded += chunk.length;
      } else {
        failed += chunk.length;
        lastError = syncRes.message || 'Gagal terhubung ke Google Spreadsheet.';
      }

      onProgress?.({
        current,
        total,
        succeeded,
        failed,
        itemLabel: chunk[chunk.length - 1]?.namaBarang || '',
        errorMessage: lastError,
      });
    }

    return { succeeded, failed, total, errorMessage: lastError };
  };

  // --- UPLOAD TEMPLATE EXCEL PER KAMAR ---
  const handleUploadRoomRows = async (
    roomName: string,
    rows: RoomTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: UploadProgressInfo) => void
  ) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    const cleanRoom = roomName.trim();
    if (!cleanRoom || rows.length === 0) return;

    const today = todayISO();

    if (uploadMode === 'ganti') {
      const clearRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'clearRoomData',
        roomName: cleanRoom,
      });
      if (!clearRes.synced) {
        showFeedback(
          'error',
          'Gagal Mengosongkan Kamar di Spreadsheet',
          clearRes.message || 'Periksa URL Apps Script atau koneksi internet.'
        );
      }
    }

    let createdOrUpdated: InventarisItem[] = [];

    setState((prev) => {
      const baseInventaris =
        uploadMode === 'ganti'
          ? prev.inventaris.filter(
              (it) =>
                normalizeTextKey(it.kelompok || '') !== normalizeTextKey(cleanRoom)
            )
          : [...prev.inventaris];

      let nextNomor =
        baseInventaris.length > 0
          ? Math.max(...baseInventaris.map((i) => i.nomor)) + 1
          : 1;

      const map = new Map<string, InventarisItem>(
        baseInventaris.map((it) => [
          `${normalizeTextKey(it.kelompok || '')}__${normalizeTextKey(it.namaBarang)}`,
          it,
        ])
      );

      const batch: InventarisItem[] = [];
      rows.forEach((r, idx) => {
        const total = Math.max(0, r.baik) + Math.max(0, r.kurang) + Math.max(0, r.buruk);
        const key = `${normalizeTextKey(cleanRoom)}__${normalizeTextKey(r.namaBarang)}`;
        const existing = map.get(key);
        const nextItem: InventarisItem = {
          id: existing?.id || `inv_xls_${Date.now()}_${idx}`,
          nomor: existing?.nomor || nextNomor++,
          kelompok: cleanRoom,
          inspectionDate: today,
          namaBarang: r.namaBarang.trim(),
          stock: total,
          tanggalMasuk: existing?.tanggalMasuk || today,
          qtyIn: existing?.qtyIn ?? 0,
          tanggalKeluar: existing?.tanggalKeluar || '',
          qtyOut: existing?.qtyOut ?? 0,
          baik: Math.max(0, r.baik),
          kurang: Math.max(0, r.kurang),
          buruk: Math.max(0, r.buruk),
          totalStock: total,
          customValues: existing?.customValues || {},
          _overwriteExisting: Boolean(existing),
        };
        map.set(key, nextItem);
        batch.push(nextItem);
      });

      createdOrUpdated = batch;

      const nextInventaris = Array.from(map.values());
      return {
        ...prev,
        rooms: prev.rooms.some(
          (r) => normalizeTextKey(r) === normalizeTextKey(cleanRoom)
        )
          ? prev.rooms
          : [...prev.rooms, cleanRoom],
        inventaris: nextInventaris,
        roomChecks: syncBaselineRoomChecks(nextInventaris, prev.roomChecks),
        lastSyncedAt: new Date().toISOString(),
      };
    });

    const uploadResult = await uploadInventarisInChunks(
      [cleanRoom],
      createdOrUpdated,
      onProgress
    );

    if (uploadResult.failed === 0 && uploadResult.total > 0) {
      showFeedback(
        'success',
        `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`,
        `Seluruh barang di "${cleanRoom}" (${
          uploadMode === 'ganti' ? 'Mode Ganti Data Kamar' : 'Mode Tambah'
        }) masuk ke Inventaris Total/Global, Cek Kamar (Data Awal) & Hasil Pengecekan Room GI.`
      );
    } else {
      showFeedback(
        'error',
        `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`,
        `Gagal mengirim ${uploadResult.failed} data ke Google Spreadsheet${
          uploadResult.errorMessage ? `: ${uploadResult.errorMessage}` : '.'
        } Data tetap tersimpan di aplikasi lokal.`
      );
    }
  };

  // --- SUBMIT CEK KAMAR LANGSUNG KE SPREADSHEET ---
  const handleSubmitRoomChecksImmediate = async (
    checks: RoomGICheck[]
  ): Promise<{ ok: boolean; error?: string }> => {
    if (checks.length === 0) {
      return { ok: false, error: 'Tidak ada data kamar untuk disimpan.' };
    }

    // Cegah Staff menimpa data yang sudah Disetujui Admin (terkunci)
    if (!isAdmin) {
      const lockedHit = checks.find((chk) =>
        state.roomChecks.some(
          (old) =>
            !isBaselineInventarisAwalCheck(old) &&
            normalizeTextKey(old.kamar) === normalizeTextKey(chk.kamar) &&
            (old.tanggal || old.periode).slice(0, 10) ===
              (chk.tanggal || chk.periode).slice(0, 10) &&
            (old.locked || old.approvalStatus === 'approved')
        )
      );
      if (lockedHit) {
        const msg = `Kamar "${lockedHit.kamar}" tanggal ${lockedHit.tanggal} sudah Disetujui Admin dan terkunci.`;
        showFeedback('error', 'Data Sudah Terkunci', msg);
        return { ok: false, error: msg };
      }
    }

    const activeActor = isAdmin
      ? adminAuth.activeAdminName || appPrefs.activeUserName || 'Admin Utama'
      : '';

    const normalizedChecks: RoomGICheck[] = checks.map((chk) => ({
      ...chk,
      approvalStatus: isAdmin ? 'approved' : 'pending',
      locked: isAdmin ? true : false,
      ...(isAdmin
        ? { approvedBy: activeActor, approvedAt: todayISO() }
        : {}),
    }));

    const syncedItems: InventarisItem[] = [];

    setState((prev) => {
      let nextInventaris = prev.inventaris;

      // Data Awal / Master inventaris hanya diubah langsung bila Admin yang menyimpan manual.
      // Cek dari Staff masuk ke roomChecks sebagai 'pending' untuk dicocokkan & di-approve Admin.
      if (isAdmin) {
        let nextNomor =
          prev.inventaris.length > 0
            ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
            : 1;

        const map = new Map<string, InventarisItem>(
          prev.inventaris.map((it) => [
            `${normalizeTextKey(it.kelompok || '')}__${normalizeTextKey(it.namaBarang)}`,
            it,
          ])
        );

        normalizedChecks.forEach((chk) => {
          const checkDate = (chk.tanggal || todayISO()).trim();
          chk.items.forEach((it, idx) => {
            const total =
              Math.max(0, Number(it.baik || 0)) +
              Math.max(0, Number(it.kurang || 0)) +
              Math.max(0, Number(it.buruk || 0));
            const key = `${normalizeTextKey(chk.kamar)}__${normalizeTextKey(it.barang)}`;
            const existing = map.get(key);

            if (existing || total > 0) {
              const itemObj: InventarisItem = {
                id: existing?.id || `inv_chk_${Date.now()}_${syncedItems.length}_${idx}`,
                nomor: existing?.nomor || nextNomor++,
                kelompok: chk.kamar,
                inspectionDate: checkDate,
                namaBarang: it.barang.trim(),
                stock: total,
                tanggalMasuk: existing?.tanggalMasuk || checkDate,
                qtyIn: existing?.qtyIn ?? 0,
                tanggalKeluar: existing?.tanggalKeluar || '',
                qtyOut: existing?.qtyOut ?? 0,
                baik: Math.max(0, Number(it.baik || 0)),
                kurang: Math.max(0, Number(it.kurang || 0)),
                buruk: Math.max(0, Number(it.buruk || 0)),
                totalStock: total,
                customValues: existing?.customValues || {},
                _overwriteExisting: Boolean(existing),
              };
              map.set(key, itemObj);
              syncedItems.push(itemObj);
            }
          });
        });

        nextInventaris = Array.from(map.values());
      }

      const incomingKeys = new Set(
        normalizedChecks.map(
          (c) =>
            `${normalizeTextKey(c.kamar)}__${c.periode.trim()}__${normalizeTextKey(
              c.petugas || ''
            )}`
        )
      );

      const filteredExisting = prev.roomChecks.filter(
        (old) =>
          !incomingKeys.has(
            `${normalizeTextKey(old.kamar)}__${old.periode.trim()}__${normalizeTextKey(
              old.petugas || ''
            )}`
          )
      );

      return {
        ...prev,
        roomChecks: [...normalizedChecks, ...filteredExisting],
        inventaris: nextInventaris,
        lastSyncedAt: new Date().toISOString(),
      };
    });

    let allSynced = false;
    const batchRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      rooms: normalizedChecks.map((c) => c.kamar),
      roomChecks: normalizedChecks,
      ...(isAdmin && syncedItems.length > 0 ? { inventaris: syncedItems } : {}),
      saveToDrive: true,
      customColumns: state.customColumns,
    });

    if (batchRes.synced) {
      allSynced = true;
    } else {
      let okCount = 0;
      for (const chk of normalizedChecks) {
        const res = await postToAppsScript(state.appsScriptUrl, {
          action: 'addCekKamar',
          check: chk,
          ...chk,
        });
        if (res.synced) okCount++;
      }
      if (isAdmin && syncedItems.length > 0) {
        for (const item of syncedItems) {
          await postToAppsScript(state.appsScriptUrl, {
            action: 'addBarangBaru',
            item,
            ...item,
            customColumns: state.customColumns,
          });
        }
      }
      allSynced = okCount === normalizedChecks.length;
    }

    const roomListLabel = normalizedChecks.map((c) => c.kamar).join(', ');
    if (allSynced) {
      showFeedback(
        'success',
        'Data Berhasil Disimpan ke Spreadsheet',
        isAdmin
          ? `Hasil cek (${roomListLabel}) diperbarui dan disetujui.`
          : `Hasil cek (${roomListLabel}) masuk ke Spreadsheet & Sistem Admin dengan status "Menunggu Verifikasi Admin".`
      );
      return { ok: true };
    }

    showFeedback(
      'error',
      'Tersimpan Lokal — Gagal Terhubung ke Spreadsheet',
      `Hasil cek (${roomListLabel}) tetap tersimpan di aplikasi dan kartu sudah BIRU. Periksa URL Apps Script atau koneksi internet.`
    );
    return { ok: true };
  };

  // --- TARIK DATA KAMAR INI KE SPREADSHEET (ADMIN) ---
  const handlePushRoomToSheet = async (
    roomName: string,
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdmin) {
      return { ok: false, error: 'Akses Ditolak, Hanya untuk Admin.' };
    }
    const cleanRoom = roomName.trim();
    if (!cleanRoom) {
      return { ok: false, error: 'Pilih kamar terlebih dahulu.' };
    }
    const roomItems = state.inventaris.filter(
      (it) => normalizeTextKey(it.kelompok || '') === normalizeTextKey(cleanRoom)
    );
    const uploadResult = await uploadInventarisInChunks(
      [cleanRoom],
      roomItems,
      onProgress
    );
    if (uploadResult.failed === 0) {
      showFeedback(
        'success',
        roomItems.length > 0
          ? `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`
          : `Kamar "${cleanRoom}" Berhasil Didaftarkan`,
        `Data "${cleanRoom}" berhasil dikirim ke Google Spreadsheet.`
      );
      return { ok: true };
    }
    const errMsg =
      uploadResult.errorMessage || 'Gagal terhubung ke Google Spreadsheet.';
    showFeedback(
      'error',
      `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`,
      `Gagal mengirim ${uploadResult.failed} data "${cleanRoom}": ${errMsg}`
    );
    return { ok: false, error: errMsg };
  };

  // --- UPLOAD TEMPLATE EXCEL SELURUH KAMAR (ADMIN) ---
  const handleUploadAllRoomsRows = async (
    rows: AllRoomsTemplateRow[],
    uploadMode: 'tambah' | 'ganti',
    onProgress?: (info: UploadProgressInfo) => void
  ) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    if (rows.length === 0) return;

    const today = todayISO();
    const uploadedRoomNames: string[] = [];
    const uploadedRoomKeys = new Set<string>();
    rows.forEach((r) => {
      const clean = r.ruangan.trim();
      const key = normalizeTextKey(clean);
      if (clean && !uploadedRoomKeys.has(key)) {
        uploadedRoomKeys.add(key);
        uploadedRoomNames.push(clean);
      }
    });

    if (uploadMode === 'ganti') {
      for (const rn of uploadedRoomNames) {
        await postToAppsScript(state.appsScriptUrl, {
          action: 'clearRoomData',
          roomName: rn,
        });
      }
    }

    let createdOrUpdated: InventarisItem[] = [];

    setState((prev) => {
      const baseInventaris =
        uploadMode === 'ganti'
          ? prev.inventaris.filter(
              (it) => !uploadedRoomKeys.has(normalizeTextKey(it.kelompok || ''))
            )
          : [...prev.inventaris];

      let nextNomor =
        baseInventaris.length > 0
          ? Math.max(...baseInventaris.map((i) => i.nomor)) + 1
          : 1;

      const map = new Map<string, InventarisItem>(
        baseInventaris.map((it) => [
          `${normalizeTextKey(it.kelompok || '')}__${normalizeTextKey(it.namaBarang)}`,
          it,
        ])
      );

      const batch: InventarisItem[] = [];
      rows.forEach((r, idx) => {
        const cleanRoom = r.ruangan.trim();
        const cleanName = r.namaBarang.trim();
        if (!cleanRoom || !cleanName) return;
        const b = Math.max(0, Number(r.baik || 0));
        const k = Math.max(0, Number(r.kurang || 0));
        const br = Math.max(0, Number(r.buruk || 0));
        const total = b + k + br;
        const key = `${normalizeTextKey(cleanRoom)}__${normalizeTextKey(cleanName)}`;
        const existing = map.get(key);
        const nextItem: InventarisItem = {
          id: existing?.id || `inv_all_${Date.now()}_${idx}`,
          nomor: existing?.nomor || nextNomor++,
          kelompok: cleanRoom,
          inspectionDate: today,
          namaBarang: cleanName,
          stock: total,
          tanggalMasuk: existing?.tanggalMasuk || today,
          qtyIn: existing?.qtyIn ?? 0,
          tanggalKeluar: existing?.tanggalKeluar || '',
          qtyOut: existing?.qtyOut ?? 0,
          baik: b,
          kurang: k,
          buruk: br,
          totalStock: total,
          customValues: existing?.customValues || {},
          _overwriteExisting: Boolean(existing),
        };
        map.set(key, nextItem);
        batch.push(nextItem);
      });

      createdOrUpdated = batch;

      const nextRooms = [...prev.rooms];
      uploadedRoomNames.forEach((rn) => {
        if (!nextRooms.some((r) => normalizeTextKey(r) === normalizeTextKey(rn))) {
          nextRooms.push(rn);
        }
      });

      const nextInventaris = Array.from(map.values());
      return {
        ...prev,
        rooms: nextRooms,
        inventaris: nextInventaris,
        roomChecks: syncBaselineRoomChecks(nextInventaris, prev.roomChecks),
        lastSyncedAt: new Date().toISOString(),
      };
    });

    const uploadResult = await uploadInventarisInChunks(
      uploadedRoomNames,
      createdOrUpdated,
      onProgress
    );

    if (uploadResult.failed === 0 && uploadResult.total > 0) {
      showFeedback(
        'success',
        `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`,
        `${uploadedRoomNames.length} kamar berhasil masuk ke Inventaris Total/Global, Cek Kamar (Data Awal) & Hasil Pengecekan Room GI${
          uploadMode === 'ganti' ? ' (Mode Ganti Data Kamar).' : ' (Mode Tambah).'
        }`
      );
    } else {
      showFeedback(
        'error',
        `${uploadResult.succeeded} data dari ${uploadResult.total} data terupload`,
        `Gagal mengirim ${uploadResult.failed} data ke Google Spreadsheet${
          uploadResult.errorMessage ? `: ${uploadResult.errorMessage}` : '.'
        } Data tetap tersimpan di aplikasi lokal.`
      );
    }
  };

  // --- ADMIN APPROVE / CATATAN RAPAT PENGECEKAN KAMAR ---
  const handleApproveRoomCheck = async (
    check: RoomGICheck,
    options: {
      status: 'approved' | 'needs_review' | 'rejected';
      note?: string;
      syncMaster?: boolean;
      decision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected';
      lock?: boolean;
    }
  ) => {
    if (!isAdmin) return;
    if (check.locked || check.approvalStatus === 'approved') {
      showFeedback(
        'error',
        'Data Sudah Terkunci',
        `Kamar "${check.kamar}" sudah Disetujui Admin dan tidak dapat diubah lagi.`
      );
      return;
    }
    if (options.status === 'rejected' && !(options.note || '').trim()) {
      showFeedback(
        'error',
        'Alasan Wajib Diisi',
        'Isi Alasan Tidak ACC sebelum menekan [TIDAK ACC].'
      );
      return;
    }
    const approver =
      adminAuth.activeAdminName || appPrefs.activeUserName || 'Admin Utama';
    const nowDate = todayISO();
    const shouldLock = Boolean(options.lock || options.status === 'approved');

    const updatedCheck: RoomGICheck = {
      ...check,
      approvalStatus: options.status,
      approvalDecision: options.decision || (options.status === 'rejected' ? 'rejected' : check.approvalDecision),
      locked: shouldLock,
      approvalNote:
        options.note !== undefined ? options.note : check.approvalNote || '',
      approvedBy:
        options.status === 'approved' || options.status === 'rejected'
          ? approver
          : check.approvedBy,
      approvedAt:
        options.status === 'approved' || options.status === 'rejected'
          ? nowDate
          : check.approvedAt,
    };

    const syncedItems: InventarisItem[] = [];

    setState((prev) => {
      const nextChecks = prev.roomChecks.map((c) =>
        c.id === check.id ? updatedCheck : c
      );

      let nextInventaris = prev.inventaris;
      if (options.status === 'approved' && options.syncMaster) {
        let nextNomor =
          prev.inventaris.length > 0
            ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
            : 1;
        const map = new Map<string, InventarisItem>(
          prev.inventaris.map((it) => [
            `${normalizeTextKey(it.kelompok || '')}__${normalizeTextKey(it.namaBarang)}`,
            it,
          ])
        );
        const checkDate = (check.tanggal || nowDate).trim();
        (check.items || []).forEach((it, idx) => {
          const total =
            Math.max(0, Number(it.baik || 0)) +
            Math.max(0, Number(it.kurang || 0)) +
            Math.max(0, Number(it.buruk || 0));
          const key = `${normalizeTextKey(check.kamar)}__${normalizeTextKey(it.barang)}`;
          const existing = map.get(key);
          if (existing || total > 0) {
            const itemObj: InventarisItem = {
              id: existing?.id || `inv_acc_${Date.now()}_${idx}`,
              nomor: existing?.nomor || nextNomor++,
              kelompok: check.kamar,
              inspectionDate: checkDate,
              namaBarang: it.barang.trim(),
              stock: total,
              tanggalMasuk: existing?.tanggalMasuk || checkDate,
              qtyIn: existing?.qtyIn ?? 0,
              tanggalKeluar: existing?.tanggalKeluar || '',
              qtyOut: existing?.qtyOut ?? 0,
              baik: Math.max(0, Number(it.baik || 0)),
              kurang: Math.max(0, Number(it.kurang || 0)),
              buruk: Math.max(0, Number(it.buruk || 0)),
              totalStock: total,
              customValues: existing?.customValues || {},
              _overwriteExisting: Boolean(existing),
            };
            map.set(key, itemObj);
            syncedItems.push(itemObj);
          }
        });
        nextInventaris = Array.from(map.values());
      }

      return {
        ...prev,
        roomChecks: nextChecks,
        inventaris: nextInventaris,
        lastSyncedAt: new Date().toISOString(),
      };
    });

    await postToAppsScript(state.appsScriptUrl, {
      action: 'addCekKamar',
      check: updatedCheck,
      ...updatedCheck,
    });

    if (options.status === 'approved' && options.syncMaster && syncedItems.length > 0) {
      for (const item of syncedItems) {
        await postToAppsScript(state.appsScriptUrl, {
          action: 'addBarangBaru',
          item,
          ...item,
          customColumns: state.customColumns,
        });
      }
    }

    const decisionMsg =
      options.decision === 'accepted_staff'
        ? 'Keputusan: Terima Data Staff. Data Kamar diperbarui, masuk Inventaris Global & dikunci.'
        : options.decision === 'kept_admin'
        ? 'Keputusan: Tetap Pakai Data Admin. Data dikunci.'
        : options.status === 'rejected'
        ? 'Data TIDAK masuk Inventaris Global & otomatis tercatat di Laporan Kekurangan / Kelebihan Mingguan.'
        : 'BALANCE / SAMA — Disetujui Admin, dikunci & masuk Inventaris Global.';

    showFeedback(
      'success',
      options.status === 'approved'
        ? `Disetujui Admin (ACC): "${check.kamar}"`
        : options.status === 'rejected'
        ? `Tidak ACC: "${check.kamar}"`
        : `Catatan Rapat "${check.kamar}" Disimpan`,
      options.status === 'approved' || options.status === 'rejected'
        ? decisionMsg
        : 'Kamar ditandai Perlu Rapat Penggalian Informasi hingga masalah selesai dan di-ACC.'
    );
  };

  // --- ADMIN EDIT DATA TIDAK BALANCE (UPDATE IN-PLACE, NO DUPLICATE) ---
  const handleAdminEditBalanceRow = async (
    payload: AdminEditBalancePayload
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdmin) {
      return { ok: false, error: 'Akses Ditolak, Hanya untuk Admin.' };
    }
    const targetCheck = state.roomChecks.find((c) => c.id === payload.checkId);
    if (targetCheck && (targetCheck.locked || targetCheck.approvalStatus === 'approved')) {
      return {
        ok: false,
        error: 'Data kamar ini sudah Disetujui Admin dan terkunci.',
      };
    }

    const total =
      Math.max(0, payload.hasilBaik) +
      Math.max(0, payload.hasilKurang) +
      Math.max(0, payload.hasilBuruk);
    const roomKey = normalizeTextKey(payload.ruangan);
    const itemKey = normalizeTextKey(payload.namaBarang);

    let updatedInv: InventarisItem | null = null;

    setState((prev) => {
      const nextRoomChecks = prev.roomChecks.map((chk) => {
        const sameCheck =
          chk.id === payload.checkId ||
          (normalizeTextKey(chk.kamar) === roomKey &&
            String(chk.tanggal || chk.periode || '').slice(0, 10) === payload.tanggal &&
            normalizeTextKey(chk.petugas) === normalizeTextKey(payload.namaPJ));
        if (!sameCheck) return chk;

        const updatedItems = (chk.items || []).map((it, idx) => {
          const isMatch =
            normalizeTextKey(it.barang) === itemKey &&
            (idx === payload.itemIndex || payload.checkId !== chk.id);
          if (!isMatch) return it;
          return {
            ...it,
            baik: payload.hasilBaik,
            kurang: payload.hasilKurang,
            buruk: payload.hasilBuruk,
            qty: total,
            kondisi:
              payload.hasilBuruk > 0
                ? ('Buruk' as const)
                : payload.hasilKurang > 0
                ? ('Kurang' as const)
                : ('Baik' as const),
            editedBy: payload.editedBy,
            editedAt: payload.editedAt,
            editReason: payload.editReason,
          };
        });

        return {
          ...chk,
          bersih: payload.bersih,
          rapi: payload.rapi,
          dilarang: payload.dilarang,
          keteranganKamar: payload.catatan,
          editedBy: payload.editedBy,
          editedAt: payload.editedAt,
          editReason: payload.editReason,
          items: updatedItems,
        };
      });

      const existingInv = prev.inventaris.find(
        (i) =>
          normalizeTextKey(i.kelompok || '') === roomKey &&
          normalizeTextKey(i.namaBarang) === itemKey
      );
      const nextNomor =
        existingInv?.nomor ||
        (prev.inventaris.length > 0
          ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
          : 1);

      updatedInv = {
        id: existingInv?.id || `inv_ed_${Date.now()}`,
        nomor: nextNomor,
        kelompok: payload.ruangan,
        inspectionDate: payload.tanggal || todayISO(),
        namaBarang: payload.namaBarang,
        stock: total,
        tanggalMasuk: existingInv?.tanggalMasuk || payload.tanggal || todayISO(),
        qtyIn: existingInv?.qtyIn ?? 0,
        tanggalKeluar: existingInv?.tanggalKeluar || '',
        qtyOut: existingInv?.qtyOut ?? 0,
        baik: payload.hasilBaik,
        kurang: payload.hasilKurang,
        buruk: payload.hasilBuruk,
        totalStock: total,
        customValues: existingInv?.customValues || {},
        _overwriteExisting: Boolean(existingInv),
      };

      const nextInventaris = existingInv
        ? prev.inventaris.map((i) => (i.id === existingInv.id ? updatedInv! : i))
        : [...prev.inventaris, updatedInv!];

      return {
        ...prev,
        roomChecks: nextRoomChecks,
        inventaris: nextInventaris,
        lastSyncedAt: new Date().toISOString(),
      };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'editCekKamarRow',
      ...payload,
      customColumns: state.customColumns,
    });

    showFeedback(
      'success',
      syncRes.synced
        ? 'Perbaikan Balance Disimpan ke Spreadsheet'
        : 'Perbaikan Balance Disimpan',
      `"${payload.namaBarang}" di ${payload.ruangan} diperbarui oleh ${payload.editedBy} (${payload.editReason}).`
    );

    return { ok: true };
  };

  // --- KOLOM & RUANGAN BARU (KHUSUS ADMIN) ---
  const handleSaveNewColumn = async (
    label: string,
    target: 'inventaris' | 'pengajuan'
  ) => {
    if (!isAdmin) return;
    const col: CustomColumn = {
      id: `col_${Date.now()}`,
      label,
      target,
    };
    setState((prev) => ({
      ...prev,
      customColumns: [...prev.customColumns, col],
    }));
    setShowAddColumnModal(false);

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addKolomBaru',
      column: col,
      label: col.label,
      target: col.target,
    });

    showFeedback(
      'success',
      'Kolom Baru Tersimpan',
      syncRes.synced
        ? `Kolom "${label}" ditambahkan di aplikasi & Google Spreadsheet.`
        : `Kolom "${label}" ditambahkan di aplikasi.`
    );
  };

  const handleSyncFromSheet = useCallback(
    async (withFeedback = false): Promise<boolean> => {
      if (!isAdmin) {
        showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
        return false;
      }
      const res = await pullFromAppsScript(state.appsScriptUrl);
      if (res.ok && res.data) {
        applyRemoteData(res.data);
        if (withFeedback) {
          showFeedback(
            'success',
            'Data Tersinkron dari Spreadsheet',
            'Seluruh data kamar, inventaris, hasil cek, pengajuan, dan stok opname berhasil dimuat ulang.'
          );
        }
        return true;
      }
      if (withFeedback) {
        showFeedback(
          'error',
          'Belum Dapat Menyinkronkan dengan Spreadsheet',
          res.error ||
            'Pastikan koneksi internet aktif dan URL Apps Script sudah ter-deploy.'
        );
      }
      return false;
    },
    [applyRemoteData, isAdmin, showFeedback, state.appsScriptUrl]
  );

  const handlePushAllToSheet = async () => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    const res = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      rooms: state.rooms,
      inventaris: state.inventaris,
      roomChecks: state.roomChecks,
      pengajuan: state.pengajuan,
      opnameEntries: state.opnameEntries,
      customColumns: state.customColumns,
    });

    if (res.synced) {
      showFeedback(
        'success',
        'Data Berhasil Disimpan ke Spreadsheet',
        `Seluruh ${state.rooms.length} ruangan & ${state.inventaris.length} data barang kamar berhasil dikirim ke Google Spreadsheet.`
      );
    } else {
      showFeedback(
        'error',
        'Gagal Mengirim ke Spreadsheet',
        res.message || 'Periksa koneksi internet dan URL Apps Script di Pengaturan.'
      );
    }
  };

  const handleSaveNewRoom = async (
    roomName: string,
    initialItems?: InitialRoomItemInput[]
  ) => {
    if (!isAdmin) return;
    if (
      state.rooms.some(
        (r) => normalizeTextKey(r) === normalizeTextKey(roomName)
      )
    ) {
      showFeedback(
        'error',
        `Ruangan "${roomName}" sudah ada di daftar.`,
        'Silakan gunakan nama ruangan lain.'
      );
      return;
    }

    const baseNomor =
      state.inventaris.length > 0
        ? Math.max(...state.inventaris.map((i) => i.nomor)) + 1
        : 1;
    const today = todayISO();
    const createdItems: InventarisItem[] = (initialItems || []).map(
      (it, idx) => {
        const total =
          Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0);
        return {
          id: `inv_rm_${Date.now()}_${idx}`,
          nomor: baseNomor + idx,
          kelompok: roomName,
          inspectionDate: today,
          namaBarang: it.namaBarang.trim(),
          stock: total,
          tanggalMasuk: today,
          qtyIn: 0,
          tanggalKeluar: '',
          qtyOut: 0,
          baik: Number(it.baik || 0),
          kurang: Number(it.kurang || 0),
          buruk: Number(it.buruk || 0),
          totalStock: total,
          customValues: {},
        };
      }
    );

    setState((prev) => ({
      ...prev,
      rooms: [...prev.rooms, roomName],
      inventaris:
        createdItems.length > 0
          ? [...prev.inventaris, ...createdItems]
          : prev.inventaris,
    }));
    setShowAddRoomModal(false);

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addRuanganBaru',
      roomName,
      namaRuangan: roomName,
    });

    if (createdItems.length > 0) {
      await postToAppsScript(state.appsScriptUrl, {
        action: 'importDataBatch',
        rooms: [roomName],
        inventaris: createdItems,
        customColumns: state.customColumns,
      });
    }

    showFeedback(
      'success',
      syncRes.synced
        ? 'Ruangan Baru Tersimpan ke Spreadsheet'
        : 'Ruangan Baru Ditambahkan',
      `Ruangan "${roomName}"${
        createdItems.length > 0 ? ` beserta ${createdItems.length} barang` : ''
      } siap dicek.`
    );
  };

  const handleRenameRoom = async (oldName: string, newName: string) => {
    if (!isAdmin) return;
    const oldClean = oldName.trim();
    const newClean = newName.trim();
    if (!oldClean || !newClean || oldClean === newClean) return;

    const duplicate = state.rooms.some(
      (r) =>
        normalizeTextKey(r) === normalizeTextKey(newClean) &&
        normalizeTextKey(r) !== normalizeTextKey(oldClean)
    );
    if (duplicate) {
      showFeedback('error', `Ruangan "${newClean}" sudah ada.`);
      return;
    }

    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        normalizeTextKey(r) === normalizeTextKey(oldClean) ? newClean : r
      ),
      inventaris: prev.inventaris.map((it) =>
        normalizeTextKey(it.kelompok || '') === normalizeTextKey(oldClean)
          ? { ...it, kelompok: newClean }
          : it
      ),
      roomChecks: prev.roomChecks.map((chk) =>
        normalizeTextKey(chk.kamar) === normalizeTextKey(oldClean)
          ? { ...chk, kamar: newClean }
          : chk
      ),
    }));

    const session = loadDailyCekSession();
    const nextDrafts = { ...session.drafts };
    if (nextDrafts[oldClean]) {
      nextDrafts[newClean] = { ...nextDrafts[oldClean], kamar: newClean };
      delete nextDrafts[oldClean];
    }
    saveDailyCekSession({
      ...session,
      drafts: nextDrafts,
      skippedRooms: session.skippedRooms.map((r) =>
        normalizeTextKey(r) === normalizeTextKey(oldClean) ? newClean : r
      ),
      sentRooms: session.sentRooms.map((r) =>
        normalizeTextKey(r) === normalizeTextKey(oldClean) ? newClean : r
      ),
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'renameRuangan',
      oldName: oldClean,
      newName: newClean,
    });

    showFeedback(
      'success',
      'Nama Ruangan Diubah',
      syncRes.synced
        ? `Ruangan "${oldClean}" diubah menjadi "${newClean}" di aplikasi & Spreadsheet.`
        : `Ruangan "${oldClean}" diubah menjadi "${newClean}".`
    );
  };

  const handleDeleteRoom = async (roomName: string) => {
    if (!isAdmin) return;
    const target = roomName.trim();
    if (!target) return;

    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.filter(
        (r) => normalizeTextKey(r) !== normalizeTextKey(target)
      ),
      inventaris: prev.inventaris.filter(
        (it) => normalizeTextKey(it.kelompok || '') !== normalizeTextKey(target)
      ),
      roomChecks: prev.roomChecks.filter(
        (chk) => normalizeTextKey(chk.kamar) !== normalizeTextKey(target)
      ),
    }));

    const session = loadDailyCekSession();
    const nextDrafts = { ...session.drafts };
    delete nextDrafts[target];
    saveDailyCekSession({
      ...session,
      drafts: nextDrafts,
      skippedRooms: session.skippedRooms.filter(
        (r) => normalizeTextKey(r) !== normalizeTextKey(target)
      ),
      sentRooms: session.sentRooms.filter(
        (r) => normalizeTextKey(r) !== normalizeTextKey(target)
      ),
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteRuangan',
      roomName: target,
    });

    showFeedback(
      'success',
      'Ruangan Dihapus',
      syncRes.synced
        ? `Ruangan "${target}" dihapus dari aplikasi & Spreadsheet.`
        : `Ruangan "${target}" dihapus dari daftar kamar.`
    );
  };

  const handleDeleteRoomsBatch = async (roomNames: string[]) => {
    if (!isAdmin) {
      showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
      return;
    }
    const cleanNames = Array.from(
      new Set(roomNames.map((n) => n.trim()).filter(Boolean))
    );
    if (cleanNames.length === 0) return;

    const targetKeys = new Set(cleanNames.map((n) => normalizeTextKey(n)));

    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.filter((r) => !targetKeys.has(normalizeTextKey(r))),
      inventaris: prev.inventaris.filter(
        (it) => !targetKeys.has(normalizeTextKey(it.kelompok || ''))
      ),
      roomChecks: prev.roomChecks.filter(
        (chk) => !targetKeys.has(normalizeTextKey(chk.kamar))
      ),
    }));

    const session = loadDailyCekSession();
    const nextDrafts = { ...session.drafts };
    Object.keys(nextDrafts).forEach((k) => {
      if (targetKeys.has(normalizeTextKey(k))) {
        delete nextDrafts[k];
      }
    });
    saveDailyCekSession({
      ...session,
      drafts: nextDrafts,
      skippedRooms: session.skippedRooms.filter(
        (r) => !targetKeys.has(normalizeTextKey(r))
      ),
      sentRooms: session.sentRooms.filter(
        (r) => !targetKeys.has(normalizeTextKey(r))
      ),
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteRuanganBatch',
      roomNames: cleanNames,
    });

    if (syncRes.synced) {
      showFeedback(
        'success',
        `${cleanNames.length} Kamar Berhasil Dihapus`,
        `Kamar (${cleanNames.join(', ')}) dan isinya dihapus dari aplikasi & Spreadsheet.`
      );
    } else {
      showFeedback(
        'error',
        `${cleanNames.length} Kamar Dihapus Lokal — Gagal Sinkron`,
        syncRes.message || 'Periksa URL Apps Script atau koneksi internet.'
      );
    }
  };

  const handleQuickSaveRoomOrInventarisItem = async (
    roomName: string,
    draft: Omit<InventarisItem, 'id' | 'nomor'>,
    _alsoToInventaris = true
  ) => {
    await handleSaveInventarisImmediate({ ...draft, kelompok: roomName });
  };

  // --- PENGAJUAN (AJUKAN BARANG) ---
  const existingItemNames = useMemo(() => {
    const seen = new Map<string, string>();
    const pushName = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    };
    state.inventaris.forEach((it) => pushName(it.namaBarang));
    state.roomChecks.forEach((chk) =>
      chk.items.forEach((it) => pushName(it.barang))
    );
    state.pengajuan.forEach((p) => pushName(p.namaBarang));
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [state.inventaris, state.roomChecks, state.pengajuan]);

  const handleSubmitPengajuanBatch = async (
    itemsToSubmit: PengajuanItem[]
  ): Promise<boolean> => {
    if (!itemsToSubmit || itemsToSubmit.length === 0) return false;
    const syncedItems: PengajuanItem[] = [];
    let lastError = '';

    for (const item of itemsToSubmit) {
      const { fotoBarang, fotoShopee, fotoNota, ...metaWithoutPhotos } = item;
      const syncRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'addPengajuan',
        item: {
          ...metaWithoutPhotos,
          tanggalPengajuan: item.tanggal,
          namaPetugas: item.namaPengaju || '',
        },
        ...metaWithoutPhotos,
        tanggalPengajuan: item.tanggal,
        namaPetugas: item.namaPengaju || '',
        fotoBarangBase64: fotoBarang,
        fotoShopeeBase64: fotoShopee,
        fotoNotaBase64: fotoNota,
        customColumns: state.customColumns,
      });

      if (!syncRes.synced) {
        lastError =
          syncRes.message ||
          'Gagal mengunggah usulan barang ke Google Spreadsheet & Drive.';
        break;
      }

      addOwnedPengajuanId(item.id);
      setOwnedPengajuanIds((prev) =>
        prev.includes(item.id) ? prev : [...prev, item.id]
      );

      syncedItems.push({
        ...item,
        fotoBarang:
          typeof syncRes.data?.fotoBarangUrl === 'string' &&
          syncRes.data.fotoBarangUrl
            ? syncRes.data.fotoBarangUrl
            : item.fotoBarang,
        fotoShopee:
          typeof syncRes.data?.fotoShopeeUrl === 'string' &&
          syncRes.data.fotoShopeeUrl
            ? syncRes.data.fotoShopeeUrl
            : item.fotoShopee,
        fotoNota:
          typeof syncRes.data?.fotoNotaUrl === 'string' &&
          syncRes.data.fotoNotaUrl
            ? syncRes.data.fotoNotaUrl
            : item.fotoNota,
      });
    }

    if (syncedItems.length > 0) {
      setState((prev) => ({
        ...prev,
        pengajuan: [...syncedItems, ...prev.pengajuan],
      }));
    }

    if (syncedItems.length === itemsToSubmit.length) {
      setHistoryStack((prev) => {
        const base =
          prev[prev.length - 1] === 'pengajuan_form' ? prev.slice(0, -1) : prev;
        const nextStack: MenuScreen[] =
          base[base.length - 1] === 'pengajuan' ? base : [...base, 'pengajuan'];
        historyStackRef.current = nextStack;
        return nextStack;
      });
      showFeedback(
        'success',
        'Usulan Berhasil Disimpan ke Spreadsheet',
        `${syncedItems.length} barang telah diunggah ke Sheet "Pengajuan Barang" dan Google Drive.`
      );
      return true;
    }

    showFeedback(
      'error',
      'Gagal Menyimpan Usulan ke Spreadsheet',
      lastError || 'Periksa koneksi internet atau URL Apps Script lalu coba lagi.'
    );
    return false;
  };

  const handleRemovePengajuanDraft = (itemId: string) => {
    setPengajuanDrafts((prev) => prev.filter((p) => p.id !== itemId));
    showFeedback('success', 'Draft Pengajuan Dihapus');
  };

  const handleUploadPengajuanDrafts = async (): Promise<boolean> => {
    if (pengajuanDrafts.length === 0) return false;
    const syncedItems: PengajuanItem[] = [];
    const failedItems: PengajuanItem[] = [];

    for (const item of pengajuanDrafts) {
      const { fotoBarang, fotoShopee, fotoNota, ...metaWithoutPhotos } = item;
      const syncRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'addPengajuan',
        item: {
          ...metaWithoutPhotos,
          tanggalPengajuan: item.tanggal,
          namaPetugas: item.namaPengaju || '',
        },
        ...metaWithoutPhotos,
        tanggalPengajuan: item.tanggal,
        namaPetugas: item.namaPengaju || '',
        fotoBarangBase64: fotoBarang,
        fotoShopeeBase64: fotoShopee,
        fotoNotaBase64: fotoNota,
        customColumns: state.customColumns,
      });

      if (syncRes.synced) {
        syncedItems.push({
          ...item,
          fotoBarang:
            typeof syncRes.data?.fotoBarangUrl === 'string' &&
            syncRes.data.fotoBarangUrl
              ? syncRes.data.fotoBarangUrl
              : item.fotoBarang,
          fotoShopee:
            typeof syncRes.data?.fotoShopeeUrl === 'string' &&
            syncRes.data.fotoShopeeUrl
              ? syncRes.data.fotoShopeeUrl
              : item.fotoShopee,
          fotoNota:
            typeof syncRes.data?.fotoNotaUrl === 'string' &&
            syncRes.data.fotoNotaUrl
              ? syncRes.data.fotoNotaUrl
              : item.fotoNota,
        });
      } else {
        failedItems.push(item);
      }
    }

    if (syncedItems.length > 0) {
      setState((prev) => ({
        ...prev,
        pengajuan: [...syncedItems, ...prev.pengajuan],
      }));
    }
    setPengajuanDrafts(failedItems);

    const allSynced = failedItems.length === 0;
    if (allSynced) {
      showFeedback(
        'success',
        'Usulan Berhasil Disimpan ke Spreadsheet',
        `${syncedItems.length} pengajuan terkirim ke Google Spreadsheet & Drive.`
      );
    } else {
      showFeedback(
        'error',
        'Gagal Mengirim Sebagian Pengajuan',
        `${failedItems.length} pengajuan masih tersimpan di perangkat.`
      );
    }
    return allSynced;
  };

  const handleUpdatePengajuanStatus = async (
    item: PengajuanItem,
    nextStatus: PengajuanStatus
  ) => {
    setState((prev) => ({
      ...prev,
      pengajuan: prev.pengajuan.map((p) =>
        p.id === item.id ? { ...p, status: nextStatus } : p
      ),
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'updateStatusPengajuan',
      id: item.id,
      namaBarang: item.namaBarang,
      tanggal: item.tanggal,
      namaPetugas: item.namaPengaju || '',
      namaPengaju: item.namaPengaju || '',
      status: nextStatus,
    });

    showFeedback(
      'success',
      'Status Pengajuan Diperbarui',
      syncRes.synced
        ? `Status "${item.namaBarang}" diubah menjadi ${nextStatus} di Spreadsheet.`
        : `Status "${item.namaBarang}" diubah menjadi ${nextStatus}.`
    );
  };

  const handleUploadNota = async (
    item: PengajuanItem,
    fotoNotaDataUrl: string
  ) => {
    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'uploadNota',
      id: item.id,
      ruangan: item.ruangan || '',
      namaPetugas: item.namaPengaju || '',
      namaPengaju: item.namaPengaju || '',
      namaBarang: item.namaBarang,
      tanggal: item.tanggal,
      fotoNotaBase64: fotoNotaDataUrl,
      fotoNota: fotoNotaDataUrl,
      status: 'Sudah Dibeli',
    });

    const finalUrl =
      typeof syncRes.data?.fotoNotaUrl === 'string' && syncRes.data.fotoNotaUrl
        ? syncRes.data.fotoNotaUrl
        : fotoNotaDataUrl;

    setState((prev) => ({
      ...prev,
      pengajuan: prev.pengajuan.map((p) =>
        p.id === item.id
          ? { ...p, fotoNota: finalUrl, status: 'Sudah Dibeli' }
          : p
      ),
    }));

    showFeedback(
      'success',
      'Foto Nota Berhasil Disimpan',
      `Nota "${item.namaBarang}" tersimpan dan status menjadi Sudah Dibeli.`
    );
  };

  // --- STOK OPNAME (ADMIN & STAFF) ---
  const normalizeOpnameDate = (raw: string): string => {
    const s = String(raw || '').trim();
    const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    return s;
  };

  const recomputeOpnameGroupItem = (
    allEntries: OpnameEntry[],
    group: OpnameGroup,
    kategori: string
  ): OpnameEntry[] => {
    const target = kategori.trim().toLowerCase();
    const matching = allEntries
      .map((entry, idx) => ({
        entry,
        idx,
        normDate: normalizeOpnameDate(entry.tanggal),
      }))
      .filter(
        (x) =>
          x.entry.group === group &&
          String(x.entry.kategori || '').trim().toLowerCase() === target
      )
      .sort((a, b) => {
        if (a.normDate !== b.normDate) {
          return a.normDate.localeCompare(b.normDate);
        }
        const aInit =
          a.entry.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
          (Number(a.entry.jumlah) || 0) === 0
            ? 0
            : 1;
        const bInit =
          b.entry.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
          (Number(b.entry.jumlah) || 0) === 0
            ? 0
            : 1;
        if (aInit !== bInit) return aInit - bInit;
        return a.idx - b.idx;
      });

    if (matching.length === 0) return allEntries;

    let running = 0;
    const orderedMatches: OpnameEntry[] = matching.map((x, pos) => {
      const masuk = Math.max(0, Number(x.entry.stock) || 0);
      const keluar = Math.max(0, Number(x.entry.jumlah) || 0);
      const base =
        pos === 0 && x.entry.useCustomBase === true
          ? Math.max(0, Number(x.entry.totalSebelumnya) || 0)
          : running;
      const nextTotal = Math.max(0, base + masuk - keluar);
      running = nextTotal;
      return {
        ...x.entry,
        stock: masuk,
        jumlah: keluar,
        totalSebelumnya: base,
        totalKeseluruhan: nextTotal,
      };
    });

    const out: OpnameEntry[] = [];
    let inserted = false;
    allEntries.forEach((e) => {
      const isMatch =
        e.group === group &&
        String(e.kategori || '').trim().toLowerCase() === target;
      if (isMatch) {
        if (!inserted) {
          out.push(...orderedMatches);
          inserted = true;
        }
      } else {
        out.push(e);
      }
    });
    return out;
  };

  const handleAddOpnameItem = async (
    group: OpnameGroup,
    name: string,
    meta?: {
      minStock?: number;
      unit?: string;
      initialStock?: number;
      createdAt?: string;
      createdBy?: string;
    }
  ) => {
    if (!isAdmin) return;
    const cleanName = name.trim();
    if (!cleanName) return;
    const initStock = Math.max(0, Math.floor(Number(meta?.initialStock ?? 0) || 0));
    const minStock = Math.max(0, Math.floor(Number(meta?.minStock ?? 0) || 0));
    const unit = meta?.unit?.trim() || 'Pcs';
    const createdAt = meta?.createdAt || new Date().toISOString().slice(0, 10);
    const createdBy = meta?.createdBy?.trim() || activeUserNameDisplay || 'Admin';

    const newItem: OpnameItemDef = {
      group,
      name: cleanName,
      minStock,
      unit,
      initialStock: initStock,
      createdAt,
      createdBy,
    };

    const initialEntry: OpnameEntry | null =
      initStock > 0
        ? {
            id: `opn-init-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            group,
            kategori: cleanName,
            tanggal: createdAt,
            namaPJ: createdBy,
            keteranganSTP: 'Stok Awal',
            jumlah: 0,
            stock: initStock,
            totalSebelumnya: 0,
            totalKeseluruhan: initStock,
          }
        : null;

    setState((prev) => ({
      ...prev,
      opnameItems: [...prev.opnameItems, newItem],
      opnameEntries: initialEntry
        ? [...prev.opnameEntries, initialEntry]
        : prev.opnameEntries,
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addJenisStock',
      group,
      name: cleanName,
      jenis: `${group} - ${cleanName.toUpperCase()}`,
      minStock,
      unit,
      initialStock: initStock,
      createdAt,
      createdBy,
    });

    if (initialEntry) {
      await postToAppsScript(state.appsScriptUrl, {
        action: 'addStock',
        entry: initialEntry,
        ...initialEntry,
        jenis: `${group} - ${cleanName.toUpperCase()}`,
      });
    }

    showFeedback(
      'success',
      'Jenis Barang Baru Ditambahkan',
      syncRes.synced
        ? `Barang "${cleanName}" (${group === 'RESIDENT' ? 'Resident' : 'RT'}) ditambahkan ke aplikasi & Spreadsheet.`
        : `Barang "${cleanName}" (${group === 'RESIDENT' ? 'Resident' : 'RT'}) berhasil disimpan.`
    );
  };

  const handleUpdateOpnameItemMeta = async (
    group: OpnameGroup,
    name: string,
    patch: { minStock?: number; unit?: string; initialStock?: number }
  ) => {
    if (!isAdmin) return;
    const target = name.trim().toLowerCase();
    setState((prev) => ({
      ...prev,
      opnameItems: prev.opnameItems.map((it) =>
        it.group === group && it.name.trim().toLowerCase() === target
          ? {
              ...it,
              ...(patch.minStock !== undefined
                ? { minStock: Math.max(0, Math.floor(patch.minStock)) }
                : {}),
              ...(patch.unit !== undefined && patch.unit.trim()
                ? { unit: patch.unit.trim() }
                : {}),
              ...(patch.initialStock !== undefined
                ? { initialStock: Math.max(0, Math.floor(patch.initialStock)) }
                : {}),
            }
          : it
      ),
    }));
    showFeedback(
      'success',
      'Data Barang Diperbarui',
      `Pengaturan "${name}" berhasil disimpan.`
    );
  };

  const handleAddOpnameStock = async (entry: OpnameEntry): Promise<boolean> => {
    if (!isAdmin) return false;
    setState((prev) => ({
      ...prev,
      opnameEntries: recomputeOpnameGroupItem(
        [...prev.opnameEntries, entry],
        entry.group,
        entry.kategori
      ),
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addStock',
      entry,
      ...entry,
      jenis: `${entry.group} - ${entry.kategori.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'Stok Berhasil Ditambahkan',
      syncRes.synced
        ? `+${entry.stock} ${entry.kategori} tersimpan (Sisa: ${entry.totalKeseluruhan}) & terkirim ke Spreadsheet.`
        : `+${entry.stock} ${entry.kategori} tersimpan (Sisa sekarang: ${entry.totalKeseluruhan}).`
    );
    return true;
  };

  const handleUpdateOpnameEntry = async (
    oldEntry: OpnameEntry,
    updatedEntry: OpnameEntry
  ): Promise<boolean> => {
    if (!isAdmin) return false;

    const cleanMasuk = Math.max(0, Math.floor(Number(updatedEntry.stock) || 0));
    const cleanKeluar = Math.max(0, Math.floor(Number(updatedEntry.jumlah) || 0));
    const normalizedUpdated: OpnameEntry = {
      ...updatedEntry,
      id: oldEntry.id,
      group: oldEntry.group,
      kategori: oldEntry.kategori,
      stock: cleanMasuk,
      jumlah: cleanKeluar,
      tanggal: updatedEntry.tanggal || oldEntry.tanggal,
      namaPJ: updatedEntry.namaPJ?.trim() || activeUserNameDisplay || 'Admin',
      keteranganSTP: updatedEntry.keteranganSTP?.trim() || '',
    };

    const isInitialEntry =
      oldEntry.id.startsWith('opn-init-') ||
      (oldEntry.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
        (Number(oldEntry.jumlah) || 0) === 0);

    setState((prev) => {
      const replaced = prev.opnameEntries.map((ent) =>
        ent.id === oldEntry.id ? normalizedUpdated : ent
      );
      const recomputed = recomputeOpnameGroupItem(
        replaced,
        oldEntry.group,
        oldEntry.kategori
      );
      const nextItems = isInitialEntry
        ? prev.opnameItems.map((it) =>
            it.group === oldEntry.group &&
            it.name.trim().toLowerCase() ===
              oldEntry.kategori.trim().toLowerCase()
              ? { ...it, initialStock: cleanMasuk }
              : it
          )
        : prev.opnameItems;

      return {
        ...prev,
        opnameItems: nextItems,
        opnameEntries: recomputed,
      };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'updateStock',
      group: oldEntry.group,
      kategori: oldEntry.kategori,
      oldEntry,
      entry: normalizedUpdated,
    });

    showFeedback(
      'success',
      'Revisi Transaksi Disimpan',
      syncRes.synced
        ? `Revisi "${oldEntry.kategori}" tersimpan & disinkronkan ke Spreadsheet.`
        : `Revisi "${oldEntry.kategori}" tersimpan di aplikasi.`
    );
    return true;
  };

  const handleDeleteOpnameEntry = async (
    entryToDelete: OpnameEntry
  ): Promise<boolean> => {
    if (!isAdmin) return false;

    const isInitialEntry =
      entryToDelete.id.startsWith('opn-init-') ||
      (entryToDelete.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
        (Number(entryToDelete.jumlah) || 0) === 0);

    setState((prev) => {
      const filtered = prev.opnameEntries.filter(
        (ent) => ent.id !== entryToDelete.id
      );
      const recomputed = recomputeOpnameGroupItem(
        filtered,
        entryToDelete.group,
        entryToDelete.kategori
      );
      const stillHasInitial = recomputed.some(
        (ent) =>
          ent.group === entryToDelete.group &&
          ent.kategori.trim().toLowerCase() ===
            entryToDelete.kategori.trim().toLowerCase() &&
          (ent.id.startsWith('opn-init-') ||
            (ent.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
              (Number(ent.jumlah) || 0) === 0))
      );
      const nextItems =
        isInitialEntry && !stillHasInitial
          ? prev.opnameItems.map((it) =>
              it.group === entryToDelete.group &&
              it.name.trim().toLowerCase() ===
                entryToDelete.kategori.trim().toLowerCase()
                ? { ...it, initialStock: 0 }
                : it
            )
          : prev.opnameItems;

      return {
        ...prev,
        opnameItems: nextItems,
        opnameEntries: recomputed,
      };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteStock',
      group: entryToDelete.group,
      kategori: entryToDelete.kategori,
      entry: entryToDelete,
    });

    showFeedback(
      'success',
      'Transaksi Stok Dihapus',
      syncRes.synced
        ? `Entri "${entryToDelete.kategori}" dihapus & stok dihitung ulang di Spreadsheet.`
        : `Entri "${entryToDelete.kategori}" dihapus & sisa stok dihitung ulang.`
    );
    return true;
  };

  const handleAdjustOpnameItemStock = async (params: {
    group: OpnameGroup;
    name: string;
    targetStockAkhir: number;
    currentStockAkhir: number;
    tanggal: string;
    namaAdmin: string;
    alasan: string;
    itemEntries: OpnameEntry[];
  }): Promise<boolean> => {
    if (!isAdmin) return false;
    const cleanTarget = Math.max(0, Math.floor(Number(params.targetStockAkhir) || 0));
    const currentAkhir = Math.max(0, Math.floor(Number(params.currentStockAkhir) || 0));
    const delta = cleanTarget - currentAkhir;
    const tanggal = params.tanggal || new Date().toISOString().slice(0, 10);
    const namaAdmin = params.namaAdmin.trim() || activeUserNameDisplay || 'Admin';

    // Kasus 1: belum ada riwayat transaksi -> langsung perbarui Stok Awal
    if (params.itemEntries.length === 0) {
      const initEntry: OpnameEntry | null =
        cleanTarget > 0
          ? {
              id: `opn-init-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              group: params.group,
              kategori: params.name,
              tanggal,
              namaPJ: namaAdmin,
              keteranganSTP: params.alasan.trim() || 'Stok Awal',
              jumlah: 0,
              stock: cleanTarget,
              totalSebelumnya: 0,
              totalKeseluruhan: cleanTarget,
            }
          : null;

      setState((prev) => ({
        ...prev,
        opnameItems: prev.opnameItems.map((it) =>
          it.group === params.group &&
          it.name.trim().toLowerCase() === params.name.trim().toLowerCase()
            ? { ...it, initialStock: cleanTarget }
            : it
        ),
        opnameEntries: initEntry
          ? recomputeOpnameGroupItem(
              [...prev.opnameEntries, initEntry],
              params.group,
              params.name
            )
          : prev.opnameEntries,
      }));

      if (initEntry) {
        await postToAppsScript(state.appsScriptUrl, {
          action: 'addStock',
          entry: initEntry,
          ...initEntry,
          jenis: `${params.group} - ${params.name.toUpperCase()}`,
        });
      }
      showFeedback(
        'success',
        'Stok Barang Direvisi',
        `Stok awal "${params.name}" diperbarui menjadi ${cleanTarget}.`
      );
      return true;
    }

    // Kasus 2: baru ada 1 transaksi Stok Awal -> revisi langsung agar tidak menumpuk baris koreksi
    if (params.itemEntries.length === 1) {
      const only = params.itemEntries[0];
      const isInit =
        only.id.startsWith('opn-init-') ||
        (only.keteranganSTP?.trim().toLowerCase() === 'stok awal' &&
          (Number(only.jumlah) || 0) === 0);
      if (isInit) {
        return handleUpdateOpnameEntry(only, {
          ...only,
          stock: cleanTarget,
          jumlah: 0,
          totalSebelumnya: 0,
          totalKeseluruhan: cleanTarget,
          tanggal,
          namaPJ: namaAdmin,
          keteranganSTP: params.alasan.trim() || only.keteranganSTP || 'Stok Awal',
        });
      }
    }

    // Kasus 3: sudah ada transaksi masuk/keluar -> catat penyesuaian stok Admin yang transparan
    if (delta === 0) return true;
    const revEntry: OpnameEntry = {
      id: `opn-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      group: params.group,
      kategori: params.name,
      tanggal,
      namaPJ: namaAdmin,
      keteranganSTP: params.alasan.trim()
        ? `Revisi Stok Admin: ${params.alasan.trim()}`
        : `Revisi Stok Admin (${currentAkhir} → ${cleanTarget})`,
      jumlah: delta < 0 ? Math.abs(delta) : 0,
      stock: delta > 0 ? delta : 0,
      totalSebelumnya: currentAkhir,
      totalKeseluruhan: cleanTarget,
    };

    setState((prev) => ({
      ...prev,
      opnameEntries: recomputeOpnameGroupItem(
        [...prev.opnameEntries, revEntry],
        params.group,
        params.name
      ),
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addStock',
      entry: revEntry,
      ...revEntry,
      jenis: `${params.group} - ${params.name.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'Stok Barang Direvisi',
      syncRes.synced
        ? `Stok "${params.name}" dikoreksi dari ${currentAkhir} menjadi ${cleanTarget} & tersimpan di Spreadsheet.`
        : `Stok "${params.name}" dikoreksi dari ${currentAkhir} menjadi ${cleanTarget}.`
    );
    return true;
  };

  const handleRenameOpnameItem = async (
    group: OpnameGroup,
    oldName: string,
    newName: string
  ) => {
    if (!isAdmin) return;
    const oldClean = oldName.trim();
    const newClean = newName.trim();
    if (!oldClean || !newClean || oldClean === newClean) return;

    setState((prev) => ({
      ...prev,
      opnameItems: prev.opnameItems.map((it) =>
        it.group === group &&
        it.name.trim().toLowerCase() === oldClean.toLowerCase()
          ? { ...it, name: newClean }
          : it
      ),
      opnameEntries: prev.opnameEntries.map((ent) =>
        ent.group === group &&
        ent.kategori.trim().toLowerCase() === oldClean.toLowerCase()
          ? { ...ent, kategori: newClean }
          : ent
      ),
    }));

    const oldKey = `${group}__${oldClean.toUpperCase()}`;
    const newKey = `${group}__${newClean.toUpperCase()}`;
    const session = loadDailyOpnameSession();
    const nextDrafts = { ...session.drafts };
    if (nextDrafts[oldKey]) {
      nextDrafts[newKey] = { ...nextDrafts[oldKey], kategori: newClean };
      delete nextDrafts[oldKey];
    }
    saveDailyOpnameSession({
      ...session,
      drafts: nextDrafts,
      skippedKeys: session.skippedKeys.map((k) => (k === oldKey ? newKey : k)),
      sentKeys: session.sentKeys.map((k) => (k === oldKey ? newKey : k)),
    });

    await postToAppsScript(state.appsScriptUrl, {
      action: 'renameJenisStock',
      group,
      oldName: oldClean,
      newName: newClean,
      oldJenis: `${group} - ${oldClean.toUpperCase()}`,
      newJenis: `${group} - ${newClean.toUpperCase()}`,
    });

    showFeedback('success', `Nama barang diubah menjadi "${newClean}".`);
  };

  const handleDeleteOpnameItem = async (group: OpnameGroup, name: string) => {
    if (!isAdmin) return;
    const target = name.trim();
    if (!target) return;

    setState((prev) => ({
      ...prev,
      opnameItems: prev.opnameItems.filter(
        (it) =>
          !(
            it.group === group &&
            it.name.trim().toLowerCase() === target.toLowerCase()
          )
      ),
      opnameEntries: prev.opnameEntries.filter(
        (ent) =>
          !(
            ent.group === group &&
            ent.kategori.trim().toLowerCase() === target.toLowerCase()
          )
      ),
    }));

    await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteJenisStock',
      group,
      name: target,
      jenis: `${group} - ${target.toUpperCase()}`,
    });

    showFeedback('success', `Barang "${target}" (${group}) dihapus.`);
  };

  const handleSaveOpnameBatch = async (
    entriesToSend: OpnameEntry[]
  ): Promise<boolean> => {
    if (entriesToSend.length === 0) {
      showFeedback(
        'error',
        'Belum Ada Barang Dipilih',
        'Minimal 1 barang harus dicatat sebelum menekan Simpan Final.'
      );
      return false;
    }

    // Normalisasi agar jumlah keluar/masuk valid dan simpan langsung ke state aplikasi (lokal)
    const normalizedEntries: OpnameEntry[] = entriesToSend.map((e) => ({
      ...e,
      stock: Math.max(0, Number(e.stock) || 0),
      jumlah: Math.max(0, Number(e.jumlah) || 0),
      totalSebelumnya: Math.max(0, Number(e.totalSebelumnya) || 0),
      totalKeseluruhan: Math.max(0, Number(e.totalKeseluruhan) || 0),
    }));

    setState((prev) => {
      const incomingIds = new Set(normalizedEntries.map((e) => e.id));
      let nextEntries = [
        ...prev.opnameEntries.filter((e) => !incomingIds.has(e.id)),
        ...normalizedEntries,
      ];
      const touchedKeys = new Set<string>();
      normalizedEntries.forEach((e) => {
        const key = `${e.group}__${e.kategori.trim().toLowerCase()}`;
        if (!touchedKeys.has(key)) {
          touchedKeys.add(key);
          nextEntries = recomputeOpnameGroupItem(
            nextEntries,
            e.group,
            e.kategori
          );
        }
      });
      return {
        ...prev,
        opnameEntries: nextEntries,
      };
    });

    const hasAppsScript = Boolean(state.appsScriptUrl?.trim());
    if (!hasAppsScript) {
      showFeedback(
        'success',
        'Simpan Final Berhasil',
        `${normalizedEntries.length} pencatatan Stok Opname berhasil disimpan di aplikasi.`
      );
      return true;
    }

    let syncedList: OpnameEntry[] = [];
    try {
      const batchRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'importDataBatch',
        opnameEntries: normalizedEntries,
      });

      if (batchRes.synced) {
        syncedList = [...normalizedEntries];
      } else {
        for (const entry of normalizedEntries) {
          const res = await postToAppsScript(state.appsScriptUrl, {
            action: 'addStock',
            entry,
            ...entry,
            jenis: `${entry.group} - ${entry.kategori.toUpperCase()}`,
          });
          if (res.synced) syncedList.push(entry);
        }
      }
    } catch {
      syncedList = [];
    }

    const allSynced = syncedList.length === normalizedEntries.length;
    if (allSynced) {
      showFeedback(
        'success',
        'Data Berhasil Disimpan ke Spreadsheet',
        `${syncedList.length} pencatatan Stok Opname tersimpan & terkirim ke Google Spreadsheet.`
      );
      void syncMenuFromApi('opname');
    } else if (syncedList.length > 0) {
      showFeedback(
        'success',
        'Simpan Final Berhasil (Sebagian Tersinkron)',
        `${normalizedEntries.length} data tersimpan di aplikasi (${syncedList.length} terkirim ke Spreadsheet).`
      );
    } else {
      showFeedback(
        'success',
        'Simpan Final Tersimpan Lokal',
        `${normalizedEntries.length} pencatatan tersimpan di aplikasi. Pengiriman ke Spreadsheet tertunda karena koneksi belum terhubung.`
      );
    }
    return true;
  };

  // --- SETTINGS & DATA TRANSFER ---
  const handleSaveConfig = (
    appsScriptUrl: string,
    spreadsheetId: string,
    driveFolderId: string
  ) => {
    setState((prev) => ({
      ...prev,
      appsScriptUrl,
      spreadsheetId,
      driveFolderId,
    }));
  };

  const handlePullData = (remoteData: Partial<AppDataState>) => {
    if (!isAdmin) return;
    applyRemoteData(remoteData);
  };

  const handleApplyImportedData = async (
    payload: ParsedExternalPayload,
    replaceMode: 'merge' | 'replace'
  ) => {
    if (!isAdmin) return;
    setState((prev) => {
      const mergeInventaris = (): InventarisItem[] => {
        if (payload.inventaris.length === 0) return prev.inventaris;
        if (replaceMode === 'replace') return payload.inventaris;
        const map = new Map(
          prev.inventaris.map((i) => [
            `${normalizeTextKey(i.kelompok || '')}__${normalizeTextKey(i.namaBarang)}`,
            i,
          ])
        );
        payload.inventaris.forEach((incoming) => {
          const key = `${normalizeTextKey(incoming.kelompok || '')}__${normalizeTextKey(
            incoming.namaBarang
          )}`;
          const existing = map.get(key);
          map.set(
            key,
            existing ? { ...incoming, id: existing.id, nomor: existing.nomor } : incoming
          );
        });
        return Array.from(map.values()).map((it, idx) => ({
          ...it,
          nomor: it.nomor || idx + 1,
        }));
      };

      const mergePengajuan = (): PengajuanItem[] => {
        if (payload.pengajuan.length === 0) return prev.pengajuan;
        if (replaceMode === 'replace') return payload.pengajuan;
        const existingIds = new Set(prev.pengajuan.map((p) => p.id));
        const fresh = payload.pengajuan.filter((p) => !existingIds.has(p.id));
        return [...fresh, ...prev.pengajuan];
      };

      const mergeOpname = (): OpnameEntry[] => {
        if (payload.opnameEntries.length === 0) return prev.opnameEntries;
        if (replaceMode === 'replace') return payload.opnameEntries;
        return [...prev.opnameEntries, ...payload.opnameEntries];
      };

      const mergeRooms = (): string[] => {
        if (payload.rooms.length === 0) return prev.rooms;
        if (replaceMode === 'replace') return payload.rooms;
        return Array.from(new Set([...prev.rooms, ...payload.rooms]));
      };

      const mergeRoomChecks = (): RoomGICheck[] => {
        if (payload.roomChecks.length === 0) return prev.roomChecks;
        if (replaceMode === 'replace') return payload.roomChecks;
        return [...payload.roomChecks, ...prev.roomChecks];
      };

      return {
        ...prev,
        inventaris: mergeInventaris(),
        pengajuan: mergePengajuan(),
        opnameEntries: mergeOpname(),
        rooms: mergeRooms(),
        roomChecks: mergeRoomChecks(),
        lastSyncedAt: new Date().toISOString(),
      };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      rooms: payload.rooms,
      inventaris: payload.inventaris,
      roomChecks: payload.roomChecks,
      pengajuan: payload.pengajuan,
      opnameEntries: payload.opnameEntries,
      customColumns: state.customColumns,
    });

    const total =
      payload.inventaris.length +
      payload.pengajuan.length +
      payload.opnameEntries.length +
      payload.roomChecks.length +
      payload.rooms.length;

    showFeedback(
      'success',
      syncRes.synced
        ? 'Data Berhasil Disimpan ke Spreadsheet'
        : 'Data Berhasil Dimuat ke Aplikasi',
      `${total} baris data dari "${payload.sourceLabel}" telah diproses.`
    );
  };

  const handleRecordBarangKeluar = async (
    item: InventarisItem,
    qtyOut: number,
    tanggalKeluar: string
  ) => {
    const updatedItem: InventarisItem = {
      ...item,
      stock: Math.max(0, Number(item.stock || 0) - qtyOut),
      qtyOut: Number(item.qtyOut || 0) + qtyOut,
      tanggalKeluar,
    };

    setState((prev) => ({
      ...prev,
      inventaris: prev.inventaris.map((i) =>
        i.id === item.id ? updatedItem : i
      ),
    }));

    await postToAppsScript(state.appsScriptUrl, {
      action: 'addBarangBaru',
      item: updatedItem,
      ...updatedItem,
      customColumns: state.customColumns,
    });

    showFeedback(
      'success',
      'Data Barang Keluar Tersimpan',
      `${qtyOut} unit "${item.namaBarang}" dicatat keluar (${tanggalKeluar}).`
    );
  };

  const isMenuActive = (target: MenuScreen[]) => target.includes(screen);

  // --- IDENTITAS USER & TANGGAL HEADER ---
  const activeUserNameDisplay = isAdmin
    ? adminAuth.activeAdminName || appPrefs.activeUserName || 'Admin Utama'
    : staffSession?.name ||
      appPrefs.users.find((u) => u.role === 'staff')?.name ||
      'Staff Operasional';
  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // --- STRUKTUR MENU ADMIN (6 MENU UTAMA) & STAFF ---
  const allMenusV8: Array<{
    label: string;
    screen: MenuScreen;
    match: MenuScreen[];
    icon: typeof Home;
    adminOnly?: boolean;
    staffOnly?: boolean;
    staffKey?: keyof StaffFeatureConfig;
  }> = [
    { label: 'Dashboard', screen: 'home', match: ['home'], icon: Home },
    {
      label: 'Cek Kamar',
      screen: 'room_gi',
      match: ['room_gi', 'cek_barang', 'hasil_cek', 'laporan'],
      icon: BedDouble,
      staffKey: 'showRoomGi',
    },
    {
      label: 'Data Kamar',
      screen: 'data_kamar',
      match: ['data_kamar', 'inventaris_form', 'inventaris'],
      icon: Package,
      adminOnly: true,
    },
    {
      label: 'Stok Opname',
      screen: 'opname',
      match: ['opname'],
      icon: PackageCheck,
      staffKey: 'showOpname',
    },
    {
      label: 'List Pengajuan',
      screen: 'pengajuan',
      match: ['pengajuan'],
      icon: ShoppingCart,
      staffKey: 'showPengajuan',
    },
    {
      label: 'Ajukan Barang',
      screen: 'pengajuan_form',
      match: ['pengajuan_form'],
      icon: PlusCircle,
      staffOnly: true,
      staffKey: 'allowStaffCreatePengajuan',
    },
    {
      label: 'Tarik & Upload Data',
      screen: 'data_transfer',
      match: ['data_transfer'],
      icon: ArrowLeftRight,
      adminOnly: true,
    },
    {
      label: 'Pengaturan Akun',
      screen: 'settings',
      match: ['settings'],
      icon: Settings,
      adminOnly: true,
    },
  ];

  const sidebarMenus = allMenusV8.filter((m) =>
    isAdmin
      ? !m.staffOnly
      : !m.adminOnly && (!m.staffKey || Boolean(staffConfig[m.staffKey]))
  );

  return (
    <div className="min-h-screen bg-[#F7F9F4] text-slate-900 md:flex">
      {/* SIDEBAR DESKTOP */}
      <aside
        aria-label="Sidebar Navigasi Laptop"
        className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-[#478A16]/15 md:bg-white lg:w-72"
      >
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-3 rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-3 text-left transition-colors hover:border-[#8A22A7]/40"
          >
            <NaiTreeLogo size="sm" />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-[#2B5B0C]">
                Inventaris NAI
              </div>
              <div className="truncate text-[11px] font-bold text-[#8A22A7]">
                {appPrefs.foundationName}
              </div>
            </div>
          </button>

          <nav aria-label="Navigasi Utama Laptop" className="space-y-1">
            {sidebarMenus.map((item) => {
              const Icon = item.icon;
              const active = isMenuActive(item.match);
              return (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => navigate(item.screen)}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#478A16] to-[#5CA31D] text-white shadow-sm'
                      : 'text-slate-700 hover:bg-[#EEF7E2] hover:text-[#2B5B0C]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-white' : 'text-[#478A16]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* KOLOM KONTEN UTAMA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TOP HEADER */}
        <header className="sticky top-0 z-30 border-b border-[#478A16]/15 bg-white/95 backdrop-blur-md">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex min-w-0 items-center gap-2 text-left md:hidden"
            >
              <NaiTreeLogo size="sm" />
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-[#2B5B0C]">
                  Inventaris NAI
                </div>
                {screen !== 'home' ? (
                  <div className="truncate text-[10px] font-bold text-[#8A22A7]">
                    {SCREEN_LABELS[screen]}
                  </div>
                ) : (
                  <div className="truncate text-[10px] font-bold text-[#8A22A7]">
                    Yayasan NAI
                  </div>
                )}
              </div>
            </button>

            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className="truncate text-sm font-extrabold text-[#2B5B0C]">
                {SCREEN_LABELS[screen]}
              </span>
              <span className="text-[#8A22A7]" aria-hidden="true">
                •
              </span>
              <span className="truncate text-xs font-semibold text-slate-600">
                {appPrefs.foundationName}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden items-center gap-1 rounded-xl border border-[#478A16]/20 bg-[#F7F9F4] px-2.5 py-1.5 text-xs font-bold text-[#2B5B0C] lg:inline-flex">
                <CalendarDays className="h-3.5 w-3.5 text-[#8A22A7]" />
                <span>{todayFormatted}</span>
              </span>

              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMobileAdminMenuOpen((prev) => !prev)}
                    aria-label="Menu Admin"
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#478A16]/25 bg-[#EEF7E2] px-2.5 py-1.5 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE] md:hidden"
                  >
                    {mobileAdminMenuOpen ? (
                      <X className="h-4 w-4" />
                    ) : (
                      <Menu className="h-4 w-4" />
                    )}
                    <span>Menu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
                      isMenuActive(['settings'])
                        ? 'bg-[#478A16] text-white'
                        : 'border border-[#478A16]/30 bg-[#F7F9F4] text-[#2B5B0C] hover:bg-[#EEF7E2]'
                    }`}
                  >
                    <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span className="hidden sm:inline">Pengaturan</span>
                  </button>
                  <span className="hidden items-center gap-1 rounded-xl bg-[#F5EDFD] px-2.5 py-1.5 text-xs font-extrabold text-[#681882] sm:inline-flex">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#8A22A7]" />
                    {activeUserNameDisplay} · Admin
                  </span>
                  <button
                    type="button"
                    onClick={handleExitAdmin}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-red-700 whitespace-nowrap sm:text-sm"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Keluar Admin</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="inline-flex min-h-[38px] items-center rounded-xl border border-[#8A22A7]/20 bg-[#F5EDFD] px-3 py-1.5 text-xs font-extrabold text-[#681882] whitespace-nowrap sm:text-sm">
                    {activeUserNameDisplay} · Staff
                  </span>
                  <button
                    type="button"
                    onClick={handleStaffLogout}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 whitespace-nowrap sm:text-sm"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Ganti Staff</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAdminModal(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#478A16] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#2B5B0C] whitespace-nowrap sm:text-sm"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Masuk Mode Admin</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {isAdmin && mobileAdminMenuOpen && (
            <nav
              aria-label="Drawer Menu Admin Mobile"
              className="grid grid-cols-2 gap-1.5 border-t border-[#478A16]/15 bg-[#F7F9F4] p-3 md:hidden"
            >
              {sidebarMenus.map((item) => {
                const Icon = item.icon;
                const active = isMenuActive(item.match);
                return (
                  <button
                    key={item.screen}
                    type="button"
                    onClick={() => navigate(item.screen)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-extrabold transition-colors ${
                      active
                        ? 'bg-[#478A16] text-white shadow-xs'
                        : 'border border-[#478A16]/15 bg-white text-slate-800 hover:bg-[#EEF7E2]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-white' : 'text-[#8A22A7]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* MAIN CONTENT */}
        <main className="mx-auto w-full max-w-6xl px-3 pt-4 pb-12 sm:px-6 md:py-7">
          <FeedbackBanner
            feedback={feedback}
            onClose={() => setFeedback(null)}
          />

          {screen === 'home' && (
            <HomeScreen
              state={state}
              isAdmin={isAdmin}
              activeUserName={activeUserNameDisplay}
              foundationName={appPrefs.foundationName}
              staffConfig={staffConfig}
              ownedPengajuanIds={ownedPengajuanIds}
              showStaffCheckPopup={showStaffCheckPopup && Boolean(staffSession)}
              onDismissStaffCheckPopup={() => setShowStaffCheckPopup(false)}
              onNavigate={navigate}
              onSelectRoomForCheck={(roomName) => {
                setInitialRoomToCheck(roomName);
                setCekKamarInitialTab('cek_kamar');
                navigate('room_gi');
              }}
              onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
              onRenameRoom={isAdmin ? handleRenameRoom : undefined}
              onDeleteRoom={isAdmin ? handleDeleteRoom : undefined}
              onToggleStaffFeature={isAdmin ? handleToggleStaffFeature : undefined}
            />
          )}

          {((screen === 'data_kamar' && isAdmin) ||
            (screen === 'inventaris' &&
              (isAdmin || staffConfig.showInventaris))) && (
            <InventarisListScreen
              mode={screen === 'data_kamar' ? 'per_kamar' : 'global'}
              items={state.inventaris}
              roomChecks={state.roomChecks}
              customColumns={state.customColumns}
              rooms={state.rooms}
              isAdmin={isAdmin}
              staffVisible={staffConfig.showInventaris}
              onToggleStaffVisible={
                isAdmin
                  ? () => handleToggleStaffFeature('showInventaris')
                  : undefined
              }
              onBack={() => navigate('home')}
              onSwitchMode={(nextMode) =>
                navigate(nextMode === 'per_kamar' ? 'data_kamar' : 'inventaris')
              }
              onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
              onAddNew={(defaultRoom) => {
                if (!isAdmin) {
                  showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
                  return;
                }
                setEditingInventaris(null);
                setDefaultInventarisRoom(defaultRoom);
                navigate('inventaris_form');
              }}
              onQuickAddRoom={isAdmin ? () => setShowAddRoomModal(true) : undefined}
              onDeleteRoom={isAdmin ? handleDeleteRoom : undefined}
              onDeleteRoomsBatch={isAdmin ? handleDeleteRoomsBatch : undefined}
              onEdit={(item) => {
                if (!isAdmin) {
                  showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
                  return;
                }
                setEditingInventaris(item);
                setDefaultInventarisRoom(item.kelompok);
                navigate('inventaris_form');
              }}
              onDelete={handleDeleteInventaris}
              onDeleteBatch={isAdmin ? handleDeleteInventarisBatch : undefined}
              onAdjustOrDeleteBarang={handleAdjustOrDeleteBarang}
              onUploadRoomRows={handleUploadRoomRows}
              onOpenVerifyRoom={
                isAdmin
                  ? (roomName) => {
                      setInitialRoomToCheck(roomName);
                      setCekKamarInitialTab('cek_kamar');
                      navigate('room_gi');
                    }
                  : undefined
              }
              onShowFeedback={showFeedback}
            />
          )}

          {screen === 'inventaris_form' && isAdmin && (
            <InventarisFormScreen
              initialItem={editingInventaris}
              defaultRoom={defaultInventarisRoom}
              rooms={state.rooms}
              existingItemNames={existingItemNames}
              customColumns={state.customColumns}
              onCancel={() => goBack(false)}
              onSave={handleSaveInventarisImmediate}
              onValidationError={(msg) => showFeedback('error', msg)}
            />
          )}

          {screen === 'room_gi' && (isAdmin || staffConfig.showRoomGi) && (
            <RoomGIScreen
              rooms={state.rooms}
              inventaris={state.inventaris}
              roomChecks={state.roomChecks}
              pengajuan={state.pengajuan}
              customColumns={state.customColumns}
              isAdmin={isAdmin}
              activeUserName={activeUserNameDisplay}
              defaultStaffName={staffSession?.name || ''}
              initialTab={cekKamarInitialTab}
              initialRoomName={initialRoomToCheck}
              onTabChange={setCekKamarInitialTab}
              staffVisible={staffConfig.showRoomGi}
              onToggleStaffVisible={
                isAdmin ? () => handleToggleStaffFeature('showRoomGi') : undefined
              }
              onClearInitialRoom={() => setInitialRoomToCheck(null)}
              onBack={() => navigate('home')}
              onDoneToDashboard={() => {
                setInitialRoomToCheck(null);
                navigate('home');
              }}
              onAddRoom={() => {
                if (!isAdmin) {
                  showFeedback('error', 'Akses Ditolak, Hanya untuk Admin.');
                  return;
                }
                setShowAddRoomModal(true);
              }}
              onRenameRoom={isAdmin ? handleRenameRoom : undefined}
              onDeleteRoom={isAdmin ? handleDeleteRoom : undefined}
              onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
              onSaveQuickBarang={
                isAdmin
                  ? (draft) =>
                      handleSaveInventarisImmediate(draft, { stayOnScreen: true })
                  : undefined
              }
              onEditInventarisItem={
                isAdmin
                  ? (item) => {
                      setEditingInventaris(item);
                      setDefaultInventarisRoom(item.kelompok);
                      navigate('inventaris_form');
                    }
                  : undefined
              }
              onDeleteInventarisItem={
                isAdmin ? handleDeleteInventaris : undefined
              }
              onDeleteInventarisBatch={
                isAdmin ? handleDeleteInventarisBatch : undefined
              }
              onDeleteRoomsBatch={isAdmin ? handleDeleteRoomsBatch : undefined}
              onAdjustOrDeleteBarang={
                isAdmin ? handleAdjustOrDeleteBarang : undefined
              }
              onUploadRoomRows={isAdmin ? handleUploadRoomRows : undefined}
              onSubmitChecksImmediate={handleSubmitRoomChecksImmediate}
              onAdminEditBalanceRow={isAdmin ? handleAdminEditBalanceRow : undefined}
              onApproveRoomCheck={isAdmin ? handleApproveRoomCheck : undefined}
              onShowFeedback={showFeedback}
            />
          )}

          {screen === 'pengajuan' && (isAdmin || staffConfig.showPengajuan) && (
            <PengajuanListScreen
              items={state.pengajuan}
              draftItems={pengajuanDrafts}
              isAdmin={isAdmin}
              activeUserName={activeUserNameDisplay}
              ownedPengajuanIds={ownedPengajuanIds}
              allowCreate={staffConfig.allowStaffCreatePengajuan}
              allowStatusChange={isAdmin || staffConfig.allowStaffAccOrNota}
              showHarga={isAdmin || staffConfig.showPengajuanHarga}
              staffVisible={staffConfig.showPengajuan}
              onToggleStaffVisible={
                isAdmin
                  ? () => handleToggleStaffFeature('showPengajuan')
                  : undefined
              }
              backLabel={backButtonLabel}
              onBack={() => goBack(false)}
              onAddNew={() => navigate('pengajuan_form')}
              onAddColumn={() => isAdmin && setShowAddColumnModal(true)}
              onUpdateStatus={handleUpdatePengajuanStatus}
              onUploadNota={handleUploadNota}
              onRemoveDraft={handleRemovePengajuanDraft}
              onUploadDrafts={handleUploadPengajuanDrafts}
              onValidationError={(msg) => showFeedback('error', msg)}
            />
          )}

          {screen === 'pengajuan_form' &&
            !isAdmin &&
            staffConfig.allowStaffCreatePengajuan && (
              <PengajuanFormScreen
                existingItemNames={existingItemNames}
                customColumns={state.customColumns}
                backLabel={backButtonLabel}
                onBack={() => goBack(false)}
                onSubmitBatch={handleSubmitPengajuanBatch}
                onValidationError={(msg) => showFeedback('error', msg)}
              />
            )}

          {screen === 'opname' && (isAdmin || staffConfig.showOpname) && (
            <OpnameScreen
              opnameItems={state.opnameItems}
              entries={state.opnameEntries}
              isAdmin={isAdmin}
              activeUserName={activeUserNameDisplay}
              showStokAwal={staffConfig.showOpnameStokAwal}
              showOpnameRekap={staffConfig.showOpnameRekap}
              staffVisible={staffConfig.showOpname}
              onToggleStaffVisible={
                isAdmin ? () => handleToggleStaffFeature('showOpname') : undefined
              }
              backLabel={backButtonLabel}
              onBack={() => goBack(false)}
              onSelectStockItem={handleSelectStockItem}
              onAddOpnameItem={handleAddOpnameItem}
              onUpdateOpnameItemMeta={isAdmin ? handleUpdateOpnameItemMeta : undefined}
              onAddOpnameStock={isAdmin ? handleAddOpnameStock : undefined}
              onUpdateOpnameEntry={isAdmin ? handleUpdateOpnameEntry : undefined}
              onDeleteOpnameEntry={isAdmin ? handleDeleteOpnameEntry : undefined}
              onAdjustOpnameItemStock={isAdmin ? handleAdjustOpnameItemStock : undefined}
              onRenameOpnameItem={isAdmin ? handleRenameOpnameItem : undefined}
              onDeleteOpnameItem={isAdmin ? handleDeleteOpnameItem : undefined}
              onSaveAllEntries={handleSaveOpnameBatch}
              onShowFeedback={showFeedback}
              onValidationError={(msg) => showFeedback('error', msg)}
            />
          )}

          {screen === 'data_transfer' && isAdmin && (
            <DataTransferScreen
              state={state}
              isAdmin={isAdmin}
              backLabel={backButtonLabel}
              onBack={() => goBack(false)}
              onRequestAdmin={() => setShowAdminModal(true)}
              onSyncFromMainSheet={() => handleSyncFromSheet(false)}
              onApplyImportedData={handleApplyImportedData}
              onUploadRoomRows={handleUploadRoomRows}
              onPushRoomToSheet={handlePushRoomToSheet}
              onUploadAllRoomsRows={handleUploadAllRoomsRows}
              onRecordBarangKeluar={handleRecordBarangKeluar}
              onShowFeedback={showFeedback}
            />
          )}

          {screen === 'settings' && isAdmin && (
            <SettingsScreen
              state={state}
              isAdmin={isAdmin}
              adminAuth={adminAuth}
              staffConfig={staffConfig}
              appPrefs={appPrefs}
              backLabel={backButtonLabel}
              onBack={() => navigate('home')}
              onRequestAdmin={() => setShowAdminModal(true)}
              onExitAdmin={handleExitAdmin}
              onUpdateAdminAuth={handleUpdateAdminAuth}
              onUpdateStaffConfig={handleUpdateStaffConfig}
              onUpdateAppPrefs={handleUpdateAppPrefs}
              onSaveConfig={handleSaveConfig}
              onPullData={handlePullData}
              onApplyImportedData={handleApplyImportedData}
              onQuickSaveRoomOrInventarisItem={handleQuickSaveRoomOrInventarisItem}
              onOpenAddRoom={() => setShowAddRoomModal(true)}
              onRenameRoom={handleRenameRoom}
              onDeleteRoom={handleDeleteRoom}
              onOpenAddColumn={() => setShowAddColumnModal(true)}
              onOpenInventarisForm={() => {
                setEditingInventaris(null);
                setDefaultInventarisRoom(undefined);
                navigate('inventaris_form');
              }}
              onOpenDataTransfer={() => navigate('data_transfer')}
              onNavigate={navigate}
              onShowFeedback={showFeedback}
            />
          )}
        </main>
      </div>

      {navLoadingLabel && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B5B0C]/30 p-4 backdrop-blur-[2px]"
        >
          <div className="animate-pop-in flex flex-col items-center overflow-hidden rounded-3xl border border-[#478A16]/20 bg-white shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
            <div className="flex flex-col items-center px-8 py-6">
              <NaiTreeLogo size="md" />
              <div className="mt-4 h-7 w-7 animate-spin rounded-full border-3 border-[#EEF7E2] border-t-[#8A22A7]" />
              <p className="mt-3 text-sm font-extrabold text-[#2B5B0C]">
                Memuat {navLoadingLabel}...
              </p>
              <p className="mt-1 text-xs font-bold text-[#8A22A7]">
                Yayasan Nawasena Arsa Indonesia
              </p>
            </div>
          </div>
        </div>
      )}

      {exitConfirmVisible && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3 text-center text-sm font-bold text-white shadow-xl"
        >
          Tekan Kembali sekali lagi untuk keluar
        </div>
      )}

      <AdminPasswordModal
        isOpen={showAdminModal}
        adminAuth={adminAuth}
        spreadsheetId={state.spreadsheetId}
        onUpdateAdminAuth={handleUpdateAdminAuth}
        onClose={() => setShowAdminModal(false)}
        onSuccess={handleEnterAdminSuccess}
      />

      <StaffLoginModal
        isOpen={!isAdmin && showStaffLoginModal}
        users={appPrefs.users}
        foundationName={appPrefs.foundationName}
        canClose={Boolean(staffSession)}
        onClose={() => setShowStaffLoginModal(false)}
        onSwitchToAdmin={() => {
          setShowStaffLoginModal(false);
          setShowAdminModal(true);
        }}
        onSuccess={handleStaffLoginSuccess}
      />

      {isAdmin && (
        <>
          <AddColumnModal
            isOpen={showAddColumnModal}
            onClose={() => setShowAddColumnModal(false)}
            onSave={handleSaveNewColumn}
          />
          <AddRoomModal
            isOpen={showAddRoomModal}
            onClose={() => setShowAddRoomModal(false)}
            onSave={handleSaveNewRoom}
          />
        </>
      )}
    </div>
  );
}
