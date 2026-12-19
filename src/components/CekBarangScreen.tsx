import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ClipboardCheck,
  Download,
  Printer,
  Search,
} from 'lucide-react';
import { InventarisItem, RoomGICheck } from '../types';
import {
  buildCekBarangRecapRows,
  CekKeterangan,
} from '../utils/inventoryHelpers';
import { exportCekBarangXlsx } from '../utils/dataTransfer';
import { printPdfReport } from '../utils/pdfReport';

interface CekBarangScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  isAdmin: boolean;
  embedded?: boolean;
  onBack: () => void;
}

export const CekBarangScreen: React.FC<CekBarangScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  embedded = false,
  onBack,
}) => {
  const [search, setSearch] = useState('');
  const [filterRoom, setFilterRoom] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterPj, setFilterPj] = useState('');
  const [filterKet, setFilterKet] = useState<'Semua' | CekKeterangan>('Semua');

  const allRows = useMemo(
    () => buildCekBarangRecapRows(roomChecks, inventaris),
    [roomChecks, inventaris]
  );

  const pjList = useMemo(() => {
    const set = new Set<string>();
    allRows.forEach((r) => {
      if (r.namaPJ && r.namaPJ !== '-') set.add(r.namaPJ);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) => {
      if (filterRoom && r.ruangan.toLowerCase() !== filterRoom.toLowerCase()) {
        return false;
      }
      if (filterDate && r.tanggal !== filterDate) return false;
      if (filterPj && r.namaPJ.toLowerCase() !== filterPj.toLowerCase()) {
        return false;
      }
      if (filterKet !== 'Semua' && r.keterangan !== filterKet) return false;
      if (
        q &&
        !r.namaBarang.toLowerCase().includes(q) &&
        !r.ruangan.toLowerCase().includes(q) &&
        !r.namaPJ.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allRows, filterRoom, filterDate, filterPj, filterKet, search]);

  const counts = useMemo(() => {
    return {
      total: filteredRows.length,
      sama: filteredRows.filter((r) => r.keterangan === 'Sama').length,
      hilang: filteredRows.filter((r) => r.keterangan === 'Hilang').length,
      rusak: filteredRows.filter((r) => r.keterangan === 'Rusak').length,
      bertambah: filteredRows.filter((r) => r.keterangan === 'Bertambah').length,
    };
  }, [filteredRows]);

  const handleExportPdf = () => {
    printPdfReport({
      title: 'REKAP MENU CEK BARANG PER RUANGAN',
      subtitle: `Ruangan: ${filterRoom || 'Semua'} | Tanggal: ${
        filterDate || 'Semua Tanggal'
      }`,
      summaryCards: [
        { label: 'Total Item Dicek', value: String(counts.total) },
        { label: 'Sama', value: String(counts.sama) },
        { label: 'Hilang', value: String(counts.hilang) },
        { label: 'Rusak / Bertambah', value: `${counts.rusak} / ${counts.bertambah}` },
      ],
      columns: [
        { label: 'Tanggal' },
        { label: 'Nama PJ' },
        { label: 'Ruangan' },
        { label: 'Nama Barang' },
        { label: 'Stok Awal', align: 'right' },
        { label: 'Baik', align: 'right' },
        { label: 'Kurang Baik', align: 'right' },
        { label: 'Perlu Diganti', align: 'right' },
        { label: 'Selisih', align: 'right' },
        { label: 'Keterangan' },
        { label: 'Kondisi Kamar' },
        { label: 'Catatan' },
      ],
      rows: filteredRows.map((r) => [
        r.tanggal,
        r.namaPJ,
        r.ruangan,
        r.namaBarang,
        r.stokAwal,
        r.hasilBaik,
        r.hasilKurang,
        r.hasilBuruk,
        r.selisih > 0 ? `+${r.selisih}` : r.selisih,
        r.keterangan,
        `B:${r.bersih} | R:${r.rapi} | L:${r.dilarang}`,
        r.catatan || '-',
      ]),
    });
  };

  return (
    <div className="space-y-5">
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
              <ClipboardCheck className="h-5 w-5 text-[#478A16]" />
              <span>Rekap Cek Barang Per Kamar</span>
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Rekap perbandingan Stok Awal dengan Hasil Cek kondisi barang per kamar, kondisi kebersihan kamar, dan catatan temuan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportCekBarangXlsx(filteredRows)}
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
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Keterangan */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-bold text-slate-500">Total Rekap</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-slate-900">
            {counts.total}
          </div>
        </div>
        <div className="rounded-2xl border border-[#7EC226]/30 bg-[#EEF7E2]/70 p-3.5">
          <div className="text-xs font-bold text-[#2B5B0C]">Sama</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-[#478A16]">
            {counts.sama}
          </div>
        </div>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-3.5">
          <div className="text-xs font-bold text-red-800">Hilang</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-red-700">
            {counts.hilang}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <div className="text-xs font-bold text-amber-800">Rusak</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-amber-800">
            {counts.rusak}
          </div>
        </div>
        <div className="rounded-2xl border border-blue-300 bg-blue-50 p-3.5">
          <div className="text-xs font-bold text-blue-800">Bertambah</div>
          <div className="font-num mt-1 text-2xl font-extrabold text-blue-700">
            {counts.bertambah}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-2.5 rounded-3xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari barang / PJ..."
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F7F9F4] pl-9 pr-3 text-sm font-semibold"
          />
        </div>

        <input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold"
        />

        <select
          value={filterRoom}
          onChange={(e) => setFilterRoom(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold"
        >
          <option value="">Semua Ruangan</option>
          {rooms.map((rm) => (
            <option key={rm} value={rm}>
              {rm}
            </option>
          ))}
        </select>

        <select
          value={filterPj}
          onChange={(e) => setFilterPj(e.target.value)}
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold"
        >
          <option value="">Semua Nama PJ</option>
          {pjList.map((pj) => (
            <option key={pj} value={pj}>
              {pj}
            </option>
          ))}
        </select>

        <select
          value={filterKet}
          onChange={(e) =>
            setFilterKet(e.target.value as 'Semua' | CekKeterangan)
          }
          className="min-h-[42px] rounded-xl border border-slate-300 bg-[#F7F9F4] px-3 text-sm font-bold"
        >
          <option value="Semua">Semua Keterangan</option>
          <option value="Sama">Sama</option>
          <option value="Hilang">Hilang</option>
          <option value="Rusak">Rusak</option>
          <option value="Bertambah">Bertambah</option>
        </select>
      </div>

      {/* Tabel Cek Barang */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#478A16] text-xs font-extrabold uppercase text-white">
                <th className="px-3.5 py-3.5">Tanggal / PJ</th>
                <th className="px-3.5 py-3.5">Ruangan</th>
                <th className="px-3.5 py-3.5">Nama Barang</th>
                <th className="px-3.5 py-3.5 text-right">Stok Awal</th>
                <th className="px-3.5 py-3.5 text-right">Baik</th>
                <th className="px-3.5 py-3.5 text-right">Kurang Baik</th>
                <th className="px-3.5 py-3.5 text-right">Perlu Diganti</th>
                <th className="px-3.5 py-3.5 text-right">Selisih</th>
                <th className="px-3.5 py-3.5 text-center">Keterangan</th>
                <th className="px-3.5 py-3.5">Kondisi Kamar &amp; Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-10 text-center text-sm font-semibold text-slate-500"
                  >
                    Belum ada data hasil cek kamar. Silakan lakukan cek di Tab Cek Kamar.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F7F9F4]">
                    <td className="px-3.5 py-3 text-xs">
                      <div className="font-num font-bold text-slate-900">
                        {row.tanggal}
                      </div>
                      <div className="font-semibold text-[#2B5B0C]">
                        PJ: {row.namaPJ}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 font-bold text-[#2B5B0C]">
                      {row.ruangan}
                    </td>
                    <td className="px-3.5 py-3 font-bold text-slate-900">
                      <div>{row.namaBarang}</div>
                      {row.editedBy && (
                        <span className="mt-0.5 inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-900">
                          SUDAH DIEDIT ({row.editedBy})
                        </span>
                      )}
                    </td>
                    <td className="font-num px-3.5 py-3 text-right font-bold text-slate-700">
                      {row.stokAwal}
                    </td>
                    <td className="font-num px-3.5 py-3 text-right font-extrabold text-[#478A16]">
                      {row.hasilBaik}
                    </td>
                    <td className="font-num px-3.5 py-3 text-right font-extrabold text-amber-700">
                      {row.hasilKurang}
                    </td>
                    <td className="font-num px-3.5 py-3 text-right font-extrabold text-red-700">
                      {row.hasilBuruk}
                    </td>
                    <td
                      className={`font-num px-3.5 py-3 text-right font-extrabold ${
                        row.selisih === 0
                          ? 'text-[#478A16]'
                          : row.selisih > 0
                          ? 'text-blue-700'
                          : 'text-red-700'
                      }`}
                    >
                      {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                    </td>
                    <td className="px-3.5 py-3 text-center">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                          row.keterangan === 'Sama'
                            ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                            : row.keterangan === 'Bertambah'
                            ? 'bg-blue-100 text-blue-800'
                            : row.keterangan === 'Rusak'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {row.keterangan}
                      </span>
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
