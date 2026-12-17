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
  Lock,
  Package,
  PackageCheck,
  Settings,
  ShieldCheck,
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
} from './types';
import {
  fetchCekKamar,
  fetchConfig,
  fetchHasilCek,
  fetchInventaris,
  fetchPengajuan,
  fetchStock,
  getInitialState,
  postToAppsScript,
  pullFromAppsScript,
  saveLocalState,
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
  home: 'Menu Utama',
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
  const [showAdminModal, setShowAdminModal] = useState(false);

  const [editingInventaris, setEditingInventaris] =
    useState<InventarisItem | null>(null);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);

  const historyStackRef = useRef<MenuScreen[]>(historyStack);
  const showAdminModalRef = useRef(showAdminModal);
  const showAddColumnModalRef = useRef(showAddColumnModal);
  const showAddRoomModalRef = useRef(showAddRoomModal);
  const exitArmedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  historyStackRef.current = historyStack;
  showAdminModalRef.current = showAdminModal;
  showAddColumnModalRef.current = showAddColumnModal;
  showAddRoomModalRef.current = showAddRoomModal;

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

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
    if (!isAdmin && (next === 'settings' || next === 'inventaris_form')) {
      setShowAdminModal(true);
      return;
    }

    setFeedback(null);
    exitArmedRef.current = false;
    setExitConfirmVisible(false);

    if (next === 'home') {
      setEditingInventaris(null);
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
    void syncMenuFromApi(next);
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

  const handleEnterAdminSuccess = () => {
    setIsAdmin(true);
    setShowAdminModal(false);
    showFeedback(
      'success',
      'MODE ADMIN AKTIF',
      'Sekarang Anda bisa tambah/edit barang, tambah kolom/ruangan, dan mengatur link Google Sheet.'
    );
  };

  const handleExitAdmin = () => {
    setIsAdmin(false);
    if (screen === 'settings' || screen === 'inventaris_form') {
      const rootStack: MenuScreen[] = ['home'];
      historyStackRef.current = rootStack;
      setHistoryStack(rootStack);
    }
    showFeedback(
      'success',
      'KEMBALI KE MODE STAFF',
      'Tampilan sekarang aman untuk pengecekan dan input harian Staff.'
    );
  };

  // --- MENU 1: INVENTARIS ---
  const handleSaveInventaris = async (item: InventarisItem) => {
    if (!isAdmin) return;
    setState((prev) => {
      const exists = prev.inventaris.some((i) => i.id === item.id);
      const updated = exists
        ? prev.inventaris.map((i) => (i.id === item.id ? item : i))
        : [...prev.inventaris, item];
      return { ...prev, inventaris: updated };
    });

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addBarangBaru',
      item,
      ...item,
      customColumns: state.customColumns,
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
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Barang "${item.namaBarang}" sudah tersimpan dan masuk ke Google Spreadsheet.`
        : `Barang "${item.namaBarang}" sudah tersimpan di aplikasi.`
    );
    void syncMenuFromApi('inventaris');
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
    [applyRemoteData, state.appsScriptUrl]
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

  const handleAddRoomItemToInventaris = async (
    roomName: string,
    draft: Omit<InventarisItem, 'id' | 'nomor'>
  ) => {
    if (!isAdmin) return;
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
      const existsIdx = prev.inventaris.findIndex(
        (x) => x.namaBarang.toLowerCase() === newItem.namaBarang.toLowerCase()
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
        ? `"${newItem.namaBarang}" (${roomName}) tersimpan sesuai template & masuk ke Google Spreadsheet.`
        : `"${newItem.namaBarang}" (${roomName}) tersimpan di daftar kamar.`
    );
  };

  // --- MENU 2: ROOM GI ---
  const handleSaveRoomGI = async (check: RoomGICheck) => {
    setState((prev) => ({
      ...prev,
      roomChecks: [check, ...prev.roomChecks],
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addCekKamar',
      check,
      ...check,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Hasil cek ${check.kamar} sudah masuk ke Spreadsheet & Menu Hasil Pengecekan.`
        : `Hasil cek ${check.kamar} sudah tersimpan dan otomatis masuk ke Hasil Pengecekan.`
    );
    void syncMenuFromApi('hasil_cek');
  };

  // --- MENU 4: PENGAJUAN ---
  const handleSavePengajuan = async (item: PengajuanItem) => {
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

    const savedItem: PengajuanItem = {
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
    };

    setState((prev) => ({
      ...prev,
      pengajuan: [savedItem, ...prev.pengajuan],
    }));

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
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Pengajuan "${item.namaBarang}" & foto 01_BARANG / 02_SHOPEE sudah tersimpan urut di Drive.`
        : `Pengajuan "${item.namaBarang}" tersimpan. Nanti setelah ACC, unggah Foto Nota (03_NOTA) ya.`
    );
    void syncMenuFromApi('pengajuan');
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

  const handleSaveOpname = async (entry: OpnameEntry) => {
    setState((prev) => ({
      ...prev,
      opnameEntries: [...prev.opnameEntries, entry],
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'addStock',
      entry,
      ...entry,
      jenis: `${entry.group} - ${entry.kategori.toUpperCase()}`,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Opname ${entry.kategori} tersisa ${entry.totalKeseluruhan} dan masuk ke Spreadsheet.`
        : `Opname ${entry.kategori} tersisa ${entry.totalKeseluruhan}.`
    );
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
    applyRemoteData(remoteData);
  };

  // --- TARIK DATA DARI LUAR (KHUSUS ADMIN) & DATA KELUAR ---
  const handleApplyImportedData = async (
    payload: ParsedExternalPayload,
    replaceMode: 'merge' | 'replace'
  ) => {
    if (!isAdmin) {
      setShowAdminModal(true);
      return;
    }
    setState((prev) => {
      const mergeInventaris = (): InventarisItem[] => {
        if (payload.inventaris.length === 0) return prev.inventaris;
        if (replaceMode === 'replace') return payload.inventaris;
        const map = new Map(
          prev.inventaris.map((i) => [i.namaBarang.toLowerCase(), i])
        );
        payload.inventaris.forEach((incoming) => {
          map.set(incoming.namaBarang.toLowerCase(), incoming);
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

  const sidebarMenus: Array<{
    label: string;
    screen: MenuScreen;
    match: MenuScreen[];
    icon: typeof Home;
  }> = [
    { label: 'Menu Utama', screen: 'home', match: ['home'], icon: Home },
    {
      label: '1. Inventaris Total',
      screen: 'inventaris',
      match: ['inventaris', 'inventaris_form'],
      icon: Package,
    },
    {
      label: '2. Cek Kamar / GI',
      screen: 'room_gi',
      match: ['room_gi'],
      icon: BedDouble,
    },
    {
      label: '3. Hasil Pengecekan',
      screen: 'hasil_cek',
      match: ['hasil_cek'],
      icon: BarChart3,
    },
    {
      label: '4. List Pengajuan',
      screen: 'pengajuan',
      match: ['pengajuan', 'pengajuan_form'],
      icon: ShoppingCart,
    },
    {
      label: '5. Stok Opname',
      screen: 'opname',
      match: ['opname'],
      icon: PackageCheck,
    },
  ];

  const mobileBottomMenus: Array<{
    label: string;
    screen: MenuScreen;
    match: MenuScreen[];
    icon: typeof Package;
  }> = [
    {
      label: 'Inventaris',
      screen: 'inventaris',
      match: ['inventaris', 'inventaris_form'],
      icon: Package,
    },
    {
      label: 'Cek Kamar',
      screen: 'room_gi',
      match: ['room_gi'],
      icon: BedDouble,
    },
    {
      label: 'Hasil Cek',
      screen: 'hasil_cek',
      match: ['hasil_cek'],
      icon: BarChart3,
    },
    {
      label: 'Pengajuan',
      screen: 'pengajuan',
      match: ['pengajuan', 'pengajuan_form'],
      icon: ShoppingCart,
    },
    {
      label: 'Opname',
      screen: 'opname',
      match: ['opname'],
      icon: PackageCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-slate-900 md:flex">
      {/* SIDEBAR LAPTOP (LAYAR BESAR): Tetap di kiri + logo kecil di atas nama */}
      <aside
        aria-label="Sidebar Navigasi Laptop"
        className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-slate-200 md:bg-white lg:w-72"
      >
        <div className="flex flex-col gap-6 overflow-y-auto p-5">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex flex-col items-start text-left"
          >
            <img
              src="/assets/logo-nawasena.png"
              alt="Logo Yayasan Nawasena Arsa Indonesia"
              className="mb-2.5 h-12 w-auto object-contain"
            />
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              Sistem Aset Nawasena
            </span>
            <span className="text-xs font-semibold text-slate-500">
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
                  className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                    active
                      ? 'bg-[#1A5276] text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => navigate('data_transfer')}
              className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                isMenuActive(['data_transfer'])
                  ? 'bg-[#1A5276] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <ArrowLeftRight className="h-5 w-5 shrink-0" />
              <span className="truncate">
                {isAdmin ? 'Tarik & Data Keluar' : 'Ekspor Data Keluar'}
              </span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                  isMenuActive(['settings'])
                    ? 'bg-[#1A5276] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <Settings className="h-5 w-5 shrink-0" />
                <span className="truncate">Pengaturan Sheet</span>
              </button>
            )}
          </nav>
        </div>

        <div className="border-t border-slate-200 p-4">
          {isAdmin ? (
            <button
              type="button"
              onClick={handleExitAdmin}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Mode Admin · Keluar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAdminModal(true)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1A5276] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900"
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span>Mode Staff · Masuk Admin</span>
            </button>
          )}
        </div>
      </aside>

      {/* KOLOM KONTEN UTAMA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* HEADER HP (LAYAR KECIL): Logo kecil di kiri atas + tombol mode di kanan */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm md:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <img
                src="/assets/logo-nawasena.png"
                alt="Logo Nawasena"
                className="h-9 w-auto shrink-0 object-contain"
              />
              <span className="truncate text-base font-extrabold tracking-tight text-slate-900">
                Sistem Aset Nawasena
              </span>
            </button>

            <div className="shrink-0">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={handleExitAdmin}
                  className="min-h-[40px] rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  Admin · Keluar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAdminModal(true)}
                  className="min-h-[40px] rounded-xl bg-[#1A5276] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-blue-900 whitespace-nowrap"
                >
                  Mode Admin
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 md:py-8 md:pb-12">
          <FeedbackBanner
            feedback={feedback}
            onClose={() => setFeedback(null)}
          />

        {screen === 'home' && (
          <HomeScreen
            state={state}
            isAdmin={isAdmin}
            onNavigate={navigate}
            onOpenDataTransfer={() => navigate('data_transfer')}
            onSyncSheet={() => handleSyncFromSheet(true)}
            onRequestAdmin={() => setShowAdminModal(true)}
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
            customColumns={state.customColumns}
            rooms={state.rooms}
            isAdmin={isAdmin}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSyncSheet={() => handleSyncFromSheet(true)}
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
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onAddRoom={() => {
              if (isAdmin) {
                setShowAddRoomModal(true);
              } else {
                setShowAdminModal(true);
              }
            }}
            onSyncSheet={() => handleSyncFromSheet(true)}
            onOpenImportTemplate={() => navigate('data_transfer')}
            onAddRoomItemToInventaris={handleAddRoomItemToInventaris}
            onSaveCheck={handleSaveRoomGI}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'hasil_cek' && (
          <HasilCekScreen
            rooms={state.rooms}
            inventaris={state.inventaris}
            roomChecks={state.roomChecks}
            hasilCekData={state.hasilCekData}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
          />
        )}

        {screen === 'pengajuan' && (
          <PengajuanListScreen
            items={state.pengajuan}
            isAdmin={isAdmin}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onAddNew={() => navigate('pengajuan_form')}
            onAddColumn={() => isAdmin && setShowAddColumnModal(true)}
            onUpdateStatus={handleUpdatePengajuanStatus}
            onUploadNota={handleUploadNota}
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
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSelectStockItem={handleSelectStockItem}
            onAddOpnameItem={handleAddOpnameItem}
            onSaveEntry={handleSaveOpname}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'data_transfer' && (
          <DataTransferScreen
            state={state}
            isAdmin={isAdmin}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onRequestAdmin={() => setShowAdminModal(true)}
            onSyncFromMainSheet={() => handleSyncFromSheet(false)}
            onApplyImportedData={handleApplyImportedData}
            onRecordBarangKeluar={handleRecordBarangKeluar}
            onShowFeedback={showFeedback}
          />
        )}

        {screen === 'settings' && isAdmin && (
          <SettingsScreen
            state={state}
            backLabel={backButtonLabel}
            onBack={() => goBack(false)}
            onSaveConfig={handleSaveConfig}
            onPullData={handlePullData}
            onShowFeedback={showFeedback}
          />
        )}
        </main>
      </div>

      {/* MENU BAWAH HP (LAYAR KECIL): 5 tombol besar di bawah */}
      <nav
        aria-label="Navigasi Cepat HP 5 Menu"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-1.5 py-1.5 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.08)] md:hidden"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomMenus.map((item) => {
            const Icon = item.icon;
            const active = isMenuActive(item.match);
            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => navigate(item.screen)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center transition-colors ${
                  active
                    ? 'bg-[#1A5276] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span className="text-[11px] font-extrabold leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {exitConfirmVisible && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3 text-center text-sm font-bold text-white shadow-xl sm:text-base md:bottom-5"
        >
          Tekan Kembali sekali lagi untuk keluar
        </div>
      )}

      <AdminPasswordModal
        isOpen={showAdminModal}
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
