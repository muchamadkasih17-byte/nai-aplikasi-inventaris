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
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
              <Columns3 className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-extrabold text-[#2B5B0C]">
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
              className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-lg font-medium text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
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
                    ? 'border-[#478A16] bg-[#EEF7E2] text-[#2B5B0C]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Data Per Kamar
              </button>
              <button
                type="button"
                onClick={() => setTarget('pengajuan')}
                className={`min-h-[52px] rounded-2xl border-2 px-4 py-2 text-base font-bold transition-colors ${
                  target === 'pengajuan'
                    ? 'border-[#478A16] bg-[#EEF7E2] text-[#2B5B0C]'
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
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-6 py-3 text-lg font-bold text-white hover:bg-[#2B5B0C]"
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
    const validItems = initialItems
      .filter((it) => it.namaBarang.trim() !== '')
      .map((it) => ({
        ...it,
        stock:
          Math.max(0, Number(it.baik || 0)) +
          Math.max(0, Number(it.kurang || 0)) +
          Math.max(0, Number(it.buruk || 0)),
      }));
    onSave(roomName.trim(), validItems.length > 0 ? validItems : undefined);
    setRoomName('');
    setInitialItems([]);
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
      <div className="animate-pop-in my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-[#478A16]/25 bg-white shadow-xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7EC226] via-[#478A16] to-[#8A22A7]" />
        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF7E2] text-[#478A16]">
                <BedDouble className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#2B5B0C]">
                  Tambah Kamar / Ruangan Baru
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  Langkah mudah: tulis nama kamar, lalu simpan (isi barang boleh belakangan).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-bold text-amber-900">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label className="block text-sm font-extrabold text-slate-800 sm:text-base">
                1. Nama Kamar / Ruangan Baru *
              </label>
              <input
                type="text"
                autoFocus
                value={roomName}
                onChange={(e) => {
                  setRoomName(e.target.value);
                  setError('');
                }}
                placeholder="Contoh: Kamar 4, Ruang Terapi, Dapur"
                className="mt-2 min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-[#F7F9F4] px-4 text-base font-bold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none sm:text-lg"
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-extrabold text-slate-800">
                    2. Isi Barang Awal di Kamar Ini (Opsional)
                  </span>
                  <p className="text-[11px] font-medium text-slate-500">
                    Total barang akan dihitung otomatis dari Baik + Kurang Baik + Rusak.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="rounded-xl bg-[#EEF7E2] px-3.5 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE]"
                >
                  + Tambah Baris Barang
                </button>
              </div>

              {initialItems.length === 0 ? (
                <p className="text-xs font-medium text-slate-500">
                  Boleh langsung tekan <strong>SIMPAN KAMAR BARU</strong> di bawah jika ingin mengisi barangnya nanti.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {initialItems.map((row, idx) => {
                    const rowTotal =
                      Math.max(0, Number(row.baik || 0)) +
                      Math.max(0, Number(row.kurang || 0)) +
                      Math.max(0, Number(row.buruk || 0));
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-end gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                      >
                        <div className="col-span-12 sm:col-span-5">
                          <div className="mb-1 text-[10px] font-bold text-slate-600">
                            Nama Barang *
                          </div>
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
                            placeholder="Contoh: Kasur / Lemari"
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-sm font-bold"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <div className="mb-1 text-[10px] font-bold text-[#2B5B0C]">Baik</div>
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
                            className="font-num min-h-[40px] w-full rounded-lg border border-[#478A16]/30 bg-[#EEF7E2]/60 px-2 text-center text-sm font-bold"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <div className="mb-1 text-[10px] font-bold text-amber-800">Krg Baik</div>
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
                            className="font-num min-h-[40px] w-full rounded-lg border border-amber-300 bg-amber-50 px-2 text-center text-sm font-bold"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-3 flex items-end gap-1.5">
                          <div className="flex-1">
                            <div className="mb-1 text-[10px] font-bold text-rose-700">
                              Rusak ({rowTotal})
                            </div>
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
                              className="font-num min-h-[40px] w-full rounded-lg border border-rose-300 bg-rose-50 px-2 text-center text-sm font-bold"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setInitialItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="mb-0.5 flex h-10 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200"
                            aria-label="Hapus baris"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="submit"
                className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#478A16] px-6 py-3 text-base font-extrabold text-white hover:bg-[#2B5B0C] sm:text-lg"
              >
                <Save className="h-5 w-5" />
                <span>SIMPAN KAMAR BARU</span>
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
    </div>
  );
};
