import { InventarisItem, PengajuanStatus, RoomGICheck } from '../types';
import { todayISO } from '../services/storageService';

export interface EffectiveRoomItem {
  id: string;
  ruangan: string;
  namaBarang: string;
  baik: number;
  kurang: number;
  buruk: number;
  total: number;
  tanggalUpdate: string;
  sourceItem?: InventarisItem;
}

export interface GlobalInventoryRow {
  namaBarang: string;
  totalBaik: number;
  totalKurang: number;
  totalBuruk: number;
  totalKeseluruhan: number;
  rooms: Array<{
    ruangan: string;
    baik: number;
    kurang: number;
    buruk: number;
    total: number;
  }>;
}

export interface RoomStatusCardSummary {
  roomName: string;
  checkedToday: boolean;
  petugas: string;
  jamCek: string;
  tanggalCek: string;
  jenisCount: number;
  totalBarang: number;
  totalBaik: number;
  totalKurang: number;
  totalBuruk: number;
  items: EffectiveRoomItem[];
}

export type CekKeterangan = 'Sama' | 'Hilang' | 'Rusak' | 'Bertambah';

export interface CekBarangRecapRow {
  id: string;
  checkId: string;
  itemIndex: number;
  tanggal: string;
  jamCek: string;
  namaPJ: string;
  ruangan: string;
  namaBarang: string;
  stokAwal: number;
  hasilBaik: number;
  hasilKurang: number;
  hasilBuruk: number;
  hasilTotal: number;
  selisih: number;
  keterangan: CekKeterangan;
  statusBalance: 'BALANCE' | 'TIDAK BALANCE';
  bersih: 'Ya' | 'Belum';
  rapi: 'Ya' | 'Belum';
  dilarang: 'Aman' | 'Ada';
  catatan: string;
  editedBy?: string;
  editedAt?: string;
  editReason?: string;
}

export interface AdminEditBalancePayload {
  checkId: string;
  itemIndex: number;
  ruangan: string;
  namaBarang: string;
  tanggal: string;
  namaPJ: string;
  hasilBaik: number;
  hasilKurang: number;
  hasilBuruk: number;
  bersih: 'Ya' | 'Belum';
  rapi: 'Ya' | 'Belum';
  dilarang: 'Aman' | 'Ada';
  catatan: string;
  editReason: string;
  editedBy: string;
  editedAt: string;
}

export function normalizeTextKey(val: string | undefined): string {
  return String(val || '').trim().toLowerCase();
}

export function getCheckDateStr(check: RoomGICheck): string {
  return String(check.tanggal || check.periode || '').slice(0, 10);
}

export function normalizeBersihLabel(val?: string): 'Ya' | 'Belum' {
  const low = String(val || '').trim().toLowerCase();
  if (low === 'belum' || low === 'tidak') return 'Belum';
  return 'Ya';
}

export function normalizeRapiLabel(val?: string): 'Ya' | 'Belum' {
  const low = String(val || '').trim().toLowerCase();
  if (low === 'belum' || low === 'tidak') return 'Belum';
  return 'Ya';
}

export function normalizeDilarangLabel(val?: string): 'Aman' | 'Ada' {
  const low = String(val || '').trim().toLowerCase();
  if (low === 'ada') return 'Ada';
  return 'Aman';
}

export function formatPengajuanStatusLabel(status: PengajuanStatus | string): 'Menunggu' | 'Disetujui' | 'Ditolak' | 'Sudah Dibeli' {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'ACC' || s === 'DISETUJUI') return 'Disetujui';
  if (s === 'DITOLAK') return 'Ditolak';
  if (s === 'SELESAI' || s === 'SUDAH DIBELI') return 'Sudah Dibeli';
  return 'Menunggu';
}

/**
 * Mengambil data efektif per kamar per barang.
 * Kamar yang TIDAK dicek pada hari tertentu otomatis mempertahankan data terakhirnya (tidak menjadi 0).
 */
