import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Printer,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  InventarisItem,
  PengajuanItem,
  RoomGICheck,
} from '../types';
import {
  AdminEditBalancePayload,
  buildCekBarangRecapRows,
  buildWeeklyDiscrepancies,
  CekBarangRecapRow,
  computeEffectiveRoomItems,
  computeGlobalInventory,
  determineCekKeterangan,
  formatDateTimeNowWib,
  formatPengajuanStatusLabel,
} from '../utils/inventoryHelpers';
import {
  exportBalanceXlsx,
  exportCekBarangXlsx,
  exportDataPerKamarXlsx,
  exportInventarisGlobalXlsx,
} from '../utils/dataTransfer';
import { printPdfReport } from '../utils/pdfReport';
import { formatRupiah, todayISO } from '../services/storageService';

type LaporanDataset = 'balance' | 'per_kamar' | 'global' | 'pengajuan';

type PeriodMode = 'all' | 'date' | 'week' | 'month' | 'year';

interface LaporanScreenProps {
  rooms: string[];
  inventaris: InventarisItem[];
  roomChecks: RoomGICheck[];
  pengajuan: PengajuanItem[];
  isAdmin: boolean;
  activeUserName?: string;
  embedded?: boolean;
  onBack: () => void;
  onAdminEditBalanceRow?: (
    payload: AdminEditBalancePayload
  ) => Promise<{ ok: boolean; error?: string }>;
}

