/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  Home,
  Package,
  PackageCheck,
  Settings,
  ShoppingCart,
} from 'lucide-react';
import {
  AppDataState,
  CustomColumn,
  InventarisItem,
  MenuScreen,
  OpnameEntry,
  OpnameGroup,
  PengajuanItem,
  PengajuanStatus,
  RoomGICheck,
  StaffFeatureConfig,
} from './types';
import {
  AdminAuthConfig,
  fetchCekKamar,
  fetchConfig,
  fetchHasilCek,
  fetchInventaris,
  fetchPengajuan,
  fetchStock,
  getInitialState,
  loadAdminAuthConfig,
  loadDailyCekSession,
  loadDailyOpnameSession,
  loadInventarisDrafts,
  loadPengajuanDrafts,
  loadStaffFeatureConfig,
  postToAppsScript,
  pullFromAppsScript,
  saveAdminAuthConfig,
  saveDailyCekSession,
  saveDailyOpnameSession,
  saveInventarisDrafts,
  saveLocalState,
  savePengajuanDrafts,
  saveStaffFeatureConfig,
  todayISO,
} from './services/storageService';
import { FeedbackBanner, FeedbackMessage } from './components/FeedbackBanner';
import { HomeScreen } from './components/HomeScreen';
import {
  InventarisFormScreen,
  InventarisListScreen,
} from './components/InventarisScreen';
import { RoomGIScreen } from './components/RoomGIScreen';
import { HasilCekScreen } from './components/HasilCekScreen';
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
import { ParsedExternalPayload } from './utils/dataTransfer';

const SCREEN_LABELS: Record<MenuScreen, string> = {
  home: 'Dashboard',
  inventaris: 'Inventaris Total',
  inventaris_form: 'Form Barang',
  room_gi: 'Cek Kamar',
  hasil_cek: 'Hasil Pengecekan',
  pengajuan: 'List Pengajuan',
  pengajuan_form: 'Buat Pengajuan',
  opname: 'Stok Opname',
  data_transfer: 'Tarik & Data Keluar',
  settings: 'Pengaturan',
};

