import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  ClipboardList,
  Columns3,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { AppDataState, MenuScreen, StaffFeatureConfig } from '../types';
import {
  DEFAULT_STAFF_FEATURE_CONFIG,
  formatRupiah,
} from '../services/storageService';

interface HomeScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  staffConfig?: StaffFeatureConfig;
  showStaffCheckPopup?: boolean;
  onDismissStaffCheckPopup?: () => void;
  draftCounts?: {
    inventaris: number;
    cekKamar: number;
    pengajuan: number;
    opname: number;
  };
  onNavigate: (screen: MenuScreen) => void;
  onOpenDataTransfer: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onQuickAddBarang: () => void;
  onQuickAddKolom: () => void;
  onQuickAddRuangan: () => void;
}

type SearchFilter = 'Semua' | 'Inventaris' | 'Kamar' | 'Pengajuan' | 'Stok Opname';

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  isAdmin,
  staffConfig = DEFAULT_STAFF_FEATURE_CONFIG,
  showStaffCheckPopup = false,
  onDismissStaffCheckPopup,
  draftCounts = { inventaris: 0, cekKamar: 0, pengajuan: 0, opname: 0 },
  onNavigate,
  onOpenDataTransfer,
  onSyncSheet,
  onQuickAddBarang,
  onQuickAddKolom,
  onQuickAddRuangan,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('Semua');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (isAdmin || !showStaffCheckPopup || !onDismissStaffCheckPopup) return;
    const timer = window.setTimeout(() => {
      onDismissStaffCheckPopup();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [isAdmin, showStaffCheckPopup, onDismissStaffCheckPopup]);

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const totalBarang = state.inventaris.length;
  const barangKurang = state.inventaris.filter(
    (it) => it.kurang > 0 || it.buruk > 0 || it.stock === 0
  ).length;
  const pengajuanBaru = state.pengajuan.filter(
    (p) => p.status === 'PENGAJUAN'
  ).length;
  const totalHasilRuangan = Math.max(
    state.rooms.length,
    state.hasilCekData?.rooms?.length || 0
  );

  const activeFilter: SearchFilter = isAdmin ? filter : 'Semua';

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: Array<{
      id: string;
      source: Exclude<SearchFilter, 'Semua'>;
      title: string;
      detail: string;
      screen: MenuScreen;
    }> = [];

    if (
      (isAdmin || staffConfig.showInventaris) &&
      (activeFilter === 'Semua' || activeFilter === 'Inventaris')
    ) {
      state.inventaris
        .filter((it) => it.namaBarang.toLowerCase().includes(q))
        .forEach((it) => {
          results.push({
            id: `sr-inv-${it.id}`,
            source: 'Inventaris',
            title: it.namaBarang,
            detail:
              !isAdmin && !staffConfig.showRoomItemQty
                ? `Kelompok: ${it.kelompok || 'Umum'}`
                : `Stock: ${it.stock} · Baik: ${it.baik} · Sedang: ${it.kurang} · Buruk: ${it.buruk}`,
            screen: 'inventaris',
          });
        });
    }

    if (
      (isAdmin || staffConfig.showRoomGi) &&
      (activeFilter === 'Semua' || activeFilter === 'Kamar')
    ) {
      state.rooms
        .filter((rm) => rm.toLowerCase().includes(q))
        .forEach((rm) => {
          results.push({
            id: `sr-rm-${rm}`,
            source: 'Kamar',
            title: rm,
            detail: 'Ruangan terdaftar di Cek Kamar / Room GI',
            screen: 'room_gi',
          });
        });
    }

    if (
      (isAdmin || staffConfig.showPengajuan) &&
      (activeFilter === 'Semua' || activeFilter === 'Pengajuan')
    ) {
      state.pengajuan
        .filter((p) => p.namaBarang.toLowerCase().includes(q))
        .forEach((p) => {
          results.push({
            id: `sr-peng-${p.id}`,
            source: 'Pengajuan',
            title: p.namaBarang,
            detail: `${p.jumlah} pcs · ${formatRupiah(p.jumlahHarga)} · Status: ${p.status}`,
            screen: 'pengajuan',
          });
        });
    }

    if (
      (isAdmin || staffConfig.showOpname) &&
      (activeFilter === 'Semua' || activeFilter === 'Stok Opname')
    ) {
      state.opnameItems
        .filter(
          (o) =>
            o.name.toLowerCase().includes(q) || o.group.toLowerCase().includes(q)
        )
        .forEach((o) => {
          const hist = state.opnameEntries.filter(
            (e) => e.group === o.group && e.kategori === o.name
          );
          const sisa =
            hist.length > 0 ? hist[hist.length - 1].totalKeseluruhan : 0;
          results.push({
            id: `sr-op-${o.group}-${o.name}`,
            source: 'Stok Opname',
            title: `${o.name} (${o.group === 'RUMAH TANGGA' ? 'RT' : o.group})`,
            detail: `Stok Akhir saat ini: ${sisa}`,
            screen: 'opname',
          });
        });
    }

    return results;
  }, [searchQuery, activeFilter, state, isAdmin, staffConfig]);

  const menuCards = [
    {
      id: 'inventaris' as const,
      visible: isAdmin || staffConfig.showInventaris,
      screen: 'inventaris' as MenuScreen,
      cardClass:
        'border-[#C9A0D4] bg-gradient-to-br from-white via-[#FBF6FD] to-[#F2E3F7] hover:border-[#661278]',
      iconWrapClass: 'bg-gradient-to-br from-[#661278] to-[#4B0A59] text-white shadow-sm',
      badgeClass: 'text-[#4B0A59]',
      btnClass: 'bg-[#661278] group-hover:bg-[#4B0A59]',
      Icon: Package,
      BadgeIcon: ClipboardList,
      badge: `${totalBarang} barang${
        draftCounts.inventaris > 0 ? ` · ${draftCounts.inventaris} draft` : ''
      }`,
      title: 'Inventaris Total',
      desc: isAdmin
        ? 'Semua barang yayasan, tambah, ubah stock, baik / sedang / buruk.'
        : 'Daftar seluruh barang yayasan beserta kondisi terkini.',
      cta: 'LIHAT →',
    },
    {
      id: 'room_gi' as const,
      visible: isAdmin || staffConfig.showRoomGi,
      screen: 'room_gi' as MenuScreen,
      cardClass:
        'border-[#B4DC78] bg-gradient-to-br from-white via-[#F8FCEE] to-[#E8F5D1] hover:border-[#588F0D]',
      iconWrapClass: 'bg-gradient-to-br from-[#78B81E] to-[#588F0D] text-white shadow-sm',
      badgeClass: 'text-[#3F6C07]',
      btnClass: 'bg-[#588F0D] group-hover:bg-[#3F6C07]',
      Icon: BedDouble,
      BadgeIcon: BedDouble,
      badge: `${state.rooms.length} ruang${
        draftCounts.cekKamar > 0 ? ` · ${draftCounts.cekKamar} draft` : ''
      }`,
      title: 'Cek Kamar / GI',
      desc: 'Cek kamar harian, input aset ruang, kondisi Baik / Sedang / Buruk.',
      cta: 'CEK KAMAR →',
    },
    {
      id: 'hasil_cek' as const,
      visible: isAdmin || staffConfig.showHasilCek,
      screen: 'hasil_cek' as MenuScreen,
      cardClass:
        'border-[#94DEC3] bg-gradient-to-br from-white via-[#F3FCF9] to-[#DCF5EC] hover:border-[#0F7A5D]',
      iconWrapClass: 'bg-gradient-to-br from-[#179B78] to-[#0F7A5D] text-white shadow-sm',
      badgeClass: 'text-[#0B5D47]',
      btnClass: 'bg-[#0F7A5D] group-hover:bg-[#0B5D47]',
      Icon: BarChart3,
      BadgeIcon: BarChart3,
      badge: `${totalHasilRuangan} ruang`,
      title: 'Hasil Cek',
      desc: 'Kurva & tabel neraca hasil cek tiap kamar serta status barang.',
      cta: 'HASIL CEK →',
    },
    {
      id: 'pengajuan' as const,
      visible: isAdmin || staffConfig.showPengajuan,
      screen: 'pengajuan' as MenuScreen,
      cardClass:
        'border-[#E2A9CD] bg-gradient-to-br from-white via-[#FDF6FA] to-[#F8E2F0] hover:border-[#9A1D6C]',
      iconWrapClass: 'bg-gradient-to-br from-[#B42880] to-[#8C1661] text-white shadow-sm',
      badgeClass: 'text-[#751050]',
      btnClass: 'bg-[#8C1661] group-hover:bg-[#70104D]',
      Icon: ShoppingCart,
      BadgeIcon: ShoppingCart,
      badge: `${pengajuanBaru} baru${
        draftCounts.pengajuan > 0 ? ` · ${draftCounts.pengajuan} draft` : ''
      }`,
      title: 'Pengajuan',
      desc: 'Ajukan barang baru dengan Foto Barang, Shopee, ACC, & Nota.',
      cta: 'PENGAJUAN →',
    },
    {
      id: 'opname' as const,
      visible: isAdmin || staffConfig.showOpname,
      screen: 'opname' as MenuScreen,
      cardClass:
        'border-[#DEC97D] bg-gradient-to-br from-white via-[#FEFDF5] to-[#F8F1D1] hover:border-[#8C6A06]',
      iconWrapClass: 'bg-gradient-to-br from-[#B0880E] to-[#8C6A06] text-white shadow-sm',
      badgeClass: 'text-[#6D5204]',
      btnClass: 'bg-[#8C6A06] group-hover:bg-[#6D5204]',
      Icon: PackageCheck,
      BadgeIcon: PackageCheck,
      badge: `${state.opnameItems.length} item${
        draftCounts.opname > 0 ? ` · ${draftCounts.opname} draft` : ''
      }`,
      title: 'Stok Opname',
      desc: 'Catat kebutuhan Resident & RT harian serta rekap Stok Akhir.',
      cta: 'OPNAME →',
    },
  ].filter((c) => c.visible);

  return (
    <div className="space-y-6">
      {/* Header Utama & Ringkasan — Hanya di Mode Admin agar tampilan Staff benar-benar Clean */}
      {isAdmin && (
        <section className="relative overflow-hidden rounded-3xl border border-[#661278]/25 bg-gradient-to-br from-[#661278] via-[#530D63] to-[#3B0648] p-5 text-white shadow-[0_14px_34px_-12px_rgba(75,10,89,0.45)] sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#78B81E]/25 blur-2xl" />
          <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#D4F0A3] sm:text-sm">
                Yayasan Nawasena Arsa Indonesia
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Sistem Aset Nawasena Arsa Indonesia
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-purple-100/95 sm:text-base">
                Anda berada di Mode Admin. Kelola inventaris, atur tampilan Mode Staff, tarik &amp; upload data, serta atur Google Spreadsheet.
              </p>
            </div>
            <div className="hidden shrink-0 rounded-2xl bg-white/95 p-3 shadow-md sm:block">
              <img
                src="/assets/logo-nawasena.png"
                alt="Logo NAI"
                className="h-14 w-auto object-contain"
              />
            </div>
          </div>

          {/* 3 Angka Ringkasan */}
          <div className="relative mt-5 grid grid-cols-3 gap-3 sm:max-w-xl">
            <div className="rounded-2xl border border-white/25 bg-white/95 p-3.5 text-center text-slate-900 shadow-sm sm:p-4">
              <div className="font-num text-2xl font-extrabold text-[#4B0A59] sm:text-3xl">
                {totalBarang}
              </div>
              <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
                Total Barang
              </div>
            </div>
            <div className="rounded-2xl border border-white/25 bg-white/95 p-3.5 text-center text-slate-900 shadow-sm sm:p-4">
              <div className="font-num text-2xl font-extrabold text-amber-700 sm:text-3xl">
                {barangKurang}
              </div>
              <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
                Barang Kurang
              </div>
            </div>
            <div className="rounded-2xl border border-white/25 bg-white/95 p-3.5 text-center text-slate-900 shadow-sm sm:p-4">
              <div className="font-num text-2xl font-extrabold text-[#588F0D] sm:text-3xl">
                {pengajuanBaru}
              </div>
              <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
                Pengajuan Baru
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PENCARIAN UTAMA (Mode Staff: Hanya Kotak Pencarian Clean tanpa tombol filter Semua/Inventaris/Kamar/Pengajuan/Stok Opname) */}
      {(isAdmin || staffConfig.showDashboardSearch) && (
        <section className="rounded-3xl border border-[#661278]/15 bg-white/95 p-4 shadow-[0_6px_24px_-10px_rgba(75,10,89,0.12)] sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#661278]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari barang atau ruangan... Contoh: kasur, kamar 1, sabun"
              className="min-h-[50px] w-full rounded-2xl border-2 border-[#661278]/35 bg-[#FDFCFE] pl-12 pr-4 text-base font-semibold text-slate-900 transition-colors focus:border-[#661278] focus:bg-white focus:outline-none sm:min-h-[54px]"
            />
          </div>

          {isAdmin && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(['Semua', 'Inventaris', 'Kamar', 'Pengajuan', 'Stok Opname'] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`min-h-[42px] rounded-xl border px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                      filter === tab
                        ? 'border-[#661278] bg-[#661278] text-white shadow-sm'
                        : 'border-[#661278]/15 bg-[#F7EFFA]/60 text-[#4B0A59] hover:bg-[#F7EFFA]'
                    }`}
                  >
                    {tab}
                  </button>
                )
              )}
            </div>
          )}

          {searchQuery.trim() && (
            <div className="mt-4 space-y-2.5">
              {searchResults.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 p-4 text-base font-medium text-slate-600">
                  Tidak ditemukan data yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => onNavigate(res.screen)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[#661278]/15 bg-[#FDFCFE] p-4 text-left transition-colors hover:border-[#661278]/50 hover:bg-[#F7EFFA]/70"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#661278]">
                        {res.source}
                      </div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {res.title}
                      </div>
                      <div className="text-sm text-slate-600">{res.detail}</div>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-[#588F0D] whitespace-nowrap">
                      Buka Menu →
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {/* MENU DASHBOARD: KARTU PILIHAN (Mode Staff Clean, mengikuti toggle Admin) */}
      <section aria-label="Menu Utama Dashboard" className="space-y-3">
        {isAdmin && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-extrabold tracking-tight text-[#4B0A59] sm:text-2xl">
              Menu Utama Dashboard
            </h2>
            <p className="text-xs font-semibold text-[#588F0D] sm:text-sm">
              Pilih salah satu menu di bawah
            </p>
          </div>
        )}

        {menuCards.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm font-bold text-slate-600">
            Semua kartu menu Mode Staff sedang dinonaktifkan oleh Admin. Hubungi Admin atau buka Pengaturan.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {menuCards.map((card, idx) => {
              const Icon = card.Icon;
              const BadgeIcon = card.BadgeIcon;
              const isOddLast =
                menuCards.length % 2 === 1 && idx === menuCards.length - 1;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.screen)}
                  className={`group flex flex-col justify-between rounded-2xl border-2 p-3.5 text-left shadow-[0_6px_20px_-8px_rgba(75,10,89,0.14)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(75,10,89,0.22)] sm:rounded-3xl sm:p-6 ${
                    card.cardClass
                  } ${
                    isOddLast
                      ? 'col-span-2 mx-auto w-[calc(50%-0.375rem)] sm:w-[calc(50%-0.5rem)]'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-14 sm:w-14 sm:rounded-2xl ${card.iconWrapClass}`}
                      >
                        <Icon className="h-5 w-5 sm:h-8 sm:w-8" />
                      </div>
                      <span
                        className={`font-num text-right text-[11px] font-extrabold leading-tight sm:text-sm ${card.badgeClass}`}
                      >
                        {card.badge}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                      {card.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <div
                    className={`mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm ${card.btnClass}`}
                  >
                    <BadgeIcon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span>{card.cta}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* POPUP SAMBUTAN BARU MASUK MODE STAFF (Hilang otomatis 4 detik atau klik X) */}
      {!isAdmin && showStaffCheckPopup && (
        <div
          onClick={onDismissStaffCheckPopup}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280530]/45 p-4 backdrop-blur-[3px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-check-popup-title"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in overflow-hidden w-full max-w-md rounded-3xl border-2 border-[#78B81E] bg-white text-center shadow-2xl"
          >
            <div className="h-2 w-full bg-gradient-to-r from-[#78B81E] via-[#661278] to-[#78B81E]" />
            <div className="p-6 sm:p-7">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onDismissStaffCheckPopup}
                  aria-label="Tutup popup"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7EFFA] text-[#4B0A59] hover:bg-[#EBDCF2]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F8E5] text-[#588F0D] ring-1 ring-[#78B81E]/30">
                <BedDouble className="h-8 w-8" />
              </div>
              <h2
                id="staff-check-popup-title"
                className="mt-4 text-xl font-extrabold leading-snug text-[#4B0A59] sm:text-2xl"
              >
                Sudahkah Anda melakukan cek rumah hari ini?
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Pastikan pengecekan ruangan dan kondisi aset harian sudah dicatat sebelum selesai bertugas.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MENU / KARTU KHUSUS ADMIN: TARIK & AMBIL DATA + TOMBOL CEPAT */}
      {isAdmin && (
        <div className="space-y-4">
          <section
            aria-label="Menu Khusus Mode Admin Tarik dan Ambil Data"
            className="rounded-3xl border-2 border-[#661278]/35 bg-gradient-to-br from-[#FAF3FC] via-white to-[#F2F9E8]/70 p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#661278] to-[#4B0A59] text-white shadow-sm sm:h-14 sm:w-14">
                  <ArrowDownToLine className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B0A59] sm:text-xl">
                    Menu Khusus Admin: Tarik &amp; Ambil Data
                  </h2>
                  <p className="mt-1 text-sm text-slate-700">
                    Tarik data dari Google Spreadsheet utama atau link/file Excel luar, cocokkan kolom, input per ruangan, serta ekspor data keluar.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenDataTransfer}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#661278] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#4B0A59] whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-4 w-4 shrink-0" />
                  <span>Buka Tarik &amp; Ambil Data</span>
                </button>

                {onSyncSheet && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSync}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#588F0D] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#3F6C07] disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-4 w-4 shrink-0 ${syncing ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {syncing ? 'Menarik Data...' : 'Tarik dari Sheet Utama'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-[#661278]/15 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-lg font-extrabold text-[#4B0A59]">
              Tombol Cepat Tambah Data Baru (Khusus Mode Admin)
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={onQuickAddBarang}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#78B81E]/40 bg-[#F1F8E5] px-5 py-3 text-base font-bold text-[#3F6C07] transition-colors hover:bg-[#E4F3CE]"
              >
                <Plus className="h-5 w-5" />
                <span>+ TAMBAH BARANG BARU</span>
              </button>
              <button
                type="button"
                onClick={onQuickAddKolom}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#661278]/25 bg-[#F7EFFA] px-5 py-3 text-base font-bold text-[#4B0A59] transition-colors hover:bg-[#EBDCF2]"
              >
                <Columns3 className="h-5 w-5" />
                <span>+ TAMBAH KOLOM BARU</span>
              </button>
              <button
                type="button"
                onClick={onQuickAddRuangan}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3 text-base font-bold text-amber-950 transition-colors hover:bg-amber-100"
              >
                <BedDouble className="h-5 w-5" />
                <span>+ TAMBAH RUANGAN BARU</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
