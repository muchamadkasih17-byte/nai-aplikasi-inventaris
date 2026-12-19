import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BedDouble,
  ChevronRight,
  Package,
  PackageCheck,
  Plus,
  PlusCircle,
  RefreshCw,
  Settings,
  ShoppingCart,
  X,
} from 'lucide-react';
import { AppDataState, MenuScreen, StaffFeatureConfig } from '../types';
import {
  DEFAULT_STAFF_FEATURE_CONFIG,
  formatRupiah,
  todayISO,
} from '../services/storageService';
import {
  computeEffectiveRoomItems,
  computeGlobalInventory,
  computeRoomCardsSummary,
  formatPengajuanStatusLabel,
  normalizeTextKey,
} from '../utils/inventoryHelpers';
import { NaiTreeLogo } from './NaiTreeLogo';
import { RoomCardsGrid } from './RoomCardsGrid';
import { StaffVisibilityToggle } from './StaffVisibilityToggle';

interface HomeScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  activeUserName?: string;
  foundationName?: string;
  staffConfig?: StaffFeatureConfig;
  ownedPengajuanIds?: string[];
  showStaffCheckPopup?: boolean;
  onDismissStaffCheckPopup?: () => void;
  onNavigate: (screen: MenuScreen) => void;
  onSelectRoomForCheck: (roomName: string) => void;
  onSyncSheet?: () => Promise<boolean>;
  onRenameRoom?: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  onToggleStaffFeature?: (key: keyof StaffFeatureConfig) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  isAdmin,
  activeUserName = 'Admin Utama',
  foundationName = 'Yayasan Nawasena Arsa Indonesia',
  staffConfig = DEFAULT_STAFF_FEATURE_CONFIG,
  ownedPengajuanIds = [],
  showStaffCheckPopup = false,
  onDismissStaffCheckPopup,
  onNavigate,
  onSelectRoomForCheck,
  onSyncSheet,
  onRenameRoom,
  onDeleteRoom,
  onToggleStaffFeature,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());

  const effectiveItems = useMemo(
    () => computeEffectiveRoomItems(state.inventaris, []),
    [state.inventaris]
  );

  const globalItems = useMemo(
    () => computeGlobalInventory(effectiveItems),
    [effectiveItems]
  );

  const roomSummaries = useMemo(
    () =>
      computeRoomCardsSummary(
        state.rooms,
        state.inventaris,
        state.roomChecks,
        selectedDate || todayISO()
      ),
    [state.rooms, state.inventaris, state.roomChecks, selectedDate]
  );

  const totalUnitGlobal = globalItems.reduce(
    (sum, g) => sum + g.totalKeseluruhan,
    0
  );
  const totalBaik = globalItems.reduce((sum, g) => sum + g.totalBaik, 0);
  const totalKurang = globalItems.reduce((sum, g) => sum + g.totalKurang, 0);
  const totalBuruk = globalItems.reduce((sum, g) => sum + g.totalBuruk, 0);

  const pctBaik = totalUnitGlobal > 0 ? Math.round((totalBaik / totalUnitGlobal) * 100) : 0;
  const pctKurang = totalUnitGlobal > 0 ? Math.round((totalKurang / totalUnitGlobal) * 100) : 0;
  const pctBuruk = totalUnitGlobal > 0 ? Math.max(0, 100 - pctBaik - pctKurang) : 0;

  // Peringatan 3 kamar paling banyak Rusak / Perlu Diganti
  const topDamagedRooms = useMemo(() => {
    const map = new Map<string, number>();
    effectiveItems.forEach((it) => {
      if (it.buruk > 0) {
        map.set(it.ruangan, (map.get(it.ruangan) || 0) + it.buruk);
      }
    });
    return Array.from(map.entries())
      .map(([ruangan, jumlahRusak]) => ({ ruangan, jumlahRusak }))
      .sort((a, b) => b.jumlahRusak - a.jumlahRusak)
      .slice(0, 3);
  }, [effectiveItems]);

  // 5 Pengajuan Terbaru (Staff hanya melihat pengajuan miliknya)
  const newestPengajuan = useMemo(() => {
    const ownedSet = new Set(ownedPengajuanIds);
    const activeLow = normalizeTextKey(activeUserName);
    const source = isAdmin
      ? state.pengajuan
      : state.pengajuan.filter(
          (p) =>
            ownedSet.has(p.id) ||
            (p.namaPengaju && normalizeTextKey(p.namaPengaju) === activeLow)
        );
    return [...source]
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))
      .slice(0, 5);
  }, [state.pengajuan, isAdmin, ownedPengajuanIds, activeUserName]);

  const checkedCount = roomSummaries.filter((r) => r.checkedToday).length;
  const uncheckedCount = Math.max(0, roomSummaries.length - checkedCount);

  const todayFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return todayISO();
    }
  }, []);

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const adminMenuCards: Array<{
    title: string;
    subtitle: string;
    screen: MenuScreen;
    icon: typeof Package;
    accent: 'green' | 'purple';
    staffKey?: keyof StaffFeatureConfig;
    adminOnly?: boolean;
  }> = [
    {
      title: 'Inventaris Global',
      subtitle: `${globalItems.length} jenis · ${totalUnitGlobal} unit`,
      screen: 'inventaris',
      icon: Package,
      accent: 'green',
      staffKey: 'showInventaris',
    },
    {
      title: 'Cek Kamar',
      subtitle: `Data Per Kamar · ${checkedCount}/${roomSummaries.length} dicek`,
      screen: 'room_gi',
      icon: BedDouble,
      accent: 'purple',
      staffKey: 'showRoomGi',
    },
    {
      title: 'Stok Opname',
      subtitle: `${state.opnameItems.length} item stok`,
      screen: 'opname',
      icon: PackageCheck,
      accent: 'green',
      staffKey: 'showOpname',
    },
    {
      title: 'List Pengajuan',
      subtitle: `${state.pengajuan.length} pengajuan`,
      screen: 'pengajuan',
      icon: ShoppingCart,
      accent: 'purple',
      staffKey: 'showPengajuan',
    },
    {
      title: 'Tarik & Upload Data',
      subtitle: 'Excel, CSV & Sheets',
      screen: 'data_transfer',
      icon: ArrowLeftRight,
      accent: 'green',
      adminOnly: true,
    },
    {
      title: 'Pengaturan Akun',
      subtitle: 'Akun, sandi & sistem',
      screen: 'settings',
      icon: Settings,
      accent: 'purple',
      adminOnly: true,
    },
  ];

  // SVG Donut calculation (circumference = 2 * pi * 42 = 263.89)
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashBaik = totalUnitGlobal > 0 ? (totalBaik / totalUnitGlobal) * circumference : 0;
  const dashKurang = totalUnitGlobal > 0 ? (totalKurang / totalUnitGlobal) * circumference : 0;
  const dashBuruk = totalUnitGlobal > 0 ? (totalBuruk / totalUnitGlobal) * circumference : 0;

  return (
    <div className="space-y-5">
      {/* HEADER ATAS DASHBOARD: Logo NAI, Nama User, Role, Tanggal, Sync Sekarang */}
      <section className="overflow-hidden rounded-3xl border border-[#478A16]/20 bg-gradient-to-br from-[#3B7712] via-[#4C9118] to-[#7B219F] p-4 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="rounded-2xl bg-white p-1.5 shadow-sm">
              <NaiTreeLogo size="md" showText={false} />
            </div>
            <div>
              <div className="text-[11px] font-bold tracking-wide text-[#E5F7CE] sm:text-xs">
                {foundationName}
              </div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-2xl">
                Inventaris Ruangan NAI
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-white/90">
                <span>User: <strong>{activeUserName}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Role: <strong>{isAdmin ? 'Admin' : 'Staff'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{todayFormatted}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onSyncSheet && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#2B5B0C] shadow-sm transition-colors hover:bg-[#EEF7E2] disabled:opacity-60 sm:text-sm"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                <span className="whitespace-nowrap">
                  {syncing ? 'Menyinkronkan...' : 'SYNC SEKARANG'}
                </span>
              </button>
            )}
            {!isAdmin && (
              <div className="hidden md:flex md:items-center md:gap-2">
                {staffConfig.showRoomGi && (
                  <button
                    type="button"
                    onClick={() => onNavigate('room_gi')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#2B5B0C] shadow-sm hover:bg-[#EEF7E2] sm:text-sm"
                  >
                    <BedDouble className="h-4 w-4" />
                    <span>Cek Kamar</span>
                  </button>
                )}
                {staffConfig.showInventaris && (
                  <button
                    type="button"
                    onClick={() => onNavigate('inventaris')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#2B5B0C] shadow-sm hover:bg-[#EEF7E2] sm:text-sm"
                  >
                    <Package className="h-4 w-4" />
                    <span>Inventaris Global</span>
                  </button>
                )}
                {staffConfig.showOpname && (
                  <button
                    type="button"
                    onClick={() => onNavigate('opname')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#2B5B0C] shadow-sm hover:bg-[#EEF7E2] sm:text-sm"
                  >
                    <PackageCheck className="h-4 w-4" />
                    <span>Stok Opname</span>
                  </button>
                )}
                {staffConfig.allowStaffCreatePengajuan && (
                  <button
                    type="button"
                    onClick={() => onNavigate('pengajuan_form')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#F5EDFD] px-4 py-2 text-xs font-extrabold text-[#681882] shadow-sm hover:bg-white sm:text-sm"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} />
                    <span>Ajukan Barang</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* TAMPILAN DASHBOARD HP */}
      {isAdmin ? (
        <section
          aria-label="Menu Dashboard Admin HP"
          className="grid grid-cols-2 gap-3 md:hidden"
        >
          {adminMenuCards.map((card) => {
            const Icon = card.icon;
            const isGreen = card.accent === 'green';
            const isStaffVisible = card.staffKey
              ? Boolean(staffConfig[card.staffKey])
              : false;
            return (
              <div
                key={card.screen}
                className={`flex flex-col justify-between rounded-2xl border-2 bg-white p-3.5 text-left shadow-xs transition-colors ${
                  isGreen
                    ? 'border-[#478A16]/25 hover:border-[#478A16] hover:bg-[#EEF7E2]/40'
                    : 'border-[#8A22A7]/25 hover:border-[#8A22A7] hover:bg-[#F5EDFD]/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate(card.screen)}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        isGreen
                          ? 'bg-[#EEF7E2] text-[#478A16]'
                          : 'bg-[#F5EDFD] text-[#8A22A7]'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 ${
                        isGreen ? 'text-[#478A16]' : 'text-[#8A22A7]'
                      }`}
                    />
                  </div>
                  <div className="mt-3">
                    <div
                      className={`text-sm font-extrabold leading-tight ${
                        isGreen ? 'text-[#2B5B0C]' : 'text-[#681882]'
                      }`}
                    >
                      {card.title}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-600">
                      {card.subtitle}
                    </div>
                  </div>
                </button>
                <div className="mt-2.5 border-t border-slate-100 pt-2">
                  <StaffVisibilityToggle
                    compact
                    adminOnly={card.adminOnly}
                    visible={isStaffVisible}
                    onToggle={
                      card.staffKey && onToggleStaffFeature
                        ? () => onToggleStaffFeature(card.staffKey!)
                        : undefined
                    }
                  />
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        <section aria-label="Menu Utama HP" className="grid grid-cols-1 gap-3 md:hidden">
          {staffConfig.showRoomGi && (
            <button
              type="button"
              onClick={() => onNavigate('room_gi')}
              className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#478A16]/25 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#478A16] hover:bg-[#EEF7E2]/50"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                  <BedDouble className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-[#2B5B0C]">
                    Cek Kamar
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-slate-600">
                    <span className="text-blue-700">{checkedCount} Sudah</span>
                    {' · '}
                    <span className="text-red-700">{uncheckedCount} Belum</span>
                    {' · '}
                    <span>{roomSummaries.length} Kamar</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#478A16]" />
            </button>
          )}

          {staffConfig.showPengajuan && (
            <button
              type="button"
              onClick={() => onNavigate('pengajuan')}
              className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#8A22A7]/25 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#8A22A7] hover:bg-[#F5EDFD]/50"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#F5EDFD] text-[#8A22A7]">
                  <ShoppingCart className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-[#681882]">
                    List Pengajuan
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-600">
                    Pantau status pengajuan Anda ({newestPengajuan.length} terbaru)
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#8A22A7]" />
            </button>
          )}

          {staffConfig.allowStaffCreatePengajuan && (
            <button
              type="button"
              onClick={() => onNavigate('pengajuan_form')}
              className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#478A16]/30 bg-gradient-to-r from-[#478A16] via-[#5BA21D] to-[#8A22A7] p-4 text-left text-white shadow-md transition-opacity hover:opacity-95"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white">
                  <PlusCircle className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-extrabold">
                    Ajukan Barang
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-white/90">
                    Buat usulan pembelian barang baru / pengganti
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-white" />
            </button>
          )}

          {staffConfig.showInventaris && (
            <button
              type="button"
              onClick={() => onNavigate('inventaris')}
              className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#478A16]/25 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#478A16] hover:bg-[#EEF7E2]/50"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                  <Package className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-[#2B5B0C]">
                    Inventaris Global
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-600">
                    {globalItems.length} jenis · {totalUnitGlobal} unit
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#478A16]" />
            </button>
          )}

          {staffConfig.showOpname && (
            <button
              type="button"
              onClick={() => onNavigate('opname')}
              className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#478A16]/25 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#478A16] hover:bg-[#EEF7E2]/50"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                  <PackageCheck className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-[#2B5B0C]">
                    Stok Opname Gudang
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-600">
                    Catat pengambilan barang harian ({state.opnameItems.length} item)
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#478A16]" />
            </button>
          )}
        </section>
      )}

      {/* TAMPILAN DASHBOARD DESKTOP/TABLET: MENU KARTU ADMIN (2 BERDERET) + 4 BLOK RINGKASAN */}
      <div className="hidden gap-5 md:grid lg:grid-cols-12">
        {isAdmin && (
          <section
            aria-label="Menu Dashboard Admin Desktop"
            className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5 lg:col-span-12"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                Menu Utama Admin
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Klik tombol &ldquo;Staff: Tampil / Sembunyi&rdquo; pada tiap kartu untuk mengatur tampilan menu Staff.
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              {adminMenuCards.map((card) => {
                const Icon = card.icon;
                const isGreen = card.accent === 'green';
                const isStaffVisible = card.staffKey
                  ? Boolean(staffConfig[card.staffKey])
                  : false;
                return (
                  <div
                    key={card.screen}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 bg-[#F7F9F4]/60 p-4 text-left transition-colors ${
                      isGreen
                        ? 'border-[#478A16]/20 hover:border-[#478A16] hover:bg-[#EEF7E2]/50'
                        : 'border-[#8A22A7]/20 hover:border-[#8A22A7] hover:bg-[#F5EDFD]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(card.screen)}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                    >
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                          isGreen
                            ? 'bg-[#EEF7E2] text-[#478A16]'
                            : 'bg-[#F5EDFD] text-[#8A22A7]'
                        }`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-base font-extrabold ${
                            isGreen ? 'text-[#2B5B0C]' : 'text-[#681882]'
                          }`}
                        >
                          {card.title}
                        </div>
                        <div className="mt-0.5 truncate text-xs font-semibold text-slate-600">
                          {card.subtitle}
                        </div>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      <StaffVisibilityToggle
                        compact
                        adminOnly={card.adminOnly}
                        visible={isStaffVisible}
                        onToggle={
                          card.staffKey && onToggleStaffFeature
                            ? () => onToggleStaffFeature(card.staffKey!)
                            : undefined
                        }
                      />
                      <button
                        type="button"
                        aria-label={`Buka ${card.title}`}
                        onClick={() => onNavigate(card.screen)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white ${
                          isGreen
                            ? 'text-[#478A16] hover:bg-[#EEF7E2]'
                            : 'text-[#8A22A7] hover:bg-[#F5EDFD]'
                        }`}
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        {/* BLOK 1: INFORMASI KAMAR YANG DICEK PER TANGGAL ITU */}
        <section className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5 lg:col-span-12">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                1. Informasi Kamar yang Dicek Per Tanggal
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="text-blue-700 font-extrabold">Sudah Dicek: {checkedCount}</span>
                <span aria-hidden="true">·</span>
                <span className="text-red-700 font-extrabold">Belum Dicek: {uncheckedCount}</span>
                <span aria-hidden="true">·</span>
                <span>Total: {roomSummaries.length} Kamar</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">Tanggal:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayISO())}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-2.5 text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <RoomCardsGrid
            summaries={roomSummaries}
            onSelectRoom={onSelectRoomForCheck}
            showSearch={isAdmin || staffConfig.showDashboardSearch}
            isAdmin={isAdmin}
            onRenameRoom={onRenameRoom}
            onDeleteRoom={onDeleteRoom}
            title="Pilih Kartu Kamar untuk Cek Inventaris"
          />
        </section>

        {/* BLOK 2 & BLOK 3: TOTAL BARANG GLOBAL + KONDISI GLOBAL */}
        <section className="rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-lg">
                2. Total Barang &amp; 3. Kondisi Global
              </h2>
              <p className="text-xs text-slate-500">
                Dihitung otomatis dari seluruh ruangan ({globalItems.length} jenis barang).
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('inventaris')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-[#478A16] hover:underline"
              >
                <span>Buka Inventaris Global</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
            {/* Total Barang Global + Donut Diagram */}
            <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F7F9F4] p-4 sm:col-span-5">
              <div className="relative h-32 w-32">
                <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                  <circle
                    cx="55"
                    cy="55"
                    r={radius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="14"
                  />
                  {totalUnitGlobal > 0 && (
                    <>
                      <circle
                        cx="55"
                        cy="55"
                        r={radius}
                        fill="none"
                        stroke="#478A16"
                        strokeWidth="14"
                        strokeDasharray={`${dashBaik} ${circumference}`}
                        strokeDashoffset={0}
                      />
                      <circle
                        cx="55"
                        cy="55"
                        r={radius}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="14"
                        strokeDasharray={`${dashKurang} ${circumference}`}
                        strokeDashoffset={-dashBaik}
                      />
                      <circle
                        cx="55"
                        cy="55"
                        r={radius}
                        fill="none"
                        stroke="#DC2626"
                        strokeWidth="14"
                        strokeDasharray={`${dashBuruk} ${circumference}`}
                        strokeDashoffset={-(dashBaik + dashKurang)}
                      />
                    </>
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500">
                    Total Global
                  </span>
                  <span className="font-num text-2xl font-extrabold text-[#2B5B0C]">
                    {totalUnitGlobal}
                  </span>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Package className="h-3.5 w-3.5 text-[#8A22A7]" />
                <span>{globalItems.length} Jenis Barang</span>
              </div>
            </div>

            {/* Tabel Kondisi Global */}
            <div className="space-y-3 sm:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#F7F9F4] text-slate-700">
                    <tr>
                      <th className="px-3 py-2 text-left font-extrabold">Kondisi</th>
                      <th className="px-3 py-2 text-right font-extrabold">Jumlah</th>
                      <th className="px-3 py-2 text-right font-extrabold">Persentase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-bold">
                    <tr>
                      <td className="px-3 py-2 text-[#2B5B0C]">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#478A16]" />
                        Baik
                      </td>
                      <td className="font-num px-3 py-2 text-right text-[#478A16]">
                        {totalBaik}
                      </td>
                      <td className="font-num px-3 py-2 text-right text-slate-600">
                        {pctBaik}%
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-amber-800">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                        Kurang Baik
                      </td>
                      <td className="font-num px-3 py-2 text-right text-amber-700">
                        {totalKurang}
                      </td>
                      <td className="font-num px-3 py-2 text-right text-slate-600">
                        {pctKurang}%
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-red-700">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-red-600" />
                        Perlu Diganti / Rusak
                      </td>
                      <td className="font-num px-3 py-2 text-right text-red-700">
                        {totalBuruk}
                      </td>
                      <td className="font-num px-3 py-2 text-right text-slate-600">
                        {pctBuruk}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Peringatan 3 Kamar Paling Banyak Rusak */}
              <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-red-800">
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                  <span>Peringatan: 3 Kamar Paling Banyak Perlu Diganti / Rusak</span>
                </div>
                {topDamagedRooms.length === 0 ? (
                  <p className="mt-1 text-xs font-semibold text-[#478A16]">
                    Aman — Belum ada kamar dengan barang rusak saat ini.
                  </p>
                ) : (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {topDamagedRooms.map((item, idx) => (
                      <button
                        key={item.ruangan}
                        type="button"
                        onClick={() => onSelectRoomForCheck(item.ruangan)}
                        className="rounded-xl border border-red-200 bg-white px-2.5 py-2 text-left hover:bg-red-50"
                      >
                        <div className="text-[10px] font-extrabold text-red-600">
                          #{idx + 1} Terbanyak
                        </div>
                        <div className="truncate text-xs font-extrabold text-slate-900">
                          {item.ruangan}
                        </div>
                        <div className="font-num text-xs font-extrabold text-red-700">
                          {item.jumlahRusak} rusak
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* BLOK 4: PENGAJUAN BARU (5 TERBARU) */}
        <section className="rounded-3xl border border-[#8A22A7]/20 bg-white p-4 shadow-xs sm:p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#681882] sm:text-lg">
                4. Pengajuan Baru (5 Terbaru)
              </h2>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? 'Daftar pengajuan barang terbaru dari semua ruangan.'
                  : 'Pengajuan yang Anda buat.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('pengajuan_form')}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#478A16] to-[#8A22A7] px-2.5 py-1.5 text-xs font-extrabold text-white hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span>Ajukan Barang</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-[#8A22A7] hover:underline"
              >
                <span>Lihat Semua</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-2.5">
            {newestPengajuan.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F9F4] p-6 text-center text-xs font-semibold text-slate-500">
                <ShoppingCart className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                Belum ada data pengajuan barang.
              </div>
            ) : (
              newestPengajuan.map((p) => {
                const statusLabel = formatPengajuanStatusLabel(p.status);
                const statusColor =
                  statusLabel === 'Sudah Dibeli'
                    ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                    : statusLabel === 'Disetujui'
                    ? 'bg-blue-100 text-blue-800'
                    : statusLabel === 'Ditolak'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800';

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onNavigate('pengajuan')}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2.5 text-left transition-colors hover:border-[#8A22A7] hover:bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold text-slate-900">
                        {p.namaBarang}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <span>{p.tanggal || '-'}</span>
                        {p.ruangan && (
                          <>
                            <span>·</span>
                            <span className="font-bold text-[#2B5B0C]">{p.ruangan}</span>
                          </>
                        )}
                        {p.namaPengaju && (
                          <>
                            <span>·</span>
                            <span>{p.namaPengaju}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${statusColor}`}
                      >
                        {statusLabel}
                      </div>
                      <div className="font-num mt-1 text-xs font-extrabold text-slate-800">
                        {p.jumlah} unit · {formatRupiah(p.jumlahHarga)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* POPUP SAMBUTAN STAFF */}
      {!isAdmin && showStaffCheckPopup && (
        <div
          onClick={onDismissStaffCheckPopup}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#7EC226] bg-white text-center shadow-2xl"
          >
            <div className="h-2 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
            <div className="p-6">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onDismissStaffCheckPopup}
                  aria-label="Tutup popup"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7F9F4] text-slate-700 hover:bg-[#EEF7E2]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                <BedDouble className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-xl font-extrabold text-[#2B5B0C]">
                Sudahkah Anda melakukan cek kamar hari ini?
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Pilih kartu kamar berwarna merah untuk mulai cek. Setelah disubmit, kartu akan berubah menjadi biru.
              </p>
              <button
                type="button"
                onClick={onDismissStaffCheckPopup}
                className="mt-5 min-h-[46px] w-full rounded-2xl bg-gradient-to-r from-[#478A16] to-[#681882] px-5 text-sm font-extrabold text-white hover:opacity-95"
              >
                Mengerti, Mulai Cek
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
