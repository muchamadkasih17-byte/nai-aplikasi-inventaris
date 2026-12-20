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

export function isBaselineInventarisAwalCheck(
  chk?: RoomGICheck | null
): boolean {
  if (!chk) return false;
  const id = String(chk.id || '').trim().toLowerCase();
  const pj = String(chk.petugas || '').trim().toLowerCase();
  const cat = String(chk.keteranganKamar || '').trim().toLowerCase();
  return (
    id.startsWith('baseline_') ||
    pj === 'inventaris awal' ||
    pj === 'data awal (master)' ||
    pj === 'data awal' ||
    cat.startsWith('cek kamar pertama') ||
    cat.startsWith('inventaris awal') ||
    cat.startsWith('data awal')
  );
}

/**
 * Menyelaraskan Cek Kamar Pertama ("Inventaris Awal") dari Data Per Kamar.
 * - Setiap kamar yang memiliki barang di Data Per Kamar otomatis punya 1 entri Cek Kamar Pertama.
 * - TIDAK menimpa riwayat cek harian asli dari Staff.
 * - BUKAN data permanen: otomatis berubah jika Admin menambah, mengurangi, mengedit, atau menghapus barang.
 */
export function syncBaselineRoomChecks(
  inventaris: InventarisItem[],
  existingChecks: RoomGICheck[]
): RoomGICheck[] {
  const byRoom = new Map<string, { roomName: string; date: string; items: InventarisItem[] }>();
  inventaris.forEach((it) => {
    const roomName = String(it.kelompok || '').trim();
    const namaBarang = String(it.namaBarang || '').trim();
    if (!roomName || !namaBarang) return;
    const key = normalizeTextKey(roomName);
    const entry = byRoom.get(key) || {
      roomName,
      date: (it.inspectionDate || todayISO()).slice(0, 10),
      items: [],
    };
    const itemDate = (it.inspectionDate || '').slice(0, 10);
    if (itemDate && (!entry.date || itemDate < entry.date)) {
      entry.date = itemDate;
    }
    entry.items.push(it);
    byRoom.set(key, entry);
  });

  const realChecksByRoom = new Set<string>();
  const keptNonBaseline: RoomGICheck[] = [];
  const oldBaselineByRoom = new Map<string, RoomGICheck>();

  existingChecks.forEach((chk) => {
    const rKey = normalizeTextKey(chk.kamar);
    if (isBaselineInventarisAwalCheck(chk)) {
      if (rKey && !oldBaselineByRoom.has(rKey)) {
        oldBaselineByRoom.set(rKey, chk);
      }
    } else {
      keptNonBaseline.push(chk);
      if (rKey) realChecksByRoom.add(rKey);
    }
  });

  let changed = oldBaselineByRoom.size !== Array.from(byRoom.keys()).filter((k) => !realChecksByRoom.has(k)).length;
  const baselineEntries: RoomGICheck[] = [];

  byRoom.forEach((entry, rKey) => {
    // Jika kamar sudah punya cek harian asli, biarkan riwayat asli apa adanya
    if (realChecksByRoom.has(rKey)) return;

    const sortedItems = [...entry.items].sort((a, b) =>
      a.namaBarang.localeCompare(b.namaBarang, 'id')
    );
    const checkItems = sortedItems.map((it) => {
      const baik = Math.max(0, Number(it.baik || 0));
      const kurang = Math.max(0, Number(it.kurang || 0));
      const buruk = Math.max(0, Number(it.buruk || 0));
      const total = baik + kurang + buruk;
      return {
        barang: it.namaBarang,
        jumlahMentah: total,
        jumlahPasti: total,
        baik,
        kurang,
        buruk,
        totalHasil: total,
        selisih: 0,
        keterangan: 'Sama' as const,
      };
    });

    const prev = oldBaselineByRoom.get(rKey);
    const nextSig = checkItems
      .map((i) => `${normalizeTextKey(i.barang)}:${i.baik}:${i.kurang}:${i.buruk}`)
      .join('|');
    const prevSig = prev
      ? (prev.items || [])
          .map((i) => `${normalizeTextKey(i.barang)}:${i.baik}:${i.kurang}:${i.buruk}`)
          .join('|')
      : '';

    if (!prev || prev.petugas !== 'Inventaris Awal' || nextSig !== prevSig) {
      changed = true;
    }

    baselineEntries.push({
      id: prev?.id || `baseline_${rKey}`,
      periode: prev?.periode || entry.date || todayISO(),
      tanggal: prev?.tanggal || entry.date || todayISO(),
      jamCek: prev?.jamCek || '00:00',
      kamar: entry.roomName,
      petugas: 'Inventaris Awal',
      bersih: 'Ya',
      rapi: 'Ya',
      dilarang: 'Aman',
      keteranganKamar: 'Cek Kamar Pertama - Inventaris Awal',
      items: checkItems,
      approvalStatus: 'approved',
      locked: false,
    });
  });

  if (!changed) return existingChecks;
  // Data cek harian asli selalu di paling atas; Inventaris Awal berada di bawahnya
  return [...keptNonBaseline, ...baselineEntries];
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
    if (isBaselineInventarisAwalCheck(chk)) return;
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

export type DiscrepancyJenis = 'Kekurangan' | 'Kelebihan' | 'Beda Kondisi';

export interface AdminStaffDiscrepancyItem {
  id: string;
  checkId: string;
  tanggal: string;
  kamar: string;
  namaBarang: string;
  namaStaff: string;
  masterBaik: number;
  masterKurang: number;
  masterBuruk: number;
  masterTotal: number;
  staffBaik: number;
  staffKurang: number;
  staffBuruk: number;
  staffTotal: number;
  selisihTotal: number;
  selisihAbs: number;
  jenis: DiscrepancyJenis;
  selisihText: string;
  approvalStatus: 'pending' | 'needs_review' | 'approved' | 'rejected';
  approvalDecision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected';
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
}

function buildConditionSummaryParts(baik: number, kurang: number, buruk: number): string {
  const parts: string[] = [];
  if (baik > 0) parts.push(`${baik} Baik`);
  if (kurang > 0) parts.push(`${kurang} Kurang Baik`);
  if (buruk > 0) parts.push(`${buruk} Perlu Diganti`);
  return parts.length > 0 ? parts.join(', ') : '0 Baik';
}

export function determineDiscrepancyJenis(
  masterTotal: number,
  staffTotal: number
): DiscrepancyJenis {
  if (staffTotal < masterTotal) return 'Kekurangan';
  if (staffTotal > masterTotal) return 'Kelebihan';
  return 'Beda Kondisi';
}

export function formatDiscrepancyNote(
  kamar: string,
  namaBarang: string,
  masterBaik: number,
  masterKurang: number,
  masterBuruk: number,
  staffBaik: number,
  staffKurang: number,
  staffBuruk: number
): string {
  const mTotal = masterBaik + masterKurang + masterBuruk;
  const sTotal = staffBaik + staffKurang + staffBuruk;
  const jenis = determineDiscrepancyJenis(mTotal, sTotal);
  const diffAbs = Math.abs(sTotal - mTotal);

  if (jenis === 'Kekurangan' || jenis === 'Kelebihan') {
    return `${jenis} - ${kamar} - ${namaBarang} - Admin: ${mTotal}, Staff: ${sTotal}. ${jenis}: ${diffAbs}.`;
  }

  const diffs: Array<{ label: string; m: number; s: number; abs: number }> = [];
  if (masterBaik !== staffBaik) {
    diffs.push({ label: 'Baik', m: masterBaik, s: staffBaik, abs: Math.abs(masterBaik - staffBaik) });
  }
  if (masterKurang !== staffKurang) {
    diffs.push({ label: 'Kurang Baik', m: masterKurang, s: staffKurang, abs: Math.abs(masterKurang - staffKurang) });
  }
  if (masterBuruk !== staffBuruk) {
    diffs.push({ label: 'Perlu Diganti', m: masterBuruk, s: staffBuruk, abs: Math.abs(masterBuruk - staffBuruk) });
  }

  if (diffs.length === 1) {
    const d = diffs[0];
    return `Selisih Kondisi - ${kamar} - ${namaBarang} - Admin: ${d.m} ${d.label}, Staff: ${d.s} ${d.label}. Selisih ${d.abs}.`;
  }

  const adminDesc = buildConditionSummaryParts(masterBaik, masterKurang, masterBuruk);
  const staffDesc = buildConditionSummaryParts(staffBaik, staffKurang, staffBuruk);
  const maxCondDiff = diffs.reduce((acc, d) => Math.max(acc, d.abs), 0);
  return `Selisih Kondisi - ${kamar} - ${namaBarang} - Admin: ${adminDesc}, Staff: ${staffDesc}. Selisih ${maxCondDiff}.`;
}

export function buildWeeklyDiscrepancies(
  roomChecks: RoomGICheck[],
  inventaris: InventarisItem[]
): AdminStaffDiscrepancyItem[] {
  // Ambil cek terbaru per kamar
  const latestByRoom = new Map<string, RoomGICheck>();
  roomChecks.forEach((chk) => {
    const rKey = normalizeTextKey(chk.kamar);
    if (!rKey) return;
    const stamp = `${getCheckDateStr(chk)} ${chk.jamCek || '00:00'}`;
    const prev = latestByRoom.get(rKey);
    const prevStamp = prev ? `${getCheckDateStr(prev)} ${prev.jamCek || '00:00'}` : '';
    if (!prev || stamp >= prevStamp) {
      latestByRoom.set(rKey, chk);
    }
  });

  // Index Master terbaru per kamar+barang
  const masterMap = new Map<string, InventarisItem>();
  inventaris.forEach((it) => {
    const rKey = normalizeTextKey(it.kelompok);
    const bKey = normalizeTextKey(it.namaBarang);
    if (!rKey || !bKey) return;
    masterMap.set(`${rKey}||${bKey}`, it);
  });

  const result: AdminStaffDiscrepancyItem[] = [];

  latestByRoom.forEach((chk) => {
    const rKey = normalizeTextKey(chk.kamar);
    const tanggal = getCheckDateStr(chk) || todayISO();
    const namaStaff = chk.petugas || '-';
    const staffItemMap = new Map<string, { nama: string; baik: number; kurang: number; buruk: number }>();

    (chk.items || []).forEach((it) => {
      const bKey = normalizeTextKey(it.barang);
      if (!bKey) return;
      staffItemMap.set(bKey, {
        nama: it.barang,
        baik: Number(it.baik || 0),
        kurang: Number(it.kurang || 0),
        buruk: Number(it.buruk || 0),
      });
    });

    // Kumpulkan semua barang di kamar ini (Master & Staff)
    const allBKeys = new Set<string>(Array.from(staffItemMap.keys()));
    masterMap.forEach((_it, key) => {
      if (key.startsWith(`${rKey}||`)) {
        allBKeys.add(key.slice(rKey.length + 2));
      }
    });

    allBKeys.forEach((bKey) => {
      const m = masterMap.get(`${rKey}||${bKey}`);
      const s = staffItemMap.get(bKey);
      const mBaik = Number(m?.baik || 0);
      const mKurang = Number(m?.kurang || 0);
      const mBuruk = Number(m?.buruk || 0);
      const sBaik = Number(s?.baik || 0);
      const sKurang = Number(s?.kurang || 0);
      const sBuruk = Number(s?.buruk || 0);

      if (mBaik === sBaik && mKurang === sKurang && mBuruk === sBuruk) return;

      const masterTotal = mBaik + mKurang + mBuruk;
      const staffTotal = sBaik + sKurang + sBuruk;
      const selisihTotal = staffTotal - masterTotal;
      const jenis = determineDiscrepancyJenis(masterTotal, staffTotal);
      const maxCondDiff = Math.max(
        Math.abs(sBaik - mBaik),
        Math.abs(sKurang - mKurang),
        Math.abs(sBuruk - mBuruk)
      );
      const selisihAbs = Math.abs(selisihTotal) > 0 ? Math.abs(selisihTotal) : maxCondDiff;

      const namaBarang = m?.namaBarang || s?.nama || bKey;
      const selisihText = formatDiscrepancyNote(
        chk.kamar,
        namaBarang,
        mBaik,
        mKurang,
        mBuruk,
        sBaik,
        sKurang,
        sBuruk
      );

      result.push({
        id: `disc_${chk.id}_${bKey}`,
        checkId: chk.id,
        tanggal,
        kamar: chk.kamar,
        namaBarang,
        namaStaff,
        masterBaik: mBaik,
        masterKurang: mKurang,
        masterBuruk: mBuruk,
        masterTotal,
        staffBaik: sBaik,
        staffKurang: sKurang,
        staffBuruk: sBuruk,
        staffTotal,
        selisihTotal,
        selisihAbs,
        jenis,
        selisihText,
        approvalStatus: chk.approvalStatus || 'needs_review',
        approvalDecision: chk.approvalDecision,
        approvedBy: chk.approvedBy,
        approvedAt: chk.approvedAt,
        approvalNote: chk.approvalNote,
      });
    });
  });

  return result.sort((a, b) => {
    const dCmp = b.tanggal.localeCompare(a.tanggal);
    if (dCmp !== 0) return dCmp;
    const rCmp = a.kamar.localeCompare(b.kamar, 'id');
    return rCmp !== 0 ? rCmp : a.namaBarang.localeCompare(b.namaBarang, 'id');
  });
}
