import { AppDataState } from '../types';
import { DEFAULT_DRIVE_FOLDER_ID, DEFAULT_SPREADSHEET_ID } from '../utils/appsScriptCode';

const STORAGE_KEY = 'nawasena_aset_state_v2';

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
  const today = todayISO();
  const defaultState: AppDataState = {
    appsScriptUrl: '[TEMPEL URL WEB APP KAMU DI SINI SETELAH DEPLOY]',
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
    inventaris: [
      {
        id: 'inv-1',
        nomor: 1,
        inspectionDate: today,
        namaBarang: 'Kasur Besar',
        stock: 14,
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: 14,
        kurang: 0,
        buruk: 0,
        totalStock: 14,
        customValues: {},
      },
      {
        id: 'inv-2',
        nomor: 2,
        inspectionDate: today,
        namaBarang: 'Kasur Kecil',
        stock: 46,
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: 42,
        kurang: 4,
        buruk: 0,
        totalStock: 46,
        customValues: {},
      },
      {
        id: 'inv-3',
        nomor: 3,
        inspectionDate: today,
        namaBarang: 'Bantal',
        stock: 49,
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: 45,
        kurang: 4,
        buruk: 0,
        totalStock: 49,
        customValues: {},
      },
      {
        id: 'inv-4',
        nomor: 4,
        inspectionDate: today,
        namaBarang: 'Guling',
        stock: 6,
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: 5,
        kurang: 1,
        buruk: 0,
        totalStock: 6,
        customValues: {},
      },
      {
        id: 'inv-5',
        nomor: 5,
        inspectionDate: today,
        namaBarang: 'Sprei Besar',
        stock: 20,
        tanggalMasuk: today,
        qtyIn: 0,
        tanggalKeluar: '',
        qtyOut: 0,
        baik: 18,
        kurang: 2,
        buruk: 0,
        totalStock: 20,
        customValues: {},
      },
    ],
    customColumns: [],
    rooms: [
      'Kamar 1',
      'Kamar 2',
      'Kamar 3',
      'Rg. Konseling',
      'Rg. Kesehatan',
      'Rg. Laktasi',
      'Gudang',
    ],
    roomChecks: [
      {
        id: 'gi-seed-1',
        periode: today,
        petugas: 'Petugas Awal',
        kamar: 'Rg. Konseling',
        tanggal: today,
        items: [
          { barang: 'Kasur Besar', jumlahMentah: 2, jumlahPasti: 2, baik: 2, kurang: 0, buruk: 0 },
          { barang: 'Kasur Kecil', jumlahMentah: 4, jumlahPasti: 4, baik: 4, kurang: 0, buruk: 0 },
          { barang: 'Bantal', jumlahMentah: 6, jumlahPasti: 6, baik: 6, kurang: 0, buruk: 0 },
          { barang: 'Guling', jumlahMentah: 1, jumlahPasti: 1, baik: 1, kurang: 0, buruk: 0 },
          { barang: 'Sprei Besar', jumlahMentah: 3, jumlahPasti: 3, baik: 3, kurang: 0, buruk: 0 },
        ],
        bersih: 'Ya',
        rapi: 'Ya',
        dilarang: 'Tidak Ada',
        keteranganKamar: 'Bersih dan rapi',
      },
      {
        id: 'gi-seed-2',
        periode: today,
        petugas: 'Petugas Awal',
        kamar: 'Kamar 1',
        tanggal: today,
        items: [
          { barang: 'Kasur Besar', jumlahMentah: 4, jumlahPasti: 4, baik: 4, kurang: 0, buruk: 0 },
          { barang: 'Kasur Kecil', jumlahMentah: 10, jumlahPasti: 10, baik: 10, kurang: 0, buruk: 0 },
          { barang: 'Bantal', jumlahMentah: 15, jumlahPasti: 15, baik: 15, kurang: 0, buruk: 0 },
          { barang: 'Guling', jumlahMentah: 1, jumlahPasti: 1, baik: 1, kurang: 0, buruk: 0 },
          { barang: 'Sprei Besar', jumlahMentah: 6, jumlahPasti: 6, baik: 6, kurang: 0, buruk: 0 },
        ],
        bersih: 'Ya',
        rapi: 'Ya',
        dilarang: 'Tidak Ada',
        keteranganKamar: 'Lengkap',
      },
      {
        id: 'gi-seed-3',
        periode: today,
        petugas: 'Petugas Awal',
        kamar: 'Kamar 2',
        tanggal: today,
        items: [
          { barang: 'Kasur Besar', jumlahMentah: 3, jumlahPasti: 3, baik: 3, kurang: 0, buruk: 0 },
          { barang: 'Kasur Kecil', jumlahMentah: 12, jumlahPasti: 12, baik: 12, kurang: 0, buruk: 0 },
          { barang: 'Bantal', jumlahMentah: 18, jumlahPasti: 18, baik: 18, kurang: 0, buruk: 0 },
          { barang: 'Guling', jumlahMentah: 0, jumlahPasti: 0, baik: 0, kurang: 0, buruk: 0 },
          { barang: 'Sprei Besar', jumlahMentah: 5, jumlahPasti: 5, baik: 5, kurang: 0, buruk: 0 },
        ],
        bersih: 'Ya',
        rapi: 'Ya',
        dilarang: 'Tidak Ada',
        keteranganKamar: 'Sprei cadangan cukup',
      },
    ],
    pengajuan: [
      {
        id: 'peng-1',
        tanggal: today,
        namaBarang: 'Sprei Katun Polos',
        jumlah: 5,
        estimasiHarga: 50000,
        jumlahHarga: 250000,
        description: 'Warna biru muda ukuran single untuk Kamar 1 & 2',
        fotoBarang: '',
        fotoShopee: '',
        fotoNota: '',
        status: 'PENGAJUAN',
        customValues: {},
      },
    ],
    opnameItems: [
      { group: 'RESIDENT', name: 'Sabun Mandi' },
      { group: 'RESIDENT', name: 'Shampoo' },
      { group: 'RESIDENT', name: 'Sikat Gigi' },
      { group: 'RUMAH TANGGA', name: 'Sabun Cuci Baju' },
      { group: 'RUMAH TANGGA', name: 'Sabun Cuci Piring' },
      { group: 'RUMAH TANGGA', name: 'Wipol' },
      { group: 'RUMAH TANGGA', name: 'Sabun Tangan' },
      { group: 'RUMAH TANGGA', name: 'Pasta Gigi' },
      { group: 'RUMAH TANGGA', name: 'Antiseptik' },
    ],
    opnameEntries: [
      {
        id: 'op-1',
        group: 'RESIDENT',
        kategori: 'Sabun Mandi',
        tanggal: today,
        namaPJ: 'Ibu Sari',
        keteranganSTP: 'Stock awal bulan',
        jumlah: 0,
        stock: 24,
        totalSebelumnya: 0,
        totalKeseluruhan: 24,
      },
      {
        id: 'op-2',
        group: 'RESIDENT',
        kategori: 'Shampoo',
        tanggal: today,
        namaPJ: 'Ibu Sari',
        keteranganSTP: 'Stock awal bulan',
        jumlah: 0,
        stock: 15,
        totalSebelumnya: 0,
        totalKeseluruhan: 15,
      },
      {
        id: 'op-3',
        group: 'RESIDENT',
        kategori: 'Sikat Gigi',
        tanggal: today,
        namaPJ: 'Ibu Sari',
        keteranganSTP: 'Stock awal bulan',
        jumlah: 0,
        stock: 18,
        totalSebelumnya: 0,
        totalKeseluruhan: 18,
      },
      {
        id: 'op-4',
        group: 'RUMAH TANGGA',
        kategori: 'Sabun Cuci Baju',
        tanggal: today,
        namaPJ: 'Pak Budi',
        keteranganSTP: 'Stock gudang rumah tangga',
        jumlah: 0,
        stock: 10,
        totalSebelumnya: 0,
        totalKeseluruhan: 10,
      },
    ],
    lastSyncedAt: null,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return {
      ...defaultState,
      ...parsed,
      inventaris: parsed.inventaris ?? defaultState.inventaris,
      customColumns: parsed.customColumns ?? defaultState.customColumns,
      rooms: parsed.rooms && parsed.rooms.length > 0 ? parsed.rooms : defaultState.rooms,
      roomChecks: parsed.roomChecks ?? defaultState.roomChecks,
      pengajuan: parsed.pengajuan ?? defaultState.pengajuan,
      opnameItems:
        parsed.opnameItems && parsed.opnameItems.length > 0
          ? parsed.opnameItems
          : defaultState.opnameItems,
      opnameEntries: parsed.opnameEntries ?? defaultState.opnameEntries,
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

export function isValidAppsScriptUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test((url || '').trim());
}

export async function postToAppsScript(
  appsScriptUrl: string,
  payload: Record<string, unknown>
): Promise<{ synced: boolean; message?: string; data?: Record<string, unknown> }> {
  if (!isValidAppsScriptUrl(appsScriptUrl)) {
    return { synced: false, message: 'URL Apps Script belum dipasang (tersimpan di perangkat).' };
  }

  try {
    const res = await fetch(appsScriptUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    const json = JSON.parse(text);
    if (json && json.ok) {
      return { synced: true, data: json };
    }
    return { synced: false, message: json?.error || 'Respon Spreadsheet gagal.' };
  } catch (err) {
    return {
      synced: false,
      message: err instanceof Error ? err.message : 'Gagal mengirim ke Google Sheet.',
    };
  }
}

export async function pullFromAppsScript(
  appsScriptUrl: string
): Promise<{ ok: boolean; data?: Partial<AppDataState>; error?: string }> {
  if (!isValidAppsScriptUrl(appsScriptUrl)) {
    return { ok: false, error: 'URL Web App Apps Script belum diisi dengan benar.' };
  }
  try {
    const res = await fetch(appsScriptUrl.trim(), { method: 'GET' });
    const json = await res.json();
    if (json && json.ok && json.data) {
      return { ok: true, data: json.data };
    }
    return { ok: false, error: json?.error || 'Gagal membaca data Spreadsheet.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Tidak dapat menghubungi Apps Script.',
    };
  }
}
