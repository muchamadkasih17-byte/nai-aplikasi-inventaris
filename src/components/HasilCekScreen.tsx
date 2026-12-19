import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  Download,
  Lock,
  Pencil,
  Printer,
  Scale,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { InventarisItem, RoomGICheck } from '../types';
import {
  AdminEditBalancePayload,
  buildCekBarangRecapRows,
  CekBarangRecapRow,
  determineCekKeterangan,
  formatDateTimeNowWib,
} from '../utils/inventoryHelpers';
import { exportBalanceXlsx } from '../utils/dataTransfer';
import { printPdfReport } from '../utils/pdfReport';

interface HasilCekScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  isAdmin?: boolean;
  activeUserName?: string;
  embedded?: boolean;
  onBack: () => void;
  onAdminEditBalanceRow?: (payload: AdminEditBalancePayload) => Promise<{ ok: boolean; error?: string }>;
}

export const HasilCekScreen: React.FC<HasilCekScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  isAdmin = false,
  activeUserName = 'Admin',
  embedded = false,
  onBack,
  onAdminEditBalanceRow,
}) => {
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterRoom, setFilterRoom] = useState('');
  const [filterPj, setFilterPj] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'Semua' | 'BALANCE' | 'TIDAK BALANCE'
  >('Semua');
  const [filterBersih, setFilterBersih] = useState<'Semua' | 'Ya' | 'Belum'>('Semua');
  const [filterRapi, setFilterRapi] = useState<'Semua' | 'Ya' | 'Belum'>('Semua');
  const [filterDilarang, setFilterDilarang] = useState<'Semua' | 'Aman' | 'Ada'>('Semua');
  const [detailRoom, setDetailRoom] = useState<string | null>(null);

  // Modal Edit Admin (khusus baris TIDAK BALANCE)
  const [editingRow, setEditingRow] = useState<CekBarangRecapRow | null>(null);
  const [editBaik, setEditBaik] = useState(0);
  const [editKurang, setEditKurang] = useState(0);
  const [editBuruk, setEditBuruk] = useState(0);
  const [editBersih, setEditBersih] = useState<'Ya' | 'Belum'>('Ya');
  const [editRapi, setEditRapi] = useState<'Ya' | 'Belum'>('Ya');
  const [editDilarang, setEditDilarang] = useState<'Aman' | 'Ada'>('Aman');
  const [editCatatan, setEditCatatan] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const recapRows = useMemo(
    () => buildCekBarangRecapRows(roomChecks, inventaris),
    [roomChecks, inventaris]
  );

  const pjOptions = useMemo(() => {
    const set = new Set<string>();
    recapRows.forEach((r) => {
      if (r.namaPJ && r.namaPJ !== '-') set.add(r.namaPJ);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [recapRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recapRows.filter((r) => {
      if (filterDate && r.tanggal !== filterDate) return false;
      if (filterRoom && r.ruangan.toLowerCase() !== filterRoom.toLowerCase()) {
        return false;
      }
      if (filterPj && r.namaPJ.toLowerCase() !== filterPj.toLowerCase()) {
        return false;
      }
      if (filterStatus !== 'Semua' && r.statusBalance !== filterStatus) {
        return false;
      }
      if (filterBersih !== 'Semua' && r.bersih !== filterBersih) return false;
      if (filterRapi !== 'Semua' && r.rapi !== filterRapi) return false;
      if (filterDilarang !== 'Semua' && r.dilarang !== filterDilarang) return false;
      if (
        q &&
        !r.namaBarang.toLowerCase().includes(q) &&
        !r.ruangan.toLowerCase().includes(q) &&
        !r.namaPJ.toLowerCase().includes(q) &&
        !(r.catatan || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    recapRows,
    filterDate,
    filterRoom,
    filterPj,
    filterStatus,
    filterBersih,
    filterRapi,
    filterDilarang,
    search,
  ]);

  const balanceCount = filteredRows.filter(
    (r) => r.statusBalance === 'BALANCE'
  ).length;
  const unbalanceCount = filteredRows.filter(
    (r) => r.statusBalance === 'TIDAK BALANCE'
  ).length;

  const roomStatusSummary = useMemo(() => {
    return rooms.map((rm) => {
      const rmRows = filteredRows.filter(
        (r) => r.ruangan.toLowerCase() === rm.toLowerCase()
      );
      const unb = rmRows.filter((r) => r.statusBalance === 'TIDAK BALANCE').length;
      return {
        room: rm,
        count: rmRows.length,
        unbalanceCount: unb,
        isBalance: rmRows.length > 0 && unb === 0,
      };
    });
  }, [rooms, filteredRows]);

  const detailRows = useMemo(() => {
    if (!detailRoom) return [];
    return filteredRows.filter(
      (r) => r.ruangan.toLowerCase() === detailRoom.toLowerCase()
    );
  }, [filteredRows, detailRoom]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-12 w-12 text-red-600" />
        <h2 className="mt-3 text-xl font-extrabold text-red-700">
          Akses Ditolak, Hanya untuk Admin.
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Halaman Hasil Pengecekan Kamar (Balance) hanya dapat diakses oleh Admin.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 min-h-[46px] rounded-2xl bg-[#478A16] px-6 text-sm font-extrabold text-white"
        >
          Kembali ke Dashboard
        </button>
      </div>
    );
  }

  const openEditModal = (row: CekBarangRecapRow) => {
    if (row.statusBalance !== 'TIDAK BALANCE') return;
    setEditingRow(row);
    setEditBaik(row.hasilBaik);
    setEditKurang(row.hasilKurang);
    setEditBuruk(row.hasilBuruk);
    setEditBersih(row.bersih);
    setEditRapi(row.rapi);
    setEditDilarang(row.dilarang);
    setEditCatatan(row.catatan || '');
    setEditReason(row.editReason || '');
    setEditError('');
  };

  const handleSaveAdminEdit = async () => {
    if (!editingRow || !onAdminEditBalanceRow) return;
    const cleanReason = editReason.trim();
    if (!cleanReason) {
      setEditError('Alasan Edit WAJIB diisi agar riwayat koreksi tercatat.');
      return;
    }
    if (
      (editBersih === 'Belum' || editRapi === 'Belum' || editDilarang === 'Ada') &&
      !editCatatan.trim()
    ) {
      setEditError('Catatan temuan wajib diisi karena kondisi kamar Belum Bersih / Belum Rapi / Ada Barang Dilarang.');
      return;
    }

    setSavingEdit(true);
    const nowTime = formatDateTimeNowWib();
    const res = await onAdminEditBalanceRow({
      checkId: editingRow.checkId,
      itemIndex: editingRow.itemIndex,
      tanggal: editingRow.tanggal,
      namaPJ: editingRow.namaPJ,
      ruangan: editingRow.ruangan,
      namaBarang: editingRow.namaBarang,
      hasilBaik: Math.max(0, editBaik),
      hasilKurang: Math.max(0, editKurang),
      hasilBuruk: Math.max(0, editBuruk),
      bersih: editBersih,
      rapi: editRapi,
      dilarang: editDilarang,
      catatan: editCatatan.trim(),
      editedBy: `${activeUserName}`,
      editedAt: nowTime,
      editReason: cleanReason,
    });
    setSavingEdit(false);

    if (res.ok) {
      setEditingRow(null);
    } else {
      setEditError(res.error || 'Gagal menyimpan perubahan edit.');
    }
  };

  const handleExportPdf = () => {
    printPdfReport({
      title: 'LAPORAN HASIL PENGECEKAN KAMAR (BALANCE)',
      subtitle: `Tanggal: ${filterDate || 'Semua'} | Ruangan: ${
        filterRoom || 'Semua'
      } | Status: ${filterStatus}`,
      summaryCards: [
        { label: 'Total Item Dicek', value: String(filteredRows.length) },
        { label: 'BALANCE', value: String(balanceCount) },
        { label: 'TIDAK BALANCE', value: String(unbalanceCount) },
        {
          label: 'Total Ruangan Dicek',
          value: String(roomStatusSummary.filter((s) => s.count > 0).length),
        },
      ],
      columns: [
        { label: 'Tanggal' },
        { label: 'Nama PJ' },
        { label: 'Ruangan' },
        { label: 'Nama Barang' },
        { label: 'Stok Awal', align: 'right' },
        { label: 'Hasil Cek', align: 'right' },
        { label: 'Selisih', align: 'right' },
        { label: 'Status', align: 'center' },
        { label: 'Bersih/Rapi/Dilarang' },
        { label: 'Catatan & Edit' },
      ],
      rows: filteredRows.map((r) => [
        r.tanggal,
        r.namaPJ,
        r.ruangan,
        r.namaBarang,
        r.stokAwal,
        r.hasilTotal,
        r.selisih > 0 ? `+${r.selisih}` : r.selisih,
        r.statusBalance,
        `B:${r.bersih} | R:${r.rapi} | L:${r.dilarang}`,
        [r.catatan, r.editedBy ? `Edit: ${r.editedBy} (${r.editedAt})` : '']
          .filter(Boolean)
          .join(' · ') || '-',
      ]),
    });
  };

  const editPreviewTotal = Math.max(0, editBaik) + Math.max(0, editKurang) + Math.max(0, editBuruk);
  const editPreviewSelisih = editingRow ? editPreviewTotal - editingRow.stokAwal : 0;
  const editPreviewKet = determineCekKeterangan(editPreviewSelisih, Math.max(0, editBuruk));

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3">
          {!embedded && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Dashboard</span>
            </button>
          )}
          <div>
            <h1 className="flex items-center gap-2 text-lg font-extrabold text-[#2B5B0C] sm:text-xl">
              <Scale className="h-5 w-5 text-[#478A16]" />
              <span>Hasil Pengecekan Per Kamar / Balance (Khusus Admin)</span>
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Pantau Stok Awal vs Hasil Cek, kondisi kebersihan kamar, serta edit data <strong>TIDAK BALANCE</strong> langsung di tempat (tanpa duplikasi).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportBalanceXlsx(filteredRows)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#478A16] bg-[#EEF7E2] px-3.5 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#D9EEBE]"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-3.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {/* KPI BALANCE */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold text-slate-500">
            Total Item Hasil Pengecekan
          </div>
          <div className="font-num mt-1 text-2xl font-extrabold text-slate-900">
            {filteredRows.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[#7EC226]/40 bg-[#EEF7E2] p-4">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#2B5B0C]">
            <CheckCircle2 className="h-4 w-4 text-[#478A16]" />
            <span>BALANCE (Selisih = 0)</span>
          </div>
          <div className="font-num mt-1 text-2xl font-extrabold text-[#2B5B0C]">
            {balanceCount}
          </div>
        </div>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-red-800">
            <XCircle className="h-4 w-4 text-red-600" />
            <span>TIDAK BALANCE (Bisa Diedit Admin)</span>
          </div>
          <div className="font-num mt-1 text-2xl font-extrabold text-red-700">
            {unbalanceCount}
          </div>
        </div>
      </div>

      {/* KLIK KAMAR UNTUK RINCIAN */}
      <section className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="text-xs font-extrabold text-[#2B5B0C] sm:text-sm">
          Klik Ruangan untuk Rincian Detail Pengecekan Kamar:
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {roomStatusSummary.map((rm) => (
            <button
              key={rm.room}
              type="button"
              onClick={() => setDetailRoom(rm.room)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                rm.count === 0
                  ? 'border-slate-200 bg-[#F7F9F4] text-slate-500 hover:bg-slate-100'
                  : rm.unbalanceCount > 0
                  ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                  : 'border-[#7EC226]/40 bg-[#EEF7E2] text-[#2B5B0C] hover:bg-[#D9EEBE]'
              }`}
            >
              <BedDouble className="h-3.5 w-3.5" />
              <span>{rm.room}</span>
              {rm.count > 0 && (
                <span className="font-num">
                  ({rm.unbalanceCount > 0 ? `${rm.unbalanceCount} tidak balance` : 'BALANCE'})
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* FILTER LENGKAP V8 */}
      <div className="grid grid-cols-1 gap-2.5 rounded-3xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari barang / kamar / PJ / catatan..."
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] pl-9 pr-3 text-xs font-semibold sm:text-sm"
          />
        </div>
        <input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        />
        <select
          value={filterRoom}
          onChange={(e) => setFilterRoom(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="">Semua Kamar</option>
          {rooms.map((rm) => (
            <option key={rm} value={rm}>
              {rm}
            </option>
          ))}
        </select>
        <select
          value={filterPj}
          onChange={(e) => setFilterPj(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="">Semua Nama PJ</option>
          {pjOptions.map((pj) => (
            <option key={pj} value={pj}>
              {pj}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) =>
            setFilterStatus(
              e.target.value as 'Semua' | 'BALANCE' | 'TIDAK BALANCE'
            )
          }
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="Semua">Semua Status Balance</option>
          <option value="BALANCE">BALANCE</option>
          <option value="TIDAK BALANCE">TIDAK BALANCE</option>
        </select>
        <select
          value={filterBersih}
          onChange={(e) => setFilterBersih(e.target.value as 'Semua' | 'Ya' | 'Belum')}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="Semua">Kamar Bersih: Semua</option>
          <option value="Ya">Kamar Bersih: Ya</option>
          <option value="Belum">Kamar Bersih: Belum</option>
        </select>
        <select
          value={filterRapi}
          onChange={(e) => setFilterRapi(e.target.value as 'Semua' | 'Ya' | 'Belum')}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="Semua">Kamar Rapi: Semua</option>
          <option value="Ya">Kamar Rapi: Ya</option>
          <option value="Belum">Kamar Rapi: Belum</option>
        </select>
        <select
          value={filterDilarang}
          onChange={(e) => setFilterDilarang(e.target.value as 'Semua' | 'Aman' | 'Ada')}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-xs font-bold sm:text-sm"
        >
          <option value="Semua">Barang Dilarang: Semua</option>
          <option value="Aman">Barang Dilarang: Aman</option>
          <option value="Ada">Barang Dilarang: Ada Temuan</option>
        </select>
      </div>

      {/* TABEL HASIL PENGECEKAN BALANCE */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#2B5B0C] text-xs font-extrabold uppercase text-white">
                <th className="px-3.5 py-3.5">Tanggal / PJ</th>
                <th className="px-3.5 py-3.5">Ruangan</th>
                <th className="px-3.5 py-3.5">Nama Barang</th>
                <th className="px-3.5 py-3.5 text-right">Stok Awal</th>
                <th className="px-3.5 py-3.5 text-right">Hasil Cek</th>
                <th className="px-3.5 py-3.5 text-right">Selisih</th>
                <th className="px-3.5 py-3.5 text-center">Status Balance</th>
                <th className="px-3.5 py-3.5">Kondisi Kamar &amp; Catatan</th>
                <th className="px-3.5 py-3.5 text-center">Aksi Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-sm font-semibold text-slate-500"
                  >
                    Belum ada riwayat pengecekan kamar untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isBalance = row.statusBalance === 'BALANCE';
                  return (
                    <tr key={row.id} className="hover:bg-[#F7F9F4]">
                      <td className="px-3.5 py-3 text-xs">
                        <div className="font-num font-bold text-slate-800">
                          {row.tanggal}
                        </div>
                        <div className="font-extrabold text-slate-900">
                          PJ: {row.namaPJ}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <button
                          type="button"
                          onClick={() => setDetailRoom(row.ruangan)}
                          className="font-bold text-[#2B5B0C] hover:underline text-left"
                        >
                          {row.ruangan}
                        </button>
                      </td>
                      <td className="px-3.5 py-3 font-bold text-slate-900">
                        <div>{row.namaBarang}</div>
                        {row.editedBy && (
                          <div className="mt-1 rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-bold text-sky-900 border border-sky-200">
                            <span className="font-extrabold">SUDAH DIEDIT</span> · oleh{' '}
                            {row.editedBy} ({row.editedAt})
                            {row.editReason && (
                              <div className="text-[10px] font-medium text-sky-800">
                                Alasan: {row.editReason}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="font-num px-3.5 py-3 text-right font-bold text-slate-700">
                        {row.stokAwal}
                      </td>
                      <td className="font-num px-3.5 py-3 text-right">
                        <div className="font-extrabold text-slate-900">
                          {row.hasilTotal}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          B:{row.hasilBaik} / K:{row.hasilKurang} / G:{row.hasilBuruk}
                        </div>
                      </td>
                      <td
                        className={`font-num px-3.5 py-3 text-right font-extrabold ${
                          isBalance ? 'text-[#478A16]' : 'text-red-700'
                        }`}
                      >
                        {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                      </td>
                      <td className="px-3.5 py-3 text-center">
                        {isBalance ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF7E2] px-2.5 py-1 text-xs font-extrabold text-[#2B5B0C]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#478A16]" />
                            <span>BALANCE</span>
                          </span>
                        ) : (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-2.5 py-1 text-xs font-extrabold text-red-800">
                              <XCircle className="h-3.5 w-3.5 text-red-600" />
                              <span>TIDAK BALANCE</span>
                            </span>
                            <span className="text-[11px] font-bold text-red-700">
                              {row.keterangan} (
                              {row.selisih > 0 ? `+${row.selisih}` : row.selisih})
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-xs">
                        <div className="flex flex-wrap gap-1 font-bold">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              row.bersih === 'Ya'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            Bersih: {row.bersih}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              row.rapi === 'Ya'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            Rapi: {row.rapi}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              row.dilarang === 'Aman'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            Dilarang: {row.dilarang}
                          </span>
                        </div>
                        {row.catatan && (
                          <div className="mt-1 text-[11px] text-slate-600">
                            Catatan: {row.catatan}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-center">
                        {!isBalance && onAdminEditBalanceRow ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-red-400 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-800 hover:bg-red-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>EDIT</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-400">
                            -
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL EDIT ADMIN UNTUK DATA TIDAK BALANCE */}
      {editingRow && (
        <div
          onClick={() => !savingEdit && setEditingRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-xl overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#2B5B0C] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  Edit Hasil Cek Tidak Balance (Admin)
                </h3>
                <p className="text-xs text-emerald-100">
                  {editingRow.ruangan} · {editingRow.namaBarang} ({editingRow.tanggal})
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRow(null)}
                className="rounded-lg p-1 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[82vh] space-y-4 overflow-y-auto p-5 text-sm">
              {/* Info Stok Awal (Read Only) */}
              <div className="rounded-2xl border border-slate-200 bg-[#F7F9F4] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-600">Stok Awal (Read-Only):</span>{' '}
                    <span className="font-num text-base font-extrabold text-slate-900">
                      {editingRow.stokAwal}
                    </span>
                  </div>
                  <div className="text-right font-semibold text-slate-500">
                    Nama PJ Awal: <strong>{editingRow.namaPJ}</strong>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Stok Awal tidak bisa diubah di sini. Untuk mengubah Stok Awal, gunakan menu Data Per Kamar / Inventaris Global.
                </p>
              </div>

              {/* Hasil Cek Kondisi */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-[#7EC226]/40 bg-[#EEF7E2]/60 p-2.5">
                  <label className="block text-xs font-extrabold text-[#2B5B0C]">
                    Hasil Cek Baik
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editBaik}
                    onChange={(e) => setEditBaik(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-[#478A16]/30 bg-white px-3 text-base font-extrabold text-[#2B5B0C]"
                  />
                </div>
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-2.5">
                  <label className="block text-xs font-extrabold text-amber-900">
                    Kurang Baik
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editKurang}
                    onChange={(e) => setEditKurang(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-amber-300 bg-white px-3 text-base font-extrabold text-amber-900"
                  />
                </div>
                <div className="rounded-2xl border border-red-300 bg-red-50 p-2.5">
                  <label className="block text-xs font-extrabold text-red-900">
                    Perlu Diganti
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editBuruk}
                    onChange={(e) => setEditBuruk(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[42px] w-full rounded-xl border border-red-300 bg-white px-3 text-base font-extrabold text-red-900"
                  />
                </div>
              </div>

              {/* Preview Hitungan Baru */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#478A16]/25 bg-white px-4 py-2.5 text-xs">
                <div>
                  Total Hasil Cek Baru:{' '}
                  <strong className="font-num text-sm text-[#2B5B0C]">
                    {editPreviewTotal}
                  </strong>
                </div>
                <div>
                  Selisih Baru:{' '}
                  <strong
                    className={`font-num text-sm ${
                      editPreviewSelisih === 0 ? 'text-[#478A16]' : 'text-red-700'
                    }`}
                  >
                    {editPreviewSelisih > 0 ? `+${editPreviewSelisih}` : editPreviewSelisih}
                  </strong>
                </div>
                <div>
                  Status Baru:{' '}
                  <span
                    className={`rounded-md px-2 py-0.5 font-extrabold ${
                      editPreviewSelisih === 0
                        ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {editPreviewSelisih === 0 ? 'BALANCE' : 'TIDAK BALANCE'} ({editPreviewKet})
                  </span>
                </div>
              </div>

              {/* Kondisi Kamar */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block font-extrabold text-slate-700">
                    Kamar Bersih?
                  </label>
                  <select
                    value={editBersih}
                    onChange={(e) => setEditBersih(e.target.value as 'Ya' | 'Belum')}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-2.5 font-bold"
                  >
                    <option value="Ya">Ya</option>
                    <option value="Belum">Belum</option>
                  </select>
                </div>
                <div>
                  <label className="block font-extrabold text-slate-700">
                    Kamar Rapi?
                  </label>
                  <select
                    value={editRapi}
                    onChange={(e) => setEditRapi(e.target.value as 'Ya' | 'Belum')}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-2.5 font-bold"
                  >
                    <option value="Ya">Ya</option>
                    <option value="Belum">Belum</option>
                  </select>
                </div>
                <div>
                  <label className="block font-extrabold text-slate-700">
                    Barang Dilarang?
                  </label>
                  <select
                    value={editDilarang}
                    onChange={(e) => setEditDilarang(e.target.value as 'Aman' | 'Ada')}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-2.5 font-bold"
                  >
                    <option value="Aman">Aman</option>
                    <option value="Ada">Ada</option>
                  </select>
                </div>
              </div>

              {/* Catatan Temuan */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Catatan Temuan Kamar
                </label>
                <textarea
                  rows={2}
                  value={editCatatan}
                  onChange={(e) => setEditCatatan(e.target.value)}
                  placeholder="Catatan kondisi kamar jika ada temuan..."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#478A16] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Alasan Edit Wajib + Info Diedit Oleh */}
              <div>
                <label className="block text-xs font-extrabold text-red-700">
                  Alasan Edit * (Wajib Diisi)
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Contoh: Koreksi salah hitung saat cek lapangan..."
                  className="mt-1 min-h-[42px] w-full rounded-xl border-2 border-red-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-[#478A16] focus:outline-none"
                />
                <div className="mt-1 text-[11px] font-semibold text-slate-500">
                  Akan dicatat sebagai: <strong>Diedit oleh {activeUserName}</strong> ({formatDateTimeNowWib()}). Baris lama akan diperbarui tanpa duplikasi.
                </div>
              </div>

              {editError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-extrabold text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingRow(null)}
                  className="min-h-[46px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-700"
                >
                  BATAL
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={handleSaveAdminEdit}
                  className="min-h-[46px] flex-1 rounded-2xl bg-[#478A16] text-sm font-extrabold text-white hover:bg-[#2B5B0C] disabled:opacity-60"
                >
                  {savingEdit ? 'MENYIMPAN...' : 'SIMPAN PERUBAHAN'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RINCIAN PER KAMAR */}
      {detailRoom && (
        <div
          onClick={() => setDetailRoom(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-[#478A16] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#478A16] px-5 py-4 text-white">
              <h3 className="text-base font-extrabold">
                Rincian Pengecekan Kamar: {detailRoom}
              </h3>
              <button type="button" onClick={() => setDetailRoom(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-5">
              {detailRows.length === 0 ? (
                <p className="py-6 text-center text-sm font-semibold text-slate-600">
                  Belum ada catatan pengecekan untuk {detailRoom} sesuai filter aktif.
                </p>
              ) : (
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F7F9F4] font-extrabold text-slate-700">
                      <th className="px-3 py-2">Tanggal / PJ</th>
                      <th className="px-3 py-2">Barang</th>
                      <th className="px-3 py-2 text-right">Awal</th>
                      <th className="px-3 py-2 text-right">Cek</th>
                      <th className="px-3 py-2 text-right">Selisih</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailRows.map((d) => (
                      <tr key={d.id}>
                        <td className="px-3 py-2 text-xs">
                          <div className="font-num font-bold">{d.tanggal}</div>
                          <div className="text-slate-600">{d.namaPJ}</div>
                        </td>
                        <td className="px-3 py-2 font-bold">{d.namaBarang}</td>
                        <td className="font-num px-3 py-2 text-right">
                          {d.stokAwal}
                        </td>
                        <td className="font-num px-3 py-2 text-right font-bold">
                          {d.hasilTotal}
                        </td>
                        <td className="font-num px-3 py-2 text-right font-bold">
                          {d.selisih > 0 ? `+${d.selisih}` : d.selisih}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                              d.statusBalance === 'BALANCE'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {d.statusBalance}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
