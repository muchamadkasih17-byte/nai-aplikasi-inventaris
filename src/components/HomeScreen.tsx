import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { AppDataState, MenuScreen } from '../types';
import { formatRupiah } from '../services/storageService';

interface HomeScreenProps {
  state: AppDataState;
  isAdmin: boolean;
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
          const sisa =
            hist.length > 0 ? hist[hist.length - 1].totalKeseluruhan : 0;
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
    <div className="space-y-6">
      {/* Header Utama & Ringkasan */}
      <section className="rounded-3xl bg-[#1A5276] p-5 text-white sm:p-8">
        <div>
          <p className="text-xs font-semibold text-blue-100 sm:text-sm">
            Yayasan Nawasena Arsa Indonesia
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Sistem Aset Nawasena Arsa Indonesia
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-blue-100 sm:text-base">
            {isAdmin
              ? 'Anda berada di Mode Admin. Kelola inventaris, tarik & ambil data, lihat Code.gs, serta atur Google Spreadsheet.'
              : 'Pilih kartu menu di bawah untuk melihat Inventaris, mengisi Cek Kamar, melihat Hasil Cek, Pengajuan Beli, atau Stok Opname.'}
          </p>
        </div>

        {/* 3 Angka Ringkasan */}
        <div className="mt-5 grid grid-cols-3 gap-3 sm:max-w-xl">
          <div className="rounded-2xl bg-white p-3.5 text-center text-slate-900 sm:p-4">
            <div className="font-num text-2xl font-extrabold sm:text-3xl">
              {totalBarang}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
              Total Barang
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 text-center text-slate-900 sm:p-4">
            <div className="font-num text-2xl font-extrabold text-amber-700 sm:text-3xl">
              {barangKurang}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-600 sm:text-sm">
              Barang Kurang
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 text-center text-slate-900 sm:p-4">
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
      <section className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari barang atau ruangan apa? Contoh: kasur, kamar 1, sabun..."
            className="min-h-[50px] w-full rounded-2xl border-2 border-[#1A5276] bg-white pl-12 pr-4 text-base font-semibold text-slate-900 focus:outline-none sm:min-h-[54px]"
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
                  <span className="shrink-0 text-sm font-bold text-blue-700 whitespace-nowrap">
                    Buka Menu →
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </section>

