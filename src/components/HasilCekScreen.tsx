import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  PackagePlus,
  Search,
} from 'lucide-react';
import { HasilCekApiData, InventarisItem, RoomGICheck } from '../types';
import { RoomDiagramWidget } from './RoomDiagramWidget';

interface HasilCekScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  hasilCekData?: HasilCekApiData | null;
  isAdmin?: boolean;
  showDiagram?: boolean;
  showNeraca?: boolean;
  backLabel?: string;
  onBack: () => void;
  onPromoteRoomsToInventaris?: () => Promise<void>;
}

interface RoomAnalytic {
  name: string;
  totalUnit: number;
  baik: number;
  kurang: number;
  buruk: number;
  jenisCount: number;
  lastDate: string;
  petugas: string;
  bersih: string;
  rapi: string;
  dilarang: string;
  items: Array<{
    nama: string;
    qty: number;
    baik: number;
    kurang: number;
    buruk: number;
  }>;
}

export const HasilCekScreen: React.FC<HasilCekScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  hasilCekData,
  isAdmin = false,
  showDiagram = true,
  showNeraca = true,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onPromoteRoomsToInventaris,
}) => {
  const [search, setSearch] = useState('');
  const [selectedRoomName, setSelectedRoomName] = useState<string>('');
  const [promoting, setPromoting] = useState(false);

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Ambil cek terbaru untuk setiap kamar
  const latestByRoom = useMemo(() => {
    const map = new Map<string, RoomGICheck>();
    roomChecks.forEach((chk) => {
      if (!map.has(chk.kamar)) {
        map.set(chk.kamar, chk);
      }
    });
    return map;
  }, [roomChecks]);

  const effectiveRooms = useMemo(() => {
    const mergedMap = new Map<string, string>();
    const addRoom = (name: string) => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!mergedMap.has(key)) mergedMap.set(key, clean);
    };
    rooms.forEach(addRoom);
    roomChecks.forEach((chk) => addRoom(chk.kamar));
    if (hasilCekData && hasilCekData.rooms.length > 0) {
      hasilCekData.rooms.forEach((r) => addRoom(r.name));
    }
    return Array.from(mergedMap.values());
  }, [hasilCekData, rooms, roomChecks]);

  const itemNames = useMemo(() => {
    const map = new Map<string, string>();
    const addItem = (name: string) => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    if (hasilCekData && hasilCekData.items.length > 0) {
      hasilCekData.items.forEach(addItem);
    }
    inventaris.forEach((i) => addItem(i.namaBarang));
    roomChecks.forEach((chk) => {
      chk.items.forEach((it) => addItem(it.barang));
    });
    return Array.from(map.values());
  }, [hasilCekData, inventaris, roomChecks]);

  const q = search.trim().toLowerCase();

  const filteredRooms = effectiveRooms.filter(
    (r) =>
      !q ||
      r.toLowerCase().includes(q) ||
      itemNames.some((n) => n.toLowerCase().includes(q))
  );

  const filteredItems = itemNames.filter(
    (n) =>
      !q ||
      n.toLowerCase().includes(q) ||
      effectiveRooms.some((r) => r.toLowerCase().includes(q))
  );

  const getRoomQty = (room: string, itemName: string) => {
    const chk = latestByRoom.get(room);
    if (chk) {
      const found = chk.items.find(
        (x) => x.barang.toLowerCase() === itemName.toLowerCase()
      );
      if (found) {
        const condSum =
          Number(found.baik || 0) +
          Number(found.kurang || 0) +
          Number(found.buruk || 0);
        return condSum > 0 ? condSum : Number(found.jumlahPasti || 0);
      }
    }
    if (hasilCekData && hasilCekData.rooms.length > 0) {
      const apiRoom = hasilCekData.rooms.find(
        (r) => r.name.toLowerCase() === room.toLowerCase()
      );
      if (apiRoom && apiRoom.values[itemName] !== undefined) {
        return Number(apiRoom.values[itemName] || 0);
      }
    }
    const matchingRoomInv = inventaris.filter(
      (i) =>
        (i.kelompok || '').toLowerCase() === room.toLowerCase() &&
        i.namaBarang.toLowerCase() === itemName.toLowerCase()
    );
    const invInRoom = matchingRoomInv[matchingRoomInv.length - 1];
    return invInRoom
      ? Number(invInRoom.totalStock || invInRoom.stock || 0)
      : 0;
  };

  const getTotalHasilCek = (itemName: string) => {
    if (effectiveRooms.length > 0) {
      return effectiveRooms.reduce(
        (sum, room) => sum + getRoomQty(room, itemName),
        0
      );
    }
    if (
      hasilCekData?.totalHasilCek &&
      hasilCekData.totalHasilCek[itemName] !== undefined
    ) {
      return Number(hasilCekData.totalHasilCek[itemName] || 0);
    }
    return 0;
  };

  const getInventarisAwal = (itemName: string) => {
    const found = inventaris.filter(
      (i) => i.namaBarang.toLowerCase() === itemName.toLowerCase()
    );
    if (found.length > 0) {
      const latestPerGroup = new Map<string, InventarisItem>();
      found.forEach((it) => {
        const grpKey = (it.kelompok || '__umum__').trim().toLowerCase();
        const existing = latestPerGroup.get(grpKey);
        if (
          !existing ||
          (it.inspectionDate || '') >= (existing.inspectionDate || '')
        ) {
          latestPerGroup.set(grpKey, it);
        }
      });
      return Array.from(latestPerGroup.values()).reduce(
        (s, i) => s + Number(i.totalStock || i.stock || 0),
        0
      );
    }
    if (
      hasilCekData?.inventarisAwal &&
      hasilCekData.inventarisAwal[itemName] !== undefined
    ) {
      return Number(hasilCekData.inventarisAwal[itemName] || 0);
    }
    return 0;
  };

  // Analitik & pembacaan data per ruangan untuk kurva
  const roomAnalytics = useMemo<RoomAnalytic[]>(() => {
    return effectiveRooms.map((room) => {
      const chk = latestByRoom.get(room);
      const invRoomItems = inventaris.filter(
        (i) => (i.kelompok || '').trim().toLowerCase() === room.toLowerCase()
      );

      const perItemMap = new Map<
        string,
        { nama: string; qty: number; baik: number; kurang: number; buruk: number }
      >();

      // Dari tabel hasil cek
      itemNames.forEach((itemName) => {
        const qty = getRoomQty(room, itemName);
        if (qty > 0) {
          perItemMap.set(itemName.toLowerCase(), {
            nama: itemName,
            qty,
            baik: qty,
            kurang: 0,
            buruk: 0,
          });
        }
      });

      // Timpa rincian kondisi dari cek kamar terbaru bila ada
      if (chk) {
        chk.items.forEach((it) => {
          const qty = Number(it.jumlahPasti || 0);
          if (qty > 0 || it.baik > 0 || it.kurang > 0 || it.buruk > 0) {
            perItemMap.set(it.barang.toLowerCase(), {
              nama: it.barang,
              qty: qty || it.baik + it.kurang + it.buruk,
              baik: Number(it.baik || 0),
              kurang: Number(it.kurang || 0),
              buruk: Number(it.buruk || 0),
            });
          }
        });
      } else if (invRoomItems.length > 0) {
        invRoomItems.forEach((it) => {
          const tot = Number(it.totalStock || it.stock || 0);
          perItemMap.set(it.namaBarang.toLowerCase(), {
            nama: it.namaBarang,
            qty: tot,
            baik: Number(it.baik || 0),
            kurang: Number(it.kurang || 0),
            buruk: Number(it.buruk || 0),
          });
        });
      }

      const items = Array.from(perItemMap.values());
      const totalUnit = items.reduce((s, x) => s + x.qty, 0);
      const baik = items.reduce((s, x) => s + x.baik, 0);
      const kurang = items.reduce((s, x) => s + x.kurang, 0);
      const buruk = items.reduce((s, x) => s + x.buruk, 0);

      return {
        name: room,
        totalUnit,
        baik,
        kurang,
        buruk,
        jenisCount: items.length,
        lastDate: chk?.periode || chk?.tanggal || '-',
        petugas: chk?.petugas || '-',
        bersih: chk?.bersih || '-',
        rapi: chk?.rapi || '-',
        dilarang: chk?.dilarang || '-',
        items,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRooms, itemNames, latestByRoom, inventaris, hasilCekData]);

  const activeRoomAnalytic = useMemo(() => {
    if (roomAnalytics.length === 0) return null;
    const found = roomAnalytics.find(
      (r) => r.name.toLowerCase() === selectedRoomName.toLowerCase()
    );
    return found || roomAnalytics[0];
  }, [roomAnalytics, selectedRoomName]);

  const handlePromote = async () => {
    if (!onPromoteRoomsToInventaris) return;
    setPromoting(true);
    await onPromoteRoomsToInventaris();
    setPromoting(false);
  };

  const hasNoData = effectiveRooms.length === 0 || itemNames.length === 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[50px] sm:text-base"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>

        {isAdmin && onPromoteRoomsToInventaris && effectiveRooms.length > 0 && (
          <button
            type="button"
            disabled={promoting}
            onClick={handlePromote}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 sm:min-h-[50px] sm:text-sm"
          >
            <PackagePlus className="h-4 w-4 shrink-0" />
            <span>
              {promoting
                ? 'MENYINKRONKAN...'
                : 'Masukkan Barang Ruangan ke Inventaris Total'}
            </span>
          </button>
        )}
      </div>

      {/* SECTION 1: DIAGRAM & PEMBACAAN DATA MASING-MASING RUANGAN */}
      {(isAdmin || showDiagram) && roomAnalytics.length > 0 && (
        <section className="space-y-4">
          <RoomDiagramWidget
            title="Diagram & Pembacaan Data per Ruangan"
            subtitle="Pilih jenis diagram (Batang, Kurva, Lingkaran, Mendatar) lalu ketuk ruangan untuk membaca rincian barang."
            data={roomAnalytics}
            defaultType="curve"
            activeRoomName={activeRoomAnalytic?.name}
            onSelectRoom={(rm) => setSelectedRoomName(rm)}
            collapsible={false}
          />

          {/* Tabel Ringkas Pembacaan Semua Ruangan (Pengganti Kartu) */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6">
          <div className="max-h-[55vh] overflow-auto rounded-xl border border-slate-300">
            <table className="w-full border-collapse text-center text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#661278] font-bold text-white">
                  <th className="sticky top-0 left-0 z-30 border border-[#4B0A59] bg-[#661278] px-2.5 py-2 text-left whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.28)]">
                    Ruangan
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Jenis
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Total Unit
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Baik
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Kurang
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Buruk
                  </th>
                  <th className="sticky top-0 z-20 border border-[#4B0A59] bg-[#661278] px-2.5 py-2 whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59]">
                    Cek Terakhir
                  </th>
                </tr>
              </thead>
              <tbody>
                {roomAnalytics.map((ra, idx) => {
                  const isActive =
                    activeRoomAnalytic?.name.toLowerCase() ===
                    ra.name.toLowerCase();
                  return (
                    <tr
                      key={ra.name}
                      onClick={() => setSelectedRoomName(ra.name)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-50 font-bold'
                          : idx % 2 === 0
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/70 hover:bg-slate-100'
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 border border-slate-200 px-2.5 py-2 text-left font-extrabold whitespace-nowrap ${
                          isActive
                            ? 'bg-[#AED6F1] text-slate-950'
                            : 'bg-slate-50 text-slate-900'
                        }`}
                      >
                        {ra.name}
                      </td>
                      <td className="font-num border border-slate-200 px-2 py-2 text-slate-800">
                        {ra.jenisCount}
                      </td>
                      <td className="font-num border border-slate-200 bg-[#1E8449]/15 px-2 py-2 font-extrabold text-[#1E8449]">
                        {ra.totalUnit}
                      </td>
                      <td className="font-num border border-slate-200 bg-[#58D68D]/30 px-2 py-2 font-bold text-slate-900">
                        {ra.baik}
                      </td>
                      <td className="font-num border border-slate-200 bg-[#F4D03F]/30 px-2 py-2 font-bold text-slate-900">
                        {ra.kurang}
                      </td>
                      <td className="font-num border border-slate-200 bg-[#EC7063]/25 px-2 py-2 font-bold text-rose-900">
                        {ra.buruk}
                      </td>
                      <td className="border border-slate-200 px-2.5 py-2 text-slate-700 whitespace-nowrap">
                        {ra.lastDate !== '-'
                          ? `${ra.lastDate} · ${ra.petugas}`
                          : 'Belum dicek'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Detail Pembacaan Barang Ruangan Terpilih */}
          {activeRoomAnalytic && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Pembacaan Data: {activeRoomAnalytic.name}</span>
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Bersih: {activeRoomAnalytic.bersih} · Rapi:{' '}
                  {activeRoomAnalytic.rapi} · Dilarang:{' '}
                  {activeRoomAnalytic.dilarang}
                </div>
              </div>

              {activeRoomAnalytic.items.length === 0 ? (
                <p className="py-3 text-center text-xs font-semibold text-slate-600">
                  Belum ada barang tercatat di {activeRoomAnalytic.name}.
                </p>
              ) : (
                <div className="mt-2 max-h-[45vh] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="sticky top-0 z-10 bg-slate-50 py-1.5 pr-3 shadow-[inset_0_-1px_0_#CBD5E1]">
                          Nama Barang
                        </th>
                        <th className="sticky top-0 z-10 bg-slate-50 py-1.5 px-2 text-right shadow-[inset_0_-1px_0_#CBD5E1]">
                          Jumlah
                        </th>
                        <th className="sticky top-0 z-10 bg-slate-50 py-1.5 px-2 text-right text-emerald-800 shadow-[inset_0_-1px_0_#CBD5E1]">
                          Baik
                        </th>
                        <th className="sticky top-0 z-10 bg-slate-50 py-1.5 px-2 text-right text-amber-800 shadow-[inset_0_-1px_0_#CBD5E1]">
                          Kurang
                        </th>
                        <th className="sticky top-0 z-10 bg-slate-50 py-1.5 pl-2 text-right text-rose-700 shadow-[inset_0_-1px_0_#CBD5E1]">
                          Buruk
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeRoomAnalytic.items.map((it) => (
                        <tr
                          key={it.nama}
                          className="border-b border-slate-200/70 last:border-0"
                        >
                          <td className="py-1.5 pr-3 font-bold text-slate-900">
                            {it.nama}
                          </td>
                          <td className="font-num py-1.5 px-2 text-right font-extrabold text-slate-900">
                            {it.qty}
                          </td>
                          <td className="font-num py-1.5 px-2 text-right font-semibold text-emerald-700">
                            {it.baik}
                          </td>
                          <td className="font-num py-1.5 px-2 text-right font-semibold text-amber-800">
                            {it.kurang}
                          </td>
                          <td className="font-num py-1.5 pl-2 text-right font-semibold text-rose-700">
                            {it.buruk}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          </div>
        </section>
      )}

      {/* SECTION 2: TABEL MATRIKS NERACA INVENTARIS (HP & LAPTOP SAMA-SAMA TABEL RINGKAS, TANPA KARTU) */}
      {(isAdmin || showNeraca) && (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl sm:p-6">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 sm:h-12 sm:w-12 sm:rounded-2xl">
              <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
                Menu 3: Hasil Cek &amp; Neraca Inventaris
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-base">
                Neraca per: <strong>{todayFormatted}</strong> · Ruangan &amp; kategori barang baru otomatis menjadi baris &amp; kolom tabel.
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari barang / ruangan..."
              className="min-h-[42px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-medium focus:border-blue-600 focus:bg-white focus:outline-none sm:min-h-[46px]"
            />
          </div>
        </div>

        {!hasNoData && (() => {
          const grandHasilCek = itemNames.reduce((s, it) => s + getTotalHasilCek(it), 0);
          const grandInvAwal = itemNames.reduce((s, it) => s + getInventarisAwal(it), 0);
          const grandDiff = grandHasilCek - grandInvAwal;
          return (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center sm:gap-3">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 sm:p-3">
                <div className="text-[11px] font-bold text-blue-900 sm:text-xs">
                  Inventaris Awal
                </div>
                <div className="font-num text-lg font-extrabold text-[#661278] sm:text-2xl">
                  {grandInvAwal}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 sm:p-3">
                <div className="text-[11px] font-bold text-emerald-900 sm:text-xs">
                  Total Hasil Cek
                </div>
                <div className="font-num text-lg font-extrabold text-emerald-700 sm:text-2xl">
                  {grandHasilCek}
                </div>
              </div>
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-2.5 sm:p-3">
                <div className="text-[11px] font-bold text-amber-950 sm:text-xs">
                  Selisih Neraca
                </div>
                <div className="font-num text-lg font-extrabold text-slate-900 sm:text-2xl">
                  {grandDiff > 0 ? `+${grandDiff}` : grandDiff}
                </div>
              </div>
            </div>
          );
        })()}

        {hasNoData ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
            <p className="text-base font-bold text-slate-800 sm:text-xl">
              Belum ada data, silakan tambah dulu ya
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4 max-h-[65vh] overflow-auto rounded-xl border border-slate-300">
              <table className="w-full border-collapse text-center text-xs sm:text-sm md:text-base">
                <thead>
                  <tr className="bg-[#661278] text-white">
                    <th className="sticky top-0 left-0 z-30 border border-slate-300 bg-[#661278] px-2.5 py-2 text-left font-extrabold whitespace-nowrap shadow-[2px_2px_5px_-2px_rgba(15,23,42,0.28)] md:px-4 md:py-3">
                      Ruangan
                    </th>
                    {filteredItems.map((item) => (
                      <th
                        key={item}
                        className="sticky top-0 z-20 border border-slate-300 bg-[#661278] px-2.5 py-2 font-extrabold whitespace-nowrap shadow-[inset_0_-2px_0_#4B0A59] md:px-4 md:py-3"
                      >
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRooms.map((room, rIdx) => (
                    <tr
                      key={room}
                      className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                    >
                      <td className="sticky left-0 z-10 border border-slate-300 bg-[#EAF2F8] px-2.5 py-2 text-left font-bold text-slate-900 whitespace-nowrap shadow-[2px_0_5px_-2px_rgba(15,23,42,0.16)] md:px-4 md:py-3">
                        {room}
                      </td>
                      {filteredItems.map((item) => (
                        <td
                          key={item}
                          className="font-num border border-slate-300 px-2.5 py-2 font-semibold text-slate-800 md:px-4 md:py-3"
                        >
                          {getRoomQty(room, item)}
                        </td>
                      ))}
                    </tr>
                  ))}

                  {/* TOTAL HASIL CEK */}
                  <tr className="bg-[#1E8449] font-extrabold text-white">
                    <td className="sticky left-0 z-10 border border-slate-300 bg-[#1E8449] px-2.5 py-2 text-left whitespace-nowrap md:px-4 md:py-3">
                      TOTAL HASIL CEK
                    </td>
                    {filteredItems.map((item) => (
                      <td
                        key={item}
                        className="font-num border border-slate-300 px-2.5 py-2 text-sm md:px-4 md:py-3 md:text-lg"
                      >
                        {getTotalHasilCek(item)}
                      </td>
                    ))}
                  </tr>

                  {/* INVENTARIS AWAL */}
                  <tr className="bg-[#2E86C1] font-extrabold text-white">
                    <td className="sticky left-0 z-10 border border-slate-300 bg-[#2E86C1] px-2.5 py-2 text-left whitespace-nowrap md:px-4 md:py-3">
                      Inventaris Awal
                    </td>
                    {filteredItems.map((item) => (
                      <td
                        key={item}
                        className="font-num border border-slate-300 px-2.5 py-2 text-sm md:px-4 md:py-3 md:text-lg"
                      >
                        {getInventarisAwal(item)}
                      </td>
                    ))}
                  </tr>

                  {/* SELISIH */}
                  <tr className="bg-[#F4D03F] font-extrabold text-slate-950">
                    <td className="sticky left-0 z-10 border border-slate-300 bg-[#F4D03F] px-2.5 py-2 text-left whitespace-nowrap md:px-4 md:py-3">
                      Selisih
                    </td>
                    {filteredItems.map((item) => {
                      const diff =
                        getTotalHasilCek(item) - getInventarisAwal(item);
                      return (
                        <td
                          key={item}
                          className="font-num border border-slate-300 px-2.5 py-2 text-sm md:px-4 md:py-3 md:text-lg"
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                      );
                    })}
                  </tr>

                  {/* STATUS */}
                  <tr className="bg-white font-extrabold">
                    <td className="sticky left-0 z-10 border border-slate-300 bg-slate-100 px-2.5 py-2 text-left text-slate-900 whitespace-nowrap md:px-4 md:py-3">
                      Status
                    </td>
                    {filteredItems.map((item) => {
                      const diff =
                        getTotalHasilCek(item) - getInventarisAwal(item);
                      const statusText =
                        diff === 0 ? 'pas' : diff > 0 ? 'menambah' : 'mengurang';
                      const cellClass =
                        diff === 0
                          ? 'bg-[#A9DFBF] text-[#145A32]'
                          : diff > 0
                          ? 'bg-[#AED6F1] text-[#1B4F72]'
                          : 'bg-[#F4D03F] text-[#922B21]';

                      return (
                        <td
                          key={item}
                          className={`border border-slate-300 px-2.5 py-2 md:px-4 md:py-3 ${cellClass}`}
                        >
                          {statusText}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap gap-3 text-xs font-bold text-slate-700 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3.5 w-3.5 rounded border border-emerald-400 bg-[#A9DFBF]" />
                <span>pas = jumlah sama</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3.5 w-3.5 rounded border border-blue-400 bg-[#AED6F1]" />
                <span>menambah = bertambah</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3.5 w-3.5 rounded border border-amber-500 bg-[#F4D03F]" />
                <span>mengurang = berkurang, perlu dicek</span>
              </span>
            </div>
          </>
        )}
      </section>
      )}

      {!isAdmin && !showDiagram && !showNeraca && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-slate-600">
          Tampilan detail Hasil Cek sedang disembunyikan oleh Admin untuk Mode Staff. Data pengecekan kamar Anda tetap tersimpan normal ke Spreadsheet.
        </div>
      )}
    </div>
  );
};
