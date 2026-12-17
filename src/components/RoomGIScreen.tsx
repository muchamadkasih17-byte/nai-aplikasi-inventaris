import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Plus,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import { InventarisItem, RoomGICheck, RoomItemCheck } from '../types';
import { todayISO } from '../services/storageService';
import { downloadSpreadsheetTemplateXlsx } from '../utils/dataTransfer';

interface RoomGIScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onAddRoom: () => void;
  onSyncSheet?: () => Promise<boolean>;
  onOpenImportTemplate?: () => void;
  onAddRoomItemToInventaris?: (
    roomName: string,
    item: Omit<InventarisItem, 'id' | 'nomor'>
  ) => Promise<void>;
  onSaveCheck: (check: RoomGICheck) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const RoomGIScreen: React.FC<RoomGIScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onAddRoom,
  onSyncSheet,
  onOpenImportTemplate,
  onAddRoomItemToInventaris,
  onSaveCheck,
  onValidationError,
}) => {
  const [periode, setPeriode] = useState(todayISO());
  const [petugas, setPetugas] = useState('');
  const [selectedRoom, setSelectedRoom] = useState(rooms[0] || '');
  const [searchItem, setSearchItem] = useState('');
  const [roomScopeOnly, setRoomScopeOnly] = useState(false);
  const [items, setItems] = useState<RoomItemCheck[]>([]);
  const [openKurangIdx, setOpenKurangIdx] = useState<Record<number, boolean>>({});
  const [openBurukIdx, setOpenBurukIdx] = useState<Record<number, boolean>>({});
  const [extraBarang, setExtraBarang] = useState('');
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [tplNama, setTplNama] = useState('');
  const [tplDate, setTplDate] = useState(todayISO());
  const [tplStock, setTplStock] = useState<number>(1);
  const [tplIn, setTplIn] = useState<number>(0);
  const [tplOut, setTplOut] = useState<number>(0);
  const [tplBaik, setTplBaik] = useState<number>(1);
  const [tplKurang, setTplKurang] = useState<number>(0);
  const [tplBuruk, setTplBuruk] = useState<number>(0);
  const [savingTpl, setSavingTpl] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [bersih, setBersih] = useState<'Ya' | 'Tidak'>('Ya');
  const [rapi, setRapi] = useState<'Ya' | 'Tidak'>('Ya');
  const [dilarang, setDilarang] = useState<'Tidak Ada' | 'Ada'>('Tidak Ada');
  const [keteranganKamar, setKeteranganKamar] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (rooms.length > 0 && !rooms.includes(selectedRoom)) {
      setSelectedRoom(rooms[rooms.length - 1]);
    }
  }, [rooms, selectedRoom]);

  // Ambil angka hari sebelumnya (Jumlah Mentah) dari cek terakhir kamar ini bila ada
  useEffect(() => {
    const latestRoomCheck = roomChecks.find((c) => c.kamar === selectedRoom);
    const prevMap = new Map(
      (latestRoomCheck?.items || []).map((p) => [p.barang, p])
    );

    const seen = new Set<string>();
    const nextItems: RoomItemCheck[] = [];

    inventaris.forEach((inv) => {
      seen.add(inv.namaBarang.toLowerCase());
      const prev = prevMap.get(inv.namaBarang);
      const mentah = prev ? prev.jumlahPasti : 0;
      const pasti = prev ? prev.jumlahPasti : 0;
      nextItems.push({
        barang: inv.namaBarang,
        jumlahMentah: mentah,
        jumlahPasti: pasti,
        baik: pasti,
        kurang: 0,
        buruk: 0,
      });
    });

    (latestRoomCheck?.items || []).forEach((prev) => {
      if (!seen.has(prev.barang.toLowerCase())) {
        seen.add(prev.barang.toLowerCase());
        const pasti = Number(prev.jumlahPasti || 0);
        nextItems.push({
          barang: prev.barang,
          jumlahMentah: pasti,
          jumlahPasti: pasti,
          baik: pasti,
          kurang: 0,
          buruk: 0,
        });
      }
    });

    setItems(nextItems);
    setOpenKurangIdx({});
    setOpenBurukIdx({});
  }, [inventaris, selectedRoom, roomChecks]);

  const updateRow = (
    idx: number,
    patch: Partial<RoomItemCheck>,
    recalcBaik = true
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (recalcBaik) {
          const totalBad = Number(next.kurang || 0) + Number(next.buruk || 0);
          if (totalBad > next.jumlahPasti) {
            onValidationError(
              `Jumlah Kurang + Buruk (${totalBad}) melebihi Jumlah Pasti (${next.jumlahPasti}) pada barang ${next.barang}. Tolong dicek lagi ya.`
            );
          }
          next.baik = Math.max(0, Number(next.jumlahPasti || 0) - totalBad);
        }
        return next;
      })
    );
  };

  const handleKlikBaik = (idx: number) => {
    setOpenKurangIdx((p) => ({ ...p, [idx]: false }));
    setOpenBurukIdx((p) => ({ ...p, [idx]: false }));
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, baik: row.jumlahPasti, kurang: 0, buruk: 0 }
          : row
      )
    );
  };

  const handleAddExtraItem = () => {
    if (!extraBarang.trim()) {
      onValidationError('Nama barang tambahan untuk kamar belum diisi.');
      return;
    }
    if (
      items.some((i) => i.barang.toLowerCase() === extraBarang.trim().toLowerCase())
    ) {
      onValidationError('Barang tersebut sudah ada di daftar cek kamar.');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        barang: extraBarang.trim(),
        jumlahMentah: 0,
        jumlahPasti: 0,
        baik: 0,
        kurang: 0,
        buruk: 0,
      },
    ]);
    setExtraBarang('');
  };

  const handleSaveTemplateItem = async () => {
    if (!tplNama.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }
    const cleanName = tplNama.trim();
    const total = Number(tplBaik || 0) + Number(tplKurang || 0) + Number(tplBuruk || 0);
    const pasti = total > 0 ? total : Number(tplStock || 0);

    setItems((prev) => {
      const idx = prev.findIndex(
        (x) => x.barang.toLowerCase() === cleanName.toLowerCase()
      );
      const nextRow: RoomItemCheck = {
        barang: cleanName,
        jumlahMentah: Number(tplStock || pasti),
        jumlahPasti: pasti,
        baik: Number(tplBaik || 0),
        kurang: Number(tplKurang || 0),
        buruk: Number(tplBuruk || 0),
      };
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? nextRow : x));
      }
      return [...prev, nextRow];
    });

    if (isAdmin && onAddRoomItemToInventaris && selectedRoom) {
      setSavingTpl(true);
      await onAddRoomItemToInventaris(selectedRoom, {
        kelompok: selectedRoom,
        inspectionDate: tplDate || todayISO(),
        namaBarang: cleanName,
        stock: Number(tplStock || 0),
        tanggalMasuk: tplDate || todayISO(),
        qtyIn: Number(tplIn || 0),
        tanggalKeluar: '',
        qtyOut: Number(tplOut || 0),
        baik: Number(tplBaik || 0),
        kurang: Number(tplKurang || 0),
        buruk: Number(tplBuruk || 0),
        totalStock: total,
        customValues: {},
      });
      setSavingTpl(false);
    }

    setTplNama('');
    setTplStock(1);
    setTplIn(0);
    setTplOut(0);
    setTplBaik(1);
    setTplKurang(0);
    setTplBuruk(0);
    setShowTemplateInput(false);
  };

  const handleSyncNow = async () => {
    if (!onSyncSheet) return;
    setSyncingSheet(true);
    await onSyncSheet();
    setSyncingSheet(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!petugas.trim()) {
      onValidationError('Nama petugas belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (!selectedRoom) {
      onValidationError('Kamar belum dipilih, tolong pilih kamarnya dulu ya.');
      return;
    }

    setSaving(true);
    const check: RoomGICheck = {
      id: `gi-${Date.now()}`,
      periode: periode || todayISO(),
      petugas: petugas.trim(),
      kamar: selectedRoom,
      tanggal: periode || todayISO(),
      items,
      bersih,
      rapi,
      dilarang,
      keteranganKamar: keteranganKamar.trim(),
    };
    await onSaveCheck(check);
    setSaving(false);
    setKeteranganKamar('');
  };

  const roomSpecificItemNames = new Set(
    inventaris
      .filter(
        (inv) =>
          (inv.kelompok || '').trim().toLowerCase() ===
          selectedRoom.trim().toLowerCase()
      )
      .map((inv) => inv.namaBarang.toLowerCase())
  );

  const visibleItems = items
    .map((item, originalIndex) => ({ item, originalIndex }))
    .filter(({ item }) => {
      const matchSearch = item.barang
        .toLowerCase()
        .includes(searchItem.trim().toLowerCase());
      if (!matchSearch) return false;
      if (roomScopeOnly && roomSpecificItemNames.size > 0) {
        return roomSpecificItemNames.has(item.barang.toLowerCase());
      }
      return true;
    });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-2.5">
          {onSyncSheet && (
            <button
              type="button"
              disabled={syncingSheet}
              onClick={handleSyncNow}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#1A5276] px-4 py-3 text-sm font-extrabold text-white hover:bg-blue-900 disabled:opacity-60 sm:text-base"
            >
              <RefreshCw
                className={`h-5 w-5 ${syncingSheet ? 'animate-spin' : ''}`}
              />
              <span>{syncingSheet ? 'SINKRON...' : 'Sinkronkan Sheet'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAddRoom}
            className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-amber-300 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400 sm:text-base"
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
            <span>+ TAMBAH RUANGAN BARU</span>
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Menu 2: Cek Kamar / GI (Harian)
          </h1>
          <div className="mt-3 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <span>
              Periode cek adalah <strong>HARIAN</strong>. Tanggal otomatis hari ini, tapi bisa diganti kalau lupa cek kemarin.
            </span>
          </div>
        </div>

        {/* 1. Tanggal & Petugas */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-base font-bold text-slate-800">
              1. Periode Cek / Tanggal
            </label>
            <input
              type="date"
              value={periode}
              onChange={(e) => setPeriode(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              2. Nama Petugas yang Mengecek *
            </label>
            <input
              type="text"
              value={petugas}
              onChange={(e) => setPetugas(e.target.value)}
              placeholder="Tulis nama petugas..."
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-4 text-lg font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* 3. Pilih Kamar */}
        <div>
          <label className="block text-base font-bold text-slate-800">
            3. Pilih Kamar / Ruangan
          </label>
          {rooms.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-base font-bold text-slate-700">
              Belum ada data, silakan tambah dulu ya
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {rooms.map((room) => {
                const active = selectedRoom === room;
                return (
                  <button
                    key={room}
                    type="button"
                    onClick={() => setSelectedRoom(room)}
                    className={`flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-sm font-extrabold transition-colors sm:text-base ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-300 hover:bg-blue-50'
                    }`}
                  >
                    <BedDouble className="h-5 w-5 shrink-0" />
                    <span className="truncate">{room}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Hitung Barang di Kamar */}
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Hitung Barang di {selectedRoom || 'Kamar'}
              </h2>
              {roomSpecificItemNames.size > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomScopeOnly(true)}
                    className={`rounded-xl border px-3 py-1 text-xs font-extrabold ${
                      roomScopeOnly
                        ? 'border-[#1A5276] bg-[#1A5276] text-white'
                        : 'border-slate-300 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Barang {selectedRoom} ({roomSpecificItemNames.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomScopeOnly(false)}
                    className={`rounded-xl border px-3 py-1 text-xs font-extrabold ${
                      !roomScopeOnly
                        ? 'border-[#1A5276] bg-[#1A5276] text-white'
                        : 'border-slate-300 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Semua Barang ({items.length})
                  </button>
                </div>
              )}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                placeholder="Cari di kamar ini..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3 text-sm font-medium focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4">
            {items.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-base font-bold text-slate-700">
                Belum ada data, silakan tambah dulu ya
              </div>
            ) : (
              visibleItems.map(({ item, originalIndex }) => (
              <div
                key={item.barang}
                className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 sm:p-5"
              >
                <div className="text-lg font-extrabold text-slate-900">
                  {item.barang}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-bold text-slate-700">
                      Jumlah Mentah (Hari Sebelumnya / Kemarin)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={item.jumlahMentah}
                      onChange={(e) =>
                        updateRow(
                          originalIndex,
                          { jumlahMentah: Math.max(0, Number(e.target.value)) },
                          false
                        )
                      }
                      className="font-num mt-1 min-h-[50px] w-full rounded-xl border-2 border-amber-200 bg-amber-50 px-4 text-xl font-extrabold text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700">
                      Jumlah Pasti (Hari Ini)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={item.jumlahPasti}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        updateRow(originalIndex, {
                          jumlahPasti: val,
                          baik: Math.max(0, val - item.kurang - item.buruk),
                        }, false);
                      }}
                      className="font-num mt-1 min-h-[50px] w-full rounded-xl border-2 border-blue-200 bg-white px-4 text-xl font-extrabold text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Kondisi - Klik saja, otomatis terisi */}
                <div className="mt-4">
                  <label className="block text-sm font-bold text-slate-700">
                    Kondisi — Klik saja, otomatis terisi
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleKlikBaik(originalIndex)}
                      className={`min-h-[58px] rounded-xl border-2 px-3 py-2 text-center font-extrabold transition-colors ${
                        item.kurang === 0 && item.buruk === 0
                          ? 'border-emerald-600 bg-emerald-500 text-white'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      <div className="text-xs">BAIK</div>
                      <div className="font-num text-xl">{item.baik}</div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenKurangIdx((p) => ({
                          ...p,
                          [originalIndex]: !p[originalIndex],
                        }))
                      }
                      className={`min-h-[58px] rounded-xl border-2 px-3 py-2 text-center font-extrabold transition-colors ${
                        item.kurang > 0 || openKurangIdx[originalIndex]
                          ? 'border-amber-500 bg-amber-300 text-slate-950'
                          : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      <div className="text-xs">KURANG</div>
                      <div className="font-num text-xl">{item.kurang}</div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenBurukIdx((p) => ({
                          ...p,
                          [originalIndex]: !p[originalIndex],
                        }))
                      }
                      className={`min-h-[58px] rounded-xl border-2 px-3 py-2 text-center font-extrabold transition-colors ${
                        item.buruk > 0 || openBurukIdx[originalIndex]
                          ? 'border-rose-600 bg-rose-500 text-white'
                          : 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100'
                      }`}
                    >
                      <div className="text-xs">BURUK</div>
                      <div className="font-num text-xl">{item.buruk}</div>
                    </button>
                  </div>

                  {(openKurangIdx[originalIndex] || item.kurang > 0) && (
                    <div className="mt-3">
                      <label className="block text-xs font-bold text-amber-900">
                        Kalau ada yang Kurang, tulis jumlahnya di sini:
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={item.kurang}
                        onChange={(e) =>
                          updateRow(originalIndex, {
                            kurang: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="font-num mt-1 min-h-[46px] w-full rounded-xl border-2 border-amber-400 bg-white px-4 text-lg font-bold focus:outline-none"
                      />
                    </div>
                  )}

                  {(openBurukIdx[originalIndex] || item.buruk > 0) && (
                    <div className="mt-3">
                      <label className="block text-xs font-bold text-rose-900">
                        Kalau ada yang Buruk, tulis jumlahnya di sini:
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={item.buruk}
                        onChange={(e) =>
                          updateRow(originalIndex, {
                            buruk: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="font-num mt-1 min-h-[46px] w-full rounded-xl border-2 border-rose-400 bg-white px-4 text-lg font-bold focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-white p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={extraBarang}
                onChange={(e) => setExtraBarang(e.target.value)}
                placeholder="Ada barang lain di kamar? Ketik namanya di sini..."
                className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-4 text-base font-medium focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddExtraItem}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-100 px-5 py-2.5 text-base font-bold text-blue-900 hover:bg-blue-200"
              >
                <Plus className="h-5 w-5" />
                <span>Tambah ke Daftar</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setShowTemplateInput((p) => !p)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-100 px-4 py-2 text-sm font-extrabold text-emerald-950 hover:bg-emerald-200"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>
                  {showTemplateInput
                    ? 'Tutup Form Template Spreadsheet'
                    : `+ Input Barang "${selectedRoom || 'Kamar'}" (Template Spreadsheet)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => downloadSpreadsheetTemplateXlsx(rooms)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                <Download className="h-4 w-4" />
                <span>Unduh Template Excel (.xlsx)</span>
              </button>

              {isAdmin && onOpenImportTemplate && (
                <button
                  type="button"
                  onClick={onOpenImportTemplate}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-sm font-extrabold text-blue-900 hover:bg-blue-100"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Unggah & Cocokkan File Excel/Sheet</span>
                </button>
              )}
            </div>

            {showTemplateInput && (
              <div className="animate-pop-in space-y-3 rounded-2xl border-2 border-[#1A5276]/25 bg-slate-50 p-4">
                <div className="text-sm font-extrabold text-[#1A5276]">
                  Input Barang untuk {selectedRoom || 'Kamar'} (Kolom Sama dengan Spreadsheet)
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Nama Barang *
                    </label>
                    <input
                      type="text"
                      value={tplNama}
                      onChange={(e) => setTplNama(e.target.value)}
                      placeholder="Contoh: Lemari 2 Pintu"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Inspection Date
                    </label>
                    <input
                      type="date"
                      value={tplDate}
                      onChange={(e) => setTplDate(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplStock}
                      onChange={(e) =>
                        setTplStock(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-amber-300 bg-[#FAD7A0]/50 px-3 text-sm font-extrabold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      In
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplIn}
                      onChange={(e) =>
                        setTplIn(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Out
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplOut}
                      onChange={(e) =>
                        setTplOut(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-emerald-900">
                      Baik
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplBaik}
                      onChange={(e) =>
                        setTplBaik(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-emerald-300 bg-[#58D68D]/35 px-3 text-sm font-extrabold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-amber-900">
                      Kurang
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplKurang}
                      onChange={(e) =>
                        setTplKurang(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-amber-300 bg-[#F4D03F]/35 px-3 text-sm font-extrabold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-rose-900">
                      Buruk
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tplBuruk}
                      onChange={(e) =>
                        setTplBuruk(Math.max(0, Number(e.target.value)))
                      }
                      className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-rose-300 bg-[#EC7063]/25 px-3 text-sm font-extrabold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="rounded-xl bg-[#1E8449] px-4 py-2 text-sm font-extrabold text-white">
                    Total Stock:{' '}
                    <span className="font-num text-base">
                      {Number(tplBaik || 0) +
                        Number(tplKurang || 0) +
                        Number(tplBuruk || 0)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={savingTpl}
                    onClick={handleSaveTemplateItem}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    <span>
                      {savingTpl
                        ? 'MENYIMPAN...'
                        : isAdmin
                        ? 'SIMPAN KE KAMAR & SPREADSHEET'
                        : 'TAMBAH KE CEK KAMAR'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bersih, Rapi, Dilarang, Keterangan Kamar */}
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-base font-bold text-slate-800">
                Bersih?
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBersih('Ya')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    bersih === 'Ya'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setBersih('Tidak')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    bersih === 'Tidak'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Belum
                </button>
              </div>
            </div>

            <div>
              <label className="block text-base font-bold text-slate-800">
                Rapi?
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRapi('Ya')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    rapi === 'Ya'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setRapi('Tidak')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    rapi === 'Tidak'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Belum
                </button>
              </div>
            </div>

            <div>
              <label className="block text-base font-bold text-slate-800">
                Barang Dilarang?
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDilarang('Tidak Ada')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    dilarang === 'Tidak Ada'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Tidak Ada
                </button>
                <button
                  type="button"
                  onClick={() => setDilarang('Ada')}
                  className={`min-h-[48px] rounded-xl border-2 font-bold ${
                    dilarang === 'Ada'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Ada!
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Keterangan Kamar
            </label>
            <textarea
              rows={3}
              value={keteranganKamar}
              onChange={(e) => setKeteranganKamar(e.target.value)}
              placeholder="Bersih? Rapi? Ada barang dilarang? Tulis catatan di sini..."
              className="mt-2 w-full rounded-2xl border-2 border-slate-300 bg-white p-4 text-base font-medium focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-extrabold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-6 w-6" />
          <span>
            {saving
              ? 'SEDANG MENYIMPAN...'
              : `SIMPAN HASIL CEK (${selectedRoom.toUpperCase()})`}
          </span>
        </button>
      </form>

      {roomChecks.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-extrabold text-slate-900">
            Riwayat Cek Kamar Terbaru
          </h3>
          <div className="mt-3 space-y-2.5">
            {roomChecks.slice(0, 5).map((chk) => (
              <div
                key={chk.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="font-extrabold text-slate-900">
                    {chk.kamar} · {chk.periode}
                  </div>
                  <div className="text-sm text-slate-600">
                    Petugas: <strong>{chk.petugas}</strong> · Bersih: {chk.bersih} · Rapi: {chk.rapi} · Dilarang: {chk.dilarang}
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>Tersimpan</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
