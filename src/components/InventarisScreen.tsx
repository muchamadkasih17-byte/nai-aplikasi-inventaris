import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Columns3,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { CustomColumn, InventarisItem } from '../types';
import { todayISO } from '../services/storageService';

interface InventarisListProps {
  items: InventarisItem[];
  customColumns: CustomColumn[];
  isAdmin: boolean;
  onBack: () => void;
  onAddNew: () => void;
  onEdit: (item: InventarisItem) => void;
  onDelete: (item: InventarisItem) => void;
  onAddColumn: () => void;
}

export const InventarisListScreen: React.FC<InventarisListProps> = ({
  items,
  customColumns,
  isAdmin,
  onBack,
  onAddNew,
  onEdit,
  onDelete,
  onAddColumn,
}) => {
  const [search, setSearch] = useState('');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<InventarisItem | null>(null);

  const invColumns = customColumns.filter((c) => c.target === 'inventaris');
  const filtered = items.filter((it) =>
    it.namaBarang.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Navigasi & Tombol Aksi (Khusus Admin untuk tambah/edit) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Kembali ke Menu Utama</span>
        </button>

        {isAdmin && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAddColumn}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-blue-100 px-5 py-3 text-base font-bold text-blue-900 hover:bg-blue-200"
            >
              <Columns3 className="h-5 w-5" />
              <span>+ TAMBAH KOLOM BARU</span>
            </button>

            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-base font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
              <span>+ TAMBAH BARANG BARU</span>
            </button>
          </div>
        )}
      </div>

      {/* Judul & Pencarian */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Menu 1: Inventaris Total (Daftar Semua Barang)
            </h1>
            <p className="mt-1 text-base text-slate-600">
              Total tercatat <span className="font-num font-bold text-slate-900">{items.length}</span> jenis barang.{' '}
              {isAdmin
                ? 'Total Stock dihitung otomatis dari Baik + Kurang + Buruk.'
                : 'Mode Staff: hanya melihat data barang (perubahan data hanya oleh Admin).'}
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang..."
              className="min-h-[52px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 pl-12 pr-4 text-base font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Kartu Barang Besar & Mudah Dibaca */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-xl font-bold text-slate-800">
            Belum ada barang yang cocok.
          </p>
          {isAdmin && (
            <p className="mt-2 text-base text-slate-600">
              Tekan tombol hijau &ldquo;+ TAMBAH BARANG BARU&rdquo; di atas untuk mulai mencatat barang.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const totalStock = item.baik + item.kurang + item.buruk;
            const isLowWarning = item.stock === 0 || totalStock === 0 || (item.buruk > 0 && item.buruk >= item.baik);

            return (
              <article
                key={item.id}
                className={`rounded-3xl border-2 p-6 transition-colors ${
                  isLowWarning
                    ? 'border-rose-300 bg-rose-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <span className="font-num font-bold">No. {item.nomor}</span>
                      <span aria-hidden="true">·</span>
                      <span>Cek: {item.inspectionDate || '-'}</span>
                    </div>
                    <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                      {item.namaBarang}
                    </h2>
                  </div>

                  {isLowWarning && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-bold text-white">
                      <AlertCircle className="h-4 w-4" />
                      <span>Perlu Perhatian</span>
                    </div>
                  )}
                </div>

                {/* Angka Kondisi Jelas Berwarna */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-2xl bg-amber-100 p-3 text-center">
                    <div className="text-xs font-bold text-amber-900">Stock</div>
                    <div className="font-num mt-0.5 text-2xl font-extrabold text-amber-950">
                      {item.stock}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-emerald-100 p-3 text-center">
                    <div className="text-xs font-bold text-emerald-900">Baik</div>
                    <div className="font-num mt-0.5 text-2xl font-extrabold text-emerald-950">
                      {item.baik}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-orange-100 p-3 text-center">
                    <div className="text-xs font-bold text-orange-900">Kurang</div>
                    <div className="font-num mt-0.5 text-2xl font-extrabold text-orange-950">
                      {item.kurang}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-rose-100 p-3 text-center">
                    <div className="text-xs font-bold text-rose-900">Buruk</div>
                    <div className="font-num mt-0.5 text-2xl font-extrabold text-rose-950">
                      {item.buruk}
                    </div>
                  </div>
                  <div className="col-span-2 rounded-2xl bg-emerald-700 p-3 text-center text-white sm:col-span-1">
                    <div className="text-xs font-bold text-emerald-100">Total Stock</div>
                    <div className="font-num mt-0.5 text-2xl font-extrabold">
                      {totalStock}
                    </div>
                  </div>
                </div>

                {/* Info Masuk / Keluar & Kolom Tambahan */}
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                  <span>
                    Masuk: <strong className="font-num text-slate-900">{item.qtyIn}</strong> ({item.tanggalMasuk || '-'})
                  </span>
                  <span>
                    Keluar: <strong className="font-num text-slate-900">{item.qtyOut}</strong> ({item.tanggalKeluar || '-'})
                  </span>
                  {invColumns.map((col) => (
                    <span key={col.id}>
                      {col.label}:{' '}
                      <strong className="text-slate-900">
                        {item.customValues?.[col.id] || '-'}
                      </strong>
                    </span>
                  ))}
                </div>

                {/* Tombol Edit & Hapus Besar — Hanya di Mode Admin */}
                {isAdmin && (
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-base font-bold text-white hover:bg-blue-700"
                    >
                      <Pencil className="h-5 w-5" />
                      <span>EDIT BARANG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(item)}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-rose-100 px-4 py-2.5 text-base font-bold text-rose-900 hover:bg-rose-200"
                    >
                      <Trash2 className="h-5 w-5" />
                      <span>HAPUS</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Dialog Konfirmasi Hapus */}
      {isAdmin && confirmDeleteItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <Trash2 className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-2xl font-extrabold text-slate-900">
              Hapus Barang Ini?
            </h3>
            <p className="mt-2 text-base text-slate-600">
              Barang <strong className="text-slate-900">{confirmDeleteItem.namaBarang}</strong> akan dihapus dari daftar dan dari Google Spreadsheet.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[52px] rounded-2xl bg-slate-100 px-4 py-3 text-base font-bold text-slate-800 hover:bg-slate-200"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(confirmDeleteItem);
                  setConfirmDeleteItem(null);
                }}
                className="min-h-[52px] rounded-2xl bg-rose-600 px-4 py-3 text-base font-bold text-white hover:bg-rose-700"
              >
                YA, HAPUS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface InventarisFormProps {
  initialItem: InventarisItem | null;
  nextNomor: number;
  customColumns: CustomColumn[];
  onBack: () => void;
  onSave: (item: InventarisItem) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const InventarisFormScreen: React.FC<InventarisFormProps> = ({
  initialItem,
  nextNomor,
  customColumns,
  onBack,
  onSave,
  onValidationError,
}) => {
  const today = todayISO();
  const invColumns = customColumns.filter((c) => c.target === 'inventaris');

  const [namaBarang, setNamaBarang] = useState(initialItem?.namaBarang ?? '');
  const [inspectionDate, setInspectionDate] = useState(initialItem?.inspectionDate ?? today);
  const [stock, setStock] = useState<number>(initialItem?.stock ?? 0);
  const [tanggalMasuk, setTanggalMasuk] = useState(initialItem?.tanggalMasuk ?? today);
  const [qtyIn, setQtyIn] = useState<number>(initialItem?.qtyIn ?? 0);
  const [tanggalKeluar, setTanggalKeluar] = useState(initialItem?.tanggalKeluar ?? '');
  const [qtyOut, setQtyOut] = useState<number>(initialItem?.qtyOut ?? 0);
  const [baik, setBaik] = useState<number>(initialItem?.baik ?? 0);
  const [kurang, setKurang] = useState<number>(initialItem?.kurang ?? 0);
  const [buruk, setBuruk] = useState<number>(initialItem?.buruk ?? 0);
  const [customValues, setCustomValues] = useState<Record<string, string>>(
    initialItem?.customValues ?? {}
  );
  const [saving, setSaving] = useState(false);

  const totalStock = Number(baik || 0) + Number(kurang || 0) + Number(buruk || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBarang.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }

    setSaving(true);
    const payload: InventarisItem = {
      id: initialItem?.id ?? `inv-${Date.now()}`,
      nomor: initialItem?.nomor ?? nextNomor,
      inspectionDate,
      namaBarang: namaBarang.trim(),
      stock: Number(stock || 0),
      tanggalMasuk,
      qtyIn: Number(qtyIn || 0),
      tanggalKeluar,
      qtyOut: Number(qtyOut || 0),
      baik: Number(baik || 0),
      kurang: Number(kurang || 0),
      buruk: Number(buruk || 0),
      totalStock,
      customValues,
    };
    await onSave(payload);
    setSaving(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
      >
        <ArrowLeft className="h-5 w-5" />
        <span>Kembali ke Daftar Barang</span>
      </button>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {initialItem ? 'Edit Data Barang' : 'Tambah Barang Baru'}
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Isi kotak di bawah dengan jelas, lalu tekan tombol hijau Simpan di paling bawah.
          </p>
        </div>

        {/* Nama Barang & Tanggal Cek */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-base font-bold text-slate-800">
              Nama Barang *
            </label>
            <input
              type="text"
              value={namaBarang}
              onChange={(e) => setNamaBarang(e.target.value)}
              placeholder="Contoh: Kasur Busa, Lemari, Kipas Angin"
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-4 text-lg font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Tanggal Cek (Inspection Date)
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Stock & Barang Masuk / Keluar */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Stock Gudang
            </label>
            <input
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-amber-200 bg-amber-50/60 px-4 text-xl font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Jumlah Masuk (In)
            </label>
            <input
              type="number"
              min={0}
              value={qtyIn}
              onChange={(e) => setQtyIn(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Tanggal Masuk
            </label>
            <input
              type="date"
              value={tanggalMasuk}
              onChange={(e) => setTanggalMasuk(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Jumlah Keluar (Out)
            </label>
            <input
              type="number"
              min={0}
              value={qtyOut}
              onChange={(e) => setQtyOut(Math.max(0, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-base font-bold text-slate-800">
              Tanggal Keluar (isi jika ada barang keluar)
            </label>
            <input
              type="date"
              value={tanggalKeluar}
              onChange={(e) => setTanggalKeluar(e.target.value)}
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Kondisi Baik, Kurang, Buruk */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="text-lg font-extrabold text-slate-900">
            Kondisi Barang di Lapangan
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-base font-bold text-emerald-900">
                Kondisi Baik
              </label>
              <input
                type="number"
                min={0}
                value={baik}
                onChange={(e) => setBaik(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 text-2xl font-extrabold text-emerald-950 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-orange-900">
                Kondisi Kurang
              </label>
              <input
                type="number"
                min={0}
                value={kurang}
                onChange={(e) => setKurang(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-orange-300 bg-orange-50 px-4 text-2xl font-extrabold text-orange-950 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-rose-900">
                Kondisi Buruk
              </label>
              <input
                type="number"
                min={0}
                value={buruk}
                onChange={(e) => setBuruk(Math.max(0, Number(e.target.value)))}
                className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 text-2xl font-extrabold text-rose-950 focus:border-rose-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-2xl bg-emerald-700 px-6 py-4 text-white">
            <span className="text-lg font-bold">Total Stock Otomatis (Baik + Kurang + Buruk)</span>
            <span className="font-num text-3xl font-extrabold">{totalStock}</span>
          </div>
        </div>

        {/* Kolom Tambahan Dinamis */}
        {invColumns.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              Kolom Tambahan
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {invColumns.map((col) => (
                <div key={col.id}>
                  <label className="block text-base font-bold text-slate-800">
                    {col.label}
                  </label>
                  <input
                    type="text"
                    value={customValues[col.id] || ''}
                    onChange={(e) =>
                      setCustomValues((prev) => ({ ...prev, [col.id]: e.target.value }))
                    }
                    placeholder={`Isi ${col.label}...`}
                    className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-extrabold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-6 w-6" />
          <span>{saving ? 'SEDANG MENYIMPAN...' : 'SIMPAN DATA BARANG'}</span>
        </button>
      </form>
    </div>
  );
};