      {/* MENU DASHBOARD: 5 KARTU WARNA BERBEDA (HP: 2 KARTU KE SAMPING, COMPACT) */}
      <section aria-label="Menu Utama Dashboard" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Menu Utama Dashboard
          </h2>
          <p className="text-xs font-medium text-slate-500 sm:text-sm">
            Pilih salah satu dari 5 menu di bawah
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          {/* 1. INVENTARIS TOTAL — BLOK BIRU */}
          <button
            type="button"
            onClick={() => onNavigate('inventaris')}
            className="group flex flex-col justify-between rounded-2xl border-2 border-[#2E86C1] bg-[#D6EAF8] p-3.5 text-left transition-all hover:bg-[#C3E1F5] sm:rounded-3xl sm:p-6"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1A5276] text-white sm:h-14 sm:w-14 sm:rounded-2xl">
                  <Package className="h-5 w-5 sm:h-8 sm:w-8" />
                </div>
                <span className="font-num text-right text-[11px] font-extrabold leading-tight text-[#154360] sm:text-sm">
                  {totalBarang} barang
                  {draftCounts.inventaris > 0
                    ? ` · ${draftCounts.inventaris} draft`
                    : ''}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                1. Inventaris Total
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                {isAdmin
                  ? 'Semua barang yayasan, tambah, ubah stock, baik / kurang / buruk.'
                  : 'Daftar seluruh barang yayasan beserta stok dan kondisinya.'}
              </p>
            </div>
            <div className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg bg-[#1A5276] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors group-hover:bg-[#154360] whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm">
              <ClipboardList className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>LIHAT →</span>
            </div>
          </button>

          {/* 2. CEK KAMAR / GI — BLOK UNGU NAWASENA */}
          <button
            type="button"
            onClick={() => onNavigate('room_gi')}
            className="group flex flex-col justify-between rounded-2xl border-2 border-[#8E44AD] bg-[#EBDEF0] p-3.5 text-left transition-all hover:bg-[#DFCCE7] sm:rounded-3xl sm:p-6"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5E217A] text-white sm:h-14 sm:w-14 sm:rounded-2xl">
                  <BedDouble className="h-5 w-5 sm:h-8 sm:w-8" />
                </div>
                <span className="font-num text-right text-[11px] font-extrabold leading-tight text-[#4A235A] sm:text-sm">
                  {state.rooms.length} ruang
                  {draftCounts.cekKamar > 0
                    ? ` · ${draftCounts.cekKamar} draft`
                    : ''}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                2. Cek Kamar / GI
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                Cek kamar harian, input barang ruang, kondisi Baik / Kurang / Buruk.
              </p>
            </div>
            <div className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg bg-[#5E217A] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors group-hover:bg-[#4A1962] whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm">
              <BedDouble className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>CEK KAMAR →</span>
            </div>
          </button>

          {/* 3. HASIL PENGECEKAN — BLOK HIJAU */}
          <button
            type="button"
            onClick={() => onNavigate('hasil_cek')}
            className="group flex flex-col justify-between rounded-2xl border-2 border-[#27AE60] bg-[#D5F5E3] p-3.5 text-left transition-all hover:bg-[#C1EED5] sm:rounded-3xl sm:p-6"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E8449] text-white sm:h-14 sm:w-14 sm:rounded-2xl">
                  <BarChart3 className="h-5 w-5 sm:h-8 sm:w-8" />
                </div>
                <span className="font-num text-right text-[11px] font-extrabold leading-tight text-[#145A32] sm:text-sm">
                  {totalHasilRuangan} ruang
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                3. Hasil Cek
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                Kurva & tabel hasil cek tiap kamar, selisih, serta status barang.
              </p>
            </div>
            <div className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg bg-[#1E8449] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors group-hover:bg-[#145A32] whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm">
              <BarChart3 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>HASIL CEK →</span>
            </div>
          </button>

          {/* 4. LIST PENGAJUAN — BLOK KUNING / AMBER */}
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="group flex flex-col justify-between rounded-2xl border-2 border-[#D4AC0D] bg-[#FCF3CF] p-3.5 text-left transition-all hover:bg-[#F9E79F] sm:rounded-3xl sm:p-6"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9A7D0A] text-white sm:h-14 sm:w-14 sm:rounded-2xl">
                  <ShoppingCart className="h-5 w-5 sm:h-8 sm:w-8" />
                </div>
                <span className="font-num text-right text-[11px] font-extrabold leading-tight text-[#7D6608] sm:text-sm">
                  {pengajuanBaru} baru
                  {draftCounts.pengajuan > 0
                    ? ` · ${draftCounts.pengajuan} draft`
                    : ''}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                4. Pengajuan
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                Ajukan barang baru dengan Foto Barang, Shopee, ACC, & Nota.
              </p>
            </div>
            <div className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg bg-[#9A7D0A] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors group-hover:bg-[#7D6608] whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm">
              <ShoppingCart className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>PENGAJUAN →</span>
            </div>
          </button>

          {/* 5. STOK OPNAME — BLOK TOSCA / TEAL, DIPOSISIKAN DI BAWAH TENGAH */}
          <button
            type="button"
            onClick={() => onNavigate('opname')}
            className="group col-span-2 mx-auto flex w-[calc(50%-0.3125rem)] flex-col justify-between rounded-2xl border-2 border-[#17A589] bg-[#D1F2EB] p-3.5 text-left transition-all hover:bg-[#BCEAE0] sm:w-[calc(50%-0.5rem)] sm:rounded-3xl sm:p-6"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#117864] text-white sm:h-14 sm:w-14 sm:rounded-2xl">
                  <PackageCheck className="h-5 w-5 sm:h-8 sm:w-8" />
                </div>
                <span className="font-num text-right text-[11px] font-extrabold leading-tight text-[#0E6251] sm:text-sm">
                  {state.opnameItems.length} item
                  {draftCounts.opname > 0 ? ` · ${draftCounts.opname} draft` : ''}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-slate-950 sm:mt-4 sm:text-xl">
                5. Stok Opname
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 sm:line-clamp-none sm:mt-1.5 sm:text-base sm:leading-relaxed">
                Keluar-masuk kebutuhan Resident &amp; Rumah Tangga harian.
              </p>
            </div>
            <div className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg bg-[#117864] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors group-hover:bg-[#0E6251] whitespace-nowrap sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm">
              <PackageCheck className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>OPNAME →</span>
            </div>
          </button>
        </div>
      </section>

      {/* MENU / KARTU KHUSUS ADMIN: TARIK & AMBIL DATA + TOMBOL CEPAT */}
      {isAdmin && (
        <div className="space-y-4">
          <section
            aria-label="Menu Khusus Mode Admin Tarik dan Ambil Data"
            className="rounded-3xl border-2 border-[#5E217A] bg-[#F4ECF7] p-5 sm:p-6"
          >
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#5E217A] text-white sm:h-14 sm:w-14">
                  <ArrowDownToLine className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-950 sm:text-xl">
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
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#5E217A] px-5 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-purple-900 whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-4 w-4 shrink-0" />
                  <span>Buka Tarik &amp; Ambil Data</span>
                </button>

                {onSyncSheet && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSync}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1A5276] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 whitespace-nowrap"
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

          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="text-lg font-bold text-slate-900">
              Tombol Cepat Tambah Data Baru (Khusus Mode Admin)
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={onQuickAddBarang}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-5 py-3 text-base font-bold text-emerald-900 hover:bg-emerald-200"
              >
                <Plus className="h-5 w-5" />
                <span>+ TAMBAH BARANG BARU</span>
              </button>
              <button
                type="button"
                onClick={onQuickAddKolom}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-blue-100 px-5 py-3 text-base font-bold text-blue-900 hover:bg-blue-200"
              >
                <Columns3 className="h-5 w-5" />
                <span>+ TAMBAH KOLOM BARU</span>
              </button>
              <button
                type="button"
                onClick={onQuickAddRuangan}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-amber-100 px-5 py-3 text-base font-bold text-amber-950 hover:bg-amber-200"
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
