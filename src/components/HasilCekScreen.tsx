import React, { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, Search } from 'lucide-react';
import { InventarisItem, RoomGICheck } from '../types';

interface HasilCekScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  onBack: () => void;
}

export const HasilCekScreen: React.FC<HasilCekScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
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

  const itemNames = useMemo(
    () => inventaris.map((i) => i.namaBarang),
    [inventaris]
  );

  const q = search.trim().toLowerCase();

  const filteredRooms = rooms.filter((r) =>
    !q ||
    r.toLowerCase().includes(q) ||
    itemNames.some((n) => n.toLowerCase().includes(q))
  );

  const filteredItems = itemNames.filter(
    (n) => !q || n.toLowerCase().includes(q) || rooms.some((r) => r.toLowerCase().includes(q))
  );

  const getRoomQty = (room: string, itemName: string) => {
    const chk = latestByRoom.get(room);
    if (!chk) return 0;
    const found = chk.items.find(
      (x) => x.barang.toLowerCase() === itemName.toLowerCase()
    );
    return found ? found.jumlahPasti : 0;
  };

  const getTotalHasilCek = (itemName: string) =>
    rooms.reduce((sum, room) => sum + getRoomQty(room, itemName), 0);

  const getInventarisAwal = (itemName: string) => {
    const found = inventaris.find(
      (i) => i.namaBarang.toLowerCase() === itemName.toLowerCase()
    );
    return found ? found.totalStock || found.stock : 0;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Kembali ke Menu Utama</span>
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

        {/* Tabel Hasil Pengecekan */}
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-300">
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
      </section>
    </div>
  );
};
