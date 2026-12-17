import React, { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, Search } from 'lucide-react';
import { HasilCekApiData, InventarisItem, RoomGICheck } from '../types';

interface HasilCekScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  hasilCekData?: HasilCekApiData | null;
  backLabel?: string;
  onBack: () => void;
}

export const HasilCekScreen: React.FC<HasilCekScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  hasilCekData,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
}) => {
  const [search, setSearch] = useState('');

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
    if (hasilCekData && hasilCekData.rooms.length > 0) {
      return hasilCekData.rooms.map((r) => r.name);
    }
    return rooms;
  }, [hasilCekData, rooms]);

  const itemNames = useMemo(() => {
    if (hasilCekData && hasilCekData.items.length > 0) {
      return hasilCekData.items;
    }
    return inventaris.map((i) => i.namaBarang);
  }, [hasilCekData, inventaris]);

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
    if (hasilCekData && hasilCekData.rooms.length > 0) {
      const apiRoom = hasilCekData.rooms.find(
        (r) => r.name.toLowerCase() === room.toLowerCase()
      );
      if (apiRoom && apiRoom.values[itemName] !== undefined) {
        return Number(apiRoom.values[itemName] || 0);
      }
    }
    const chk = latestByRoom.get(room);
    if (!chk) return 0;
    const found = chk.items.find(
      (x) => x.barang.toLowerCase() === itemName.toLowerCase()
    );
    return found ? found.jumlahPasti : 0;
  };

  const getTotalHasilCek = (itemName: string) => {
    if (
      hasilCekData?.totalHasilCek &&
      hasilCekData.totalHasilCek[itemName] !== undefined
    ) {
      return Number(hasilCekData.totalHasilCek[itemName] || 0);
    }
    return effectiveRooms.reduce(
      (sum, room) => sum + getRoomQty(room, itemName),
      0
    );
  };

  const getInventarisAwal = (itemName: string) => {
    if (
      hasilCekData?.inventarisAwal &&
      hasilCekData.inventarisAwal[itemName] !== undefined
    ) {
      return Number(hasilCekData.inventarisAwal[itemName] || 0);
    }
    const found = inventaris.find(
      (i) => i.namaBarang.toLowerCase() === itemName.toLowerCase()
    );
    return found ? found.totalStock || found.stock : 0;
  };

  const hasNoData = effectiveRooms.length === 0 || itemNames.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">
                Menu 3: Hasil Pengecekan Inventaris
              </h1>
              <p className="mt-0.5 text-base text-slate-600">
                Pengecekan Inventaris: <strong>{todayFormatted}</strong>
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari barang / ruangan..."
              className="min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 pl-11 pr-4 text-base font-medium focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {hasNoData ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
            <p className="text-xl font-bold text-slate-800">
              Belum ada data, silakan tambah dulu ya
            </p>
          </div>
        ) : (
          <>
        {/* VERSI HP (LAYAR KECIL): 1 BARANG = 1 KARTU, TANPA SCROLL KIRI-KANAN */}
        <div className="mt-6 space-y-4 md:hidden">
          {filteredItems.map((item) => {
            const totalCek = getTotalHasilCek(item);
            const invAwal = getInventarisAwal(item);
            const diff = totalCek - invAwal;
            const statusText =
              diff === 0 ? 'pas' : diff > 0 ? 'menambah' : 'mengurang';
            const badgeClass =
              diff === 0
                ? 'bg-[#A9DFBF] text-[#145A32]'
                : diff > 0
                ? 'bg-[#AED6F1] text-[#1B4F72]'
                : 'bg-[#F4D03F] text-[#922B21]';

            return (
              <article
                key={item}
                className="overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between gap-3 bg-[#1A5276] px-4 py-3 text-white">
                  <h2 className="text-lg font-extrabold">{item}</h2>
                  <span
                    className={`rounded-xl px-3 py-1 text-sm font-extrabold uppercase ${badgeClass}`}
                  >
                    {statusText}
                  </span>
                </div>

                <div className="space-y-3 p-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#1E8449] px-2 py-2.5 text-white">
                      <div className="text-[11px] font-bold">Total Cek</div>
                      <div className="font-num text-xl font-extrabold">
                        {totalCek}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#2E86C1] px-2 py-2.5 text-white">
                      <div className="text-[11px] font-bold">Inv. Awal</div>
                      <div className="font-num text-xl font-extrabold">
                        {invAwal}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F4D03F] px-2 py-2.5 text-slate-950">
                      <div className="text-[11px] font-bold">Selisih</div>
                      <div className="font-num text-xl font-extrabold">
                        {diff > 0 ? `+${diff}` : diff}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {filteredRooms.map((room) => (
                      <div
                        key={room}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        <span className="truncate font-bold text-slate-700">
                          {room}
                        </span>
                        <span className="font-num ml-2 font-extrabold text-slate-950">
                          {getRoomQty(room, item)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* VERSI LAPTOP (LAYAR BESAR): TABEL HASIL PENGECEKAN LENGKAP */}
        <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-slate-300 md:block">
          <table className="w-full border-collapse text-center text-sm sm:text-base">
            <thead>
              <tr className="bg-[#1A5276] text-white">
                <th className="border border-slate-300 px-4 py-3 text-left font-extrabold whitespace-nowrap">
                  Ruangan
                </th>
                {filteredItems.map((item) => (
                  <th
                    key={item}
                    className="border border-slate-300 px-4 py-3 font-extrabold whitespace-nowrap"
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
                  <td className="border border-slate-300 bg-blue-50/50 px-4 py-3 text-left font-bold text-slate-900 whitespace-nowrap">
                    {room}
                  </td>
                  {filteredItems.map((item) => (
                    <td
                      key={item}
                      className="font-num border border-slate-300 px-4 py-3 font-semibold text-slate-800"
                    >
                      {getRoomQty(room, item)}
                    </td>
                  ))}
                </tr>
              ))}

              {/* TOTAL HASIL CEK */}
              <tr className="bg-[#1E8449] font-extrabold text-white">
                <td className="border border-slate-300 px-4 py-3 text-left whitespace-nowrap">
                  TOTAL HASIL CEK
                </td>
                {filteredItems.map((item) => (
                  <td
                    key={item}
                    className="font-num border border-slate-300 px-4 py-3 text-lg"
                  >
                    {getTotalHasilCek(item)}
                  </td>
                ))}
              </tr>

              {/* INVENTARIS AWAL */}
              <tr className="bg-[#2E86C1] font-extrabold text-white">
                <td className="border border-slate-300 px-4 py-3 text-left whitespace-nowrap">
                  Inventaris Awal
                </td>
                {filteredItems.map((item) => (
                  <td
                    key={item}
                    className="font-num border border-slate-300 px-4 py-3 text-lg"
                  >
                    {getInventarisAwal(item)}
                  </td>
                ))}
              </tr>

              {/* SELISIH */}
              <tr className="bg-[#F4D03F] font-extrabold text-slate-950">
                <td className="border border-slate-300 px-4 py-3 text-left whitespace-nowrap">
                  Selisih
                </td>
                {filteredItems.map((item) => {
                  const diff = getTotalHasilCek(item) - getInventarisAwal(item);
                  return (
                    <td
                      key={item}
                      className="font-num border border-slate-300 px-4 py-3 text-lg"
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </td>
                  );
                })}
              </tr>

              {/* STATUS */}
              <tr className="bg-white font-extrabold">
                <td className="border border-slate-300 bg-slate-100 px-4 py-3 text-left text-slate-900 whitespace-nowrap">
                  Status
                </td>
                {filteredItems.map((item) => {
                  const diff = getTotalHasilCek(item) - getInventarisAwal(item);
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
                      className={`border border-slate-300 px-4 py-3 ${cellClass}`}
                    >
                      {statusText}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Keterangan Warna */}
        <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold text-slate-700">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-4 w-4 rounded bg-[#A9DFBF] border border-emerald-400" />
            <span>pas = jumlah sama</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-4 w-4 rounded bg-[#AED6F1] border border-blue-400" />
            <span>menambah = bertambah</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-4 w-4 rounded bg-[#F4D03F] border border-amber-500" />
            <span>mengurang = berkurang, perlu dicek</span>
          </span>
        </div>
          </>
        )}
      </section>
    </div>
  );
};