export function computeEffectiveRoomItems(
  inventaris: InventarisItem[],
  roomChecks: RoomGICheck[],
  upToDate?: string
): EffectiveRoomItem[] {
  const map = new Map<string, EffectiveRoomItem>();

  inventaris.forEach((it) => {
    const ruangan = String(it.kelompok || '').trim();
    const namaBarang = String(it.namaBarang || '').trim();
    if (!ruangan || !namaBarang) return;

    const itemDate = String(it.inspectionDate || '').slice(0, 10);
    if (upToDate && itemDate && itemDate > upToDate) return;

    const key = `${normalizeTextKey(ruangan)}||${normalizeTextKey(namaBarang)}`;
    const baik = Number(it.baik || 0);
    const kurang = Number(it.kurang || 0);
    const buruk = Number(it.buruk || 0);
    const total = baik + kurang + buruk;

    map.set(key, {
      id: it.id,
      ruangan,
      namaBarang,
      baik,
      kurang,
      buruk,
      total,
      tanggalUpdate: itemDate || todayISO(),
      sourceItem: it,
    });
  });

  const orderedChecks = [...roomChecks].sort((a, b) => {
    const da = `${getCheckDateStr(a)} ${a.jamCek || '00:00'}`;
    const db = `${getCheckDateStr(b)} ${b.jamCek || '00:00'}`;
    return da.localeCompare(db);
  });

  orderedChecks.forEach((chk) => {
    const chkDate = getCheckDateStr(chk);
    if (upToDate && chkDate && chkDate > upToDate) return;
    const ruangan = String(chk.kamar || '').trim();
    if (!ruangan) return;

    (chk.items || []).forEach((it) => {
      const namaBarang = String(it.barang || '').trim();
      if (!namaBarang) return;

      const key = `${normalizeTextKey(ruangan)}||${normalizeTextKey(namaBarang)}`;
      const existing = map.get(key);

      if (
        existing &&
        existing.tanggalUpdate &&
        chkDate &&
        existing.tanggalUpdate > chkDate &&
        !it.editedAt
      ) {
        return;
      }

      const baik = Number(it.baik || 0);
      const kurang = Number(it.kurang || 0);
      const buruk = Number(it.buruk || 0);
      const total = baik + kurang + buruk;

      map.set(key, {
        id: existing?.id || `${chk.id}_${namaBarang}`,
        ruangan: existing?.ruangan || ruangan,
        namaBarang: existing?.namaBarang || namaBarang,
        baik,
        kurang,
        buruk,
        total,
        tanggalUpdate: chkDate || existing?.tanggalUpdate || todayISO(),
        sourceItem: existing?.sourceItem,
      });
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    const roomCmp = a.ruangan.localeCompare(b.ruangan, 'id');
    return roomCmp !== 0 ? roomCmp : a.namaBarang.localeCompare(b.namaBarang, 'id');
  });
}

export function computeGlobalInventory(
  effectiveRoomItems: EffectiveRoomItem[]
): GlobalInventoryRow[] {
  const byName = new Map<string, GlobalInventoryRow>();

  effectiveRoomItems.forEach((item) => {
    const key = normalizeTextKey(item.namaBarang);
    if (!key) return;
    let row = byName.get(key);
    if (!row) {
      row = {
        namaBarang: item.namaBarang,
        totalBaik: 0,
        totalKurang: 0,
        totalBuruk: 0,
        totalKeseluruhan: 0,
        rooms: [],
      };
      byName.set(key, row);
    }
    row.totalBaik += item.baik;
    row.totalKurang += item.kurang;
    row.totalBuruk += item.buruk;
    row.totalKeseluruhan += item.total;
    row.rooms.push({
      ruangan: item.ruangan,
      baik: item.baik,
      kurang: item.kurang,
      buruk: item.buruk,
      total: item.total,
    });
  });

  return Array.from(byName.values()).sort((a, b) =>
    a.namaBarang.localeCompare(b.namaBarang, 'id')
  );
}

export function computeRoomCardsSummary(
  rooms: string[],
  inventaris: InventarisItem[],
  roomChecks: RoomGICheck[],
  targetDate = todayISO()
): RoomStatusCardSummary[] {
  const effective = computeEffectiveRoomItems(inventaris, roomChecks);
  const byRoom = new Map<string, EffectiveRoomItem[]>();
  effective.forEach((it) => {
    const key = normalizeTextKey(it.ruangan);
    const list = byRoom.get(key) || [];
    list.push(it);
    byRoom.set(key, list);
  });

  const todayCheckByRoom = new Map<string, RoomGICheck>();
  roomChecks.forEach((chk) => {
    if (getCheckDateStr(chk) !== targetDate) return;
    const key = normalizeTextKey(chk.kamar);
    const prev = todayCheckByRoom.get(key);
    if (!prev || (chk.jamCek || '') >= (prev.jamCek || '')) {
      todayCheckByRoom.set(key, chk);
    }
  });

  return rooms.map((roomName) => {
    const key = normalizeTextKey(roomName);
    const items = byRoom.get(key) || [];
    const todayChk = todayCheckByRoom.get(key);

    const totalBaik = items.reduce((s, it) => s + it.baik, 0);
    const totalKurang = items.reduce((s, it) => s + it.kurang, 0);
    const totalBuruk = items.reduce((s, it) => s + it.buruk, 0);
    const totalBarang = totalBaik + totalKurang + totalBuruk;

    return {
      roomName,
      checkedToday: Boolean(todayChk),
      petugas: todayChk?.petugas || '',
      jamCek: todayChk?.jamCek || '',
      tanggalCek: todayChk ? getCheckDateStr(todayChk) : '',
      jenisCount: items.length,
      totalBarang,
      totalBaik,
      totalKurang,
      totalBuruk,
      items,
    };
  });
}

export function getMasterRoomStock(
  inventaris: InventarisItem[],
  ruangan: string,
  namaBarang: string
): number {
  const rKey = normalizeTextKey(ruangan);
  const bKey = normalizeTextKey(namaBarang);
  for (let i = inventaris.length - 1; i >= 0; i--) {
    const it = inventaris[i];
    if (
      normalizeTextKey(it.kelompok) === rKey &&
      normalizeTextKey(it.namaBarang) === bKey
    ) {
      return Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0);
    }
  }
  return 0;
}

export function determineCekKeterangan(
  selisih: number,
  hasilBuruk: number
): CekKeterangan {
  if (selisih < 0) return 'Hilang';
  if (selisih > 0) return 'Bertambah';
  if (hasilBuruk > 0) return 'Rusak';
  return 'Sama';
}

export function buildCekBarangRecapRows(
  roomChecks: RoomGICheck[],
  inventaris: InventarisItem[]
): CekBarangRecapRow[] {
  const rows: CekBarangRecapRow[] = [];

  roomChecks.forEach((chk) => {
    const tanggal = getCheckDateStr(chk) || todayISO();
    const jamCek = chk.jamCek || '-';
    const namaPJ = chk.petugas || '-';
    const ruangan = chk.kamar || '-';
    const bersih = normalizeBersihLabel(chk.bersih);
    const rapi = normalizeRapiLabel(chk.rapi);
    const dilarang = normalizeDilarangLabel(chk.dilarang);
    const catatan = String(chk.keteranganKamar || '').trim();

    (chk.items || []).forEach((it, idx) => {
      const hasilBaik = Number(it.baik || 0);
      const hasilKurang = Number(it.kurang || 0);
      const hasilBuruk = Number(it.buruk || 0);
      const hasilTotal = hasilBaik + hasilKurang + hasilBuruk;

      const masterStock = getMasterRoomStock(inventaris, ruangan, it.barang);
      const stokAwal =
        it.jumlahMentah !== undefined && it.jumlahMentah !== null
          ? Number(it.jumlahMentah)
          : masterStock;

      const selisih = hasilTotal - stokAwal;
      const keterangan = determineCekKeterangan(selisih, hasilBuruk);
      const statusBalance: 'BALANCE' | 'TIDAK BALANCE' =
        selisih === 0 ? 'BALANCE' : 'TIDAK BALANCE';

      rows.push({
        id: `${chk.id}_${idx}`,
        checkId: chk.id,
        itemIndex: idx,
        tanggal,
        jamCek,
        namaPJ,
        ruangan,
        namaBarang: it.barang,
        stokAwal,
        hasilBaik,
        hasilKurang,
        hasilBuruk,
        hasilTotal,
        selisih,
        keterangan,
        statusBalance,
        bersih,
        rapi,
        dilarang,
        catatan,
        editedBy: it.editedBy || chk.editedBy,
        editedAt: it.editedAt || chk.editedAt,
        editReason: it.editReason || chk.editReason,
      });
    });
  });

  return rows.sort((a, b) => {
    const ta = `${a.tanggal} ${a.jamCek}`;
    const tb = `${b.tanggal} ${b.jamCek}`;
    return tb.localeCompare(ta);
  });
}

export function formatTimeNowWib(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDateTimeNowWib(): string {
  return `${todayISO()} ${formatTimeNowWib()}`;
}
