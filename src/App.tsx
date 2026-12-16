/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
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
  getInitialState,
  postToAppsScript,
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
import { AddColumnModal, AddRoomModal } from './components/QuickModals';
import { AdminPasswordModal } from './components/AdminPasswordModal';

export default function App() {
  const [state, setState] = useState<AppDataState>(() => getInitialState());
  const [screen, setScreen] = useState<MenuScreen>('home');
  const [isAdmin, setIsAdmin] = useState(false); // Default: Mode Staff
  const [showAdminModal, setShowAdminModal] = useState(false);

  const [editingInventaris, setEditingInventaris] =
    useState<InventarisItem | null>(null);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  const navigate = (next: MenuScreen) => {
    if (!isAdmin && (next === 'settings' || next === 'inventaris_form')) {
      setShowAdminModal(true);
      return;
    }
    setFeedback(null);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
      setScreen('home');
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
      action: 'save_inventaris',
      item,
      customColumns: state.customColumns,
    });

    setEditingInventaris(null);
    setScreen('inventaris');
    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Barang "${item.namaBarang}" sudah tersimpan dan masuk ke Google Spreadsheet.`
        : `Barang "${item.namaBarang}" sudah tersimpan di aplikasi.`
    );
  };

  const handleDeleteInventaris = async (item: InventarisItem) => {
    if (!isAdmin) return;
    setState((prev) => ({
      ...prev,
      inventaris: prev.inventaris.filter((i) => i.id !== item.id),
    }));

    await postToAppsScript(state.appsScriptUrl, {
      action: 'delete_inventaris',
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
      action: 'add_custom_column',
      column: col,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Kolom "${label}" sudah ditambahkan di aplikasi dan di Google Spreadsheet.`
        : `Kolom "${label}" sudah ditambahkan di aplikasi.`
    );
  };

  const handleSaveNewRoom = async (roomName: string) => {
    if (!isAdmin) return;
    if (state.rooms.some((r) => r.toLowerCase() === roomName.toLowerCase())) {
      showFeedback(
        'error',
        `Ruangan "${roomName}" sudah ada di daftar.`,
        'Silakan pakai nama ruangan lain.'
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      rooms: [...prev.rooms, roomName],
    }));
    setShowAddRoomModal(false);

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'add_room',
      roomName,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Ruangan "${roomName}" sudah ditambahkan ke aplikasi dan Google Spreadsheet.`
        : `Ruangan "${roomName}" sudah siap dipakai untuk Cek Kamar.`
    );
  };

  // --- MENU 2: ROOM GI ---
  const handleSaveRoomGI = async (check: RoomGICheck) => {
    setState((prev) => ({
      ...prev,
      roomChecks: [check, ...prev.roomChecks],
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'save_room_gi',
      check,
    });

    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Hasil cek ${check.kamar} sudah masuk ke Spreadsheet & Menu Hasil Pengecekan.`
        : `Hasil cek ${check.kamar} sudah tersimpan dan otomatis masuk ke Hasil Pengecekan.`
    );
  };

  // --- MENU 4: PENGAJUAN ---
  const handleSavePengajuan = async (item: PengajuanItem) => {
    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'save_pengajuan',
      item,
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

    setScreen('pengajuan');
    showFeedback(
      'success',
      'BERHASIL DISIMPAN',
      syncRes.synced
        ? `Pengajuan "${item.namaBarang}" & foto 01_Barang / 02_Shopee sudah tersimpan urut di Drive.`
        : `Pengajuan "${item.namaBarang}" tersimpan. Nanti setelah ACC, unggah Foto Nota (03_Nota) ya.`
    );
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
      action: 'update_pengajuan_status',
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
      action: 'upload_nota',
      namaBarang: item.namaBarang,
      tanggal: item.tanggal,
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
        ? `03_Nota untuk "${item.namaBarang}" sudah tersimpan urut di Drive dan status menjadi SELESAI.`
        : `03_Nota untuk "${item.namaBarang}" sudah tersimpan dan status menjadi SELESAI.`
    );
  };

  // --- MENU 5: STOK OPNAME ---
  const handleAddOpnameItem = async (group: OpnameGroup, name: string) => {
    setState((prev) => ({
      ...prev,
      opnameItems: [...prev.opnameItems, { group, name }],
    }));

    const syncRes = await postToAppsScript(state.appsScriptUrl, {
      action: 'add_opname_item',
      group,
      name,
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
      action: 'save_opname',
      entry,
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
    setState((prev) => ({
      ...prev,
      inventaris:
        remoteData.inventaris && remoteData.inventaris.length > 0
          ? remoteData.inventaris
          : prev.inventaris,
      customColumns: remoteData.customColumns ?? prev.customColumns,
      rooms:
        remoteData.rooms && remoteData.rooms.length > 0
          ? remoteData.rooms
          : prev.rooms,
      pengajuan:
        remoteData.pengajuan && remoteData.pengajuan.length > 0
          ? remoteData.pengajuan
          : prev.pengajuan,
      opnameItems:
        remoteData.opnameItems && remoteData.opnameItems.length > 0
          ? remoteData.opnameItems
          : prev.opnameItems,
      lastSyncedAt: new Date().toISOString(),
    }));
  };

  const isMenuActive = (target: MenuScreen[]) => target.includes(screen);

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-slate-900">
      {/* Top Bar: 3 zona bersih */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-left text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-xl"
          >
            Sistem Aset Nawasena
          </button>

          <nav
            aria-label="Navigasi Utama"
            className="hidden items-center gap-6 text-sm font-semibold text-slate-600 md:flex"
          >
            <button
              type="button"
              onClick={() => navigate('inventaris')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                isMenuActive(['inventaris', 'inventaris_form'])
                  ? 'text-blue-700 underline decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              Inventaris
            </button>
            <button
              type="button"
              onClick={() => navigate('room_gi')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                isMenuActive(['room_gi'])
                  ? 'text-blue-700 underline decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              Cek Kamar
            </button>
            <button
              type="button"
              onClick={() => navigate('hasil_cek')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                isMenuActive(['hasil_cek'])
                  ? 'text-blue-700 underline decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              Hasil Cek
            </button>
            <button
              type="button"
              onClick={() => navigate('pengajuan')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                isMenuActive(['pengajuan', 'pengajuan_form'])
                  ? 'text-blue-700 underline decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              Pengajuan
            </button>
            <button
              type="button"
              onClick={() => navigate('opname')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${
                isMenuActive(['opname'])
                  ? 'text-blue-700 underline decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              Opname
            </button>
          </nav>

          {/* Zone 3: Tombol Ganti Mode Staff / Admin */}
          <div className="shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={handleExitAdmin}
                className="min-h-[42px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                Mode Admin · Keluar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                className="min-h-[42px] rounded-xl bg-[#1A5276] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-900 whitespace-nowrap shrink-0"
              >
                Mode Staff · Masuk Admin
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <FeedbackBanner
          feedback={feedback}
          onClose={() => setFeedback(null)}
        />

        {screen === 'home' && (
          <HomeScreen
            state={state}
            isAdmin={isAdmin}
            onNavigate={navigate}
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
            isAdmin={isAdmin}
            onBack={() => navigate('home')}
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
            onBack={() => {
              setEditingInventaris(null);
              navigate('inventaris');
            }}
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
            onBack={() => navigate('home')}
            onAddRoom={() => isAdmin && setShowAddRoomModal(true)}
            onSaveCheck={handleSaveRoomGI}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'hasil_cek' && (
          <HasilCekScreen
            rooms={state.rooms}
            inventaris={state.inventaris}
            roomChecks={state.roomChecks}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'pengajuan' && (
          <PengajuanListScreen
            items={state.pengajuan}
            isAdmin={isAdmin}
            onBack={() => navigate('home')}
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
            onBack={() => navigate('pengajuan')}
            onSave={handleSavePengajuan}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'opname' && (
          <OpnameScreen
            opnameItems={state.opnameItems}
            entries={state.opnameEntries}
            onBack={() => navigate('home')}
            onAddOpnameItem={handleAddOpnameItem}
            onSaveEntry={handleSaveOpname}
            onValidationError={(msg) => showFeedback('error', msg)}
          />
        )}

        {screen === 'settings' && isAdmin && (
          <SettingsScreen
            state={state}
            onBack={() => navigate('home')}
            onSaveConfig={handleSaveConfig}
            onPullData={handlePullData}
            onShowFeedback={showFeedback}
          />
        )}
      </main>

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
