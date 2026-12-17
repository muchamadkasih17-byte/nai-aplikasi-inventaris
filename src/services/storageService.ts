import {
  AppDataState,
  CustomColumn,
  HasilCekApiData,
  InventarisItem,
  OpnameEntry,
  OpnameGroup,
  OpnameItemDef,
  PengajuanItem,
  PengajuanStatus,
  RoomGICheck,
  RoomItemCheck,
  StaffFeatureConfig,
} from '../types';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_ID,
} from '../utils/appsScriptCode';

export const API_URL =
  'https://script.google.com/macros/s/AKfycbzLJyuzwZa-w8lDjBmS3S9GrCquc7xE6EgouIyVDbfOOHGsELQCiOc3kV7CUr/exec';

const STORAGE_KEY = 'nawasena_aset_state_v3';

export function todayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function getInitialState(): AppDataState {
  const defaultState: AppDataState = {
    appsScriptUrl: API_URL,
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
    inventaris: [],
    customColumns: [],
    rooms: [],
    roomChecks: [],
    pengajuan: [],
    opnameItems: [],
    opnameEntries: [],
    hasilCekData: null,
    lastSyncedAt: null,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return {
      ...defaultState,
      ...parsed,
      appsScriptUrl: isValidAppsScriptUrl(parsed.appsScriptUrl || '')
        ? parsed.appsScriptUrl!
        : API_URL,
      inventaris: Array.isArray(parsed.inventaris) ? parsed.inventaris : [],
      customColumns: Array.isArray(parsed.customColumns)
        ? parsed.customColumns
        : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      roomChecks: Array.isArray(parsed.roomChecks) ? parsed.roomChecks : [],
      pengajuan: Array.isArray(parsed.pengajuan) ? parsed.pengajuan : [],
      opnameItems: Array.isArray(parsed.opnameItems) ? parsed.opnameItems : [],
      opnameEntries: Array.isArray(parsed.opnameEntries)
        ? parsed.opnameEntries
        : [],
      hasilCekData: parsed.hasilCekData ?? null,
    };
  } catch {
    return defaultState;
  }
}

