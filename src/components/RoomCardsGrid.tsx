import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Search,
  Trash2,
} from 'lucide-react';
import { RoomStatusCardSummary } from '../utils/inventoryHelpers';

interface RoomCardsGridProps {
  summaries: RoomStatusCardSummary[];
  onSelectRoom: (roomName: string) => void;
  showSearch?: boolean;
  isAdmin?: boolean;
  onRenameRoom?: (oldName: string, newName: string) => Promise<void>;
  onDeleteRoom?: (roomName: string) => Promise<void>;
  title?: string;
}

export const RoomCardsGrid: React.FC<RoomCardsGridProps> = ({
  summaries,
  onSelectRoom,
  showSearch = true,
  isAdmin = false,
  onRenameRoom,
  onDeleteRoom,
  title = 'Daftar Ruangan / Kamar',
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'belum' | 'sudah'>(
    'semua'
  );
  const [editingRoom, setEditingRoom] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((rm) => {
      if (q && !rm.roomName.toLowerCase().includes(q)) return false;
      if (statusFilter === 'belum') return !rm.checkedToday;
      if (statusFilter === 'sudah') return rm.checkedToday;
      return true;
    });
  }, [summaries, search, statusFilter]);

  const checkedCount = summaries.filter((s) => s.checkedToday).length;
  const uncheckedCount = summaries.length - checkedCount;

  return (
    <section className="space-y-3 sm:space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold text-[#2B5B0C] sm:text-xl">
            {title}
          </h2>
          <p className="text-xs font-medium text-slate-600 sm:text-sm">
            <span className="font-bold text-red-700">Merah = Belum Dicek</span>{' '}
            ·{' '}
            <span className="font-bold text-blue-700">Biru = Sudah Dicek</span>{' '}
            ({checkedCount}/{summaries.length} kamar)
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-[#478A16]/15 bg-[#F7F9F4] p-1">
          <button
            type="button"
            onClick={() => setStatusFilter('semua')}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              statusFilter === 'semua'
                ? 'bg-[#478A16] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            Semua ({summaries.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('belum')}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              statusFilter === 'belum'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-red-700 hover:bg-red-50'
            }`}
          >
            Belum ({uncheckedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('sudah')}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              statusFilter === 'sudah'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-blue-700 hover:bg-blue-50'
            }`}
          >
            Sudah ({checkedCount})
          </button>
        </div>
      </div>

      {showSearch && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#478A16] sm:h-5 sm:w-5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama kamar atau ruangan..."
            className="min-h-[44px] w-full rounded-2xl border-2 border-[#478A16]/25 bg-white pl-10 pr-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#8A22A7] focus:outline-none sm:min-h-[48px] sm:pl-11"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-600">
          Tidak ada kamar yang cocok dengan pencarian &ldquo;{search}&rdquo;.
        </div>
      ) : (
        /* 4 kartu berderet ke samping, baris selanjutnya mengalir ke bawah */
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3 lg:gap-4">
          {filtered.map((rm) => {
            const isChecked = rm.checkedToday;
            return (
              <div
                key={rm.roomName}
                className={`flex flex-col justify-between rounded-xl border-2 p-1.5 shadow-xs transition-all sm:rounded-2xl sm:p-3.5 ${
                  isChecked
                    ? 'border-blue-400 bg-gradient-to-b from-blue-50 to-white hover:border-blue-600'
                    : 'border-red-300 bg-gradient-to-b from-red-50 to-white hover:border-red-500'
                }`}
              >
                <div className="space-y-1 sm:space-y-2">
                  {/* Status: Sudah Dicek / Belum Dicek */}
                  <span
                    className={`inline-flex w-full items-center justify-center gap-0.5 rounded-md px-1 py-0.5 text-center text-[8px] font-extrabold leading-tight sm:gap-1 sm:rounded-lg sm:px-2 sm:py-1 sm:text-[11px] ${
                      isChecked
                        ? 'bg-blue-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {isChecked ? (
                      <CheckCircle2 className="hidden h-3 w-3 shrink-0 sm:inline-block" />
                    ) : (
                      <AlertCircle className="hidden h-3 w-3 shrink-0 sm:inline-block" />
                    )}
                    <span className="truncate">
                      {isChecked ? 'Sudah Dicek' : 'Belum Dicek'}
                    </span>
                  </span>

                  {/* Nama Kamar */}
                  <h3 className="line-clamp-2 min-h-[26px] text-center text-[10px] font-extrabold leading-tight text-slate-900 sm:min-h-[38px] sm:text-sm">
                    {rm.roomName}
                  </h3>
                </div>

                {/* Tombol Cek Kamar */}
                <div className="mt-1.5 space-y-1 sm:mt-3 sm:space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectRoom(rm.roomName)}
                    className={`flex min-h-[28px] w-full items-center justify-center rounded-lg px-1 py-1 text-[9px] font-extrabold text-white shadow-xs transition-colors sm:min-h-[38px] sm:rounded-xl sm:px-3 sm:text-xs ${
                      isChecked
                        ? 'bg-blue-600 hover:bg-blue-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    <span className="whitespace-nowrap">Cek Kamar</span>
                  </button>

                  {isAdmin && (onRenameRoom || onDeleteRoom) && (
                    <div className="flex flex-wrap justify-center gap-1 pt-0.5 sm:justify-end">
                      {onRenameRoom && (
                        <button
                          type="button"
                          title={`Ubah nama ${rm.roomName}`}
                          onClick={() => {
                            setConfirmDelete(null);
                            setEditingRoom(rm.roomName);
                            setEditValue(rm.roomName);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                        >
                          <Edit2 className="h-3 w-3" />
                          <span className="hidden sm:inline">Ubah</span>
                        </button>
                      )}
                      {onDeleteRoom && (
                        <button
                          type="button"
                          title={`Hapus Kamar ${rm.roomName}`}
                          onClick={() => {
                            setEditingRoom(null);
                            setConfirmDelete(rm.roomName);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-1.5 text-[9px] font-extrabold text-red-700 hover:bg-red-100 sm:px-2 sm:text-[10px]"
                        >
                          <Trash2 className="h-3 w-3 shrink-0" />
                          <span className="whitespace-nowrap">HAPUS KAMAR</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isAdmin && editingRoom === rm.roomName && onRenameRoom && (
                  <div className="mt-2 space-y-1.5 rounded-xl border border-[#478A16]/30 bg-white p-2">
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-900"
                    />
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = editValue.trim();
                          if (next && next !== rm.roomName) {
                            await onRenameRoom(rm.roomName, next);
                          }
                          setEditingRoom(null);
                        }}
                        className="flex-1 rounded-lg bg-[#478A16] py-1 text-[10px] font-extrabold text-white"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRoom(null)}
                        className="rounded-lg bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}

                {isAdmin && confirmDelete === rm.roomName && onDeleteRoom && (
                  <div className="mt-2 space-y-1.5 rounded-xl border border-red-300 bg-red-50 p-2">
                    <p className="text-[10px] font-bold leading-snug text-red-900">
                      Yakin hapus Kamar ini? Semua data barang di kamar ini akan terhapus.
                    </p>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteRoom(rm.roomName);
                          setConfirmDelete(null);
                        }}
                        className="flex-1 rounded-lg bg-red-600 py-1 text-[10px] font-extrabold text-white hover:bg-red-700"
                      >
                        Ya, Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-700"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
