import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  PackageCheck,
  Plus,
  Save,
  Search,
  X,
} from 'lucide-react';
import { OpnameEntry, OpnameGroup, OpnameItemDef } from '../types';
import { todayISO } from '../services/storageService';

interface OpnameScreenProps {
  opnameItems: OpnameItemDef[];
  entries: OpnameEntry[];
  backLabel?: string;
  onBack: () => void;
  onSelectStockItem?: (group: OpnameGroup, itemName: string) => void;
  onAddOpnameItem: (group: OpnameGroup, name: string) => Promise<void>;
  onSaveEntry: (entry: OpnameEntry) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const OpnameScreen: React.FC<OpnameScreenProps> = ({
  opnameItems,
  entries,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onSelectStockItem,
  onAddOpnameItem,
  onSaveEntry,
  onValidationError,
}) => {
  const [group, setGroup] = useState<OpnameGroup>('RESIDENT');
  const [search, setSearch] = useState('');

  const itemsInGroup = useMemo(
    () =>
      opnameItems
        .filter((it) => it.group === group)
        .filter((it) =>
          it.name.toLowerCase().includes(search.trim().toLowerCase())
        ),
    [opnameItems, group, search]
  );

  const [selectedItem, setSelectedItem] = useState(
    itemsInGroup[0]?.name || ''
  );

  useEffect(() => {
    const allInGroup = opnameItems.filter((it) => it.group === group);
    if (allInGroup.length > 0 && !allInGroup.some((i) => i.name === selectedItem)) {
      setSelectedItem(allInGroup[0].name);
    } else if (allInGroup.length === 0 && selectedItem !== '') {
      setSelectedItem('');
    }
  }, [group, opnameItems, selectedItem]);

  useEffect(() => {
    if (selectedItem && onSelectStockItem) {
      onSelectStockItem(group, selectedItem);
    }
  }, [group, selectedItem, onSelectStockItem]);

  const [tanggal, setTanggal] = useState(() => {
    const today = todayISO();
    try {
      const saved = JSON.parse(
        localStorage.getItem('nawasena_daily_opname_pj_v1') || '{}'
      ) as { tanggal?: string };
      return saved.tanggal === today ? saved.tanggal : today;
    } catch {
      return today;
    }
  });
  const [namaPJ, setNamaPJ] = useState(() => {
    const today = todayISO();
    try {
      const saved = JSON.parse(
        localStorage.getItem('nawasena_daily_opname_pj_v1') || '{}'
      ) as { tanggal?: string; namaPJ?: string };
      return saved.tanggal === today && typeof saved.namaPJ === 'string'
        ? saved.namaPJ
        : '';
    } catch {
      return '';
    }
  });
  const [keteranganSTP, setKeteranganSTP] = useState('');
  const [jumlah, setJumlah] = useState<number>(0);
  const [stock, setStock] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        'nawasena_daily_opname_pj_v1',
        JSON.stringify({ tanggal, namaPJ })
      );
    } catch {
      // ignore storage errors
    }
  }, [tanggal, namaPJ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');

  const itemEntries = useMemo(
    () =>
      entries.filter(
        (e) => e.group === group && e.kategori === selectedItem
      ),
    [entries, group, selectedItem]
  );

  const currentTotal = useMemo(() => {
    if (itemEntries.length === 0) return 0;
    return itemEntries[itemEntries.length - 1].totalKeseluruhan;
  }, [itemEntries]);

  const predictedTotal = currentTotal - Number(jumlah || 0) + Number(stock || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      onValidationError('Belum ada jenis barang opname yang dipilih, silakan tambah dulu ya.');
      return;
    }
    if (!namaPJ.trim()) {
      onValidationError('Nama PJ belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (Number(jumlah || 0) === 0 && Number(stock || 0) === 0) {
      onValidationError(
        'Isi angka Jumlah (yang keluar/dipakai) atau Stock (yang masuk/sisa gudang) minimal salah satu ya.'
      );
      return;
    }

    setSaving(true);
    const entry: OpnameEntry = {
      id: `op-${Date.now()}`,
      group,
      kategori: selectedItem,
      tanggal,
      namaPJ: namaPJ.trim(),
      keteranganSTP: keteranganSTP.trim(),
      jumlah: Number(jumlah || 0),
      stock: Number(stock || 0),
      totalSebelumnya: currentTotal,
      totalKeseluruhan: predictedTotal,
    };
    await onSaveEntry(entry);
    setSaving(false);
    setJumlah(0);
    setStock(0);
    setKeteranganSTP('');
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newItemName.trim();
    if (!cleaned) {
      onValidationError('Nama barang opname belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (
      opnameItems.some(
        (i) => i.group === group && i.name.toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      onValidationError('Barang tersebut sudah ada di kategori ini.');
      return;
    }
    await onAddOpnameItem(group, cleaned);
    setSelectedItem(cleaned);
    setNewItemName('');
    setShowAddModal(false);
  };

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

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-amber-300 px-5 py-3 text-base font-bold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          <span>+ TAMBAH BARANG BARU DI KATEGORI INI</span>
        </button>
      </div>

      {/* Pilih Kategori Resident vs Rumah Tangga */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Menu 5: Stok Opname Harian
            </h1>
            <p className="mt-1 text-base text-slate-600">
              Pilih kategori Resident atau Rumah Tangga, lalu pilih barang yang ingin dicatat.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari di Stok Opname..."
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3 text-sm font-medium focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setGroup('RESIDENT')}
            className={`min-h-[64px] rounded-2xl border-2 px-5 py-3 text-left transition-colors ${
              group === 'RESIDENT'
                ? 'border-[#1A5276] bg-[#1A5276] text-white'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="text-base font-extrabold">KEBUTUHAN RESIDENT</div>
            <div className="text-xs opacity-85">Untuk anak (Sabun Mandi, Shampoo, Sikat Gigi)</div>
          </button>

          <button
            type="button"
            onClick={() => setGroup('RUMAH TANGGA')}
            className={`min-h-[64px] rounded-2xl border-2 px-5 py-3 text-left transition-colors ${
              group === 'RUMAH TANGGA'
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="text-base font-extrabold">KEBUTUHAN RUMAH TANGGA</div>
            <div className="text-xs opacity-85">Barang habis pakai (Sabun Cuci, Wipol, Antiseptik, dll)</div>
          </button>
        </div>

        {/* Pilihan Barang dalam Kategori */}
        {itemsInGroup.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-base font-bold text-slate-700">
            Belum ada data, silakan tambah dulu ya
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {itemsInGroup.map((it) => {
              const list = entries.filter(
                (e) => e.group === group && e.kategori === it.name
              );
              const sisa = list.length > 0 ? list[list.length - 1].totalKeseluruhan : 0;
              const active = selectedItem === it.name;
              return (
                <button
                  key={it.name}
                  type="button"
                  onClick={() => setSelectedItem(it.name)}
                  className={`flex min-h-[72px] flex-col items-start justify-between rounded-2xl border-2 p-3.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-emerald-400'
                  }`}
                >
                  <span className="text-sm font-extrabold">{it.name}</span>
                  <span
                    className={`font-num text-sm font-extrabold ${
                      active ? 'text-emerald-100' : 'text-emerald-700'
                    }`}
                  >
                    Sisa: {sisa}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ANGKA BESAR SISA STOCK HIJAU */}
      <section
        className={`rounded-3xl border-2 p-6 text-center sm:p-8 ${
          currentTotal <= 0
            ? 'border-rose-300 bg-rose-600 text-white'
            : 'border-emerald-700 bg-emerald-600 text-white'
        }`}
      >
        <div className="inline-flex items-center gap-2 text-base font-bold opacity-95">
          <PackageCheck className="h-6 w-6" />
          <span>TOTAL KESELURUHAN SAAT INI — {selectedItem.toUpperCase()} ({group})</span>
        </div>
        <div className="font-num mt-2 text-6xl font-extrabold tracking-tight sm:text-7xl">
          {currentTotal}
        </div>
      </section>

      {/* FORM INPUT OPNAME */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <h2 className="text-xl font-extrabold text-slate-900">
          Catat Opname Harian: {selectedItem}
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Tanggal
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Nama PJ *
            </label>
            <input
              type="text"
              value={namaPJ}
              onChange={(e) => setNamaPJ(e.target.value)}
              placeholder="Nama penanggung jawab"
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-4 text-lg font-semibold focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-base font-bold text-slate-800">
            Keterangan STP
          </label>
          <input
            type="text"
            value={keteranganSTP}
            onChange={(e) => setKeteranganSTP(e.target.value)}
            placeholder="Keterangan..."
            className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-medium focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-base font-bold text-orange-900">
              Jumlah (yang keluar / dipakai)
            </label>
            <input
              type="number"
              min={0}
              value={jumlah}
              onChange={(e) => setJumlah(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[56px] w-full rounded-2xl border-2 border-orange-300 bg-orange-50 px-4 text-2xl font-extrabold text-orange-950 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-emerald-900">
              Stock (yang masuk / sisa gudang)
            </label>
            <input
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[56px] w-full rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 text-2xl font-extrabold text-emerald-950 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center">
          <div>
            <div className="text-base font-bold text-emerald-950">
              Rumus: Total Baru = Total Sebelumnya - Jumlah + Stock
            </div>
            <div className="font-num text-sm font-semibold text-emerald-800">
              {currentTotal} - {jumlah || 0} + {stock || 0}
            </div>
          </div>
          <div className="font-num text-4xl font-extrabold text-emerald-700">
            {predictedTotal}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-extrabold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-6 w-6" />
          <span>{saving ? 'SEDANG MENYIMPAN...' : 'SIMPAN OPNAME'}</span>
        </button>
      </form>

      {itemEntries.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-extrabold text-slate-900">
            Riwayat Opname — {selectedItem}
          </h3>
          <div className="mt-4 space-y-2.5">
            {[...itemEntries].reverse().slice(0, 8).map((row) => (
              <div
                key={row.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {row.tanggal} · PJ: {row.namaPJ}
                  </div>
                  <div className="text-sm text-slate-600">
                    {row.keteranganSTP || 'Tanpa keterangan'}
                  </div>
                </div>
                <div className="font-num flex flex-wrap items-center gap-4 text-sm font-bold">
                  <span className="text-orange-700">Keluar: {row.jumlah}</span>
                  <span className="text-blue-700">Masuk: {row.stock}</span>
                  <span className="rounded-xl bg-emerald-700 px-3 py-1.5 text-base text-white">
                    Sisa: {row.totalKeseluruhan}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-slate-900">
                Tambah Barang Opname ({group})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <form onSubmit={handleSaveNewItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-base font-bold text-slate-800">
                  Nama Barang Baru
                </label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Contoh: Pembersih Kaca, Kapas"
                  className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 px-4 text-lg font-bold focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-700"
              >
                <Save className="h-5 w-5" />
                <span>SIMPAN BARANG BARU</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