export default function App() {
  const [state, setState] = useState<AppDataState>(() => getInitialState());
  const [historyStack, setHistoryStack] = useState<MenuScreen[]>(['home']);
  const screen = historyStack[historyStack.length - 1];
  const [isAdmin, setIsAdmin] = useState(false); // Default: Mode Staff
  const [adminAuth, setAdminAuth] = useState<AdminAuthConfig>(() =>
    loadAdminAuthConfig()
  );
  const [staffConfig, setStaffConfig] = useState<StaffFeatureConfig>(() =>
    loadStaffFeatureConfig()
  );
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showStaffCheckPopup, setShowStaffCheckPopup] = useState(true);

  const [editingInventaris, setEditingInventaris] =
    useState<InventarisItem | null>(null);
  const [inventarisDrafts, setInventarisDrafts] = useState<InventarisItem[]>(
    () => loadInventarisDrafts()
  );
  const [pengajuanDrafts, setPengajuanDrafts] = useState<PengajuanItem[]>(() =>
    loadPengajuanDrafts()
  );
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [navLoadingLabel, setNavLoadingLabel] = useState<string | null>(null);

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

  useEffect(() => {
    saveInventarisDrafts(inventarisDrafts);
  }, [inventarisDrafts]);

  useEffect(() => {
    savePengajuanDrafts(pengajuanDrafts);
  }, [pengajuanDrafts]);

  const applyRemoteData = useCallback((remoteData: Partial<AppDataState>) => {
    setState((prev) => ({
      ...prev,
      inventaris:
        remoteData.inventaris !== undefined
          ? remoteData.inventaris
          : prev.inventaris,
      customColumns:
        remoteData.customColumns !== undefined
          ? remoteData.customColumns
          : prev.customColumns,
      rooms: remoteData.rooms !== undefined ? remoteData.rooms : prev.rooms,
      roomChecks:
        remoteData.roomChecks !== undefined
          ? remoteData.roomChecks
          : prev.roomChecks,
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
          ? remoteData.opnameItems
          : prev.opnameItems,
      opnameEntries:
        remoteData.opnameEntries !== undefined
          ? remoteData.opnameEntries
          : prev.opnameEntries,
      lastSyncedAt: new Date().toISOString(),
    }));
  }, []);

  // Muat semua data asli dari Google Apps Script saat aplikasi dibuka & saat kembali ke tab
  useEffect(() => {
    let cancelled = false;
    let lastAutoSync = Date.now();

    pullFromAppsScript(state.appsScriptUrl).then((res) => {
      if (!cancelled && res.ok && res.data) {
        applyRemoteData(res.data);
      }
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastAutoSync < 15000) return;
      lastAutoSync = now;
      pullFromAppsScript(state.appsScriptUrl).then((res) => {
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
      const url = state.appsScriptUrl;
      if (target === 'home') {
        const res = await pullFromAppsScript(url);
        if (res.ok && res.data) applyRemoteData(res.data);
      } else if (target === 'inventaris') {
        const res = await fetchInventaris(url);
        if (res.ok) {
          applyRemoteData({
            inventaris: res.items ?? [],
            ...(res.customColumns ? { customColumns: res.customColumns } : {}),
          });
        }
      } else if (target === 'room_gi') {
        const [cfg, inv, cek] = await Promise.all([
          fetchConfig(url),
          fetchInventaris(url),
          fetchCekKamar(url),
        ]);
        applyRemoteData({
          ...(cfg.ok && cfg.rooms ? { rooms: cfg.rooms } : {}),
          ...(inv.ok ? { inventaris: inv.items ?? [] } : {}),
          ...(cek.ok ? { roomChecks: cek.roomChecks ?? [] } : {}),
        });
      } else if (target === 'hasil_cek') {
        const [hasil, cek] = await Promise.all([
          fetchHasilCek(url),
          fetchCekKamar(url),
        ]);
        applyRemoteData({
          ...(hasil.ok ? { hasilCekData: hasil.hasilCekData ?? null } : {}),
          ...(cek.ok ? { roomChecks: cek.roomChecks ?? [] } : {}),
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

  const goBack = useCallback((fromPopState = false) => {
    // Jika ada modal yang sedang terbuka, tutup modalnya terlebih dahulu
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

    // Sudah di Menu Utama paling awal: butuh pencet Kembali 2x untuk keluar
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

    // Pencetan ke-2 di Menu Utama: izinkan keluar
    exitArmedRef.current = false;
    setExitConfirmVisible(false);
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    if (fromPopState) {
      window.history.back();
    }
  }, []);

  // Pasang sentinel & dengarkan tombol Kembali HP (popstate)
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

  const navigate = (next: MenuScreen) => {
    if (!isAdmin) {
      if (next === 'inventaris_form' || next === 'data_transfer') return;
      if (next === 'inventaris' && !staffConfig.showInventaris) return;
      if (next === 'room_gi' && !staffConfig.showRoomGi) return;
      if (next === 'hasil_cek' && !staffConfig.showHasilCek) return;
      if (
        (next === 'pengajuan' || next === 'pengajuan_form') &&
        !staffConfig.showPengajuan
      ) {
        return;
      }
      if (next === 'pengajuan_form' && !staffConfig.allowStaffCreatePengajuan) {
        return;
      }
      if (next === 'opname' && !staffConfig.showOpname) return;
    }

    setFeedback(null);
    exitArmedRef.current = false;
    setExitConfirmVisible(false);

    if (next === 'home') {
      setEditingInventaris(null);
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
    if (next !== currentScreen) {
      const nextStack = [...currentStack, next];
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
    setNavLoadingLabel(SCREEN_LABELS[next] || 'Halaman');
    void Promise.all([
      new Promise<void>((resolve) => window.setTimeout(resolve, 480)),
      Promise.race([
        syncMenuFromApi(next),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
      ]),
    ]).finally(() => {
      if (navLoadIdRef.current === loadId) {
        setNavLoadingLabel(null);
      }
    });
  };

  const prevScreen: MenuScreen =
    historyStack.length > 1
      ? historyStack[historyStack.length - 2]
      : 'home';
  const backButtonLabel = `Kembali ke ${SCREEN_LABELS[prevScreen]}`;

  const showFeedback = (
    type: 'success' | 'error',
    title: string,
    detail?: string
  ) => {
    setFeedback({ type, title, detail });
    if (type === 'error') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleUpdateAdminAuth = (next: AdminAuthConfig) => {
    setAdminAuth(next);
    saveAdminAuthConfig(next);
  };

  const handleUpdateStaffConfig = (next: StaffFeatureConfig) => {
    setStaffConfig(next);
    saveStaffFeatureConfig(next);
  };

  const handleEnterAdminSuccess = (adminName?: string) => {
    setIsAdmin(true);
    setShowAdminModal(false);
    setShowStaffCheckPopup(false);
    const activeName = adminName || adminAuth.activeAdminName || 'Admin';
    showFeedback(
      'success',
      `MODE ADMIN AKTIF (${activeName.toUpperCase()})`,
      'Sekarang Anda bisa kelola ruangan, tambah/edit barang, tarik data, atur menu staff, dan Google Sheet.'
    );
  };

  const handleExitAdmin = () => {
    setIsAdmin(false);
    setFeedback(null);
    setShowStaffCheckPopup(true);
    const isCurrentHiddenInStaff =
      (screen === 'inventaris' && !staffConfig.showInventaris) ||
      (screen === 'room_gi' && !staffConfig.showRoomGi) ||
      (screen === 'hasil_cek' && !staffConfig.showHasilCek) ||
      ((screen === 'pengajuan' || screen === 'pengajuan_form') &&
        !staffConfig.showPengajuan) ||
      (screen === 'opname' && !staffConfig.showOpname);
    if (
      screen === 'settings' ||
      screen === 'inventaris_form' ||
      screen === 'data_transfer' ||
      isCurrentHiddenInStaff
    ) {
      const rootStack: MenuScreen[] = ['home'];
      historyStackRef.current = rootStack;
      setHistoryStack(rootStack);
    }
  };

  // --- MENU 1: INVENTARIS (SIMPAN DI PERANGKAT DULU, LALU KIRIM BATCH KE SPREADSHEET) ---
  const handleSaveInventaris = async (item: InventarisItem) => {
    if (!isAdmin) return;
    setState((prev) => {
      const exists = prev.inventaris.some((i) => i.id === item.id);
      const updated = exists
        ? prev.inventaris.map((i) => (i.id === item.id ? item : i))
        : [...prev.inventaris, item];
      return { ...prev, inventaris: updated };
    });

    setInventarisDrafts((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      return exists ? prev.map((i) => (i.id === item.id ? item : i)) : [...prev, item];
    });

    setEditingInventaris(null);
    setHistoryStack((prev) => {
      const base =
        prev[prev.length - 1] === 'inventaris_form' ? prev.slice(0, -1) : prev;
      const nextStack: MenuScreen[] =
        base[base.length - 1] === 'inventaris' ? base : [...base, 'inventaris'];
      historyStackRef.current = nextStack;
      return nextStack;
    });
    showFeedback(
      'success',
      'DISIMPAN DI PERANGKAT',
      `"${item.namaBarang}" disimpan di perangkat. Anda bisa lanjut input/cek barang lain atau lewati yang tidak dicek, lalu tekan Kirim ke Spreadsheet.`
    );
  };

  const handleRemoveInventarisDraft = (itemId: string) => {
    setInventarisDrafts((prev) => prev.filter((i) => i.id !== itemId));
    showFeedback(
      'success',
      'DRAFT DILEWATI',
      'Barang tersebut dikeluarkan dari antrean kirim ke Spreadsheet.'
    );
  };

  const handleUploadInventarisDrafts = async (): Promise<boolean> => {
    if (!isAdmin || inventarisDrafts.length === 0) return false;

    const batchRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      inventaris: inventarisDrafts,
      customColumns: state.customColumns,
    });

    let allSynced = batchRes.synced;
    let syncedCount = batchRes.synced ? inventarisDrafts.length : 0;

    if (!allSynced) {
      const remaining: InventarisItem[] = [];
      for (const item of inventarisDrafts) {
        const res = await postToAppsScript(state.appsScriptUrl, {
          action: 'addBarangBaru',
          item,
          ...item,
          customColumns: state.customColumns,
        });
        if (res.synced) {
          syncedCount++;
        } else {
          remaining.push(item);
        }
      }
      setInventarisDrafts(remaining);
      allSynced = remaining.length === 0;
    } else {
      setInventarisDrafts([]);
    }

    if (allSynced) {
      showFeedback(
        'success',
        `${syncedCount} BARANG TERKIRIM KE SPREADSHEET`,
        'Semua perubahan Inventaris Total dari perangkat sudah masuk ke Google Spreadsheet.'
      );
      void syncMenuFromApi('inventaris');
    } else {
      showFeedback(
        'error',
        'GAGAL MENGIRIM SEBAGIAN DATA',
        'Sisa data masih tersimpan aman di perangkat. Periksa koneksi internet lalu coba kirim ulang.'
      );
    }

    return allSynced;
  };

  const handleDeleteInventaris = async (item: InventarisItem) => {
    if (!isAdmin) return;
    setState((prev) => ({
      ...prev,
      inventaris: prev.inventaris.filter((i) => i.id !== item.id),
    }));

    await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteBarang',
      namaBarang: item.namaBarang,
      nomor: item.nomor,
    });

    showFeedback(
      'success',
      'BERHASIL DIHAPUS',
      `Data barang "${item.namaBarang}" sudah dihapus.`
    );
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
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Kolom "${label}" sudah ditambahkan di aplikasi dan di Google Spreadsheet.`
        : `Kolom "${label}" sudah ditambahkan di aplikasi.`
    );
  };

  const handleSyncFromSheet = useCallback(
    async (withFeedback = false): Promise<boolean> => {
      if (!isAdmin) {
        return false;
      }
      const res = await pullFromAppsScript(state.appsScriptUrl);
      if (res.ok && res.data) {
        applyRemoteData(res.data);
        if (withFeedback) {
          setFeedback({
            type: 'success',
            title: 'DATA TERSINKRON DENGAN SPREADSHEET',
            detail:
              'Seluruh daftar barang, ruangan, hasil cek, pengajuan, dan stok opname sudah diperbarui.',
          });
        }
        return true;
      }
      if (withFeedback) {
        setFeedback({
          type: 'error',
          title: 'Belum dapat menyinkronkan dengan Google Spreadsheet.',
          detail:
            res.error ||
            'Pastikan koneksi internet aktif dan URL Apps Script sudah ter-deploy.',
        });
      }
      return false;
    },
    [applyRemoteData, isAdmin, state.appsScriptUrl]
  );

  const handleSaveNewRoom = async (
    roomName: string,
    initialItems?: InitialRoomItemInput[]
  ) => {
    if (!isAdmin) return;
    if (state.rooms.some((r) => r.toLowerCase() === roomName.toLowerCase())) {
      showFeedback(
        'error',
        `Ruangan "${roomName}" sudah ada di daftar.`,
        'Silakan pakai nama ruangan lain.'
      );
      return;
    }

    const baseNomor =
      state.inventaris.length > 0
        ? Math.max(...state.inventaris.map((i) => i.nomor)) + 1
        : 1;
    const today = new Date().toISOString().slice(0, 10);
    const createdItems: InventarisItem[] = (initialItems || []).map(
      (it, idx) => ({
        id: `inv_rm_${Date.now()}_${idx}`,
        nomor: baseNomor + idx,
        kelompok: roomName,
        inspectionDate: today,
        namaBarang: it.namaBarang.trim(),
        stock: Number(it.stock || 0),
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: Number(it.baik || 0),
        kurang: Number(it.kurang || 0),
        buruk: Number(it.buruk || 0),
        totalStock:
          Number(it.baik || 0) +
          Number(it.kurang || 0) +
          Number(it.buruk || 0),
        customValues: {},
      })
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
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Ruangan "${roomName}"${
            createdItems.length > 0
              ? ` beserta ${createdItems.length} barang`
              : ''
          } sudah ditambahkan ke aplikasi dan Google Spreadsheet.`
        : `Ruangan "${roomName}"${
            createdItems.length > 0
              ? ` beserta ${createdItems.length} barang`
              : ''
          } sudah siap dipakai untuk Cek Kamar.`
    );
  };

  const handleRenameRoom = async (oldName: string, newName: string) => {
    if (!isAdmin) return;
    const oldClean = oldName.trim();
    const newClean = newName.trim();
    if (!oldClean || !newClean || oldClean === newClean) return;

    const duplicate = state.rooms.some(
      (r) =>
        r.trim().toLowerCase() === newClean.toLowerCase() &&
        r.trim().toLowerCase() !== oldClean.toLowerCase()
    );
    if (duplicate) {
      showFeedback(
        'error',
        `Ruangan "${newClean}" sudah ada.`,
        'Silakan gunakan nama ruangan lain.'
      );
      return;
    }

    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.trim().toLowerCase() === oldClean.toLowerCase() ? newClean : r
      ),
      inventaris: prev.inventaris.map((it) =>
        (it.kelompok || '').trim().toLowerCase() === oldClean.toLowerCase()
          ? { ...it, kelompok: newClean }
          : it
      ),
      roomChecks: prev.roomChecks.map((chk) =>
        chk.kamar.trim().toLowerCase() === oldClean.toLowerCase()
          ? { ...chk, kamar: newClean }
          : chk
      ),
      hasilCekData: prev.hasilCekData
        ? {
            ...prev.hasilCekData,
            rooms: prev.hasilCekData.rooms.map((rm) =>
              rm.name.trim().toLowerCase() === oldClean.toLowerCase()
                ? { ...rm, name: newClean }
                : rm
            ),
          }
        : null,
    }));

    const session = loadDailyCekSession();
    const nextDrafts = { ...session.drafts };
    if (nextDrafts[oldClean]) {
      nextDrafts[newClean] = { ...nextDrafts[oldClean], kamar: newClean };
      delete nextDrafts[oldClean];
    }
    const nextSkipped = session.skippedRooms.map((r) =>
      r.trim().toLowerCase() === oldClean.toLowerCase() ? newClean : r
    );
    const nextSent = session.sentRooms.map((r) =>
      r.trim().toLowerCase() === oldClean.toLowerCase() ? newClean : r
    );
    saveDailyCekSession({
      ...session,
      drafts: nextDrafts,
      skippedRooms: nextSkipped,
      sentRooms: nextSent,
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'renameRuangan',
      oldName: oldClean,
      newName: newClean,
    });

    showFeedback(
      'success',
      'NAMA RUANGAN DIUBAH',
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
        (r) => r.trim().toLowerCase() !== target.toLowerCase()
      ),
      roomChecks: prev.roomChecks.filter(
        (chk) => chk.kamar.trim().toLowerCase() !== target.toLowerCase()
      ),
      hasilCekData: prev.hasilCekData
        ? {
            ...prev.hasilCekData,
            rooms: prev.hasilCekData.rooms.filter(
              (rm) => rm.name.trim().toLowerCase() !== target.toLowerCase()
            ),
          }
        : null,
    }));

    const session = loadDailyCekSession();
    const nextDrafts = { ...session.drafts };
    delete nextDrafts[target];
    saveDailyCekSession({
      ...session,
      drafts: nextDrafts,
      skippedRooms: session.skippedRooms.filter(
        (r) => r.trim().toLowerCase() !== target.toLowerCase()
      ),
      sentRooms: session.sentRooms.filter(
        (r) => r.trim().toLowerCase() !== target.toLowerCase()
      ),
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteRuangan',
      roomName: target,
    });

    showFeedback(
      'success',
      'RUANGAN DIHAPUS',
      syncRes.synced
        ? `Ruangan "${target}" telah dihapus dari aplikasi & Spreadsheet.`
        : `Ruangan "${target}" telah dihapus dari daftar kamar.`
    );
  };

  const handleAddRoomItemToInventaris = async (
    roomName: string,
    draft: Omit<InventarisItem, 'id' | 'nomor'>,
    alsoToInventaris = true
  ) => {
    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.some((r) => r.toLowerCase() === roomName.toLowerCase())
        ? prev.rooms
        : [...prev.rooms, roomName],
    }));

    if (!isAdmin || !alsoToInventaris) {
      showFeedback(
        'success',
        'BARANG KAMAR DITAMBAHKAN',
        `"${draft.namaBarang}" masuk ke daftar kamar ${roomName}. Klik SIMPAN CEK KAMAR untuk menyimpan hasil pengecekan.`
      );
      return;
    }

    const nextNo =
      state.inventaris.length > 0
        ? Math.max(...state.inventaris.map((i) => i.nomor)) + 1
        : 1;
    const newItem: InventarisItem = {
      ...draft,
      id: `inv_tpl_${Date.now()}`,
      nomor: nextNo,
      kelompok: roomName,
    };

    setState((prev) => {
      const targetDate = (newItem.inspectionDate || '').trim();
      const existsIdx = prev.inventaris.findIndex(
        (x) =>
          (x.kelompok || '').toLowerCase() === roomName.toLowerCase() &&
          x.namaBarang.toLowerCase() === newItem.namaBarang.toLowerCase() &&
          (x.inspectionDate || '').trim() === targetDate
      );
      const updated =
        existsIdx >= 0
          ? prev.inventaris.map((x, i) =>
              i === existsIdx ? { ...newItem, id: x.id, nomor: x.nomor } : x
            )
          : [...prev.inventaris, newItem];
      return { ...prev, inventaris: updated };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addBarangBaru',
      item: newItem,
      ...newItem,
      customColumns: state.customColumns,
    });

    showFeedback(
      'success',
      'BARANG KAMAR TERSIMPAN',
      syncRes.synced
        ? `"${newItem.namaBarang}" (${roomName}) tersimpan ke kamar & masuk ke Inventaris Total (Spreadsheet).`
        : `"${newItem.namaBarang}" (${roomName}) tersimpan di daftar kamar & Inventaris Total.`
    );
  };

  const handlePromoteRoomsToInventaris = async () => {
    if (!isAdmin) {
      return;
    }

    const latestByRoom = new Map<string, RoomGICheck>();
    state.roomChecks.forEach((chk) => {
      const key = chk.kamar.trim().toLowerCase();
      if (!latestByRoom.has(key)) {
        latestByRoom.set(key, chk);
      }
    });

    const candidateItems: Array<{
      roomName: string;
      namaBarang: string;
      qty: number;
      baik: number;
      kurang: number;
      buruk: number;
      tanggal: string;
    }> = [];

    latestByRoom.forEach((chk) => {
      chk.items.forEach((it) => {
        const qty = Math.max(
          Number(it.jumlahPasti || 0),
          Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0)
        );
        if (qty > 0) {
          candidateItems.push({
            roomName: chk.kamar,
            namaBarang: it.barang,
            qty,
            baik: Number(it.baik || 0),
            kurang: Number(it.kurang || 0),
            buruk: Number(it.buruk || 0),
            tanggal: chk.tanggal || todayISO(),
          });
        }
      });
    });

    if (state.hasilCekData?.rooms?.length) {
      state.hasilCekData.rooms.forEach((roomObj) => {
        const roomName = roomObj.name;
        if (!roomName || latestByRoom.has(roomName.trim().toLowerCase())) return;
        Object.entries(roomObj.values || {}).forEach(([barang, rawQty]) => {
          const qty = Number(rawQty || 0);
          if (qty > 0) {
            candidateItems.push({
              roomName,
              namaBarang: barang,
              qty,
              baik: qty,
              kurang: 0,
              buruk: 0,
              tanggal: todayISO(),
            });
          }
        });
      });
    }

    if (candidateItems.length === 0) {
      showFeedback(
        'error',
        'BELUM ADA DATA RUANGAN',
        'Belum ada barang dengan jumlah terisi di data ruangan. Silakan isi Cek Kamar dulu ya.'
      );
      return;
    }

    let nextNomor =
      state.inventaris.length > 0
        ? Math.max(...state.inventaris.map((i) => i.nomor)) + 1
        : 1;
    const mergedMap = new Map<string, InventarisItem>(
      state.inventaris.map((it) => [
        `${(it.kelompok || '').trim().toLowerCase()}__${it.namaBarang.trim().toLowerCase()}__${(it.inspectionDate || '').trim()}`,
        it,
      ])
    );

    const promotedItems: InventarisItem[] = [];
    candidateItems.forEach((c, idx) => {
      const key = `${c.roomName.trim().toLowerCase()}__${c.namaBarang.trim().toLowerCase()}__${c.tanggal.trim()}`;
      const existing = mergedMap.get(key);
      const nextItem: InventarisItem = {
        id: existing?.id || `inv_room_${Date.now()}_${idx}`,
        nomor: existing?.nomor || nextNomor++,
        kelompok: c.roomName,
        inspectionDate: c.tanggal,
        namaBarang: c.namaBarang,
        stock: c.qty,
        tanggalMasuk: existing?.tanggalMasuk || c.tanggal,
        qtyIn: existing?.qtyIn ?? 0,
        tanggalKeluar: existing?.tanggalKeluar || '',
        qtyOut: existing?.qtyOut ?? 0,
        baik: c.baik,
        kurang: c.kurang,
        buruk: c.buruk,
        totalStock: c.qty,
        customValues: existing?.customValues || {},
        _overwriteExisting: Boolean(existing),
      };
      mergedMap.set(key, nextItem);
      promotedItems.push(nextItem);
    });

    const nextInventaris = Array.from(mergedMap.values());
    setState((prev) => ({
      ...prev,
      inventaris: nextInventaris,
      lastSyncedAt: new Date().toISOString(),
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      rooms: state.rooms,
      inventaris: promotedItems,
      customColumns: state.customColumns,
    });

    showFeedback(
      'success',
      'BERHASIL SINKRON KE INVENTARIS TOTAL',
      syncRes.synced
        ? `${promotedItems.length} data barang ruangan sudah masuk ke Inventaris Total & Google Spreadsheet.`
        : `${promotedItems.length} data barang ruangan sudah dimasukkan ke Inventaris Total.`
    );
  };

  // --- MENU 2: ROOM GI ---
  const handleSaveRoomChecksBatch = async (
    checks: RoomGICheck[],
    alsoSyncToInventaris = false,
    skippedRooms: string[] = []
  ): Promise<{ ok: boolean; driveFileUrl?: string; driveFileName?: string }> => {
    if (checks.length === 0) return { ok: false };

    const syncedItems: InventarisItem[] = [];

    setState((prev) => {
      let nextInventaris = prev.inventaris;

      if (isAdmin && alsoSyncToInventaris) {
        let nextNomor =
          prev.inventaris.length > 0
            ? Math.max(...prev.inventaris.map((i) => i.nomor)) + 1
            : 1;
        const map = new Map<string, InventarisItem>(
          prev.inventaris.map((it) => [
            `${(it.kelompok || '').trim().toLowerCase()}__${it.namaBarang.trim().toLowerCase()}__${(it.inspectionDate || '').trim()}`,
            it,
          ])
        );

        checks.forEach((check) => {
          const checkDate = (check.tanggal || todayISO()).trim();
          check.items.forEach((it, idx) => {
            const total = Math.max(
              Number(it.jumlahPasti || 0),
              Number(it.baik || 0) +
                Number(it.kurang || 0) +
                Number(it.buruk || 0)
            );
            if (total <= 0) return;

            const key = `${check.kamar.trim().toLowerCase()}__${it.barang.trim().toLowerCase()}__${checkDate}`;
            const existing = map.get(key);
            const itemObj: InventarisItem = {
              id: existing?.id || `inv_gi_${Date.now()}_${syncedItems.length}_${idx}`,
              nomor: existing?.nomor || nextNomor++,
              kelompok: check.kamar,
              inspectionDate: checkDate,
              namaBarang: it.barang,
              stock: total,
              tanggalMasuk:
                existing?.tanggalMasuk || checkDate,
              qtyIn: existing?.qtyIn ?? 0,
              tanggalKeluar: existing?.tanggalKeluar || '',
              qtyOut: existing?.qtyOut ?? 0,
              baik: Number(it.baik || 0),
              kurang: Number(it.kurang || 0),
              buruk: Number(it.buruk || 0),
              totalStock: total,
              customValues: existing?.customValues || {},
              _overwriteExisting: Boolean(existing),
            };
            map.set(key, itemObj);
            syncedItems.push(itemObj);
          });
        });

        nextInventaris = Array.from(map.values());
      }

      // Gantikan hanya jika kamar + periode + petugas sama persis; beda hari atau beda petugas tetap tersimpan sebagai data baru
      const incomingKeys = new Set(
        checks.map(
          (c) =>
            `${c.kamar.trim().toLowerCase()}__${c.periode.trim()}__${(c.petugas || '').trim().toLowerCase()}`
        )
      );
      const filteredExisting = prev.roomChecks.filter(
        (old) =>
          !incomingKeys.has(
            `${old.kamar.trim().toLowerCase()}__${old.periode.trim()}__${(old.petugas || '').trim().toLowerCase()}`
          )
      );

      return {
        ...prev,
        roomChecks: [...checks, ...filteredExisting],
        inventaris: nextInventaris,
      };
    });

    // Kirim sekaligus dalam 1 batch ke Spreadsheet & simpan laporan PDF ke Google Drive
    let allSynced = false;
    let driveFileUrl: string | undefined;
    let driveFileName: string | undefined;

    const batchRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      rooms: checks.map((c) => c.kamar),
      roomChecks: checks,
      skippedRooms,
      saveToDrive: true,
      inventaris:
        isAdmin && alsoSyncToInventaris && syncedItems.length > 0
          ? syncedItems
          : [],
      customColumns: state.customColumns,
    });

    if (batchRes.synced) {
      allSynced = true;
      if (typeof batchRes.data?.driveFileUrl === 'string' && batchRes.data.driveFileUrl) {
        driveFileUrl = batchRes.data.driveFileUrl;
      }
      if (typeof batchRes.data?.driveFileName === 'string' && batchRes.data.driveFileName) {
        driveFileName = batchRes.data.driveFileName;
      }
    } else {
      let okCount = 0;
      for (const chk of checks) {
        const res = await postToAppsScript(state.appsScriptUrl, {
          action: 'addCekKamar',
          check: chk,
          ...chk,
        });
        if (res.synced) okCount++;
      }
      if (okCount === checks.length) {
        const driveRes = await postToAppsScript(state.appsScriptUrl, {
          action: 'saveRoomChecksToDrive',
          roomChecks: checks,
          skippedRooms,
        });
        if (driveRes.synced && typeof driveRes.data?.driveFileUrl === 'string') {
          driveFileUrl = driveRes.data.driveFileUrl;
          driveFileName =
            typeof driveRes.data?.driveFileName === 'string'
              ? driveRes.data.driveFileName
              : undefined;
        }
      }
      if (isAdmin && alsoSyncToInventaris && syncedItems.length > 0) {
        for (const item of syncedItems) {
          await postToAppsScript(state.appsScriptUrl, {
            action: 'addBarangBaru',
            item,
            ...item,
            customColumns: state.customColumns,
          });
        }
      }
      allSynced = okCount === checks.length;
    }

    const roomListLabel = checks.map((c) => c.kamar).join(', ');
    if (allSynced) {
      showFeedback(
        'success',
        driveFileUrl
          ? `${checks.length} KAMAR TERSIMPAN KE DRIVE & SPREADSHEET`
          : `${checks.length} KAMAR TERKIRIM KE SPREADSHEET`,
        `Hasil cek (${roomListLabel})${
          isAdmin && alsoSyncToInventaris && syncedItems.length > 0
            ? ` beserta ${syncedItems.length} barang Inventaris Total`
            : ''
        } sudah masuk ke Google Spreadsheet${
          driveFileName ? ` dan Google Drive (${driveFileName})` : ' & Google Drive'
        }.`
      );
      void syncMenuFromApi('hasil_cek');
    } else {
      showFeedback(
        'error',
        'GAGAL MENGIRIM SEBAGIAN DATA',
        'Data masih tersimpan aman di perangkat. Periksa koneksi internet lalu coba Simpan Final ulang.'
      );
    }

    return { ok: allSynced, driveFileUrl, driveFileName };
  };

  // --- MENU 4: PENGAJUAN (SIMPAN DI PERANGKAT DULU, LALU KIRIM BATCH KE SPREADSHEET) ---
  const handleSavePengajuan = async (item: PengajuanItem) => {
    setPengajuanDrafts((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      return exists ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
    });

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
      'PENGAJUAN DISIMPAN DI PERANGKAT',
      `"${item.namaBarang}" tersimpan di perangkat. Tekan "Kirim Semua ke Spreadsheet" saat semua pengajuan selesai dicatat.`
    );
  };

  const handleRemovePengajuanDraft = (itemId: string) => {
    setPengajuanDrafts((prev) => prev.filter((p) => p.id !== itemId));
    showFeedback(
      'success',
      'PENGAJUAN DILEWATI',
      'Pengajuan dikeluarkan dari antrean kirim ke Spreadsheet.'
    );
  };

  const handleUploadPengajuanDrafts = async (): Promise<boolean> => {
    if (pengajuanDrafts.length === 0) return false;
    const syncedItems: PengajuanItem[] = [];
    const failedItems: PengajuanItem[] = [];

    for (const item of pengajuanDrafts) {
      const { fotoBarang, fotoShopee, fotoNota, ...metaWithoutPhotos } = item;
      const syncRes = await postToAppsScript(state.appsScriptUrl, {
        action: 'addPengajuan',
        item: metaWithoutPhotos,
        ...metaWithoutPhotos,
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
        `${syncedItems.length} PENGAJUAN TERKIRIM KE SPREADSHEET`,
        'Semua pengajuan & foto 01_BARANG / 02_SHOPEE sudah masuk ke Spreadsheet dan Google Drive.'
      );
      void syncMenuFromApi('pengajuan');
    } else {
      showFeedback(
        'error',
        'GAGAL MENGIRIM SEBAGIAN PENGAJUAN',
        `${failedItems.length} pengajuan masih tersimpan di perangkat. Coba kirim ulang saat koneksi stabil.`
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
      status: nextStatus,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Status "${item.namaBarang}" diubah menjadi ${nextStatus} di Spreadsheet.`
        : `Status "${item.namaBarang}" berhasil diubah menjadi ${nextStatus}.`
    );
  };

  const handleUploadNota = async (
    item: PengajuanItem,
    fotoNotaDataUrl: string
  ) => {
    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'uploadNota',
      id: item.id,
      namaBarang: item.namaBarang,
      tanggal: item.tanggal,
      fotoNotaBase64: fotoNotaDataUrl,
      fotoNota: fotoNotaDataUrl,
      status: 'SELESAI',
    });

    const finalUrl =
      typeof syncRes.data?.fotoNotaUrl === 'string' && syncRes.data.fotoNotaUrl
        ? syncRes.data.fotoNotaUrl
        : fotoNotaDataUrl;

    setState((prev) => ({
      ...prev,
      pengajuan: prev.pengajuan.map((p) =>
        p.id === item.id
          ? { ...p, fotoNota: finalUrl, status: 'SELESAI' }
          : p
      ),
    }));

    showFeedback(
      'success',
      'FOTO NOTA BERHASIL DISIMPAN',
      syncRes.synced
        ? `03_NOTA untuk "${item.namaBarang}" sudah tersimpan urut di Drive dan status menjadi SELESAI.`
        : `03_NOTA untuk "${item.namaBarang}" sudah tersimpan dan status menjadi SELESAI.`
    );
  };

  // --- MENU 5: STOK OPNAME ---
  const handleAddOpnameItem = async (group: OpnameGroup, name: string) => {
    if (!isAdmin) return;
    setState((prev) => ({
      ...prev,
      opnameItems: [...prev.opnameItems, { group, name }],
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addJenisStock',
      group,
      name,
      jenis: `${group} - ${name.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Barang "${name}" (${group}) ditambahkan ke aplikasi dan Spreadsheet.`
        : `Barang "${name}" (${group}) siap dicatat.`
    );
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

    const duplicate = state.opnameItems.some(
      (it) =>
        it.group === group &&
        it.name.trim().toLowerCase() === newClean.toLowerCase() &&
        it.name.trim().toLowerCase() !== oldClean.toLowerCase()
    );
    if (duplicate) {
      showFeedback(
        'error',
        `Barang "${newClean}" sudah ada di kategori ${group}.`
      );
      return;
    }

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

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'renameJenisStock',
      group,
      oldName: oldClean,
      newName: newClean,
      oldJenis: `${group} - ${oldClean.toUpperCase()}`,
      newJenis: `${group} - ${newClean.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'NAMA BARANG GUDANG DIUBAH',
      syncRes.synced
        ? `"${oldClean}" diubah menjadi "${newClean}" di aplikasi & Spreadsheet.`
        : `"${oldClean}" diubah menjadi "${newClean}".`
    );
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

    const targetKey = `${group}__${target.toUpperCase()}`;
    const session = loadDailyOpnameSession();
    const nextDrafts = { ...session.drafts };
    delete nextDrafts[targetKey];
    saveDailyOpnameSession({
      ...session,
      drafts: nextDrafts,
      skippedKeys: session.skippedKeys.filter((k) => k !== targetKey),
      sentKeys: session.sentKeys.filter((k) => k !== targetKey),
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'deleteJenisStock',
      group,
      name: target,
      jenis: `${group} - ${target.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'BARANG GUDANG DIHAPUS',
      syncRes.synced
        ? `Barang "${target}" (${group}) dihapus dari aplikasi & Spreadsheet.`
        : `Barang "${target}" (${group}) dihapus dari daftar.`
    );
  };

  const handleSaveOpnameBatch = async (
    entriesToSend: OpnameEntry[]
  ): Promise<boolean> => {
    if (entriesToSend.length === 0) return false;

    const batchRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'importDataBatch',
      opnameEntries: entriesToSend,
    });

    const syncedList: OpnameEntry[] = batchRes.synced ? [...entriesToSend] : [];
    if (!batchRes.synced) {
      for (const entry of entriesToSend) {
        const res = await postToAppsScript(state.appsScriptUrl, {
          action: 'addStock',
          entry,
          ...entry,
          jenis: `${entry.group} - ${entry.kategori.toUpperCase()}`,
        });
        if (res.synced) {
          syncedList.push(entry);
        }
      }
    }

    if (syncedList.length > 0) {
      setState((prev) => {
        const syncedIds = new Set(syncedList.map((e) => e.id));
        const filteredPrev = prev.opnameEntries.filter(
          (e) => !syncedIds.has(e.id)
        );
        return {
          ...prev,
          opnameEntries: [...filteredPrev, ...syncedList],
        };
      });
    }

    const allSynced = syncedList.length === entriesToSend.length;
    if (allSynced) {
      showFeedback(
        'success',
        `${syncedList.length} OPNAME TERKIRIM KE SPREADSHEET`,
        'Seluruh pencatatan Stok Opname dari perangkat sudah masuk ke Google Spreadsheet.'
      );
      void syncMenuFromApi('opname');
    } else {
      showFeedback(
        'error',
        'GAGAL MENGIRIM OPNAME KE SPREADSHEET',
        'Data masih tersimpan aman di perangkat. Periksa koneksi lalu coba kirim ulang.'
      );
    }

    return allSynced;
  };

  // --- SETTINGS (KHUSUS ADMIN) ---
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
    if (!isAdmin) {
      return;
    }
    applyRemoteData(remoteData);
  };

  // --- TARIK DATA DARI LUAR (KHUSUS ADMIN) & DATA KELUAR ---
  const handleApplyImportedData = async (
    payload: ParsedExternalPayload,
    replaceMode: 'merge' | 'replace'
  ) => {
    if (!isAdmin) {
      return;
    }
    setState((prev) => {
      const mergeInventaris = (): InventarisItem[] => {
        if (payload.inventaris.length === 0) return prev.inventaris;
        if (replaceMode === 'replace') return payload.inventaris;
        const map = new Map(
          prev.inventaris.map((i) => [
            `${(i.kelompok || '').trim().toLowerCase()}__${i.namaBarang.trim().toLowerCase()}`,
            i,
          ])
        );
        payload.inventaris.forEach((incoming) => {
          const key = `${(incoming.kelompok || '').trim().toLowerCase()}__${incoming.namaBarang.trim().toLowerCase()}`;
          const existing = map.get(key);
          map.set(key, existing ? { ...incoming, id: existing.id, nomor: existing.nomor } : incoming);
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
      'DATA BERHASIL DISIMPAN & DISINKRONKAN',
      syncRes.synced
        ? `${total} data dari "${payload.sourceLabel}" sudah masuk ke aplikasi & Google Spreadsheet.`
        : `${total} data dari "${payload.sourceLabel}" sudah masuk dan tersimpan di aplikasi.`
    );
    if (syncRes.synced) {
      void syncMenuFromApi('hasil_cek');
    }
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

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addBarangBaru',
      item: updatedItem,
      ...updatedItem,
      customColumns: state.customColumns,
    });

    showFeedback(
      'success',
      'DATA BARANG KELUAR TERSIMPAN',
      syncRes.synced
        ? `${qtyOut} unit "${item.namaBarang}" dicatat keluar (${tanggalKeluar}) dan disinkronkan ke Spreadsheet.`
        : `${qtyOut} unit "${item.namaBarang}" dicatat keluar (${tanggalKeluar}).`
    );
  };

  const isMenuActive = (target: MenuScreen[]) => target.includes(screen);

  const allSidebarMenus: Array<{
    label: string;
    screen: MenuScreen;
    match: MenuScreen[];
    icon: typeof Home;
    staffVisible: boolean;
  }> = [
    {
      label: 'Menu Utama',
      screen: 'home',
      match: ['home'],
      icon: Home,
      staffVisible: true,
    },
    {
      label: 'Inventaris Total',
      screen: 'inventaris',
      match: ['inventaris', 'inventaris_form'],
      icon: Package,
      staffVisible: staffConfig.showInventaris,
    },
    {
      label: 'Cek Kamar / GI',
      screen: 'room_gi',
      match: ['room_gi'],
      icon: BedDouble,
      staffVisible: staffConfig.showRoomGi,
    },
    {
      label: 'Hasil Pengecekan',
      screen: 'hasil_cek',
      match: ['hasil_cek'],
      icon: BarChart3,
      staffVisible: staffConfig.showHasilCek,
    },
    {
      label: 'List Pengajuan',
      screen: 'pengajuan',
      match: ['pengajuan', 'pengajuan_form'],
      icon: ShoppingCart,
      staffVisible: staffConfig.showPengajuan,
    },
    {
      label: 'Stok Opname',
      screen: 'opname',
      match: ['opname'],
      icon: PackageCheck,
      staffVisible: staffConfig.showOpname,
    },
  ];
  const sidebarMenus = isAdmin
    ? allSidebarMenus
    : allSidebarMenus.filter((m) => m.staffVisible);

  return (
    <div className="min-h-screen text-slate-900 md:flex">
      {/* SIDEBAR LAPTOP (LAYAR BESAR): Tetap di kiri + identitas warna logo NAI */}
      <aside
        aria-label="Sidebar Navigasi Laptop"
        className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-[#661278]/15 md:bg-white/95 md:backdrop-blur-sm lg:w-72"
      >
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-[#78B81E] via-[#661278] to-[#78B81E]" />
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex flex-col items-start rounded-2xl border border-[#661278]/10 bg-gradient-to-br from-[#F7EFFA]/80 to-[#F1F8E5]/70 p-3.5 text-left transition-colors hover:border-[#661278]/30"
          >
            <img
              src="/assets/logo-nawasena.png"
              alt="Logo Yayasan Nawasena Arsa Indonesia"
              className="mb-2.5 h-12 w-auto object-contain"
            />
            <span className="text-base font-extrabold tracking-tight text-[#4B0A59]">
              Sistem Aset Nawasena
            </span>
            <span className="text-xs font-semibold text-[#588F0D]">
              Yayasan Nawasena Arsa Indonesia
            </span>
          </button>

          <nav aria-label="Navigasi Utama Laptop" className="space-y-1.5">
            {sidebarMenus.map((item) => {
              const Icon = item.icon;
              const active = isMenuActive(item.match);
              return (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => navigate(item.screen)}
                  className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-all duration-150 ${
                    active
                      ? 'bg-gradient-to-r from-[#661278] to-[#4B0A59] text-white shadow-[0_6px_16px_-6px_rgba(102,18,120,0.48)]'
                      : 'text-slate-700 hover:bg-[#F7EFFA] hover:text-[#4B0A59]'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      active ? 'text-[#B8DF7E]' : 'text-[#661278]/75'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('data_transfer')}
                className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-all duration-150 ${
                  isMenuActive(['data_transfer'])
                    ? 'bg-gradient-to-r from-[#588F0D] to-[#3F6C07] text-white shadow-[0_6px_16px_-6px_rgba(88,143,13,0.45)]'
                    : 'text-slate-700 hover:bg-[#F1F8E5] hover:text-[#3F6C07]'
                }`}
              >
                <ArrowLeftRight
                  className={`h-5 w-5 shrink-0 ${
                    isMenuActive(['data_transfer'])
                      ? 'text-white'
                      : 'text-[#588F0D]'
                  }`}
                />
                <span className="truncate">Tarik &amp; Data Keluar</span>
              </button>
            )}

          </nav>
        </div>
      </aside>

      {/* KOLOM KONTEN UTAMA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* HEADER ATAS (HP & LAPTOP): Menu Pengaturan & Mode Staff/Admin hanya ada di atas */}
        <header className="sticky top-0 z-30 border-b border-[#661278]/15 bg-white/95 backdrop-blur-md">
          <div className="h-1 w-full bg-gradient-to-r from-[#78B81E] via-[#661278] to-[#78B81E]" />
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex min-w-0 items-center gap-2.5 text-left md:hidden"
            >
              <img
                src="/assets/logo-nawasena.png"
                alt="Logo Nawasena"
                className="h-9 w-auto shrink-0 object-contain"
              />
              <span className="truncate text-base font-extrabold tracking-tight text-[#4B0A59]">
                Sistem Aset Nawasena
              </span>
            </button>

            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className="truncate text-sm font-extrabold text-[#4B0A59]">
                {SCREEN_LABELS[screen]}
              </span>
              <span className="text-[#78B81E]" aria-hidden="true">
                ·
              </span>
              <span className="truncate text-xs font-semibold text-slate-600">
                Yayasan Nawasena Arsa Indonesia
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => navigate('settings')}
                aria-label="Buka Pengaturan"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap sm:text-sm ${
                  isMenuActive(['settings'])
                    ? 'bg-[#661278] text-white shadow-sm'
                    : 'border border-[#661278]/25 bg-white text-[#4B0A59] hover:bg-[#F7EFFA]'
                }`}
              >
                <Settings className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>Pengaturan</span>
              </button>

              {isAdmin ? (
                <button
                  type="button"
                  onClick={handleExitAdmin}
                  title="Klik untuk kembali ke Mode Staff"
                  className="min-h-[40px] rounded-xl bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-red-700 whitespace-nowrap sm:text-sm"
                >
                  Mode Admin
                </button>
              ) : (
                <span className="inline-flex min-h-[40px] items-center rounded-xl bg-[#588F0D] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm whitespace-nowrap sm:text-sm">
                  Mode Staff
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-10 sm:px-6 md:py-8 md:pb-12">
          <FeedbackBanner
            feedback={feedback}
            onClose={() => setFeedback(null)}
          />

        {screen === 'home' && (
          <HomeScreen
            state={state}
            isAdmin={isAdmin}
            staffConfig={staffConfig}
            showStaffCheckPopup={showStaffCheckPopup}
            onDismissStaffCheckPopup={() => setShowStaffCheckPopup(false)}
            draftCounts={{
              inventaris: inventarisDrafts.length,
              cekKamar: Object.keys(loadDailyCekSession().drafts).length,
              pengajuan: pengajuanDrafts.length,
              opname: Object.keys(loadDailyOpnameSession().drafts).length,
            }}
            onNavigate={navigate}
            onOpenDataTransfer={() => navigate('data_transfer')}
            onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
            onQuickAddBarang={() => {
              if (!isAdmin) return;
              setEditingInventaris(null);
              navigate('inventaris_form');
            }}
            onQuickAddKolom={() => isAdmin && setShowAddColumnModal(true)}
            onQuickAddRuangan={() => isAdmin && setShowAddRoomModal(true)}
          />
        )}

        {screen === 'inventaris' && (
          <InventarisListScreen
            items={state.inventaris}
            draftItems={inventarisDrafts}
            customColumns={state.customColumns}
            rooms={state.rooms}
            hasRoomSourceData={
              state.roomChecks.length > 0 ||
              Boolean(state.hasilCekData?.rooms?.length)
            }
            isAdmin={isAdmin}
            showSummary={staffConfig.showInventarisSummary}
            showDiagram={staffConfig.showInventarisDiagram}
            showStockCols={staffConfig.showInventarisStockCols}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
            onPromoteRoomsToInventaris={handlePromoteRoomsToInventaris}
            onAddNew={() => {
              if (!isAdmin) return;
              setEditingInventaris(null);
              navigate('inventaris_form');
            }}
            onEdit={(item) => {
              if (!isAdmin) return;
              setEditingInventaris(item);
              navigate('inventaris_form');
            }}
            onDelete={handleDeleteInventaris}
            onRemoveDraft={handleRemoveInventarisDraft}
            onUploadDrafts={handleUploadInventarisDrafts}
            onAddColumn={() => isAdmin && setShowAddColumnModal(true)}
          />
        )}

        {screen === 'inventaris_form' && isAdmin && (
          <InventarisFormScreen
            initialItem={editingInventaris}
            nextNomor={
              state.inventaris.length > 0
                ? Math.max(...state.inventaris.map((i) => i.nomor)) + 1
                : 1
            }
            customColumns={state.customColumns}
            rooms={state.rooms}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSave={handleSaveInventaris}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'room_gi' && (
          <RoomGIScreen
            rooms={state.rooms}
            inventaris={state.inventaris}
            roomChecks={state.roomChecks}
            isAdmin={isAdmin}
            showRoomItemQty={staffConfig.showRoomItemQty}
            allowStaffAddRoomItem={staffConfig.allowStaffAddRoomItem}
            showConditionChecks={staffConfig.showRoomConditionChecks}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onAddRoom={() => {
              if (isAdmin) {
                setShowAddRoomModal(true);
              }
            }}
            onRenameRoom={isAdmin ? handleRenameRoom : undefined}
            onDeleteRoom={isAdmin ? handleDeleteRoom : undefined}
            onSyncSheet={isAdmin ? () => handleSyncFromSheet(true) : undefined}
            onOpenImportTemplate={() => navigate('data_transfer')}
            onAddRoomItemToInventaris={handleAddRoomItemToInventaris}
            onSaveAllChecks={handleSaveRoomChecksBatch}
            onShowFeedback={showFeedback}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'hasil_cek' && (
          <HasilCekScreen
            rooms={state.rooms}
            inventaris={state.inventaris}
            roomChecks={state.roomChecks}
            hasilCekData={state.hasilCekData}
            isAdmin={isAdmin}
            showDiagram={staffConfig.showHasilCekDiagram}
            showNeraca={staffConfig.showHasilCekNeraca}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onPromoteRoomsToInventaris={handlePromoteRoomsToInventaris}
          />
        )}

        {screen === 'pengajuan' && (
          <PengajuanListScreen
            items={state.pengajuan}
            draftItems={pengajuanDrafts}
            isAdmin={isAdmin}
            allowCreate={staffConfig.allowStaffCreatePengajuan}
            allowStatusChange={staffConfig.allowStaffAccOrNota}
            showHarga={staffConfig.showPengajuanHarga}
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

        {screen === 'pengajuan_form' && (
          <PengajuanFormScreen
            customColumns={state.customColumns}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSave={handleSavePengajuan}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'opname' && (
          <OpnameScreen
            opnameItems={state.opnameItems}
            entries={state.opnameEntries}
            isAdmin={isAdmin}
            showStokAwal={staffConfig.showOpnameStokAwal}
            showOpnameRekap={staffConfig.showOpnameRekap}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSelectStockItem={handleSelectStockItem}
            onAddOpnameItem={handleAddOpnameItem}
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
            onSyncFromMainSheet={
              isAdmin ? () => handleSyncFromSheet(false) : async () => false
            }
            onApplyImportedData={handleApplyImportedData}
            onRecordBarangKeluar={handleRecordBarangKeluar}
            onShowFeedback={showFeedback}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            state={state}
            isAdmin={isAdmin}
            adminAuth={adminAuth}
            staffConfig={staffConfig}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onRequestAdmin={() => setShowAdminModal(true)}
            onExitAdmin={handleExitAdmin}
            onUpdateAdminAuth={handleUpdateAdminAuth}
            onUpdateStaffConfig={handleUpdateStaffConfig}
            onSaveConfig={handleSaveConfig}
            onPullData={handlePullData}
            onApplyImportedData={handleApplyImportedData}
            onQuickSaveRoomOrInventarisItem={handleAddRoomItemToInventaris}
            onOpenAddRoom={() => setShowAddRoomModal(true)}
            onRenameRoom={handleRenameRoom}
            onDeleteRoom={handleDeleteRoom}
            onOpenAddColumn={() => setShowAddColumnModal(true)}
            onOpenInventarisForm={() => {
              setEditingInventaris(null);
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280530]/40 p-4 backdrop-blur-[3px]"
        >
          <div className="animate-pop-in flex flex-col items-center rounded-3xl border border-[#661278]/20 bg-white/95 px-8 py-6 shadow-2xl">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <div className="absolute inset-0 animate-spin rounded-full border-4 border-[#E4F3CE] border-t-[#78B81E] border-r-[#661278]" />
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 shadow-sm ring-1 ring-[#661278]/15">
                <img
                  src="/assets/logo-nawasena.png"
                  alt="Logo NAI"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
            <p className="mt-4 text-sm font-extrabold tracking-tight text-[#4B0A59]">
              Memuat {navLoadingLabel}...
            </p>
            <p className="mt-1 text-xs font-semibold text-[#588F0D]">
              Nawasena Arsa Indonesia
            </p>
          </div>
        </div>
      )}

      {exitConfirmVisible && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3 text-center text-sm font-bold text-white shadow-xl sm:text-base"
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
