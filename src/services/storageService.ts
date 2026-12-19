import {
  AppDataState,
  AppPreferences,
  AppUserAccount,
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

export const LEGACY_API_URL =
  'https://script.google.com/macros/s/AKfycbzLJyuzwZa-w8lDjBmS3S9GrCquc7xE6EgouIyVDbfOOHGsELQCiOc3kV7CUr/exec';

export const API_URL =
  'https://script.google.com/macros/s/AKfycbzdIPbDX_i3Vhqlm-Vdq6Zy6k8nQLyH3lTOQgCHUc_7PZSMSHWO4CZy0CSDFXOqHerN/exec';

const STORAGE_KEY = 'nawasena_aset_state_v4';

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

export const DEFAULT_ROOMS: string[] = [
  'Kamar 1',
  'Kamar 2',
  'Kamar 3 - Kamar Cewek',
  'Kamar Intervensi Krisis',
  'Ruang Konseling',
  'Office',
  'Ruang Laktasi',
  'Resepsionis Depan + Samping',
  'Resepsionis Dalam',
  'Ruang Meeting',
  'Aula Luar - Depan',
  'Aula Dalam',
  'Pantry',
];

export function getInitialState(): AppDataState {
  const defaultState: AppDataState = {
    appsScriptUrl: API_URL,
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
    inventaris: [],
    customColumns: [],
    rooms: [...DEFAULT_ROOMS],
    roomChecks: [],
    pengajuan: [],
    opnameItems: [],
    opnameEntries: [],
    hasilCekData: null,
    lastSyncedAt: null,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Bersihkan sisa cache lama (v3) & draft pengajuan/cek kamar agar uji coba benar-benar kosong
      [
        'nawasena_aset_state_v3',
        INV_DRAFTS_KEY,
        PENGAJUAN_DRAFTS_KEY,
        AJUKAN_BARANG_SESSION_KEY,
        DAILY_CEK_SESSION_KEY,
      ].forEach((oldKey) => {
        try {
          localStorage.removeItem(oldKey);
        } catch {
          // abaikan
        }
      });
      return defaultState;
    }
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    const savedRooms =
      Array.isArray(parsed.rooms) && parsed.rooms.length > 0
        ? parsed.rooms.map((r) => String(r || '').trim()).filter(Boolean)
        : [...DEFAULT_ROOMS];
    return {
      ...defaultState,
      ...parsed,
      appsScriptUrl:
        isValidAppsScriptUrl(parsed.appsScriptUrl || '') &&
        parsed.appsScriptUrl!.trim() !== LEGACY_API_URL
          ? parsed.appsScriptUrl!.trim()
          : API_URL,
      inventaris: Array.isArray(parsed.inventaris) ? parsed.inventaris : [],
      customColumns: Array.isArray(parsed.customColumns)
        ? parsed.customColumns
        : [],
      rooms: savedRooms,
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

const AJUKAN_BARANG_SESSION_KEY = 'nawasena_ajukan_barang_session_v1';

export interface AjukanBarangSession {
  tanggal: string;
  namaPetugas: string;
  items: PengajuanItem[];
}

export function loadAjukanBarangSession(): AjukanBarangSession {
  const today = todayISO();
  const empty: AjukanBarangSession = {
    tanggal: today,
    namaPetugas: '',
    items: [],
  };
  try {
    const raw = localStorage.getItem(AJUKAN_BARANG_SESSION_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<AjukanBarangSession>;
    return {
      tanggal: typeof parsed.tanggal === 'string' && parsed.tanggal ? parsed.tanggal : today,
      namaPetugas: typeof parsed.namaPetugas === 'string' ? parsed.namaPetugas : '',
      items: Array.isArray(parsed.items) ? (parsed.items as PengajuanItem[]) : [],
    };
  } catch {
    return empty;
  }
}

export function saveAjukanBarangSession(session: AjukanBarangSession): void {
  try {
    localStorage.setItem(AJUKAN_BARANG_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function clearAjukanBarangSession(): void {
  try {
    localStorage.removeItem(AJUKAN_BARANG_SESSION_KEY);
  } catch {
    // Abaikan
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

const STAFF_FEATURE_CONFIG_KEY = 'nawasena_staff_feature_config_v2';

export const DEFAULT_STAFF_FEATURE_CONFIG: StaffFeatureConfig = {
  showInventaris: false,
  showRoomGi: true,
  showHasilCek: false,
  showPengajuan: true,
  showOpname: false,
  showDashboardSearch: true,
  showInventarisSummary: false,
  showInventarisDiagram: false,
  showInventarisStockCols: false,
  showRoomItemQty: true,
  allowStaffAddRoomItem: true,
  showRoomConditionChecks: true,
  showHasilCekDiagram: false,
  showHasilCekNeraca: false,
  allowStaffCreatePengajuan: true,
  allowStaffAccOrNota: false,
  showPengajuanHarga: true,
  showOpnameStokAwal: false,
  showOpnameRekap: false,
};

export function loadStaffFeatureConfig(): StaffFeatureConfig {
  try {
    const raw = localStorage.getItem(STAFF_FEATURE_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_STAFF_FEATURE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<StaffFeatureConfig>;
    const pickBool = (val: unknown, fallback: boolean) =>
      typeof val === 'boolean' ? val : fallback;
    return {
      showInventaris: pickBool(parsed.showInventaris, DEFAULT_STAFF_FEATURE_CONFIG.showInventaris),
      showRoomGi: pickBool(parsed.showRoomGi, DEFAULT_STAFF_FEATURE_CONFIG.showRoomGi),
      showHasilCek: pickBool(parsed.showHasilCek, DEFAULT_STAFF_FEATURE_CONFIG.showHasilCek),
      showPengajuan: pickBool(parsed.showPengajuan, DEFAULT_STAFF_FEATURE_CONFIG.showPengajuan),
      showOpname: pickBool(parsed.showOpname, DEFAULT_STAFF_FEATURE_CONFIG.showOpname),
      showDashboardSearch: pickBool(parsed.showDashboardSearch, DEFAULT_STAFF_FEATURE_CONFIG.showDashboardSearch),
      showInventarisSummary: pickBool(parsed.showInventarisSummary, DEFAULT_STAFF_FEATURE_CONFIG.showInventarisSummary),
      showInventarisDiagram: pickBool(parsed.showInventarisDiagram, DEFAULT_STAFF_FEATURE_CONFIG.showInventarisDiagram),
      showInventarisStockCols: pickBool(parsed.showInventarisStockCols, DEFAULT_STAFF_FEATURE_CONFIG.showInventarisStockCols),
      showRoomItemQty: pickBool(parsed.showRoomItemQty, DEFAULT_STAFF_FEATURE_CONFIG.showRoomItemQty),
      allowStaffAddRoomItem: pickBool(parsed.allowStaffAddRoomItem, DEFAULT_STAFF_FEATURE_CONFIG.allowStaffAddRoomItem),
      showRoomConditionChecks: pickBool(parsed.showRoomConditionChecks, DEFAULT_STAFF_FEATURE_CONFIG.showRoomConditionChecks),
      showHasilCekDiagram: pickBool(parsed.showHasilCekDiagram, DEFAULT_STAFF_FEATURE_CONFIG.showHasilCekDiagram),
      showHasilCekNeraca: pickBool(parsed.showHasilCekNeraca, DEFAULT_STAFF_FEATURE_CONFIG.showHasilCekNeraca),
      allowStaffCreatePengajuan: pickBool(parsed.allowStaffCreatePengajuan, DEFAULT_STAFF_FEATURE_CONFIG.allowStaffCreatePengajuan),
      allowStaffAccOrNota: pickBool(parsed.allowStaffAccOrNota, DEFAULT_STAFF_FEATURE_CONFIG.allowStaffAccOrNota),
      showPengajuanHarga: pickBool(parsed.showPengajuanHarga, DEFAULT_STAFF_FEATURE_CONFIG.showPengajuanHarga),
      showOpnameStokAwal: pickBool(parsed.showOpnameStokAwal, DEFAULT_STAFF_FEATURE_CONFIG.showOpnameStokAwal),
      showOpnameRekap: pickBool(parsed.showOpnameRekap, DEFAULT_STAFF_FEATURE_CONFIG.showOpnameRekap),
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

const APP_PREFERENCES_KEY = 'nawasena_app_preferences_v1';
const OWNED_PENGAJUAN_IDS_KEY = 'nawasena_owned_pengajuan_ids_v1';

export const DEFAULT_APP_USERS: AppUserAccount[] = [
  { id: 'usr_admin_1', code: 'ADM-01', name: 'Admin Utama', role: 'admin' },
  { id: 'usr_staff_1', code: 'STF-01', name: 'Staff Operasional', role: 'staff' },
];

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  foundationName: 'Yayasan Nawasena Arsa Indonesia',
  activeUserName: 'Admin Utama',
  users: [...DEFAULT_APP_USERS],
};

export function loadAppPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(APP_PREFERENCES_KEY);
    if (!raw) {
      return {
        ...DEFAULT_APP_PREFERENCES,
        users: [...DEFAULT_APP_USERS],
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const users = Array.isArray(parsed.users)
      ? parsed.users
          .filter((u): u is AppUserAccount => !!u && typeof u.name === 'string' && u.name.trim() !== '')
          .map((u, idx) => ({
            id: u.id || `usr_${idx}`,
            code:
              typeof u.code === 'string' && u.code.trim()
                ? u.code.trim()
                : `${u.role === 'admin' ? 'ADM' : 'STF'}-${String(idx + 1).padStart(2, '0')}`,
            name: u.name.trim(),
            role: (u.role === 'admin' ? 'admin' : 'staff') as 'admin' | 'staff',
          }))
      : [];
    return {
      foundationName:
        typeof parsed.foundationName === 'string' && parsed.foundationName.trim()
          ? parsed.foundationName.trim()
          : DEFAULT_APP_PREFERENCES.foundationName,
      activeUserName:
        typeof parsed.activeUserName === 'string' && parsed.activeUserName.trim()
          ? parsed.activeUserName.trim()
          : DEFAULT_APP_PREFERENCES.activeUserName,
      users: users.length > 0 ? users : [...DEFAULT_APP_USERS],
    };
  } catch {
    return {
      ...DEFAULT_APP_PREFERENCES,
      users: [...DEFAULT_APP_USERS],
    };
  }
}

export function saveAppPreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(APP_PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // Abaikan
  }
}

export function loadOwnedPengajuanIds(): string[] {
  try {
    const raw = localStorage.getItem(OWNED_PENGAJUAN_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveOwnedPengajuanIds(ids: string[]): void {
  try {
    localStorage.setItem(OWNED_PENGAJUAN_IDS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Abaikan
  }
}

export function addOwnedPengajuanId(id: string): string[] {
  const prev = loadOwnedPengajuanIds();
  const next = Array.from(new Set([...prev, id]));
  saveOwnedPengajuanIds(next);
  return next;
}

export interface StaffSession {
  id: string;
  name: string;
  code: string;
  loggedInAt: string;
}

const STAFF_SESSION_KEY = 'nawasena_staff_session_v1';

export function loadStaffSession(): StaffSession | null {
  try {
    const raw = localStorage.getItem(STAFF_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StaffSession>;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `stf_${Date.now()}`,
      name: parsed.name.trim(),
      code: typeof parsed.code === 'string' ? parsed.code.trim() : '',
      loggedInAt:
        typeof parsed.loggedInAt === 'string' && parsed.loggedInAt
          ? parsed.loggedInAt
          : todayISO(),
    };
  } catch {
    return null;
  }
}

export function saveStaffSession(session: StaffSession): void {
  try {
    localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Abaikan
  }
}

export function clearStaffSession(): void {
  try {
    localStorage.removeItem(STAFF_SESSION_KEY);
  } catch {
    // Abaikan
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
      const kurang = pickNum(r, 'kurang', 'Kurang', 'Kurang Baik', 'kurangBaik');
      const buruk = pickNum(
        r,
        'buruk',
        'Buruk',
        'Perlu Diganti',
        'Perlu Diganti / Rusak',
        'perluDiganti'
      );
      const totalStock =
        pickNum(r, 'totalStock', 'Total Stock', 'Total', 'total') ||
        baik + kurang + buruk;
      const nomor = pickNum(r, 'nomor', 'Nomor', 'no', 'No') || idx + 1;
      const item: InventarisItem = {
        id: pickStr(r, 'id') || `inv_${nomor}_${idx}`,
        nomor,
        kelompok:
          pickStr(r, 'kelompok', 'Kelompok', 'Ruangan', 'ruangan', 'Kamar', 'kamar', 'group', 'bagian') ||
          undefined,
        inspectionDate: pickStr(
          r,
          'inspectionDate',
          'Inspection Date',
          'Tanggal Update',
          'tanggalCek'
        ),
        namaBarang,
        stock: pickNum(r, 'stock', 'Stock') || totalStock,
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

  const mapBersih = (val: string) => {
    const low = val.trim().toLowerCase();
    return low === 'belum' || low === 'tidak' ? 'Belum' : 'Ya';
  };
  const mapDilarang = (val: string) => {
    const low = val.trim().toLowerCase();
    return low === 'ada' ? 'Ada' : 'Aman';
  };

  if (Array.isArray(rows[0].items)) {
    return rows.map((r, idx) => ({
      id: pickStr(r, 'id') || `gi_${idx}`,
      periode:
        pickStr(r, 'periode', 'Periode', 'tanggal', 'Tanggal', 'Tanggal Cek') ||
        todayISO(),
      petugas: pickStr(r, 'petugas', 'Petugas', 'Nama PJ', 'namaPJ'),
      jamCek: pickStr(r, 'jamCek', 'Jam Cek', 'jam') || undefined,
      kamar: pickStr(r, 'kamar', 'KAMAR', 'Kamar', 'Ruangan', 'ruangan'),
      tanggal:
        pickStr(r, 'tanggal', 'Tanggal', 'Tanggal Cek', 'periode') || todayISO(),
      items: (r.items as Record<string, unknown>[]).map((it) => {
        const baik = pickNum(it, 'baik', 'Baik', 'Hasil Cek Baik');
        const kurang = pickNum(
          it,
          'kurang',
          'Kurang',
          'Kurang Baik',
          'Hasil Cek Kurang Baik'
        );
        const buruk = pickNum(
          it,
          'buruk',
          'Buruk',
          'Perlu Diganti',
          'Hasil Cek Perlu Diganti / Rusak'
        );
        const jumlahPasti =
          pickNum(it, 'jumlahPasti', 'Jumlah Pasti') || baik + kurang + buruk;
        return {
          barang: pickStr(it, 'barang', 'Barang', 'Nama Barang', 'namaBarang'),
          jumlahMentah: pickNum(
            it,
            'jumlahMentah',
            'Jumlah Mentah',
            'Stok Awal',
            'stokAwal'
          ),
          jumlahPasti,
          baik,
          kurang,
          buruk,
          editedBy: pickStr(it, 'editedBy', 'Diedit Oleh') || undefined,
          editedAt: pickStr(it, 'editedAt', 'Tanggal Edit') || undefined,
          editReason: pickStr(it, 'editReason', 'Alasan Edit') || undefined,
        };
      }),
      bersih: mapBersih(pickStr(r, 'bersih', 'Bersih', 'Kamar Bersih?')),
      rapi: mapBersih(pickStr(r, 'rapi', 'Rapi', 'Kamar Rapi?')),
      dilarang: mapDilarang(pickStr(r, 'dilarang', 'Dilarang', 'Ada Barang yang Dilarang?')),
      keteranganKamar: pickStr(r, 'keteranganKamar', 'Keterangan Kamar', 'Catatan Temuan', 'catatan'),
      editedBy: pickStr(r, 'editedBy', 'Diedit Oleh') || undefined,
      editedAt: pickStr(r, 'editedAt', 'Tanggal Edit') || undefined,
      editReason: pickStr(r, 'editReason', 'Alasan Edit') || undefined,
      approvalStatus: (() => {
        const s = pickStr(r, 'approvalStatus', 'Status Approve', 'Status Verifikasi').toLowerCase();
        if (s === 'approved' || s === 'needs_review' || s === 'pending' || s === 'rejected') return s;
        if (s.includes('disetujui')) return 'approved';
        if (s.includes('tidak acc')) return 'rejected';
        if (s.includes('menunggu')) return 'pending';
        return undefined;
      })(),
      approvalDecision: (() => {
        const d = pickStr(r, 'approvalDecision').toLowerCase();
        if (
          d === 'approved_same' ||
          d === 'accepted_staff' ||
          d === 'kept_admin' ||
          d === 'rejected'
        ) {
          return d;
        }
        return undefined;
      })(),
      locked: r.locked === true || String(r.locked || '').toLowerCase() === 'true',
      approvedBy: pickStr(r, 'approvedBy', 'Disetujui Oleh', 'Nama Admin') || undefined,
      approvedAt: pickStr(r, 'approvedAt', 'Tanggal Approve', 'Tanggal ACC') || undefined,
      approvalNote: pickStr(r, 'approvalNote', 'Catatan Approve', 'Alasan', 'Alasan Tidak ACC') || undefined,
    }));
  }

  // Baris flat dari sheet "Cek Kamar" atau "Room GI"
  const grouped = new Map<string, RoomGICheck>();
  rows.forEach((r, idx) => {
    const kamar = pickStr(r, 'kamar', 'KAMAR', 'Kamar', 'Ruangan', 'ruangan');
    const barang = pickStr(r, 'barang', 'Barang', 'Nama Barang', 'namaBarang');
    if (!kamar || !barang) return;
    const periode =
      pickStr(r, 'periode', 'Periode', 'Tanggal', 'tanggal', 'Tanggal Cek') ||
      todayISO();
    const petugas = pickStr(r, 'petugas', 'Petugas', 'Nama PJ', 'namaPJ');
    const jamCek = pickStr(r, 'jamCek', 'Jam Cek', 'jam');
    const key = `${kamar}__${periode}__${petugas}__${jamCek}`;

    const editedBy = pickStr(r, 'editedBy', 'Diedit Oleh') || undefined;
    const editedAt = pickStr(r, 'editedAt', 'Tanggal Edit') || undefined;
    const editReason = pickStr(r, 'editReason', 'Alasan Edit') || undefined;
    const approvalStatusRaw = pickStr(r, 'approvalStatus', 'Status Approve', 'Status Verifikasi').toLowerCase();
    const approvalStatus: 'approved' | 'needs_review' | 'pending' | 'rejected' | undefined =
      approvalStatusRaw === 'approved' ||
      approvalStatusRaw === 'needs_review' ||
      approvalStatusRaw === 'pending' ||
      approvalStatusRaw === 'rejected'
        ? (approvalStatusRaw as 'approved' | 'needs_review' | 'pending' | 'rejected')
        : approvalStatusRaw.includes('disetujui')
        ? 'approved'
        : approvalStatusRaw.includes('tidak acc')
        ? 'rejected'
        : approvalStatusRaw.includes('menunggu')
        ? 'pending'
        : undefined;
    const approvalDecisionRaw = pickStr(r, 'approvalDecision').toLowerCase();
    const approvalDecision: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected' | undefined =
      approvalDecisionRaw === 'approved_same' ||
      approvalDecisionRaw === 'accepted_staff' ||
      approvalDecisionRaw === 'kept_admin' ||
      approvalDecisionRaw === 'rejected'
        ? (approvalDecisionRaw as 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected')
        : undefined;
    const locked =
      r.locked === true || String(r.locked || '').toLowerCase() === 'true';
    const approvedBy = pickStr(r, 'approvedBy', 'Disetujui Oleh', 'Nama Admin') || undefined;
    const approvedAt = pickStr(r, 'approvedAt', 'Tanggal Approve', 'Tanggal ACC') || undefined;
    const approvalNote =
      pickStr(r, 'approvalNote', 'Catatan Approve', 'Alasan', 'Alasan Tidak ACC') || undefined;

    if (!grouped.has(key)) {
      grouped.set(key, {
        id: `gi_${idx}_${kamar}`,
        periode,
        petugas,
        jamCek: jamCek || undefined,
        kamar,
        tanggal:
          pickStr(r, 'tanggal', 'Tanggal', 'Tanggal Cek', 'periode') || periode,
        items: [],
        bersih: mapBersih(pickStr(r, 'bersih', 'Bersih', 'Kamar Bersih?')),
        rapi: mapBersih(pickStr(r, 'rapi', 'Rapi', 'Kamar Rapi?')),
        dilarang: mapDilarang(pickStr(r, 'dilarang', 'Dilarang', 'Ada Barang yang Dilarang?')),
        keteranganKamar: pickStr(r, 'keteranganKamar', 'Keterangan Kamar', 'Catatan Temuan', 'catatan'),
        editedBy,
        editedAt,
        editReason,
        approvalStatus,
        approvalDecision,
        locked: locked || approvalStatus === 'approved',
        approvedBy,
        approvedAt,
        approvalNote,
      });
    }

    const entry = grouped.get(key)!;
    if (editedBy && !entry.editedBy) entry.editedBy = editedBy;
    if (editedAt && !entry.editedAt) entry.editedAt = editedAt;
    if (editReason && !entry.editReason) entry.editReason = editReason;
    if (approvalStatus && !entry.approvalStatus) entry.approvalStatus = approvalStatus;
    if (approvalDecision && !entry.approvalDecision) entry.approvalDecision = approvalDecision;
    if (locked || approvalStatus === 'approved') entry.locked = true;
    if (approvedBy && !entry.approvedBy) entry.approvedBy = approvedBy;
    if (approvedAt && !entry.approvedAt) entry.approvedAt = approvedAt;
    if (approvalNote && !entry.approvalNote) entry.approvalNote = approvalNote;

    const baik = pickNum(r, 'baik', 'Baik', 'Hasil Cek Baik');
    const kurang = pickNum(
      r,
      'kurang',
      'Kurang',
      'Kurang Baik',
      'Hasil Cek Kurang Baik'
    );
    const buruk = pickNum(
      r,
      'buruk',
      'Buruk',
      'Perlu Diganti',
      'Hasil Cek Perlu Diganti / Rusak'
    );
    const jumlahPasti =
      pickNum(r, 'jumlahPasti', 'Jumlah Pasti') || baik + kurang + buruk;
    const itemCheck: RoomItemCheck = {
      barang,
      jumlahMentah: pickNum(
        r,
        'jumlahMentah',
        'Jumlah Mentah',
        'Stok Awal',
        'stokAwal'
      ),
      jumlahPasti,
      baik,
      kurang,
      buruk,
      editedBy,
      editedAt,
      editReason,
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
      const rawStatus = pickStr(r, 'status', 'Status').trim().toUpperCase();
      let status: PengajuanStatus = 'Menunggu';
      if (rawStatus === 'ACC' || rawStatus === 'DISETUJUI') status = 'Disetujui';
      else if (rawStatus === 'DITOLAK' || rawStatus === 'TOLAK') status = 'Ditolak';
      else if (rawStatus === 'SELESAI' || rawStatus === 'SUDAH DIBELI') status = 'Sudah Dibeli';

      const jumlah = pickNum(r, 'jumlah', 'Jumlah');
      const estimasiHarga = pickNum(r, 'estimasiHarga', 'Estimasi Harga');
      const jumlahHarga =
        pickNum(r, 'jumlahHarga', 'Jumlah Harga') || jumlah * estimasiHarga;

      const item: PengajuanItem = {
        id: pickStr(r, 'id') || `peng_${idx}`,
        tanggal: pickStr(r, 'tanggal', 'Tanggal Pengajuan', 'Tanggal'),
        ruangan: pickStr(r, 'ruangan', 'Ruangan', 'kamar', 'Kamar') || undefined,
        namaPengaju:
          pickStr(
            r,
            'namaPengaju',
            'namaPetugas',
            'Nama Petugas',
            'Nama Pengaju',
            'pengaju'
          ) || undefined,
        namaBarang,
        jumlah,
        estimasiHarga,
        jumlahHarga,
        description: pickStr(r, 'description', 'Description'),
        fotoBarang: pickStr(
          r,
          'fotoBarang',
          'fotoBarangUrl',
          'Link Foto Barang',
          '01_Foto_Barang',
          '01_Barang'
        ),
        fotoShopee: pickStr(
          r,
          'fotoShopee',
          'fotoShopeeUrl',
          'Link Foto Barang di Toko Online',
          '02_Harga_Online',
          '02_Foto_Shopee',
          '02_Shopee'
        ),
        fotoNota: pickStr(
          r,
          'fotoNota',
          'fotoNotaUrl',
          'Link Foto Nota',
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
            const rawMin = obj.minStock ?? obj.jumlahMinimum ?? obj['Jumlah Minimum'];
            const rawInit = obj.initialStock ?? obj.stockAwal ?? obj['Stock Awal'];
            const unit = pickStr(obj, 'unit', 'satuan', 'Satuan');
            const createdAt = pickStr(obj, 'createdAt', 'tanggalInput', 'Tanggal Input');
            const createdBy = pickStr(obj, 'createdBy', 'namaAdmin', 'Nama Admin');
            const minStock =
              rawMin !== undefined && rawMin !== '' && Number.isFinite(Number(rawMin))
                ? Math.max(0, Number(rawMin))
                : undefined;
            const initialStock =
              rawInit !== undefined && rawInit !== '' && Number.isFinite(Number(rawInit))
                ? Math.max(0, Number(rawInit))
                : undefined;
            return {
              group: g === 'RUMAH TANGGA' ? 'RUMAH TANGGA' : 'RESIDENT',
              name,
              ...(minStock !== undefined ? { minStock } : {}),
              ...(unit ? { unit } : {}),
              ...(initialStock !== undefined ? { initialStock } : {}),
              ...(createdAt ? { createdAt } : {}),
              ...(createdBy ? { createdBy } : {}),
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
