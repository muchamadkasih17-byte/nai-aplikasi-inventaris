import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  ClipboardList,
  Columns3,
  Lock,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
} from 'lucide-react';
import { AppDataState, MenuScreen } from '../types';
import { formatRupiah, isValidAppsScriptUrl } from '../services/storageService';

interface HomeScreenProps {
  state: AppDataState;
  isAdmin: boolean;
  onNavigate: (screen: MenuScreen) => void;
  onOpenDataTransfer: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onRequestAdmin: () => void;
  onQuickAddBarang: () => void;
  onQuickAddKolom: () => void;
  onQuickAddRuangan: () => void;
}

type SearchFilter = 'Semua' | 'Inventaris' | 'Kamar' | 'Pengajuan' | 'Stok Opname';

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  isAdmin,
  onNavigate,
  onOpenDataTransfer,
  onSyncSheet,
  onRequestAdmin,
  onQuickAddBarang,
  onQuickAddKolom,
  onQuickAddRuangan,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('Semua');
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    if (!onSyncSheet) return;
    setSyncing(true);
    await onSyncSheet();
    setSyncing(false);
  };

  const isConnected = isValidAppsScriptUrl(state.appsScriptUrl);
  const totalBarang = state.inventaris.length;
  const barangKurang = state.inventaris.filter(
    (it) => it.kurang > 0 || it.buruk > 0 || it.stock === 0
  ).length;
  const pengajuanBaru = state.pengajuan.filter((p) => p.status === 'PENGAJUAN').length;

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

    if (filter === 'Semua' || filter === 'Inventaris') {
      state.inventaris
        .filter((it) => it.namaBarang.toLowerCase().includes(q))
        .forEach((it) => {
          results.push({
            id: `sr-inv-${it.id}`,
            source: 'Inventaris',
            title: it.namaBarang,
            detail: `Stock: ${it.stock} · Baik: ${it.baik} · Kurang: ${it.kurang} · Buruk: ${it.buruk}`,
            screen: 'inventaris',
          });
        });
    }

    if (filter === 'Semua' || filter === 'Kamar') {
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

    if (filter === 'Semua' || filter === 'Pengajuan') {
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

    if (filter === 'Semua' || filter === 'Stok Opname') {
      state.opnameItems
        .filter(
          (o) =>
            o.name.toLowerCase().includes(q) || o.group.toLowerCase().includes(q)
        )
        .forEach((o) => {
          const hist = state.opnameEntries.filter(
            (e) => e.group === o.group && e.kategori === o.name
          );
          const sisa = hist.length > 0 ? hist[hist.length - 1].totalKeseluruhan : 0;
          results.push({
            id: `sr-op-${o.group}-${o.name}`,
            source: 'Stok Opname',
            title: `${o.name} (${o.group})`,
            detail: `Sisa stock saat ini: ${sisa}`,
            screen: 'opname',
          });
        });
    }

    return results;
  }, [searchQuery, filter, state]);

  return (
    <div className="space-y-7">
      {/* Header Utama & Ringkasan */}
      <section className="rounded-3xl bg-[#1A5276] p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <p className="text-sm font-semibold text-blue-100">
              Yayasan Nawasena Arsa Indonesia · {isAdmin ? 'Mode Admin (Akses Penuh)' : 'Mode Staff (Cek & Input Harian)'}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Sistem Aset Nawasena Arsa Indonesia
            </h1>
            <p className="mt-2 max-w-2xl text-base text-blue-100">
              {isAdmin
                ? 'Anda berada di Mode Admin. Anda dapat mengubah inventaris, menambah kolom/ruangan, dan mengatur koneksi Google Sheet.'
                : 'Anda berada di Mode Staff. Anda dapat melihat Inventaris Total dan mengisi menu Cek Kamar, Hasil Cek, Pengajuan, serta Stok Opname.'}
            </p>
          </div>

          {/* Tombol Sinkronkan Sheet, Tarik / Data Keluar & Pengaturan */}
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {onSyncSheet && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="inline-flex min-h-[52px] shrink-0 items-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-white/25 whitespace-nowrap disabled:opacity-60 sm:text-base"
              >
                <RefreshCw
                  className={`h-5 w-5 shrink-0 ${syncing ? 'animate-spin' : ''}`}
                />
                <span>{syncing ? 'Menyinkronkan...' : 'Sinkronkan Sheet'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDataTransfer}
              className="inline-flex min-h-[52px] shrink-0 items-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-white/25 whitespace-nowrap sm:text-base"
            >
              <ArrowLeftRight className="h-5 w-5 shrink-0" />
              <span>{isAdmin ? 'Tarik / Data Keluar' : 'Ekspor Data Keluar'}</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className={`inline-flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-2xl px-5 py-3 text-base font-bold transition-colors whitespace-nowrap ${
                  isConnected
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'bg-amber-300 text-slate-950 hover:bg-amber-400'
                }`}
              >
                <Settings className="h-5 w-5 shrink-0" />
                <span>
                  {isConnected ? 'Terhubung ke Google Sheet' : 'Pasang Link Google Sheet'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestAdmin}
                className="inline-flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-2xl bg-white/15 px-5 py-3 text-base font-bold text-white transition-colors hover:bg-white/25 whitespace-nowrap"
              >
                <Lock className="h-5 w-5 shrink-0" />
                <span>Masuk Mode Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Angka Ringkasan */}
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-xl">
          <div className="rounded-2xl bg-white p-4 text-center text-slate-900">
            <div className="font-num text-2xl font-extrabold sm:text-3xl">
              {totalBarang}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
              Total Barang
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 text-center text-slate-900">
            <div className="font-num text-2xl font-extrabold text-amber-700 sm:text-3xl">
              {barangKurang}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
              Barang Kurang
            </div>
          </div>
          <div className="rounded-2xl bg-white p-4 text-center text-slate-900">
            <div className="font-num text-2xl font-extrabold text-blue-700 sm:text-3xl">
              {pengajuanBaru}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
              Pengajuan Baru
            </div>
          </div>
        </div>
      </section>

      {/* PENCARIAN UTAMA & FILTER */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari barang atau ruangan apa? Contoh: kasur, kamar 1, sabun..."
            className="min-h-[54px] w-full rounded-2xl border-2 border-[#1A5276] bg-white pl-12 pr-4 text-base font-semibold text-slate-900 focus:outline-none"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {(['Semua', 'Inventaris', 'Kamar', 'Pengajuan', 'Stok Opname'] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[42px] rounded-xl border px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'border-[#1A5276] bg-[#1A5276] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab}
              </button>
            )
          )}
        </div>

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
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-blue-400 hover:bg-blue-50/50"
                >
                  <div>
                    <div className="text-xs font-bold text-blue-700">
                      {res.source}
                    </div>
                    <div className="text-lg font-extrabold text-slate-900">
                      {res.title}
                    </div>
                    <div className="text-sm text-slate-600">{res.detail}</div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-blue-700">
                    Buka Menu →
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </section>

      {/* 5 MENU KARTU UTAMA */}
      <section aria-label="Menu Utama">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* 1. INVENTARIS TOTAL (Bisa dilihat oleh Staff, hanya Admin bisa edit) */}
          <button
            type="button"
            onClick={() => onNavigate('inventaris')}
            className="group flex flex-col justify-between rounded-3xl border-2 border-blue-200 bg-white p-6 text-left transition-all hover:border-blue-500 hover:bg-blue-50/30"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
                <Package className="h-8 w-8" />
              </div>
              <span className="font-num text-sm font-bold text-slate-500">
                {isAdmin ? `${totalBarang} barang · Edit Aktif` : `${totalBarang} barang · Hanya Lihat`}
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                1. Inventaris Total
              </h2>
              <p className="mt-1 text-base text-slate-600">
                {isAdmin
                  ? 'Semua barang yayasan, tambah, ubah stock, baik / kurang / buruk.'
                  : 'Lihat daftar semua barang yayasan beserta jumlah baik / kurang / buruk.'}
              </p>
            </div>
            <div className="mt-5 inline-flex min-h-[46px] items-center gap-2 self-start rounded-xl bg-blue-100 px-4 py-2 text-sm font-extrabold text-blue-900 group-hover:bg-blue-600 group-hover:text-white">
              <ClipboardList className="h-4 w-4" />
              <span>LIHAT BARANG →</span>
            </div>
          </button>

          {/* 2. CEK KAMAR / GI */}
          <button
            type="button"
            onClick={() => onNavigate('room_gi')}
            className="group flex flex-col justify-between rounded-3xl border-2 border-indigo-200 bg-white p-6 text-left transition-all hover:border-indigo-500 hover:bg-indigo-50/30"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-800">
                <BedDouble className="h-8 w-8" />
              </div>
              <span className="font-num text-sm font-bold text-slate-500">
                {state.rooms.length} ruangan
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                2. Cek Kamar / GI
              </h2>
              <p className="mt-1 text-base text-slate-600">
                Cek kamar harian, hitung barang, klik kondisi Baik / Kurang / Buruk.
              </p>
            </div>
            <div className="mt-5 inline-flex min-h-[46px] items-center gap-2 self-start rounded-xl bg-indigo-100 px-4 py-2 text-sm font-extrabold text-indigo-900 group-hover:bg-indigo-600 group-hover:text-white">
              <BedDouble className="h-4 w-4" />
              <span>CEK KAMAR →</span>
            </div>
          </button>

          {/* 3. HASIL PENGECEKAN INVENTARIS */}
          <button
            type="button"
            onClick={() => onNavigate('hasil_cek')}
            className="group flex flex-col justify-between rounded-3xl border-2 border-emerald-300 bg-white p-6 text-left transition-all hover:border-emerald-600 hover:bg-emerald-50/40 md:col-span-2"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                  <BarChart3 className="h-8 w-8" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    3. Hasil Pengecekan Inventaris
                  </h2>
                  <p className="mt-1 text-base text-slate-600">
                    Hasil cek kamar jadi tabel otomatis, dicocokkan dengan inventaris awal. Lihat selisih & status pas / menambah / mengurang.
                  </p>
                </div>
              </div>
              <div className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white group-hover:bg-emerald-700">
                <BarChart3 className="h-4 w-4" />
                <span>LIHAT HASIL →</span>
              </div>
            </div>
          </button>

          {/* 4. LIST PENGAJUAN BELI */}
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="group flex flex-col justify-between rounded-3xl border-2 border-amber-200 bg-white p-6 text-left transition-all hover:border-amber-500 hover:bg-amber-50/30"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                <ShoppingCart className="h-8 w-8" />
              </div>
              <span className="font-num text-sm font-bold text-slate-500">
                {pengajuanBaru} menunggu ACC
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                4. List Pengajuan Beli
              </h2>
              <p className="mt-1 text-base text-slate-600">
                Ajukan barang baru + 01 Foto Barang + 02 Foto Shopee + 03 Foto Nota.
              </p>
            </div>
            <div className="mt-5 inline-flex min-h-[46px] items-center gap-2 self-start rounded-xl bg-amber-200 px-4 py-2 text-sm font-extrabold text-slate-950 group-hover:bg-amber-400">
              <ShoppingCart className="h-4 w-4" />
              <span>AJUKAN →</span>
            </div>
          </button>

          {/* 5. STOK OPNAME HARIAN */}
          <button
            type="button"
            onClick={() => onNavigate('opname')}
            className="group flex flex-col justify-between rounded-3xl border-2 border-teal-200 bg-white p-6 text-left transition-all hover:border-teal-500 hover:bg-teal-50/30"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-100 text-teal-800">
                <PackageCheck className="h-8 w-8" />
              </div>
              <span className="font-num text-sm font-bold text-slate-500">
                {state.opnameItems.length} barang opname
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                5. Stok Opname Harian
              </h2>
              <p className="mt-1 text-base text-slate-600">
                Kebutuhan Resident & Rumah Tangga: Sabun, Shampoo, Sikat, Wipol, dll.
              </p>
            </div>
            <div className="mt-5 inline-flex min-h-[46px] items-center gap-2 self-start rounded-xl bg-teal-100 px-4 py-2 text-sm font-extrabold text-teal-900 group-hover:bg-teal-600 group-hover:text-white">
              <PackageCheck className="h-4 w-4" />
              <span>OPNAME →</span>
            </div>
          </button>
        </div>
      </section>

      {/* TOMBOL CEPAT TAMBAH — HANYA TAMPIL DI MODE ADMIN */}
      {isAdmin && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-bold text-slate-900">
            Tombol Cepat Tambah Data Baru (Khusus Mode Admin)
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={onQuickAddBarang}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-5 py-3 text-base font-bold text-emerald-900 hover:bg-emerald-200"
            >
              <Plus className="h-5 w-5" />
              <span>+ TAMBAH BARANG BARU</span>
            </button>
            <button
              type="button"
              onClick={onQuickAddKolom}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-blue-100 px-5 py-3 text-base font-bold text-blue-900 hover:bg-blue-200"
            >
              <Columns3 className="h-5 w-5" />
              <span>+ TAMBAH KOLOM BARU</span>
            </button>
            <button
              type="button"
              onClick={onQuickAddRuangan}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-amber-100 px-5 py-3 text-base font-bold text-amber-950 hover:bg-amber-200"
            >
              <BedDouble className="h-5 w-5" />
              <span>+ TAMBAH RUANGAN BARU</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
