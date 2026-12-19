import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Package,
  PieChart,
  Scale,
  Warehouse,
} from 'lucide-react';
import { AppDataState, MenuScreen, OpnameEntry, OpnameItemDef } from '../types';
import {
  buildWeeklyDiscrepancies,
  GlobalInventoryRow,
  RoomStatusCardSummary,
} from '../utils/inventoryHelpers';

interface DashboardAnalyticsProps {
  state: AppDataState;
  globalItems: GlobalInventoryRow[];
  roomSummaries: RoomStatusCardSummary[];
  isAdmin: boolean;
  onNavigate: (screen: MenuScreen) => void;
  onSelectRoomForCheck: (roomName: string) => void;
}

const normalizeDatePrefix = (raw: string): string => {
  const s = String(raw || '').trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
};

const computeOpnameBalance = (
  opnameItems: OpnameItemDef[],
  opnameEntries: OpnameEntry[]
) => {
  const itemMap = new Map<string, OpnameItemDef>();
  opnameItems.forEach((it) => {
    const clean = it.name.trim();
    if (!clean) return;
    itemMap.set(`${it.group}__${clean.toUpperCase()}`, it);
  });

  const entryMap = new Map<
    string,
    Array<{ entry: OpnameEntry; idx: number; normDate: string }>
  >();
  opnameEntries.forEach((entry, idx) => {
    const clean = String(entry.kategori || '').trim();
    if (!clean) return;
    const key = `${entry.group}__${clean.toUpperCase()}`;
    if (!itemMap.has(key)) {
      itemMap.set(key, { group: entry.group, name: clean });
    }
    const list = entryMap.get(key) ?? [];
    list.push({ entry, idx, normDate: normalizeDatePrefix(entry.tanggal) });
    entryMap.set(key, list);
  });

  let aman = 0;
  let kurang = 0;
  let habis = 0;

  itemMap.forEach((def, key) => {
    const list = (entryMap.get(key) ?? []).slice().sort((a, b) => {
      if (a.normDate !== b.normDate) return a.normDate.localeCompare(b.normDate);
      return a.idx - b.idx;
    });
    const minStock = Math.max(0, Number(def.minStock ?? 0) || 0);
    let stockAkhir = 0;
    if (list.length === 0) {
      stockAkhir = Math.max(0, Number(def.initialStock ?? 0) || 0);
    } else {
      const last = list[list.length - 1].entry;
      const totalMasuk = list.reduce(
        (s, x) => s + Math.max(0, Number(x.entry.stock) || 0),
        0
      );
      const totalKeluar = list.reduce(
        (s, x) => s + Math.max(0, Number(x.entry.jumlah) || 0),
        0
      );
      stockAkhir = Number.isFinite(Number(last.totalKeseluruhan))
        ? Math.max(0, Number(last.totalKeseluruhan))
        : Math.max(
            0,
            (Number(def.initialStock ?? 0) || 0) + totalMasuk - totalKeluar
          );
    }

    if (stockAkhir <= 0) habis += 1;
    else if (minStock > 0 && stockAkhir < minStock) kurang += 1;
    else aman += 1;
  });

  const total = aman + kurang + habis;
  return {
    total,
    aman,
    kurang,
    habis,
    pctAman: total > 0 ? Math.round((aman / total) * 100) : 0,
    pctKurang: total > 0 ? Math.round((kurang / total) * 100) : 0,
    pctHabis: total > 0 ? Math.max(0, 100 - Math.round((aman / total) * 100) - Math.round((kurang / total) * 100)) : 0,
  };
};

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  state,
  globalItems,
  roomSummaries,
  isAdmin,
  onNavigate,
  onSelectRoomForCheck,
}) => {
  const [roomSortMode, setRoomSortMode] = useState<'total' | 'rusak'>('total');
  const [showAllRooms, setShowAllRooms] = useState(false);

  const totalUnitGlobal = useMemo(
    () => globalItems.reduce((sum, g) => sum + g.totalKeseluruhan, 0),
    [globalItems]
  );
  const totalBaik = useMemo(
    () => globalItems.reduce((sum, g) => sum + g.totalBaik, 0),
    [globalItems]
  );
  const totalKurang = useMemo(
    () => globalItems.reduce((sum, g) => sum + g.totalKurang, 0),
    [globalItems]
  );
  const totalBuruk = useMemo(
    () => globalItems.reduce((sum, g) => sum + g.totalBuruk, 0),
    [globalItems]
  );

  const pctBaik =
    totalUnitGlobal > 0 ? Math.round((totalBaik / totalUnitGlobal) * 100) : 0;
  const pctKurang =
    totalUnitGlobal > 0 ? Math.round((totalKurang / totalUnitGlobal) * 100) : 0;
  const pctBuruk =
    totalUnitGlobal > 0 ? Math.max(0, 100 - pctBaik - pctKurang) : 0;
  const pctMasalah = totalUnitGlobal > 0 ? Math.min(100, pctKurang + pctBuruk) : 0;

  const totalRooms = roomSummaries.length;
  const checkedCount = useMemo(
    () => roomSummaries.filter((r) => r.checkedToday).length,
    [roomSummaries]
  );
  const uncheckedCount = Math.max(0, totalRooms - checkedCount);
  const checkedPct =
    totalRooms > 0 ? Math.round((checkedCount / totalRooms) * 100) : 0;

  // Verifikasi Cek Kamar (Admin vs Staff)
  const verificationStats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let rejected = 0;

    state.roomChecks.forEach((chk) => {
      if (chk.approvalStatus === 'approved') approved += 1;
      else if (chk.approvalStatus === 'rejected') rejected += 1;
      else pending += 1;
    });

    const discrepancies = buildWeeklyDiscrepancies(
      state.roomChecks,
      state.inventaris
    );
    let kekuranganUnit = 0;
    let kelebihanUnit = 0;
    discrepancies.forEach((d) => {
      if (d.jenis === 'Kekurangan') kekuranganUnit += d.selisihAbs;
      else if (d.jenis === 'Kelebihan') kelebihanUnit += d.selisihAbs;
    });

    return {
      totalChecks: state.roomChecks.length,
      approved,
      pending,
      rejected,
      discrepancyCount: discrepancies.length,
      kekuranganUnit,
      kelebihanUnit,
    };
  }, [state.inventaris, state.roomChecks]);

  // Neraca Stok Opname (Gudang)
  const opnameBalance = useMemo(
    () => computeOpnameBalance(state.opnameItems, state.opnameEntries),
    [state.opnameItems, state.opnameEntries]
  );

  // Bagan batang kondisi per kamar
  const sortedRooms = useMemo(() => {
    const arr = [...roomSummaries];
    if (roomSortMode === 'rusak') {
      arr.sort(
        (a, b) =>
          b.totalBuruk - a.totalBuruk ||
          b.totalKurang - a.totalKurang ||
          b.totalBarang - a.totalBarang
      );
    } else {
      arr.sort((a, b) => b.totalBarang - a.totalBarang);
    }
    return arr;
  }, [roomSummaries, roomSortMode]);

  const maxRoomTotal = useMemo(
    () => Math.max(1, ...sortedRooms.map((r) => r.totalBarang)),
    [sortedRooms]
  );
  const displayedRooms = showAllRooms ? sortedRooms : sortedRooms.slice(0, 6);

  // Top 6 jenis barang terbanyak
  const topGlobalItems = useMemo(
    () =>
      [...globalItems]
        .sort((a, b) => b.totalKeseluruhan - a.totalKeseluruhan)
        .slice(0, 6),
    [globalItems]
  );
  const maxItemTotal = useMemo(
    () => Math.max(1, ...topGlobalItems.map((i) => i.totalKeseluruhan)),
    [topGlobalItems]
  );

  // 3 kamar paling banyak rusak
  const topDamagedRooms = useMemo(
    () =>
      roomSummaries
        .filter((r) => r.totalBuruk > 0)
        .sort((a, b) => b.totalBuruk - a.totalBuruk)
        .slice(0, 3),
    [roomSummaries]
  );

  // SVG Donut calculation
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashBaik =
    totalUnitGlobal > 0 ? (totalBaik / totalUnitGlobal) * circumference : 0;
  const dashKurang =
    totalUnitGlobal > 0 ? (totalKurang / totalUnitGlobal) * circumference : 0;
  const dashBuruk =
    totalUnitGlobal > 0 ? (totalBuruk / totalUnitGlobal) * circumference : 0;

  return (
    <section
      aria-label="Neraca, Bagan, dan Persentase Inventaris"
      className="space-y-4"
    >
      {/* Heading */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[#2B5B0C] sm:text-lg">
            <BarChart3 className="h-5 w-5 text-[#478A16]" />
            <span>Neraca, Bagan &amp; Persentase Inventaris</span>
          </h2>
          <p className="text-xs text-slate-600">
            Ringkasan kondisi barang, neraca data, dan progres pengecekan kamar
            secara otomatis.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('data_kamar')}
            className="inline-flex items-center gap-1 rounded-xl border border-[#478A16]/30 bg-white px-3 py-1.5 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]"
          >
            <span>Lihat Data Kamar</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* 1. KPI RINGKAS (2x2 HP, 4 kolom Desktop) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9EEBE] bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 sm:text-xs">
              Total Unit Global
            </span>
            <Package className="h-4 w-4 text-[#478A16]" />
          </div>
          <div className="font-num mt-1.5 text-2xl font-extrabold text-[#2B5B0C] sm:text-3xl">
            {totalUnitGlobal.toLocaleString('id-ID')}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {globalItems.length} jenis · {totalRooms} kamar
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 sm:text-xs">
              Kondisi Baik
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#478A16]" />
          </div>
          <div className="font-num mt-1.5 text-2xl font-extrabold text-[#478A16] sm:text-3xl">
            {pctBaik}%
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {totalBaik.toLocaleString('id-ID')} unit baik
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 sm:text-xs">
              Perlu Perhatian
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div
            className={`font-num mt-1.5 text-2xl font-extrabold sm:text-3xl ${
              totalBuruk > 0 ? 'text-red-600' : 'text-amber-600'
            }`}
          >
            {pctMasalah}%
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {totalKurang} kurang · {totalBuruk} rusak
          </div>
        </div>

        <div className="rounded-2xl border border-[#E9D5F2] bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 sm:text-xs">
              Cek Kamar Hari Ini
            </span>
            <PieChart className="h-4 w-4 text-[#8A22A7]" />
          </div>
          <div className="font-num mt-1.5 text-2xl font-extrabold text-[#681882] sm:text-3xl">
            {checkedPct}%
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {checkedCount}/{totalRooms} kamar sudah dicek
          </div>
        </div>
      </div>

      {/* 2. BAGAN DONUT + NERACA INVENTARIS */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bagan Persentase Kondisi Global */}
        <div className="rounded-3xl border border-[#D9EEBE] bg-white p-4 shadow-xs sm:p-5 lg:col-span-6">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-[#478A16]" />
            <h3 className="text-sm font-extrabold text-[#2B5B0C] sm:text-base">
              Bagan Persentase Kondisi Barang
            </h3>
          </div>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            {/* Donut SVG */}
            <div className="relative h-36 w-36 shrink-0">
              <svg
                viewBox="0 0 110 110"
                className="h-full w-full -rotate-90"
                aria-label="Diagram donat kondisi barang"
              >
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="15"
                />
                {totalUnitGlobal > 0 && (
                  <>
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#478A16"
                      strokeWidth="15"
                      strokeDasharray={`${dashBaik} ${circumference}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="15"
                      strokeDasharray={`${dashKurang} ${circumference}`}
                      strokeDashoffset={-dashBaik}
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#DC2626"
                      strokeWidth="15"
                      strokeDasharray={`${dashBuruk} ${circumference}`}
                      strokeDashoffset={-(dashBaik + dashKurang)}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-bold uppercase text-slate-500">
                  Total
                </span>
                <span className="font-num text-2xl font-extrabold text-[#2B5B0C]">
                  {totalUnitGlobal.toLocaleString('id-ID')}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  unit
                </span>
              </div>
            </div>

            {/* Detail Persentase */}
            <div className="w-full flex-1 space-y-3">
              {[
                {
                  label: 'Baik',
                  count: totalBaik,
                  pct: pctBaik,
                  dot: 'bg-[#478A16]',
                  bar: 'bg-[#478A16]',
                  text: 'text-[#2B5B0C]',
                },
                {
                  label: 'Kurang Baik',
                  count: totalKurang,
                  pct: pctKurang,
                  dot: 'bg-amber-500',
                  bar: 'bg-amber-500',
                  text: 'text-amber-700',
                },
                {
                  label: 'Perlu Diganti / Rusak',
                  count: totalBuruk,
                  pct: pctBuruk,
                  dot: 'bg-red-600',
                  bar: 'bg-red-600',
                  text: 'text-red-700',
                },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-bold text-slate-800">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${row.dot}`}
                      />
                      {row.label}
                    </span>
                    <span className={`font-num font-extrabold ${row.text}`}>
                      {row.count.toLocaleString('id-ID')} unit ({row.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${row.bar}`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Neraca Data Inventaris & Verifikasi */}
        <div className="rounded-3xl border border-[#E9D5F2] bg-white p-4 shadow-xs sm:p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#8A22A7]" />
              <h3 className="text-sm font-extrabold text-[#681882] sm:text-base">
                Neraca Inventaris &amp; Progres Cek
              </h3>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('room_gi')}
                className="text-xs font-extrabold text-[#8A22A7] hover:underline"
              >
                Cek Kamar →
              </button>
            )}
          </div>

          <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-[#FAF6FC] text-[#681882]">
                <tr>
                  <th className="px-3 py-2 text-left font-extrabold">
                    Indikator Neraca
                  </th>
                  <th className="px-3 py-2 text-right font-extrabold">
                    Jumlah
                  </th>
                  <th className="px-3 py-2 text-right font-extrabold">
                    Persentase
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                <tr className="bg-[#F7F9F4]">
                  <td className="px-3 py-2 font-bold text-[#2B5B0C]">
                    Total Barang Inventaris
                  </td>
                  <td className="font-num px-3 py-2 text-right font-extrabold text-[#2B5B0C]">
                    {totalUnitGlobal.toLocaleString('id-ID')}
                  </td>
                  <td className="font-num px-3 py-2 text-right font-extrabold text-[#2B5B0C]">
                    100%
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 text-slate-700">Kamar Sudah Dicek</td>
                  <td className="font-num px-3 py-2 text-right font-bold text-blue-700">
                    {checkedCount} kamar
                  </td>
                  <td className="font-num px-3 py-2 text-right text-blue-700">
                    {checkedPct}%
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 text-slate-700">Kamar Belum Dicek</td>
                  <td className="font-num px-3 py-2 text-right font-bold text-red-700">
                    {uncheckedCount} kamar
                  </td>
                  <td className="font-num px-3 py-2 text-right text-red-700">
                    {totalRooms > 0 ? Math.max(0, 100 - checkedPct) : 0}%
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 text-slate-700">
                    Verifikasi Cek Kamar (ACC)
                  </td>
                  <td className="font-num px-3 py-2 text-right font-bold text-[#478A16]">
                    {verificationStats.approved}/{verificationStats.totalChecks}
                  </td>
                  <td className="font-num px-3 py-2 text-right text-[#478A16]">
                    {verificationStats.totalChecks > 0
                      ? Math.round(
                          (verificationStats.approved /
                            verificationStats.totalChecks) *
                            100
                        )
                      : 0}
                    %
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Selisih Neraca (jika ada) */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-2">
              <div className="text-[10px] font-bold text-amber-800">
                Menunggu ACC
              </div>
              <div className="font-num text-sm font-extrabold text-amber-900">
                {verificationStats.pending}
              </div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 px-2 py-2">
              <div className="text-[10px] font-bold text-red-700">
                Selisih Kurang
              </div>
              <div className="font-num text-sm font-extrabold text-red-800">
                {verificationStats.kekuranganUnit} unit
              </div>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-2 py-2">
              <div className="text-[10px] font-bold text-blue-700">
                Selisih Lebih
              </div>
              <div className="font-num text-sm font-extrabold text-blue-800">
                {verificationStats.kelebihanUnit} unit
              </div>
            </div>
          </div>

          {/* Mini Neraca Stok Opname (Gudang) */}
          {opnameBalance.total > 0 && (
            <div className="mt-3 rounded-xl border border-[#D9EEBE] bg-[#F7F9F4] p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-extrabold text-[#2B5B0C]">
                  <Warehouse className="h-3.5 w-3.5" />
                  Neraca Stok Opname ({opnameBalance.total} jenis)
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('opname')}
                    className="font-bold text-[#478A16] hover:underline"
                  >
                    Buka →
                  </button>
                )}
              </div>
              <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                {opnameBalance.aman > 0 && (
                  <div
                    className="bg-[#478A16]"
                    style={{ width: `${opnameBalance.pctAman}%` }}
                  />
                )}
                {opnameBalance.kurang > 0 && (
                  <div
                    className="bg-amber-500"
                    style={{ width: `${opnameBalance.pctKurang}%` }}
                  />
                )}
                {opnameBalance.habis > 0 && (
                  <div
                    className="bg-red-600"
                    style={{ width: `${opnameBalance.pctHabis}%` }}
                  />
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] font-bold">
                <span className="text-[#2B5B0C]">
                  Aman: {opnameBalance.aman} ({opnameBalance.pctAman}%)
                </span>
                <span className="text-amber-700">
                  Kurang: {opnameBalance.kurang} ({opnameBalance.pctKurang}%)
                </span>
                <span className="text-red-700">
                  Habis: {opnameBalance.habis} ({opnameBalance.pctHabis}%)
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. BAGAN BATANG PER KAMAR + TOP JENIS BARANG */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bagan Batang Kondisi per Kamar */}
        <div className="rounded-3xl border border-[#D9EEBE] bg-white p-4 shadow-xs sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#2B5B0C] sm:text-base">
                Bagan Kondisi Barang per Kamar
              </h3>
              <p className="text-[11px] text-slate-500">
                Hijau = Baik · Kuning = Kurang Baik · Merah = Rusak
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setRoomSortMode('total')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  roomSortMode === 'total'
                    ? 'bg-[#478A16] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Terbanyak
              </button>
              <button
                type="button"
                onClick={() => setRoomSortMode('rusak')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  roomSortMode === 'rusak'
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rusak Terbanyak
              </button>
            </div>
          </div>

          {displayedRooms.length === 0 ? (
            <div className="mt-4 rounded-2xl bg-[#F7F9F4] p-6 text-center text-xs font-semibold text-slate-500">
              Belum ada data kamar untuk ditampilkan.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {displayedRooms.map((r) => {
                const roomPctBaik =
                  r.totalBarang > 0
                    ? Math.round((r.totalBaik / r.totalBarang) * 100)
                    : 0;
                const widthPct = Math.max(
                  r.totalBarang > 0 ? 6 : 0,
                  Math.round((r.totalBarang / maxRoomTotal) * 100)
                );
                const wBaik =
                  r.totalBarang > 0 ? (r.totalBaik / r.totalBarang) * 100 : 0;
                const wKurang =
                  r.totalBarang > 0 ? (r.totalKurang / r.totalBarang) * 100 : 0;
                const wBuruk =
                  r.totalBarang > 0 ? (r.totalBuruk / r.totalBarang) * 100 : 0;

                return (
                  <button
                    key={r.roomName}
                    type="button"
                    onClick={() => onSelectRoomForCheck(r.roomName)}
                    className="block w-full rounded-xl border border-transparent p-1.5 text-left transition hover:border-[#D9EEBE] hover:bg-[#F7F9F4]"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-extrabold text-slate-900">
                        {r.roomName}
                      </span>
                      <span className="font-num shrink-0 font-bold text-slate-600">
                        {r.totalBarang} unit ·{' '}
                        <span className="text-[#478A16]">
                          {roomPctBaik}% baik
                        </span>
                        {r.totalBuruk > 0 && (
                          <span className="ml-1 text-red-600">
                            ({r.totalBuruk} rusak)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="flex h-full overflow-hidden rounded-full"
                        style={{ width: `${widthPct}%` }}
                      >
                        {r.totalBaik > 0 && (
                          <div
                            className="bg-[#478A16]"
                            style={{ width: `${wBaik}%` }}
                          />
                        )}
                        {r.totalKurang > 0 && (
                          <div
                            className="bg-amber-500"
                            style={{ width: `${wKurang}%` }}
                          />
                        )}
                        {r.totalBuruk > 0 && (
                          <div
                            className="bg-red-600"
                            style={{ width: `${wBuruk}%` }}
                          />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {sortedRooms.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllRooms((prev) => !prev)}
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]"
            >
              {showAllRooms
                ? 'Tampilkan 6 Kamar Teratas'
                : `Tampilkan Semua (${sortedRooms.length} Kamar)`}
            </button>
          )}
        </div>

        {/* Bagan Top Jenis Barang Global */}
        <div className="rounded-3xl border border-[#E9D5F2] bg-white p-4 shadow-xs sm:p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#681882] sm:text-base">
                Proporsi Jenis Barang Terbanyak
              </h3>
              <p className="text-[11px] text-slate-500">
                Porsi masing-masing barang dari total {totalUnitGlobal} unit.
              </p>
            </div>
          </div>

          {topGlobalItems.length === 0 ? (
            <div className="mt-4 rounded-2xl bg-[#FAF6FC] p-6 text-center text-xs font-semibold text-slate-500">
              Belum ada data barang global.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {topGlobalItems.map((it, idx) => {
                const sharePct =
                  totalUnitGlobal > 0
                    ? Math.round((it.totalKeseluruhan / totalUnitGlobal) * 100)
                    : 0;
                const barWidth = Math.max(
                  4,
                  Math.round((it.totalKeseluruhan / maxItemTotal) * 100)
                );
                const isPurple = idx % 2 === 1;
                return (
                  <div key={it.namaBarang} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-slate-900">
                        {it.namaBarang}
                      </span>
                      <span className="font-num shrink-0 font-extrabold text-slate-700">
                        {it.totalKeseluruhan} ({sharePct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          isPurple ? 'bg-[#8A22A7]' : 'bg-[#478A16]'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Peringatan 3 Kamar Paling Banyak Rusak */}
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/70 p-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>Prioritas Perbaikan (Rusak Terbanyak)</span>
            </div>
            {topDamagedRooms.length === 0 ? (
              <p className="mt-1 text-xs font-semibold text-[#478A16]">
                Aman — belum ada kamar dengan barang rusak saat ini.
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {topDamagedRooms.map((item, idx) => (
                  <button
                    key={item.roomName}
                    type="button"
                    onClick={() => onSelectRoomForCheck(item.roomName)}
                    className="rounded-xl border border-red-200 bg-white px-2 py-1.5 text-left hover:bg-red-50"
                  >
                    <div className="text-[10px] font-extrabold text-red-600">
                      #{idx + 1}
                    </div>
                    <div className="truncate text-[11px] font-extrabold text-slate-900">
                      {item.roomName}
                    </div>
                    <div className="font-num text-[11px] font-extrabold text-red-700">
                      {item.totalBuruk} rusak
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