function getWeekBounds(anchorDate: string): { start: string; end: string } {
  const d = new Date(`${anchorDate || todayISO()}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    const t = todayISO();
    return { start: t, end: t };
  }
  const start = new Date(d);
  start.setDate(d.getDate() - 6);
  return {
    start: start.toISOString().slice(0, 10),
    end: d.toISOString().slice(0, 10),
  };
}

export const LaporanScreen: React.FC<LaporanScreenProps> = ({
  rooms,
  inventaris,
  roomChecks,
  pengajuan,
  isAdmin,
  activeUserName = 'Admin',
  embedded = false,
  onBack,
  onAdminEditBalanceRow,
}) => {
  const [dataset, setDataset] = useState<LaporanDataset>('balance');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('all');
  const [filterDate, setFilterDate] = useState<string>(todayISO());
  const [filterMonth, setFilterMonth] = useState<string>(todayISO().slice(0, 7));
  const [filterYear, setFilterYear] = useState<string>(todayISO().slice(0, 4));
  const [filterRoom, setFilterRoom] = useState<string>('');
  const [filterPj, setFilterPj] = useState<string>('');
  const [filterBalanceStatus, setFilterBalanceStatus] = useState<
    'Semua' | 'BALANCE' | 'TIDAK BALANCE'
  >('Semua');
  const [search, setSearch] = useState<string>('');

  // Modal Edit Koreksi TIDAK BALANCE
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

  const weekBounds = useMemo(() => getWeekBounds(filterDate), [filterDate]);

  const matchesPeriod = (dateStr: string): boolean => {
    if (periodMode === 'all') return true;
    if (!dateStr) return false;
    if (periodMode === 'date') return dateStr === filterDate;
    if (periodMode === 'week') {
      return dateStr >= weekBounds.start && dateStr <= weekBounds.end;
    }
    if (periodMode === 'month') return dateStr.startsWith(filterMonth);
    if (periodMode === 'year') return dateStr.startsWith(filterYear);
    return true;
  };

  // Master Data Awal seluruh kamar
  const effectiveRoomItems = useMemo(() => {
    const upTo =
      periodMode === 'date' || periodMode === 'week'
        ? filterDate
        : periodMode === 'month' && filterMonth
          ? `${filterMonth}-31`
          : periodMode === 'year' && filterYear
            ? `${filterYear}-12-31`
            : undefined;
    return computeEffectiveRoomItems(inventaris, [], upTo);
  }, [inventaris, periodMode, filterDate, filterMonth, filterYear]);

  const filteredRoomItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveRoomItems.filter((it) => {
      if (filterRoom && it.ruangan.toLowerCase() !== filterRoom.toLowerCase()) {
        return false;
      }
      if (
        q &&
        !it.namaBarang.toLowerCase().includes(q) &&
        !it.ruangan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [effectiveRoomItems, filterRoom, search]);

  const globalRows = useMemo(() => {
    const base = computeGlobalInventory(filteredRoomItems);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((g) => g.namaBarang.toLowerCase().includes(q));
  }, [filteredRoomItems, search]);

  const allCekRows = useMemo(
    () => buildCekBarangRecapRows(roomChecks, inventaris),
    [roomChecks, inventaris]
  );

  const pjOptions = useMemo(() => {
    const s = new Set<string>();
    allCekRows.forEach((r) => {
      if (r.namaPJ && r.namaPJ !== '-') s.add(r.namaPJ);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allCekRows]);

  const filteredCekRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCekRows.filter((r) => {
      if (filterRoom && r.ruangan.toLowerCase() !== filterRoom.toLowerCase()) {
        return false;
      }
      if (filterPj && r.namaPJ.toLowerCase() !== filterPj.toLowerCase()) {
        return false;
      }
      if (
        filterBalanceStatus !== 'Semua' &&
        r.statusBalance !== filterBalanceStatus
      ) {
        return false;
      }
      if (!matchesPeriod(r.tanggal)) return false;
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
  }, [
    allCekRows,
    filterRoom,
    filterPj,
    filterBalanceStatus,
    periodMode,
    filterDate,
    filterMonth,
    filterYear,
    weekBounds,
    search,
  ]);

  const balanceSummary = useMemo(() => {
    const bal = filteredCekRows.filter((r) => r.statusBalance === 'BALANCE').length;
    const unbal = filteredCekRows.length - bal;
    const rusak = filteredCekRows.filter((r) => r.hasilBuruk > 0).length;
    return { total: filteredCekRows.length, bal, unbal, rusak };
  }, [filteredCekRows]);

  const allDiscrepancies = useMemo(
    () => buildWeeklyDiscrepancies(roomChecks, inventaris),
    [roomChecks, inventaris]
  );

  const filteredDiscrepancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDiscrepancies.filter((d) => {
      if (filterRoom && d.kamar.toLowerCase() !== filterRoom.toLowerCase()) {
        return false;
      }
      if (filterPj && d.namaStaff.toLowerCase() !== filterPj.toLowerCase()) {
        return false;
      }
      if (!matchesPeriod(d.tanggal)) return false;
      if (
        q &&
        !d.namaBarang.toLowerCase().includes(q) &&
        !d.kamar.toLowerCase().includes(q) &&
        !d.namaStaff.toLowerCase().includes(q) &&
        !d.selisihText.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    allDiscrepancies,
    filterRoom,
    filterPj,
    periodMode,
    filterDate,
    filterMonth,
    filterYear,
    weekBounds,
    search,
  ]);

  const lockedCheckIds = useMemo(() => {
    const set = new Set<string>();
    roomChecks.forEach((chk) => {
      if (chk.locked || chk.approvalStatus === 'approved') set.add(chk.id);
    });
    return set;
  }, [roomChecks]);

  const filteredPengajuan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pengajuan.filter((p) => {
      if (!matchesPeriod(p.tanggal)) return false;
      if (
        q &&
        !p.namaBarang.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [pengajuan, periodMode, filterDate, filterMonth, filterYear, weekBounds, search]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-12 w-12 text-red-600" />
        <h2 className="mt-3 text-xl font-extrabold text-red-700">
          Akses Ditolak, Hanya untuk Admin.
        </h2>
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

  const periodLabel =
    periodMode === 'all'
      ? 'Semua Periode'
      : periodMode === 'date'
        ? `Harian: ${filterDate}`
        : periodMode === 'week'
          ? `Mingguan: ${weekBounds.start} s/d ${weekBounds.end}`
          : periodMode === 'month'
            ? `Bulanan: ${filterMonth}`
            : `Tahunan: ${filterYear}`;
  const roomLabel = filterRoom || 'Semua Ruangan';

  const handleOpenEdit = (row: CekBarangRecapRow) => {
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

  const handleSaveEdit = async () => {
    if (!editingRow || !onAdminEditBalanceRow) return;
    if (!editReason.trim()) {
      setEditError('Alasan koreksi wajib diisi.');
      return;
    }
    setSavingEdit(true);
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
      editedBy: activeUserName,
      editedAt: formatDateTimeNowWib(),
      editReason: editReason.trim(),
    });
    setSavingEdit(false);
    if (res.ok) setEditingRow(null);
    else setEditError(res.error || 'Gagal menyimpan koreksi.');
  };

  const handleExportExcel = () => {
    if (dataset === 'per_kamar') {
      exportDataPerKamarXlsx(
        filteredRoomItems.map((it) => ({
          ruangan: it.ruangan,
          namaBarang: it.namaBarang,
          baik: it.baik,
          kurang: it.kurang,
          buruk: it.buruk,
          total: it.total,
        })),
        roomLabel
      );
      return;
    }
    if (dataset === 'global') {
      exportInventarisGlobalXlsx(globalRows);
      return;
    }
    if (dataset === 'balance') {
      exportBalanceXlsx(filteredCekRows);
      exportCekBarangXlsx(filteredCekRows, `Laporan_Cek_Balance_${roomLabel}`);
      if (filteredDiscrepancies.length > 0) {
        const wbDisc = XLSX.utils.book_new();
        const discHeaders = [
          'Tanggal Cek',
          'Kamar',
          'Nama Barang',
          'Data Admin',
          'Data Staff',
          'Selisih',
          'Jenis (Kekurangan / Kelebihan)',
          'Alasan Admin',
          'Nama Staff',
          'Nama Admin',
        ];
        const discRows = filteredDiscrepancies.map((d) => [
          d.tanggal,
          d.kamar,
          d.namaBarang,
          d.masterTotal,
          d.staffTotal,
          d.selisihAbs,
          d.jenis,
          d.approvalNote || '-',
          d.namaStaff,
          d.approvedBy || '-',
        ]);
        const wsDisc = XLSX.utils.aoa_to_sheet([discHeaders, ...discRows]);
        wsDisc['!cols'] = [
          { wch: 12 },
          { wch: 18 },
          { wch: 22 },
          { wch: 12 },
          { wch: 12 },
          { wch: 10 },
          { wch: 24 },
          { wch: 30 },
          { wch: 18 },
          { wch: 18 },
        ];
        XLSX.utils.book_append_sheet(wbDisc, wsDisc, 'Kekurangan & Kelebihan');
        XLSX.writeFile(wbDisc, `Laporan_Kekurangan_Kelebihan_${todayISO()}.xlsx`);
      }
      return;
    }
    // Pengajuan
    const wb = XLSX.utils.book_new();
    const headers = [
      'Tanggal',
      'Ruangan',
      'Nama Pengaju',
      'Nama Barang',
      'Jumlah',
      'Estimasi Harga',
      'Jumlah Harga',
      'Keterangan',
      'Status',
    ];
    const data = filteredPengajuan.map((p) => [
      p.tanggal,
      p.ruangan || '-',
      p.namaPengaju || '-',
      p.namaBarang,
      p.jumlah,
      p.estimasiHarga,
      p.jumlahHarga,
      p.description,
      formatPengajuanStatusLabel(p.status),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 20 },
      { wch: 18 },
      { wch: 26 },
      { wch: 10 },
      { wch: 16 },
      { wch: 16 },
      { wch: 30 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan Pengajuan');
    XLSX.writeFile(wb, `Laporan_Pengajuan_${todayISO()}.xlsx`);
  };

  const handleExportPdf = () => {
    if (dataset === 'per_kamar') {
      const totalUnit = filteredRoomItems.reduce((s, r) => s + r.total, 0);
      const totalBaik = filteredRoomItems.reduce((s, r) => s + r.baik, 0);
      const totalKurang = filteredRoomItems.reduce((s, r) => s + r.kurang, 0);
      const totalBuruk = filteredRoomItems.reduce((s, r) => s + r.buruk, 0);
      printPdfReport({
        title: 'Laporan Inventaris Data Per Kamar',
        subtitle: 'Rekap kondisi barang per ruangan Yayasan Nawasena Arsa Indonesia',
        filterInfo: `${roomLabel} · ${periodLabel}`,
        summaryCards: [
          { label: 'Baris Barang', value: filteredRoomItems.length },
          { label: 'Total Barang', value: totalUnit },
          { label: 'Baik', value: totalBaik },
          { label: 'Kurang Baik', value: totalKurang },
          { label: 'Perlu Diganti', value: totalBuruk },
        ],
        columns: [
          { label: 'Ruangan' },
          { label: 'Nama Barang' },
          { label: 'Baik', align: 'right' },
          { label: 'Kurang Baik', align: 'right' },
          { label: 'Perlu Diganti / Rusak', align: 'right' },
          { label: 'Total', align: 'right' },
        ],
        rows: filteredRoomItems.map((r) => [
          r.ruangan,
          r.namaBarang,
          r.baik,
          r.kurang,
          r.buruk,
          r.total,
        ]),
      });
      return;
    }

    if (dataset === 'global') {
      const totalUnit = globalRows.reduce((s, g) => s + g.totalKeseluruhan, 0);
      printPdfReport({
        title: 'Laporan Inventaris Global Keseluruhan',
        subtitle: 'Penjumlahan otomatis seluruh kamar Yayasan Nawasena Arsa Indonesia',
        filterInfo: `${roomLabel} · ${periodLabel}`,
        summaryCards: [
          { label: 'Jenis Barang', value: globalRows.length },
          { label: 'Total Keseluruhan', value: totalUnit },
        ],
        columns: [
          { label: 'Nama Barang' },
          { label: 'Total Baik', align: 'right' },
          { label: 'Total Kurang Baik', align: 'right' },
          { label: 'Total Perlu Diganti / Rusak', align: 'right' },
          { label: 'Total Keseluruhan', align: 'right' },
        ],
        rows: globalRows.map((g) => [
          g.namaBarang,
          g.totalBaik,
          g.totalKurang,
          g.totalBuruk,
          g.totalKeseluruhan,
        ]),
      });
      return;
    }

    if (dataset === 'balance') {
      const balCount = filteredCekRows.filter(
        (r) => r.statusBalance === 'BALANCE'
      ).length;
      const unbalCount = filteredCekRows.length - balCount;
      printPdfReport({
        title: 'Laporan Mingguan Kekurangan & Kelebihan',
        subtitle:
          'Rekap otomatis perbedaan hasil cek Staff vs Data Admin (TIDAK ACC / Belum Balance)',
        filterInfo: `${roomLabel} · ${periodLabel}`,
        summaryCards: [
          { label: 'Total Item', value: filteredCekRows.length },
          { label: 'BALANCE', value: balCount },
          { label: 'TIDAK BALANCE', value: unbalCount },
          { label: 'Kekurangan / Kelebihan', value: filteredDiscrepancies.length },
        ],
        columns: [
          { label: 'Tanggal Cek' },
          { label: 'Kamar' },
          { label: 'Nama Barang' },
          { label: 'Data Admin', align: 'right' },
          { label: 'Data Staff', align: 'right' },
          { label: 'Selisih', align: 'right' },
          { label: 'Jenis', align: 'center' },
          { label: 'Alasan Admin' },
          { label: 'Nama Staff' },
          { label: 'Nama Admin' },
        ],
        rows:
          filteredDiscrepancies.length > 0
            ? filteredDiscrepancies.map((d) => [
                d.tanggal,
                d.kamar,
                d.namaBarang,
                d.masterTotal,
                d.staffTotal,
                d.selisihAbs,
                d.jenis,
                d.approvalNote || '-',
                d.namaStaff,
                d.approvedBy || '-',
              ])
            : filteredCekRows.map((r) => [
                r.tanggal,
                r.ruangan,
                r.namaBarang,
                r.stokAwal,
                r.hasilTotal,
                Math.abs(r.selisih),
                r.selisih < 0 ? 'Kekurangan' : r.selisih > 0 ? 'Kelebihan' : 'Balance',
                r.editReason || '-',
                r.namaPJ,
                r.editedBy || '-',
              ]),
      });
      return;
    }

    // Pengajuan
    const totalNilai = filteredPengajuan.reduce(
      (s, p) => s + Number(p.jumlahHarga || 0),
      0
    );
    printPdfReport({
      title: 'Laporan Pengajuan Pembelian Barang',
      subtitle: 'Yayasan Nawasena Arsa Indonesia',
      filterInfo: periodLabel,
      summaryCards: [
        { label: 'Total Pengajuan', value: filteredPengajuan.length },
        { label: 'Total Nilai', value: formatRupiah(totalNilai) },
      ],
      columns: [
        { label: 'Tanggal' },
        { label: 'Ruangan' },
        { label: 'Nama Pengaju' },
        { label: 'Nama Barang' },
        { label: 'Jumlah', align: 'right' },
        { label: 'Jumlah Harga', align: 'right' },
        { label: 'Status', align: 'center' },
      ],
      rows: filteredPengajuan.map((p) => [
        p.tanggal,
        p.ruangan || '-',
        p.namaPengaju || '-',
        p.namaBarang,
        p.jumlah,
        formatRupiah(p.jumlahHarga),
        formatPengajuanStatusLabel(p.status),
      ]),
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-3xl border border-[#478A16]/20 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3">
          {!embedded && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F7F9F4] px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-[#EEF7E2]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>
          )}
              <div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-[#478A16]" />
                  <h1 className="text-lg font-extrabold text-[#2B5B0C] sm:text-xl">
                    Laporan &amp; Hasil Pengecekan (Balance)
                  </h1>
                </div>
                <p className="text-xs text-slate-600">
                  Lihat daftar barang &amp; status Balance terlebih dahulu di tabel bawah, lalu cetak PDF atau unduh Excel.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#478A16]/30 bg-[#F7F9F4] px-4 py-2 text-xs font-extrabold text-[#2B5B0C] hover:bg-[#EEF7E2]"
              >
                <Download className="h-4 w-4" />
                <span>Export Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#478A16] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2B5B0C]"
              >
                <Printer className="h-4 w-4" />
                <span>Export PDF / Cetak</span>
              </button>
            </div>
          </div>

      {/* Pilihan Jenis Laporan & Filter */}
      <section className="space-y-3 rounded-3xl border border-[#478A16]/15 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F7F9F4] p-1.5">
          {(
            [
              { id: 'balance', label: 'Hasil Cek & Balance (Lihat Barang)' },
              { id: 'per_kamar', label: 'Data Per Kamar' },
              { id: 'global', label: 'Inventaris Global' },
              { id: 'pengajuan', label: 'List Pengajuan' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDataset(tab.id)}
              className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                dataset === tab.id
                  ? 'bg-[#478A16] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari barang / ruangan / PJ..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F7F9F4] pl-9 pr-3 text-xs font-semibold focus:border-[#478A16] focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          {dataset !== 'pengajuan' && (
            <select
              value={filterRoom}
              onChange={(e) => setFilterRoom(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
            >
              <option value="">Semua Ruangan ({rooms.length})</option>
              {rooms.map((rm) => (
                <option key={rm} value={rm}>
                  {rm}
                </option>
              ))}
            </select>
          )}

          {dataset === 'balance' && (
            <>
              <select
                value={filterPj}
                onChange={(e) => setFilterPj(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
              >
                <option value="">Semua Nama PJ</option>
                {pjOptions.map((pj) => (
                  <option key={pj} value={pj}>
                    {pj}
                  </option>
                ))}
              </select>

              <select
                value={filterBalanceStatus}
                onChange={(e) =>
                  setFilterBalanceStatus(
                    e.target.value as 'Semua' | 'BALANCE' | 'TIDAK BALANCE'
                  )
                }
                className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
              >
                <option value="Semua">Semua Status Balance</option>
                <option value="BALANCE">BALANCE Saja</option>
                <option value="TIDAK BALANCE">TIDAK BALANCE Saja</option>
              </select>
            </>
          )}

          <select
            value={periodMode}
            onChange={(e) => setPeriodMode(e.target.value as PeriodMode)}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
          >
            <option value="all">Semua Periode</option>
            <option value="date">Harian (Per Tanggal)</option>
            <option value="week">Mingguan (7 Hari Terakhir)</option>
            <option value="month">Bulanan</option>
            <option value="year">Tahunan</option>
          </select>

          {(periodMode === 'date' || periodMode === 'week') && (
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="font-num min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
            />
          )}

          {periodMode === 'month' && (
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="font-num min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
            />
          )}

          {periodMode === 'year' && (
            <input
              type="number"
              min={2020}
              max={2099}
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              placeholder="Tahun (YYYY)"
              className="font-num min-h-[42px] rounded-xl border border-slate-200 bg-[#F7F9F4] px-3 text-xs font-bold text-slate-800 sm:text-sm"
            />
          )}
        </div>
      </section>

      {/* Preview Tabel Laporan */}
      <section className="overflow-hidden rounded-3xl border border-[#478A16]/20 bg-white shadow-xs">
        {dataset === 'per_kamar' && (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#478A16] text-white">
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Ruangan</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Nama Barang</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Baik</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Kurang Baik</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Perlu Diganti / Rusak</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredRoomItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm font-bold text-slate-500">
                      Belum ada data barang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredRoomItems.map((it, idx) => (
                    <tr
                      key={it.id}
                      className={`border-t border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'}`}
                    >
                      <td className="px-3 py-2.5 font-bold text-[#2B5B0C]">{it.ruangan}</td>
                      <td className="px-3 py-2.5 font-extrabold text-slate-900">{it.namaBarang}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-[#478A16]">{it.baik}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-amber-800">{it.kurang}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-red-700">{it.buruk}</td>
                      <td className="font-num px-3 py-2.5 text-right font-extrabold text-slate-900">{it.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {dataset === 'global' && (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#478A16] text-white">
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Nama Barang</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total Baik</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total Kurang Baik</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total Perlu Diganti</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total Keseluruhan</th>
                </tr>
              </thead>
              <tbody>
                {globalRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm font-bold text-slate-500">
                      Belum ada data inventaris global sesuai filter.
                    </td>
                  </tr>
                ) : (
                  globalRows.map((g, idx) => (
                    <tr
                      key={g.namaBarang}
                      className={`border-t border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'}`}
                    >
                      <td className="px-3 py-2.5 font-extrabold text-slate-900">{g.namaBarang}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-[#478A16]">{g.totalBaik}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-amber-800">{g.totalKurang}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-red-700">{g.totalBuruk}</td>
                      <td className="font-num px-3 py-2.5 text-right font-extrabold text-[#2B5B0C]">{g.totalKeseluruhan}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {dataset === 'balance' && (
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#478A16]/20 bg-[#F7F9F4] p-3">
                <div className="text-[11px] font-bold text-slate-600">
                  Total Barang Dicek
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-[#2B5B0C]">
                  {balanceSummary.total}
                </div>
              </div>
              <div className="rounded-2xl border border-[#7EC226]/30 bg-[#EEF7E2]/70 p-3">
                <div className="text-[11px] font-bold text-[#2B5B0C]">BALANCE</div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-[#478A16]">
                  {balanceSummary.bal}
                </div>
              </div>
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3">
                <div className="text-[11px] font-bold text-red-800">
                  TIDAK BALANCE
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-red-700">
                  {balanceSummary.unbal}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <div className="text-[11px] font-bold text-amber-900">
                  Selisih Admin vs Staff
                </div>
                <div className="font-num mt-0.5 text-xl font-extrabold text-amber-800">
                  {filteredDiscrepancies.length}
                </div>
              </div>
            </div>

            {/* LAPORAN KEKURANGAN / KELEBIHAN (OTOMATIS MASUK LAPORAN MINGGUAN) */}
            <div className="rounded-2xl border-2 border-[#8A22A7]/30 bg-[#F5EDFD]/60 p-3.5 sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#681882]">
                    Laporan Kekurangan &amp; Kelebihan (Mingguan)
                  </h3>
                  <p className="text-[11px] font-medium text-slate-600">
                    Data Staff &lt; Data Admin = <strong>Kekurangan</strong> · Data Staff &gt; Data Admin = <strong>Kelebihan</strong>. Data yang TIDAK ACC tidak masuk Inventaris Global.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold">
                  <span className="font-num rounded-xl bg-red-100 px-2.5 py-1 text-red-800">
                    Kekurangan: {filteredDiscrepancies.filter((d) => d.jenis === 'Kekurangan').length}
                  </span>
                  <span className="font-num rounded-xl bg-blue-100 px-2.5 py-1 text-blue-800">
                    Kelebihan: {filteredDiscrepancies.filter((d) => d.jenis === 'Kelebihan').length}
                  </span>
                </div>
              </div>

              {filteredDiscrepancies.length === 0 ? (
                <div className="rounded-xl border border-[#478A16]/20 bg-white px-3 py-3 text-xs font-bold text-[#2B5B0C]">
                  Tidak ada Kekurangan atau Kelebihan antara Data Admin dan Data Staff pada periode ini.
                </div>
              ) : (
                <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-[#681882] text-white">
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Tanggal Cek</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Kamar</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Nama Barang</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5 text-right">Data Admin</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5 text-right">Data Staff</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5 text-right">Selisih</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5 text-center">Jenis</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Alasan Admin</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Nama Staff</th>
                        <th className="sticky top-0 bg-[#681882] px-3 py-2.5">Nama Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDiscrepancies.map((d) => (
                        <tr key={d.id} className="hover:bg-[#F7F9F4]">
                          <td className="font-num px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                            {d.tanggal}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-[#2B5B0C]">
                            {d.kamar}
                          </td>
                          <td className="px-3 py-2.5 font-extrabold text-slate-900">
                            {d.namaBarang}
                          </td>
                          <td className="font-num px-3 py-2.5 text-right font-bold text-slate-900">
                            {d.masterTotal}
                          </td>
                          <td className="font-num px-3 py-2.5 text-right font-bold text-slate-900">
                            {d.staffTotal}
                          </td>
                          <td className="font-num px-3 py-2.5 text-right font-extrabold text-red-700">
                            {d.selisihAbs}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold ${
                                d.jenis === 'Kekurangan'
                                  ? 'bg-red-100 text-red-800'
                                  : d.jenis === 'Kelebihan'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-[#F5EDFD] text-[#681882]'
                              }`}
                            >
                              {d.jenis}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-700 max-w-[220px]">
                            {d.approvalNote || (
                              <span className="italic text-slate-400">
                                {d.approvalStatus === 'rejected'
                                  ? 'Tidak ACC'
                                  : 'Menunggu verifikasi Admin'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-800">
                            {d.namaStaff}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#2B5B0C]">
                            {d.approvedBy || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="max-h-[60vh] overflow-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#478A16] text-white">
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">
                      Tanggal &amp; PJ
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">
                      Ruangan
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">
                      Nama Barang
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">
                      Stok Awal
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-center">
                      Hasil Cek (B / K / R)
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">
                      Selisih
                    </th>
                    <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-center">
                      Status Balance
                    </th>
                    {onAdminEditBalanceRow && (
                      <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-center">
                        Koreksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredCekRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={onAdminEditBalanceRow ? 8 : 7}
                        className="px-4 py-10 text-center text-sm font-bold text-slate-500"
                      >
                        Belum ada riwayat cek barang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredCekRows.map((r, idx) => (
                      <tr
                        key={r.id}
                        className={`border-t border-slate-200 ${
                          idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-num font-bold text-slate-900">
                            {r.tanggal}
                          </div>
                          <div className="text-[11px] font-semibold text-[#478A16]">
                            {r.namaPJ}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-800">
                          {r.ruangan}
                        </td>
                        <td className="px-3 py-2.5 font-extrabold text-slate-900">
                          {r.namaBarang}
                        </td>
                        <td className="font-num px-3 py-2.5 text-right font-bold text-slate-700">
                          {r.stokAwal}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="font-num font-extrabold text-slate-900">
                            Total: {r.hasilTotal}
                          </div>
                          <div className="font-num text-[11px] font-semibold text-slate-500">
                            B:{r.hasilBaik} · K:{r.hasilKurang} · R:{r.hasilBuruk}
                          </div>
                        </td>
                        <td
                          className={`font-num px-3 py-2.5 text-right font-extrabold ${
                            r.selisih === 0
                              ? 'text-[#478A16]'
                              : r.selisih > 0
                              ? 'text-blue-700'
                              : 'text-red-700'
                          }`}
                        >
                          {r.selisih > 0 ? `+${r.selisih}` : r.selisih}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                              r.statusBalance === 'BALANCE'
                                ? 'bg-[#EEF7E2] text-[#2B5B0C]'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {r.statusBalance === 'BALANCE' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {r.statusBalance}
                          </span>
                          <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                            {r.keterangan}
                          </div>
                        </td>
                        {onAdminEditBalanceRow && (
                          <td className="px-3 py-2.5 text-center">
                            {lockedCheckIds.has(r.checkId) ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-[#EEF7E2] px-2.5 py-1 text-[11px] font-extrabold text-[#2B5B0C]">
                                <Lock className="h-3 w-3" />
                                <span>Terkunci</span>
                              </span>
                            ) : r.statusBalance === 'TIDAK BALANCE' ? (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(r)}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Koreksi</span>
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-400">
                                -
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {dataset === 'pengajuan' && (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#478A16] text-white">
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Tanggal</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Ruangan / Pengaju</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5">Nama Barang</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Jumlah</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-right">Total Harga</th>
                  <th className="sticky top-0 bg-[#478A16] px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPengajuan.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm font-bold text-slate-500">
                      Belum ada data pengajuan sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredPengajuan.map((p, idx) => (
                    <tr
                      key={p.id}
                      className={`border-t border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F7F9F4]'}`}
                    >
                      <td className="font-num px-3 py-2.5 text-slate-700">{p.tanggal}</td>
                      <td className="px-3 py-2.5 text-xs">
                        <div className="font-bold text-[#2B5B0C]">{p.ruangan || '-'}</div>
                        <div className="text-slate-500">{p.namaPengaju || '-'}</div>
                      </td>
                      <td className="px-3 py-2.5 font-extrabold text-slate-900">{p.namaBarang}</td>
                      <td className="font-num px-3 py-2.5 text-right font-bold text-slate-800">{p.jumlah}</td>
                      <td className="font-num px-3 py-2.5 text-right font-extrabold text-[#2B5B0C]">
                        {formatRupiah(p.jumlahHarga)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-extrabold">
                        {formatPengajuanStatusLabel(p.status)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Koreksi TIDAK BALANCE (Admin) */}
      {editingRow && (
        <div
          onClick={() => !savingEdit && setEditingRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-md overflow-hidden rounded-3xl border border-[#478A16]/25 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#478A16] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  Koreksi Hasil Cek: {editingRow.namaBarang}
                </h3>
                <p className="text-xs text-[#EEF7E2]">
                  {editingRow.ruangan} · {editingRow.tanggal} · PJ {editingRow.namaPJ}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRow(null)}
                className="rounded-lg p-1 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-[#2B5B0C]">Baik</label>
                  <input
                    type="number"
                    min={0}
                    value={editBaik}
                    onChange={(e) => setEditBaik(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-sm font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-800">Kurang</label>
                  <input
                    type="number"
                    min={0}
                    value={editKurang}
                    onChange={(e) => setEditKurang(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-sm font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-red-700">Rusak</label>
                  <input
                    type="number"
                    min={0}
                    value={editBuruk}
                    onChange={(e) => setEditBuruk(Math.max(0, Number(e.target.value)))}
                    className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-sm font-extrabold"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-[#F7F9F4] px-3 py-2 font-bold text-slate-700">
                Keterangan Baru:{' '}
                {determineCekKeterangan(
                  editBaik + editKurang + editBuruk - editingRow.stokAwal,
                  editBuruk
                )}
              </div>
              <div>
                <label className="block font-extrabold text-slate-800">
                  Alasan Koreksi / Hasil Rapat *
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Contoh: Barang dipindahkan ke Aula / sudah diganti"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold"
                />
              </div>
              {editError && (
                <div className="rounded-xl bg-red-50 px-3 py-2 font-bold text-red-700">
                  {editError}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingRow(null)}
                  className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 bg-white font-extrabold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={handleSaveEdit}
                  className="min-h-[44px] flex-1 rounded-2xl bg-[#478A16] font-extrabold text-white hover:bg-[#2B5B0C]"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
