import React, { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Columns3,
  Info,
  Plus,
  Receipt,
  Save,
  Search,
  ShoppingCart,
} from 'lucide-react';
import { CustomColumn, PengajuanItem, PengajuanStatus } from '../types';
import { formatRupiah, todayISO } from '../services/storageService';
import { compressImageFile } from '../utils/imageCompress';

interface PengajuanListProps {
  items: PengajuanItem[];
  isAdmin: boolean;
  backLabel?: string;
  onBack: () => void;
  onAddNew: () => void;
  onAddColumn: () => void;
  onUpdateStatus: (item: PengajuanItem, nextStatus: PengajuanStatus) => Promise<void>;
  onUploadNota: (item: PengajuanItem, fotoNotaDataUrl: string) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const PengajuanListScreen: React.FC<PengajuanListProps> = ({
  items,
  isAdmin,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onAddNew,
  onAddColumn,
  onUpdateStatus,
  onUploadNota,
  onValidationError,
}) => {
  const [filter, setFilter] = useState<'ALL' | PengajuanStatus>('ALL');
  const [search, setSearch] = useState('');
  const [uploadingNotaId, setUploadingNotaId] = useState<string | null>(null);

  const filtered = items
    .filter((item) => (filter === 'ALL' ? true : item.status === filter))
    .filter((item) =>
      item.namaBarang.toLowerCase().includes(search.trim().toLowerCase())
    );

  const handleNotaFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    item: PengajuanItem
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNotaId(item.id);
    try {
      const res = await compressImageFile(file, 800, 0.7, 300);
      await onUploadNota(item, res.dataUrl);
    } catch {
      onValidationError('Foto nota gagal diproses. Tolong pilih file gambar (JPG/PNG) yang benar ya.');
    } finally {
      setUploadingNotaId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:min-h-[50px] sm:px-5 sm:text-base"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onAddColumn}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-100 px-3 py-2 text-xs font-bold text-blue-900 hover:bg-blue-200 sm:min-h-[50px] sm:px-4 sm:text-sm"
            >
              <Columns3 className="h-4 w-4" />
              <span>+ Kolom</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 sm:min-h-[50px] sm:px-5 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>+ Pengajuan Baru</span>
          </button>
        </div>
      </div>

      {/* Header, Info 3 Foto, Pencarian & Filter Status */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:rounded-3xl sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">
              Menu 4: List Pengajuan Beli
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Ajukan barang baru, setujui (ACC), lalu unggah Foto Nota setelah selesai dibeli.
            </p>
          </div>

          <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {(['ALL', 'PENGAJUAN', 'ACC', 'SELESAI'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[36px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-[40px] sm:text-sm ${
                  filter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'Semua' : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950 sm:p-3.5 sm:text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>3 Foto Urut:</strong> 01_Barang · 02_Shopee · 03_Nota (muncul setelah status ACC).
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pengajuan barang..."
            className="min-h-[42px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 pl-9 pr-3 text-xs font-medium focus:border-blue-600 focus:bg-white focus:outline-none sm:min-h-[46px] sm:text-sm"
          />
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-bold text-slate-800 sm:text-xl">
            {items.length === 0
              ? 'Belum ada data, silakan tambah dulu ya'
              : 'Belum ada data pengajuan yang cocok.'}
          </p>
        </div>
      ) : (
        <>
          {/* VERSI HP: TABEL RINGKAS (TANPA KARTU BESAR) */}
          <div className="max-h-[65vh] overflow-auto rounded-xl border border-slate-300 bg-white md:hidden">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#1A5276] font-bold text-white">
                  <th className="sticky top-0 z-20 bg-[#1A5276] px-2.5 py-2 shadow-[inset_0_-2px_0_#0F3D5E]">
                    Barang &amp; Tgl
                  </th>
                  <th className="sticky top-0 z-20 bg-[#1A5276] px-2 py-2 text-right shadow-[inset_0_-2px_0_#0F3D5E]">
                    Qty / Total
                  </th>
                  <th className="sticky top-0 z-20 bg-[#1A5276] px-2.5 py-2 shadow-[inset_0_-2px_0_#0F3D5E]">
                    Status &amp; Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const statusBadge =
                    item.status === 'SELESAI'
                      ? 'bg-emerald-100 text-emerald-900'
                      : item.status === 'ACC'
                      ? 'bg-blue-100 text-blue-900'
                      : 'bg-amber-100 text-amber-950';
                  return (
                    <tr
                      key={item.id}
                      className={`border-t border-slate-200 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                      }`}
                    >
                      <td className="px-2.5 py-2 align-top">
                        <div className="font-extrabold text-slate-900">
                          {item.namaBarang}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.tanggal || '-'}
                        </div>
                        {item.description && (
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                            {item.description}
                          </div>
                        )}
                        {(item.fotoBarang || item.fotoShopee || item.fotoNota) && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold text-blue-700">
                            {item.fotoBarang && (
                              <a
                                href={item.fotoBarang}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                01_Barang
                              </a>
                            )}
                            {item.fotoShopee && (
                              <a
                                href={item.fotoShopee}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                02_Shopee
                              </a>
                            )}
                            {item.fotoNota && (
                              <a
                                href={item.fotoNota}
                                target="_blank"
                                rel="noreferrer"
                                className="text-emerald-700 underline"
                              >
                                03_Nota
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="font-num px-2 py-2 text-right align-top whitespace-nowrap">
                        <div className="font-extrabold text-slate-900">
                          {item.jumlah} pcs
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700">
                          {formatRupiah(item.jumlahHarga)}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 align-top">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${statusBadge}`}
                          >
                            {item.status}
                          </span>

                          {item.status === 'PENGAJUAN' && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(item, 'ACC')}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                            >
                              <Check className="h-3 w-3" />
                              <span>ACC</span>
                            </button>
                          )}

                          {item.status === 'ACC' && (
                            <div className="flex flex-wrap gap-1">
                              <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-amber-300 px-2 py-1 text-[11px] font-extrabold text-slate-950">
                                <Receipt className="h-3 w-3" />
                                <span>
                                  {uploadingNotaId === item.id
                                    ? 'Upload...'
                                    : item.fotoNota
                                    ? 'Ganti Nota'
                                    : 'Nota'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingNotaId === item.id}
                                  onChange={(e) => handleNotaFile(e, item)}
                                  className="hidden"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(item, 'SELESAI')}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-extrabold text-white"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Selesai</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* VERSI LAPTOP: GRID RINGKAS */}
          <div className="hidden grid-cols-1 gap-5 md:grid lg:grid-cols-2">
            {filtered.map((item) => {
              const statusBoxClass =
                item.status === 'SELESAI'
                  ? 'bg-emerald-100 text-emerald-900'
                  : item.status === 'ACC'
                  ? 'bg-blue-100 text-blue-900'
                  : 'bg-amber-100 text-amber-950';

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-extrabold text-slate-900">
                          {item.namaBarang}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.tanggal ? `Diajukan ${item.tanggal}` : 'Pengajuan Pembelian'}
                        </p>
                      </div>
                      <div
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${statusBoxClass}`}
                      >
                        Status: {item.status}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-amber-50 p-2.5">
                        <div className="text-[11px] font-bold text-amber-900">Jumlah</div>
                        <div className="font-num mt-0.5 text-lg font-extrabold text-slate-900">
                          {item.jumlah}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[11px] font-bold text-slate-600">Harga Satuan</div>
                        <div className="font-num mt-0.5 text-sm font-bold text-slate-900">
                          {formatRupiah(item.estimasiHarga)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-700 p-2.5 text-white">
                        <div className="text-[11px] font-bold text-emerald-100">Total Harga</div>
                        <div className="font-num mt-0.5 text-sm font-extrabold">
                          {formatRupiah(item.jumlahHarga)}
                        </div>
                      </div>
                    </div>

                    {item.description && (
                      <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                        {item.description}
                      </p>
                    )}

                    {(item.fotoBarang || item.fotoShopee || item.fotoNota) && (
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {item.fotoBarang && (
                          <div>
                            <div className="mb-1 text-xs font-bold text-slate-600">
                              01_Barang
                            </div>
                            {item.fotoBarang.startsWith('data:image') ? (
                              <img
                                src={item.fotoBarang}
                                alt={`01 Barang ${item.namaBarang}`}
                                referrerPolicy="no-referrer"
                                className="h-20 w-full rounded-xl border border-slate-200 object-cover"
                              />
                            ) : (
                              <a
                                href={item.fotoBarang}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-16 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-2 text-center text-xs font-bold text-blue-800 hover:bg-blue-100"
                              >
                                Buka 01_Barang
                              </a>
                            )}
                          </div>
                        )}

                        {item.fotoShopee && (
                          <div>
                            <div className="mb-1 text-xs font-bold text-slate-600">
                              02_Shopee
                            </div>
                            {item.fotoShopee.startsWith('data:image') ? (
                              <img
                                src={item.fotoShopee}
                                alt={`02 Shopee ${item.namaBarang}`}
                                referrerPolicy="no-referrer"
                                className="h-20 w-full rounded-xl border border-slate-200 object-cover"
                              />
                            ) : (
                              <a
                                href={item.fotoShopee}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-16 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-2 text-center text-xs font-bold text-blue-800 hover:bg-blue-100"
                              >
                                Buka 02_Shopee
                              </a>
                            )}
                          </div>
                        )}

                        {item.fotoNota && (
                          <div>
                            <div className="mb-1 text-xs font-bold text-emerald-700">
                              03_Nota
                            </div>
                            {item.fotoNota.startsWith('data:image') ? (
                              <img
                                src={item.fotoNota}
                                alt={`03 Nota ${item.namaBarang}`}
                                referrerPolicy="no-referrer"
                                className="h-20 w-full rounded-xl border border-emerald-300 object-cover"
                              />
                            ) : (
                              <a
                                href={item.fotoNota}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-16 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-2 text-center text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                Buka 03_Nota
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 pt-2">
                    {item.status === 'PENGAJUAN' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(item, 'ACC')}
                        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-blue-700"
                      >
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                        <span>SETUJUI PENGAJUAN (ACC)</span>
                      </button>
                    )}

                    {item.status === 'ACC' && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-300 px-3 py-2 text-center text-xs font-extrabold text-slate-950 hover:bg-amber-400">
                          <Receipt className="h-4 w-4 shrink-0" />
                          <span>
                            {uploadingNotaId === item.id
                              ? 'UPLOAD NOTA...'
                              : item.fotoNota
                              ? 'Ganti 03_Nota'
                              : 'Upload 03_Nota'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingNotaId === item.id}
                            onChange={(e) => handleNotaFile(e, item)}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => onUpdateStatus(item, 'SELESAI')}
                          className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>TANDAI SELESAI</span>
                        </button>
                      </div>
                    )}

                    {item.status === 'SELESAI' && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 p-2.5">
                        <div className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Pembelian Selesai</span>
                        </div>
                        {!item.fotoNota && (
                          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg bg-amber-200 px-2.5 py-1 text-xs font-extrabold text-slate-900 hover:bg-amber-300">
                            <Receipt className="h-3.5 w-3.5" />
                            <span>Susulkan Nota</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleNotaFile(e, item)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

interface PengajuanFormProps {
  customColumns: CustomColumn[];
  backLabel?: string;
  onBack: () => void;
  onSave: (item: PengajuanItem) => Promise<void>;
  onValidationError: (msg: string) => void;
}

export const PengajuanFormScreen: React.FC<PengajuanFormProps> = ({
  customColumns,
  backLabel = 'Kembali ke List Pengajuan',
  onBack,
  onSave,
  onValidationError,
}) => {
  const pengColumns = customColumns.filter((c) => c.target === 'pengajuan');

  const [namaBarang, setNamaBarang] = useState('');
  const [jumlah, setJumlah] = useState<number>(1);
  const [estimasiHarga, setEstimasiHarga] = useState<number>(0);
  const [description, setDescription] = useState('');
  const [fotoBarang, setFotoBarang] = useState('');
  const [fotoBarangInfo, setFotoBarangInfo] = useState('');
  const [fotoShopee, setFotoShopee] = useState('');
  const [fotoShopeeInfo, setFotoShopeeInfo] = useState('');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const jumlahHarga = Number(jumlah || 0) * Number(estimasiHarga || 0);

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'barang' | 'shopee'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await compressImageFile(file, 800, 0.7, 300);
      const infoText = `Foto dikompres: ${res.originalSizeKB} KB -> ${res.compressedSizeKB} KB`;
      if (target === 'barang') {
        setFotoBarang(res.dataUrl);
        setFotoBarangInfo(infoText);
      } else {
        setFotoShopee(res.dataUrl);
        setFotoShopeeInfo(infoText);
      }
    } catch {
      onValidationError('Foto gagal diproses. Tolong pilih file gambar (JPG/PNG) yang benar ya.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBarang.trim()) {
      onValidationError('Nama barang belum diisi, tolong diisi dulu ya.');
      return;
    }
    if (!jumlah || jumlah <= 0) {
      onValidationError('Jumlah barang harus lebih dari 0, tolong diisi dulu ya.');
      return;
    }
    if (!estimasiHarga || estimasiHarga <= 0) {
      onValidationError('Estimasi harga per pcs belum diisi, tolong diisi dulu ya.');
      return;
    }

    setSaving(true);
    const payload: PengajuanItem = {
      id: `peng-${Date.now()}`,
      tanggal: todayISO(),
      namaBarang: namaBarang.trim(),
      jumlah: Number(jumlah),
      estimasiHarga: Number(estimasiHarga),
      jumlahHarga,
      description: description.trim(),
      fotoBarang,
      fotoShopee,
      fotoNota: '',
      status: 'PENGAJUAN',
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
        <span>{backLabel}</span>
      </button>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Buat Pengajuan Beli Baru
            </h1>
            <p className="text-base text-slate-600">
              Foto otomatis tersimpan urut di Drive: 01_Barang, 02_Shopee, lalu 03_Nota setelah ACC.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-base font-bold text-slate-800">
            Nama Barang *
          </label>
          <input
            type="text"
            value={namaBarang}
            onChange={(e) => setNamaBarang(e.target.value)}
            placeholder="Contoh: Sprei"
            className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-4 text-lg font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Jumlah *
            </label>
            <input
              type="number"
              min={1}
              value={jumlah}
              onChange={(e) => setJumlah(Math.max(1, Number(e.target.value)))}
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-amber-200 bg-amber-50/60 px-4 text-2xl font-extrabold text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Estimasi Harga (per pcs) *
            </label>
            <input
              type="number"
              min={0}
              step={500}
              value={estimasiHarga}
              onChange={(e) => setEstimasiHarga(Math.max(0, Number(e.target.value)))}
              placeholder="Contoh: 50000"
              className="font-num mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-2xl font-extrabold text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-2xl bg-emerald-700 px-6 py-5 text-white sm:flex-row sm:items-center">
          <div>
            <div className="text-base font-bold text-emerald-100">
              Jumlah Harga (Otomatis)
            </div>
            <div className="text-sm text-emerald-200">
              {jumlah || 0} pcs x {formatRupiah(estimasiHarga)}
            </div>
          </div>
          <div className="font-num text-3xl font-extrabold">
            {formatRupiah(jumlahHarga)}
          </div>
        </div>

        <div>
          <label className="block text-base font-bold text-slate-800">
            Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Warna apa, ukuran apa..."
            className="mt-2 w-full rounded-2xl border-2 border-slate-300 bg-white p-4 text-base font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-4">
            <label className="block text-base font-bold text-slate-900">
              1. Foto Barang (01_Barang)
            </label>
            <label className="mt-3 flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-base font-bold text-white hover:bg-blue-700">
              <Camera className="h-5 w-5" />
              <span>{fotoBarang ? 'Ganti Foto Barang' : 'Pilih Foto Barang'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, 'barang')}
                className="hidden"
              />
            </label>
            {fotoBarang && (
              <div className="mt-3 space-y-1.5">
                <img
                  src={fotoBarang}
                  alt="Preview Foto Barang"
                  className="h-36 w-full rounded-xl border border-slate-200 object-cover"
                />
                <p className="text-xs font-bold text-emerald-700">{fotoBarangInfo}</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-4">
            <label className="block text-base font-bold text-slate-900">
              2. Foto / SS Shopee (02_Shopee)
            </label>
            <label className="mt-3 flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-base font-bold text-slate-950 hover:bg-amber-500">
              <Camera className="h-5 w-5" />
              <span>{fotoShopee ? 'Ganti Foto Shopee' : 'Pilih Foto Shopee'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, 'shopee')}
                className="hidden"
              />
            </label>
            {fotoShopee && (
              <div className="mt-3 space-y-1.5">
                <img
                  src={fotoShopee}
                  alt="Preview Foto Shopee"
                  className="h-36 w-full rounded-xl border border-slate-200 object-cover"
                />
                <p className="text-xs font-bold text-emerald-700">{fotoShopeeInfo}</p>
              </div>
            )}
          </div>
        </div>

        {pengColumns.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {pengColumns.map((col) => (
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
                  className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-medium focus:border-blue-600 focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-extrabold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-6 w-6" />
          <span>{saving ? 'SEDANG MENGIRIM PENGAJUAN...' : 'KIRIM PENGAJUAN'}</span>
        </button>
      </form>
    </div>
  );
};