export function saveLocalState(state: AppDataState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

const SHARED_DAILY_OPERATOR_KEY = 'nawasena_shared_daily_operator_v1';
const DAILY_CEK_SESSION_KEY = 'nawasena_daily_cek_session_v1';
const DAILY_OPNAME_SESSION_KEY = 'nawasena_daily_opname_session_v1';
const INV_DRAFTS_KEY = 'nawasena_inv_drafts_v1';
const PENGAJUAN_DRAFTS_KEY = 'nawasena_pengajuan_drafts_v1';

export interface SharedDailyOperator {
  tanggal: string;
  petugas: string;
}

export function loadSharedDailyOperator(): SharedDailyOperator {
  const today = todayISO();
  try {
    const raw = localStorage.getItem(SHARED_DAILY_OPERATOR_KEY);
    if (!raw) return { tanggal: today, petugas: '' };
    const parsed = JSON.parse(raw) as Partial<SharedDailyOperator>;
    if (parsed.tanggal && parsed.tanggal !== today) {
      return { tanggal: today, petugas: '' };
    }
    return {
      tanggal: parsed.tanggal || today,
      petugas: typeof parsed.petugas === 'string' ? parsed.petugas : '',
    };
  } catch {
    return { tanggal: today, petugas: '' };
  }
}

export function saveSharedDailyOperator(op: SharedDailyOperator): void {
  try {
    localStorage.setItem(SHARED_DAILY_OPERATOR_KEY, JSON.stringify(op));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export interface DailyRoomCheckSession {
  tanggal: string;
  petugas: string;
  drafts: Record<string, RoomGICheck>;
  skippedRooms: string[];
  sentRooms: string[];
}

export function loadDailyCekSession(): DailyRoomCheckSession {
  const shared = loadSharedDailyOperator();
  const today = todayISO();
  const empty: DailyRoomCheckSession = {
    tanggal: shared.tanggal || today,
    petugas: shared.petugas || '',
    drafts: {},
    skippedRooms: [],
    sentRooms: [],
  };
  try {
    const raw = localStorage.getItem(DAILY_CEK_SESSION_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DailyRoomCheckSession>;
    const drafts =
      parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {};
    const hasPendingDrafts = Object.keys(drafts).length > 0;

    if (parsed.tanggal && parsed.tanggal !== today && !hasPendingDrafts) {
      return empty;
    }

    return {
      tanggal: shared.tanggal || parsed.tanggal || today,
      petugas:
        shared.petugas.trim()
          ? shared.petugas
          : typeof parsed.petugas === 'string'
          ? parsed.petugas
          : '',
      drafts,
      skippedRooms: Array.isArray(parsed.skippedRooms)
        ? parsed.skippedRooms
        : [],
      sentRooms: Array.isArray(parsed.sentRooms) ? parsed.sentRooms : [],
    };
  } catch {
    return empty;
  }
}

export function saveDailyCekSession(session: DailyRoomCheckSession): void {
  try {
    localStorage.setItem(DAILY_CEK_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export interface DailyOpnameSession {
  tanggal: string;
  namaPJ: string;
  drafts: Record<string, OpnameEntry>; // key = `${group}__${kategori}`
  skippedKeys: string[];
  sentKeys: string[];
  checkedKeys?: string[];
}

export function loadDailyOpnameSession(): DailyOpnameSession {
  const shared = loadSharedDailyOperator();
  const today = todayISO();
  const empty: DailyOpnameSession = {
    tanggal: shared.tanggal || today,
    namaPJ: shared.petugas || '',
    drafts: {},
    skippedKeys: [],
    sentKeys: [],
    checkedKeys: [],
  };
  try {
    const raw = localStorage.getItem(DAILY_OPNAME_SESSION_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DailyOpnameSession>;
    const drafts =
      parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {};
    const hasPendingDrafts = Object.keys(drafts).length > 0;

    if (parsed.tanggal && parsed.tanggal !== today && !hasPendingDrafts) {
      return empty;
    }

    return {
      tanggal: shared.tanggal || parsed.tanggal || today,
      namaPJ:
        shared.petugas.trim()
          ? shared.petugas
          : typeof parsed.namaPJ === 'string'
          ? parsed.namaPJ
          : '',
      drafts,
      skippedKeys: Array.isArray(parsed.skippedKeys)
        ? parsed.skippedKeys
        : [],
      sentKeys: Array.isArray(parsed.sentKeys) ? parsed.sentKeys : [],
      checkedKeys: Array.isArray(parsed.checkedKeys) ? parsed.checkedKeys : [],
    };
  } catch {
    return empty;
  }
}

export function saveDailyOpnameSession(session: DailyOpnameSession): void {
  try {
    localStorage.setItem(DAILY_OPNAME_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function loadInventarisDrafts(): InventarisItem[] {
  try {
    const raw = localStorage.getItem(INV_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InventarisItem[]) : [];
  } catch {
    return [];
  }
}

export function saveInventarisDrafts(items: InventarisItem[]): void {
  try {
    localStorage.setItem(INV_DRAFTS_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function loadPengajuanDrafts(): PengajuanItem[] {
  try {
    const raw = localStorage.getItem(PENGAJUAN_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PengajuanItem[]) : [];
  } catch {
    return [];
  }
}

export function savePengajuanDrafts(items: PengajuanItem[]): void {
  try {
    localStorage.setItem(PENGAJUAN_DRAFTS_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

const ADMIN_AUTH_KEY = 'nawasena_admin_auth_v1';

export interface AdminAuthConfig {
  password: string;
  activeAdminName: string;
  personnelList: string[];
  securityQuestion: string;
  securityAnswer: string;
  recoveryCode: string;
}

const DEFAULT_ADMIN_AUTH: AdminAuthConfig = {
  password: '123456',
  activeAdminName: 'Admin Utama',
  personnelList: ['Admin Utama', 'Koordinator Aset', 'Pengurus Yayasan'],
  securityQuestion: 'Nama yayasan pengelola sistem aset ini?',
  securityAnswer: 'nawasena',
  recoveryCode: 'NAWASENA-2026',
};

export function loadAdminAuthConfig(): AdminAuthConfig {
  try {
    const raw = localStorage.getItem(ADMIN_AUTH_KEY);
    if (!raw) return { ...DEFAULT_ADMIN_AUTH, personnelList: [...DEFAULT_ADMIN_AUTH.personnelList] };
    const parsed = JSON.parse(raw) as Partial<AdminAuthConfig>;
    const personnel = Array.isArray(parsed.personnelList)
      ? parsed.personnelList.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    return {
      password:
        typeof parsed.password === 'string' && parsed.password.trim()
          ? parsed.password.trim()
          : DEFAULT_ADMIN_AUTH.password,
      activeAdminName:
        typeof parsed.activeAdminName === 'string' && parsed.activeAdminName.trim()
          ? parsed.activeAdminName.trim()
          : DEFAULT_ADMIN_AUTH.activeAdminName,
      personnelList:
        personnel.length > 0 ? personnel : [...DEFAULT_ADMIN_AUTH.personnelList],
      securityQuestion:
        typeof parsed.securityQuestion === 'string' && parsed.securityQuestion.trim()
          ? parsed.securityQuestion.trim()
          : DEFAULT_ADMIN_AUTH.securityQuestion,
      securityAnswer:
        typeof parsed.securityAnswer === 'string' && parsed.securityAnswer.trim()
          ? parsed.securityAnswer.trim()
          : DEFAULT_ADMIN_AUTH.securityAnswer,
      recoveryCode:
        typeof parsed.recoveryCode === 'string' && parsed.recoveryCode.trim()
          ? parsed.recoveryCode.trim()
          : DEFAULT_ADMIN_AUTH.recoveryCode,
    };
  } catch {
    return { ...DEFAULT_ADMIN_AUTH, personnelList: [...DEFAULT_ADMIN_AUTH.personnelList] };
  }
}

export function saveAdminAuthConfig(config: AdminAuthConfig): void {
  try {
    localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(config));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

const STAFF_FEATURE_CONFIG_KEY = 'nawasena_staff_feature_config_v1';

export const DEFAULT_STAFF_FEATURE_CONFIG: StaffFeatureConfig = {
  showInventaris: true,
  showRoomGi: true,
  showHasilCek: true,
  showPengajuan: true,
  showOpname: true,
  showDashboardSearch: true,
  showInventarisSummary: true,
  showInventarisDiagram: true,
  showInventarisStockCols: true,
  showRoomItemQty: true,
  allowStaffAddRoomItem: true,
  showRoomConditionChecks: true,
  showHasilCekDiagram: true,
  showHasilCekNeraca: true,
  allowStaffCreatePengajuan: true,
  allowStaffAccOrNota: true,
  showPengajuanHarga: true,
  showOpnameStokAwal: true,
  showOpnameRekap: true,
};

export function loadStaffFeatureConfig(): StaffFeatureConfig {
  try {
    const raw = localStorage.getItem(STAFF_FEATURE_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_STAFF_FEATURE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<StaffFeatureConfig>;
    const pickBool = (val: unknown) => (typeof val === 'boolean' ? val : true);
    return {
      showInventaris: pickBool(parsed.showInventaris),
      showRoomGi: pickBool(parsed.showRoomGi),
      showHasilCek: pickBool(parsed.showHasilCek),
      showPengajuan: pickBool(parsed.showPengajuan),
      showOpname: pickBool(parsed.showOpname),
      showDashboardSearch: pickBool(parsed.showDashboardSearch),
      showInventarisSummary: pickBool(parsed.showInventarisSummary),
      showInventarisDiagram: pickBool(parsed.showInventarisDiagram),
      showInventarisStockCols: pickBool(parsed.showInventarisStockCols),
      showRoomItemQty: pickBool(parsed.showRoomItemQty),
      allowStaffAddRoomItem: pickBool(parsed.allowStaffAddRoomItem),
      showRoomConditionChecks: pickBool(parsed.showRoomConditionChecks),
      showHasilCekDiagram: pickBool(parsed.showHasilCekDiagram),
      showHasilCekNeraca: pickBool(parsed.showHasilCekNeraca),
      allowStaffCreatePengajuan: pickBool(parsed.allowStaffCreatePengajuan),
      allowStaffAccOrNota: pickBool(parsed.allowStaffAccOrNota),
      showPengajuanHarga: pickBool(parsed.showPengajuanHarga),
      showOpnameStokAwal: pickBool(parsed.showOpnameStokAwal),
      showOpnameRekap: pickBool(parsed.showOpnameRekap),
    };
  } catch {
    return { ...DEFAULT_STAFF_FEATURE_CONFIG };
  }
}

export function saveStaffFeatureConfig(config: StaffFeatureConfig): void {
  try {
    localStorage.setItem(STAFF_FEATURE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function isValidAppsScriptUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(
    (url || '').trim()
  );
}

function getEffectiveUrl(appsScriptUrl: string): string {
  const trimmed = (appsScriptUrl || '').trim();
  return isValidAppsScriptUrl(trimmed) ? trimmed : API_URL;
}

export async function getFromAppsScript<T = Record<string, unknown>>(
  appsScriptUrl: string,
  action: string,
  params?: Record<string, string | number | undefined>
): Promise<{ ok: boolean; raw?: T; error?: string }> {
  const baseUrl = getEffectiveUrl(appsScriptUrl);
  try {
    const url = new URL(baseUrl);
    if (action) {
      url.searchParams.set('action', action);
    }
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v) !== '') {
          url.searchParams.set(k, String(v));
        }
      });
    }

    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
    });

    if (!res.ok) {
      return {
        ok: false,
        error: `HTTP ${res.status} dari Apps Script`,
      };
    }

    const text = await res.text();
    const json = JSON.parse(text) as T & { ok?: boolean; error?: string };
    if (json && typeof json === 'object' && 'ok' in json && json.ok === false) {
      return {
        ok: false,
        error: String(json.error || 'Gagal membaca data dari Spreadsheet.'),
      };
    }
    return { ok: true, raw: json };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Tidak dapat menghubungi Apps Script.',
    };
  }
}

export async function postToAppsScript(
  appsScriptUrl: string,
  payload: Record<string, unknown>
): Promise<{
  synced: boolean;
  message?: string;
  data?: Record<string, unknown>;
}> {
  const baseUrl = getEffectiveUrl(appsScriptUrl);
  if (!isValidAppsScriptUrl(baseUrl)) {
    return {
      synced: false,
      message: 'URL Apps Script belum valid.',
    };
  }

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return {
        synced: false,
        message: `HTTP ${res.status} dari Apps Script.`,
      };
    }

    const text = await res.text();
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      if (json && json.ok !== false) {
        return { synced: true, data: json };
      }
      return {
        synced: false,
        message: String(json?.error || 'Respon Spreadsheet gagal.'),
      };
    } catch {
      return {
        synced: false,
        message: 'Respon Apps Script bukan JSON yang valid.',
      };
    }
  } catch (err) {
    return {
      synced: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal mengirim ke Google Sheet. Pastikan Apps Script Web App aktif dan akses Siapa saja.',
    };
  }
}

// --- NORMALIZER UNTUK DATA DARI APPS SCRIPT ---

function pickStr(
  row: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return '';
}

function pickNum(
  row: Record<string, unknown>,
  ...keys: string[]
): number {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && v !== '') {
      const n = Number(v);
      if (!Number.isNaN(n)) return n;
    }
  }
  return 0;
}

function extractArray(raw: unknown, ...keys: string[]): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(obj[k])) {
        return (obj[k] as unknown[]).filter(
          (x): x is Record<string, unknown> => !!x && typeof x === 'object'
        );
      }
    }
    if (obj.data && typeof obj.data === 'object') {
      return extractArray(obj.data, ...keys);
    }
  }
  return [];
}

export function normalizeInventarisList(raw: unknown): InventarisItem[] {
  const rows = extractArray(raw, 'inventaris', 'items', 'data', 'rows');
  return rows
    .map((r, idx) => {
      const namaBarang = pickStr(r, 'namaBarang', 'Nama Barang', 'nama', 'barang');
      if (!namaBarang) return null;
      const baik = pickNum(r, 'baik', 'Baik');
      const kurang = pickNum(r, 'kurang', 'Kurang');
      const buruk = pickNum(r, 'buruk', 'Buruk');
      const totalStock =
        pickNum(r, 'totalStock', 'Total Stock') || baik + kurang + buruk;
      const nomor = pickNum(r, 'nomor', 'Nomor', 'no', 'No') || idx + 1;
      const item: InventarisItem = {
        id: pickStr(r, 'id') || `inv_${nomor}_${idx}`,
        nomor,
        kelompok: pickStr(r, 'kelompok', 'Kelompok', 'group', 'bagian') || undefined,
        inspectionDate: pickStr(r, 'inspectionDate', 'Inspection Date', 'tanggalCek'),
        namaBarang,
        stock: pickNum(r, 'stock', 'Stock'),
        tanggalMasuk: pickStr(r, 'tanggalMasuk', 'Tanggal Masuk'),
        qtyIn: pickNum(r, 'qtyIn', 'In', 'in'),
        tanggalKeluar: pickStr(r, 'tanggalKeluar', 'Tanggal Keluar'),
        qtyOut: pickNum(r, 'qtyOut', 'Out', 'out'),
        baik,
        kurang,
        buruk,
        totalStock,
        customValues:
          r.customValues && typeof r.customValues === 'object'
            ? (r.customValues as Record<string, string>)
            : {},
      };
      return item;
    })
    .filter((x): x is InventarisItem => x !== null);
}

export function normalizeRoomChecks(raw: unknown): RoomGICheck[] {
  const rows = extractArray(raw, 'roomChecks', 'cekKamar', 'data', 'rows');
  if (rows.length === 0) return [];

  // Cek apakah sudah berbentuk RoomGICheck (punya array items)
  if (Array.isArray(rows[0].items)) {
    return rows.map((r, idx) => ({
      id: pickStr(r, 'id') || `gi_${idx}`,
      periode: pickStr(r, 'periode', 'Periode', 'tanggal', 'Tanggal Cek') || todayISO(),
      petugas: pickStr(r, 'petugas', 'Petugas'),
      kamar: pickStr(r, 'kamar', 'KAMAR', 'Kamar', 'ruangan'),
      tanggal: pickStr(r, 'tanggal', 'Tanggal Cek', 'periode') || todayISO(),
      items: (r.items as Record<string, unknown>[]).map((it) => ({
        barang: pickStr(it, 'barang', 'Barang', 'namaBarang'),
        jumlahMentah: pickNum(it, 'jumlahMentah', 'Jumlah Mentah'),
        jumlahPasti: pickNum(it, 'jumlahPasti', 'Jumlah Pasti'),
        baik: pickNum(it, 'baik', 'Baik'),
        kurang: pickNum(it, 'kurang', 'Kurang'),
        buruk: pickNum(it, 'buruk', 'Buruk'),
      })),
      bersih: pickStr(r, 'bersih', 'Bersih') === 'Tidak' ? 'Tidak' : 'Ya',
      rapi: pickStr(r, 'rapi', 'Rapi') === 'Tidak' ? 'Tidak' : 'Ya',
      dilarang: pickStr(r, 'dilarang', 'Dilarang') === 'Ada' ? 'Ada' : 'Tidak Ada',
      keteranganKamar: pickStr(r, 'keteranganKamar', 'Keterangan Kamar'),
    }));
  }

  // Jika berbentuk baris flat dari sheet "Room GI", kelompokkan berdasarkan kamar + periode + petugas
  const grouped = new Map<string, RoomGICheck>();
  rows.forEach((r, idx) => {
    const kamar = pickStr(r, 'kamar', 'KAMAR', 'Kamar', 'ruangan');
    const barang = pickStr(r, 'barang', 'Barang', 'namaBarang');
    if (!kamar || !barang) return;
    const periode =
      pickStr(r, 'periode', 'Periode', 'tanggal', 'Tanggal Cek') || todayISO();
    const petugas = pickStr(r, 'petugas', 'Petugas');
    const key = `${kamar}__${periode}__${petugas}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        id: `gi_${idx}_${kamar}`,
        periode,
        petugas,
        kamar,
        tanggal: pickStr(r, 'tanggal', 'Tanggal Cek', 'periode') || periode,
        items: [],
        bersih: pickStr(r, 'bersih', 'Bersih') === 'Tidak' ? 'Tidak' : 'Ya',
        rapi: pickStr(r, 'rapi', 'Rapi') === 'Tidak' ? 'Tidak' : 'Ya',
        dilarang:
          pickStr(r, 'dilarang', 'Dilarang') === 'Ada' ? 'Ada' : 'Tidak Ada',
        keteranganKamar: pickStr(r, 'keteranganKamar', 'Keterangan Kamar'),
      });
    }

    const entry = grouped.get(key)!;
    const itemCheck: RoomItemCheck = {
      barang,
      jumlahMentah: pickNum(r, 'jumlahMentah', 'Jumlah Mentah'),
      jumlahPasti: pickNum(r, 'jumlahPasti', 'Jumlah Pasti'),
      baik: pickNum(r, 'baik', 'Baik'),
      kurang: pickNum(r, 'kurang', 'Kurang'),
      buruk: pickNum(r, 'buruk', 'Buruk'),
    };
    const existingItemIdx = entry.items.findIndex(
      (it) => it.barang.trim().toLowerCase() === barang.trim().toLowerCase()
    );
    if (existingItemIdx >= 0) {
      entry.items[existingItemIdx] = itemCheck;
    } else {
      entry.items.push(itemCheck);
    }
  });

  return Array.from(grouped.values()).reverse();
}

export function normalizePengajuanList(raw: unknown): PengajuanItem[] {
  const rows = extractArray(raw, 'pengajuan', 'data', 'rows');
  return rows
    .map((r, idx) => {
      const namaBarang = pickStr(r, 'namaBarang', 'Nama Barang');
      if (!namaBarang) return null;
      const rawStatus = pickStr(r, 'status', 'Status').toUpperCase();
      const status: PengajuanStatus =
        rawStatus === 'ACC' || rawStatus === 'SELESAI'
          ? rawStatus
          : 'PENGAJUAN';
      const jumlah = pickNum(r, 'jumlah', 'Jumlah');
      const estimasiHarga = pickNum(r, 'estimasiHarga', 'Estimasi Harga');
      const jumlahHarga =
        pickNum(r, 'jumlahHarga', 'Jumlah Harga') || jumlah * estimasiHarga;

      const item: PengajuanItem = {
        id: pickStr(r, 'id') || `peng_${idx}`,
        tanggal: pickStr(r, 'tanggal', 'Tanggal'),
        namaBarang,
        jumlah,
        estimasiHarga,
        jumlahHarga,
        description: pickStr(r, 'description', 'Description'),
        fotoBarang: pickStr(
          r,
          'fotoBarang',
          'fotoBarangUrl',
          '01_Foto_Barang',
          '01_Barang'
        ),
        fotoShopee: pickStr(
          r,
          'fotoShopee',
          'fotoShopeeUrl',
          '02_Foto_Shopee',
          '02_Shopee'
        ),
        fotoNota: pickStr(
          r,
          'fotoNota',
          'fotoNotaUrl',
          '03_Foto_Nota',
          '03_Nota'
        ),
        status,
        customValues:
          r.customValues && typeof r.customValues === 'object'
            ? (r.customValues as Record<string, string>)
            : {},
      };
      return item;
    })
    .filter((x): x is PengajuanItem => x !== null);
}

export function normalizeOpnameEntries(raw: unknown): OpnameEntry[] {
  const rows = extractArray(raw, 'entries', 'opnameEntries', 'stock', 'data', 'rows');
  return rows
    .map((r, idx) => {
      const kategori = pickStr(r, 'kategori', 'Nama Barang', 'namaBarang', 'name');
      if (!kategori) return null;
      const rawGroup = pickStr(r, 'group', 'Kategori', 'kategoriGroup').toUpperCase();
      const group: OpnameGroup =
        rawGroup === 'RUMAH TANGGA' ? 'RUMAH TANGGA' : 'RESIDENT';

      const entry: OpnameEntry = {
        id: pickStr(r, 'id') || `op_${idx}`,
        group,
        kategori,
        tanggal: pickStr(r, 'tanggal', 'Tanggal'),
        namaPJ: pickStr(r, 'namaPJ', 'Nama PJ'),
        keteranganSTP: pickStr(r, 'keteranganSTP', 'Keterangan STP'),
        jumlah: pickNum(r, 'jumlah', 'Jumlah'),
        stock: pickNum(r, 'stock', 'Stock'),
        totalSebelumnya: pickNum(r, 'totalSebelumnya'),
        totalKeseluruhan: pickNum(
          r,
          'totalKeseluruhan',
          'Total Keseluruhan',
          'sisaStock',
          'Sisa Stock Terakhir'
        ),
      };
      return entry;
    })
    .filter((x): x is OpnameEntry => x !== null);
}

export function normalizeHasilCek(raw: unknown): HasilCekApiData | null {
  if (!raw || typeof raw !== 'object') return null;
  const root =
    'data' in (raw as Record<string, unknown>) &&
    (raw as Record<string, unknown>).data &&
    typeof (raw as Record<string, unknown>).data === 'object'
      ? ((raw as Record<string, unknown>).data as Record<string, unknown>)
      : (raw as Record<string, unknown>);

  // Format 1: { items: string[], rooms: [{ name, values }], totalHasilCek, inventarisAwal, selisih, status }
  if (Array.isArray(root.items) && Array.isArray(root.rooms)) {
    const items = (root.items as unknown[]).map((x) => String(x || '')).filter(Boolean);
    const rooms = (root.rooms as Record<string, unknown>[]).map((r) => ({
      name: pickStr(r, 'name', 'ruangan', 'Ruangan'),
      values: (r.values as Record<string, number>) || {},
    }));
    if (items.length === 0 && rooms.length === 0) return null;
    return {
      items,
      rooms,
      totalHasilCek: root.totalHasilCek as Record<string, number> | undefined,
      inventarisAwal: root.inventarisAwal as Record<string, number> | undefined,
      selisih: root.selisih as Record<string, number> | undefined,
      status: root.status as Record<string, string> | undefined,
    };
  }

  // Format 2: { headers: ['Ruangan', 'Kasur Besar', ...], rows: [...] }
  if (Array.isArray(root.headers) && Array.isArray(root.rows)) {
    const headers = (root.headers as unknown[]).map((h) => String(h || ''));
    const items = headers.slice(1).filter(Boolean);
    const rows = root.rows as unknown[];
    const rooms: Array<{ name: string; values: Record<string, number> }> = [];
    const totalHasilCek: Record<string, number> = {};
    const inventarisAwal: Record<string, number> = {};
    const selisih: Record<string, number> = {};
    const status: Record<string, string> = {};

    rows.forEach((row) => {
      let rowName = '';
      const getVal = (idx: number, colName: string) =>
        Array.isArray(row)
          ? row[idx]
          : (row as Record<string, unknown>)[colName];

      rowName = String(getVal(0, headers[0] || 'Ruangan') || '').trim();
      if (!rowName) return;

      if (rowName === 'TOTAL HASIL CEK') {
        items.forEach((it, idx) => {
          totalHasilCek[it] = Number(getVal(idx + 1, it) || 0);
        });
      } else if (rowName === 'Inventaris Awal') {
        items.forEach((it, idx) => {
          inventarisAwal[it] = Number(getVal(idx + 1, it) || 0);
        });
      } else if (rowName === 'Selisih') {
        items.forEach((it, idx) => {
          selisih[it] = Number(getVal(idx + 1, it) || 0);
        });
      } else if (rowName === 'Status') {
        items.forEach((it, idx) => {
          status[it] = String(getVal(idx + 1, it) || 'pas');
        });
      } else {
        const values: Record<string, number> = {};
        items.forEach((it, idx) => {
          values[it] = Number(getVal(idx + 1, it) || 0);
        });
        rooms.push({ name: rowName, values });
      }
    });

    if (items.length === 0 && rooms.length === 0) return null;
    return { items, rooms, totalHasilCek, inventarisAwal, selisih, status };
  }

  return null;
}

// --- API FETCHERS PER MENU ---

export async function fetchConfig(appsScriptUrl: string): Promise<{
  ok: boolean;
  rooms?: string[];
  opnameItems?: OpnameItemDef[];
  customColumns?: CustomColumn[];
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getConfig'
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };

  const root =
    res.raw.data && typeof res.raw.data === 'object'
      ? (res.raw.data as Record<string, unknown>)
      : res.raw;

  const rooms = Array.isArray(root.rooms)
    ? (root.rooms as unknown[]).map((r) => String(r || '').trim()).filter(Boolean)
    : undefined;

  const rawOpname = Array.isArray(root.opnameItems)
    ? root.opnameItems
    : Array.isArray(root.jenisStock)
    ? root.jenisStock
    : undefined;

  const opnameItems = rawOpname
    ? (rawOpname as unknown[])
        .map((it): OpnameItemDef | null => {
          if (typeof it === 'string') {
            const parts = it.split(' - ');
            if (parts.length >= 2) {
              const g = parts[0].trim().toUpperCase();
              return {
                group: g === 'RUMAH TANGGA' ? 'RUMAH TANGGA' : 'RESIDENT',
                name: parts.slice(1).join(' - ').trim(),
              };
            }
            return { group: 'RESIDENT', name: it.trim() };
          }
          if (it && typeof it === 'object') {
            const obj = it as Record<string, unknown>;
            const g = pickStr(obj, 'group', 'Kategori').toUpperCase();
            const name = pickStr(obj, 'name', 'Nama Barang', 'nama');
            if (!name) return null;
            return {
              group: g === 'RUMAH TANGGA' ? 'RUMAH TANGGA' : 'RESIDENT',
              name,
            };
          }
          return null;
        })
        .filter((x): x is OpnameItemDef => x !== null)
    : undefined;

  const customColumns = Array.isArray(root.customColumns)
    ? (root.customColumns as CustomColumn[])
    : undefined;

  return { ok: true, rooms, opnameItems, customColumns };
}

export async function fetchInventaris(appsScriptUrl: string): Promise<{
  ok: boolean;
  items?: InventarisItem[];
  customColumns?: CustomColumn[];
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getInventaris'
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };

  const root =
    res.raw.data && typeof res.raw.data === 'object' && !Array.isArray(res.raw.data)
      ? (res.raw.data as Record<string, unknown>)
      : res.raw;

  const items = normalizeInventarisList(res.raw);
  const customColumns = Array.isArray(root.customColumns)
    ? (root.customColumns as CustomColumn[])
    : undefined;

  return { ok: true, items, customColumns };
}

export async function fetchCekKamar(appsScriptUrl: string): Promise<{
  ok: boolean;
  roomChecks?: RoomGICheck[];
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getCekKamar'
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };
  return { ok: true, roomChecks: normalizeRoomChecks(res.raw) };
}

export async function fetchHasilCek(appsScriptUrl: string): Promise<{
  ok: boolean;
  hasilCekData?: HasilCekApiData | null;
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getHasilCek'
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };
  return { ok: true, hasilCekData: normalizeHasilCek(res.raw) };
}

export async function fetchPengajuan(appsScriptUrl: string): Promise<{
  ok: boolean;
  items?: PengajuanItem[];
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getPengajuan'
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };
  return { ok: true, items: normalizePengajuanList(res.raw) };
}

export async function fetchStock(
  appsScriptUrl: string,
  jenis?: string
): Promise<{
  ok: boolean;
  entries?: OpnameEntry[];
  error?: string;
}> {
  const res = await getFromAppsScript<Record<string, unknown>>(
    appsScriptUrl,
    'getStock',
    jenis ? { jenis } : undefined
  );
  if (!res.ok || !res.raw) return { ok: false, error: res.error };
  return { ok: true, entries: normalizeOpnameEntries(res.raw) };
}

export async function pullFromAppsScript(
  appsScriptUrl: string
): Promise<{ ok: boolean; data?: Partial<AppDataState>; error?: string }> {
  const targetUrl = getEffectiveUrl(appsScriptUrl);
  if (!isValidAppsScriptUrl(targetUrl)) {
    return { ok: false, error: 'URL Web App Apps Script belum diisi dengan benar.' };
  }

  // Panggil semua endpoint GET spesifik secara paralel
  const [cfgRes, invRes, cekRes, hasilRes, pengRes, stockRes] =
    await Promise.all([
      fetchConfig(targetUrl),
      fetchInventaris(targetUrl),
      fetchCekKamar(targetUrl),
      fetchHasilCek(targetUrl),
      fetchPengajuan(targetUrl),
      fetchStock(targetUrl),
    ]);

  const anyOk =
    cfgRes.ok ||
    invRes.ok ||
    cekRes.ok ||
    hasilRes.ok ||
    pengRes.ok ||
    stockRes.ok;

  if (anyOk) {
    return {
      ok: true,
      data: {
        ...(cfgRes.rooms ? { rooms: cfgRes.rooms } : {}),
        ...(cfgRes.opnameItems ? { opnameItems: cfgRes.opnameItems } : {}),
        ...(cfgRes.customColumns || invRes.customColumns
          ? {
              customColumns:
                invRes.customColumns ?? cfgRes.customColumns ?? [],
            }
          : {}),
        ...(invRes.ok ? { inventaris: invRes.items ?? [] } : {}),
        ...(cekRes.ok ? { roomChecks: cekRes.roomChecks ?? [] } : {}),
        ...(hasilRes.ok ? { hasilCekData: hasilRes.hasilCekData ?? null } : {}),
        ...(pengRes.ok ? { pengajuan: pengRes.items ?? [] } : {}),
        ...(stockRes.ok ? { opnameEntries: stockRes.entries ?? [] } : {}),
      },
    };
  }

  // Fallback jika Apps Script lama hanya mendukung GET tanpa ?action=
  const fallback = await getFromAppsScript<Record<string, unknown>>(
    targetUrl,
    ''
  );
  if (fallback.ok && fallback.raw) {
    const rawData =
      fallback.raw.data && typeof fallback.raw.data === 'object'
        ? (fallback.raw.data as Record<string, unknown>)
        : fallback.raw;
    return {
      ok: true,
      data: {
        inventaris: normalizeInventarisList(rawData.inventaris ?? []),
        customColumns: Array.isArray(rawData.customColumns)
          ? (rawData.customColumns as CustomColumn[])
          : [],
        rooms: Array.isArray(rawData.rooms)
          ? (rawData.rooms as string[])
          : [],
        pengajuan: normalizePengajuanList(rawData.pengajuan ?? []),
        opnameItems: Array.isArray(rawData.opnameItems)
          ? (rawData.opnameItems as OpnameItemDef[])
          : [],
      },
    };
  }

  return {
    ok: false,
    error:
      invRes.error ||
      cfgRes.error ||
      fallback.error ||
      'Tidak dapat menghubungi Apps Script.',
  };
}
