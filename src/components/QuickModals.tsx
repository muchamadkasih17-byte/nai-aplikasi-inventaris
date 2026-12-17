import React, { useState } from 'react';
import { BedDouble, Columns3, Save, X } from 'lucide-react';

interface AddColumnModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (label: string, target: 'inventaris' | 'pengajuan') => void;
}

export const AddColumnModal: React.FC<AddColumnModalProps> = ({ isOpen, onClose, onSave }) => {
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState<'inventaris' | 'pengajuan'>('inventaris');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setError('Nama kolom baru belum diisi, tolong diisi dulu ya.');
      return;
    }
    onSave(label.trim(), target);
    setLabel('');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="animate-pop-in w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Columns3 className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Tambah Kolom Baru
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-3 text-base text-slate-600">
          Kolom baru ini akan langsung muncul di aplikasi dan otomatis ditambahkan ke Google Spreadsheet.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-bold text-amber-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Nama Kolom Baru (Contoh: Lokasi Rak, Merk, Warna)
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                setError('');
              }}
              placeholder="Ketik nama kolom baru di sini..."
              className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-lg font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-800">
              Dipasang di Menu Mana?
            </label>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTarget('inventaris')}
                className={`min-h-[52px] rounded-2xl border-2 px-4 py-2 text-base font-bold transition-colors ${
                  target === 'inventaris'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Inventaris Total
              </button>
              <button
                type="button"
                onClick={() => setTarget('pengajuan')}
                className={`min-h-[52px] rounded-2xl border-2 px-4 py-2 text-base font-bold transition-colors ${
                  target === 'pengajuan'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                List Pengajuan
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="submit"
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-700"
            >
              <Save className="h-5 w-5" />
              <span>SIMPAN KOLOM BARU</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[54px] items-center justify-center rounded-2xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-700 hover:bg-slate-200"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface InitialRoomItemInput {
  namaBarang: string;
  stock: number;
  baik: number;
  kurang: number;
  buruk: number;
}

interface AddRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (roomName: string, initialItems?: InitialRoomItemInput[]) => void;
}

export const AddRoomModal: React.FC<AddRoomModalProps> = ({ isOpen, onClose, onSave }) => {
  const [roomName, setRoomName] = useState('');
  const [initialItems, setInitialItems] = useState<InitialRoomItemInput[]>([]);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleAddRow = () => {
    setInitialItems((prev) => [
      ...prev,
      { namaBarang: '', stock: 1, baik: 1, kurang: 0, buruk: 0 },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) {
      setError('Nama ruangan belum diisi, tolong diisi dulu ya.');
      return;
    }
    const validItems = initialItems.filter((it) => it.namaBarang.trim() !== '');
    onSave(roomName.trim(), validItems.length > 0 ? validItems : undefined);
    setRoomName('');
    setInitialItems([]);
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
      <div className="animate-pop-in my-auto w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
              <BedDouble className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Tambah Ruangan / Kamar Baru
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-3 text-base text-slate-600">
          Ruangan baru akan langsung muncul di menu Cek Kamar dan otomatis dibuatkan barisnya di Google Spreadsheet Hasil Pengecekan.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-bold text-amber-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Nama Ruangan Baru (Contoh: Kamar 4, Ruang Belajar, Dapur)
            </label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => {
                setRoomName(e.target.value);
                setError('');
              }}
              placeholder="Ketik nama ruangan di sini..."
              className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-lg font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-slate-800">
                Barang / Benda di Ruangan Ini (Opsional - Template Spreadsheet)
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="rounded-xl bg-blue-100 px-3.5 py-2 text-xs font-extrabold text-blue-900 hover:bg-blue-200"
              >
                + Tambah Barang Kamar
              </button>
            </div>

            {initialItems.length === 0 ? (
              <p className="text-xs font-medium text-slate-500">
                Kosongkan jika hanya ingin menambah nama ruangan dulu, atau klik &ldquo;+ Tambah Barang Kamar&rdquo; untuk langsung mengisi barang di ruangan ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {initialItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                  >
                    <input
                      type="text"
                      value={row.namaBarang}
                      onChange={(e) =>
                        setInitialItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, namaBarang: e.target.value } : x
                          )
                        )
                      }
                      placeholder="Nama Barang *"
                      className="col-span-12 min-h-[40px] rounded-lg border border-slate-300 px-2.5 text-sm font-bold sm:col-span-4"
                    />
                    <div className="col-span-3 sm:col-span-2">
                      <div className="text-[10px] font-bold text-slate-500">Stock</div>
                      <input
                        type="number"
                        min={0}
                        value={row.stock}
                        onChange={(e) =>
                          setInitialItems((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, stock: Math.max(0, Number(e.target.value)) }
                                : x
                            )
                          )
                        }
                        className="font-num min-h-[38px] w-full rounded-lg border border-slate-300 px-2 text-center text-sm font-bold"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-2">
                      <div className="text-[10px] font-bold text-emerald-700">Baik</div>
                      <input
                        type="number"
                        min={0}
                        value={row.baik}
                        onChange={(e) =>
                          setInitialItems((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, baik: Math.max(0, Number(e.target.value)) }
                                : x
                            )
                          )
                        }
                        className="font-num min-h-[38px] w-full rounded-lg border border-emerald-300 bg-emerald-50 px-2 text-center text-sm font-bold"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-2">
                      <div className="text-[10px] font-bold text-amber-800">Kurang</div>
                      <input
                        type="number"
                        min={0}
                        value={row.kurang}
                        onChange={(e) =>
                          setInitialItems((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, kurang: Math.max(0, Number(e.target.value)) }
                                : x
                            )
                          )
                        }
                        className="font-num min-h-[38px] w-full rounded-lg border border-amber-300 bg-amber-50 px-2 text-center text-sm font-bold"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-2 flex items-end gap-1">
                      <div className="flex-1">
                        <div className="text-[10px] font-bold text-rose-700">Buruk</div>
                        <input
                          type="number"
                          min={0}
                          value={row.buruk}
                          onChange={(e) =>
                            setInitialItems((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, buruk: Math.max(0, Number(e.target.value)) }
                                  : x
                              )
                            )
                          }
                          className="font-num min-h-[38px] w-full rounded-lg border border-rose-300 bg-rose-50 px-2 text-center text-sm font-bold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setInitialItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="mb-0.5 rounded-lg bg-rose-100 p-1.5 text-rose-700 hover:bg-rose-200"
                        aria-label="Hapus baris"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="submit"
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-700"
            >
              <Save className="h-5 w-5" />
              <span>SIMPAN RUANGAN BARU</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[54px] items-center justify-center rounded-2xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-700 hover:bg-slate-200"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
