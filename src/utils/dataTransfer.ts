import {
  AppDataState,
  InventarisItem,
  OpnameEntry,
  PengajuanItem,
  RoomGICheck,
} from '../types';
import {
  isValidAppsScriptUrl,
  normalizeInventarisList,
  normalizeOpnameEntries,
  normalizePengajuanList,
  normalizeRoomChecks,
  pullFromAppsScript,
  todayISO,
} from '../services/storageService';

export type ImportTargetType =
  | 'inventaris'
  | 'pengajuan'
  | 'opname'
  | 'backup_json';

export interface ParsedExternalPayload {
  sourceLabel: string;
  inventaris: InventarisItem[];
  pengajuan: PengajuanItem[];
  opnameEntries: OpnameEntry[];
  roomChecks: RoomGICheck[];
  rooms: string[];
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function detectDelimiter(lines: string[]): ',' | ';' | '\t' {
  const sample = lines.slice(0, 8).join('\n');
  const commaCount = (sample.match(/,/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  if (tabCount > commaCount && tabCount > semiCount) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

function parseCsvRows(rawText: string): string[][] {
  const text = stripBom(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const nonEmptyLines = text.split('\n').filter((l) => l.trim() !== '');
  if (nonEmptyLines.length === 0) return [];

  const delimiter = detectDelimiter(nonEmptyLines);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

const KNOWN_HEADERS = [
  'nama barang',
  'namabarang',
  'barang',
  'stock',
  'baik',
  'kurang',
  'buruk',
  'jumlah',
  'estimasi harga',
  'nama pj',
  'kategori',
  'kamar',
];

export function parseCsvToObjects(rawText: string): Record<string, unknown>[] {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) return [];

  // Cari baris header (mengantisipasi KOP 4 baris dari Spreadsheet Nawasena)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const lowered = rows[i].map((c) => c.toLowerCase().trim());
    const matches = lowered.filter((c) => KNOWN_HEADERS.includes(c)).length;
    if (matches >= 2) {
      headerIdx = i;
      break;
    }
  }

  const headers = rows[headerIdx].map((h) => h.trim());
  const objects: Record<string, unknown>[] = [];

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const values = rows[r];
    if (values.every((v) => !v)) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) {
        obj[h] = values[idx] ?? '';
      }
    });
    objects.push(obj);
  }

  return objects;
}

export function parseExternalContent(
  text: string,
  targetHint: ImportTargetType,
  sourceLabel: string
): ParsedExternalPayload {
  const trimmed = stripBom(text).trim();
  const empty: ParsedExternalPayload = {
    sourceLabel,
    inventaris: [],
    pengajuan: [],
    opnameEntries: [],
    roomChecks: [],
    rooms: [],
  };
  if (!trimmed) return empty;

  // Coba parse sebagai JSON terlebih dahulu
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown> | unknown[];
      if (Array.isArray(parsed)) {
        if (targetHint === 'pengajuan') {
          return { ...empty, pengajuan: normalizePengajuanList(parsed) };
        }
        if (targetHint === 'opname') {
          return { ...empty, opnameEntries: normalizeOpnameEntries(parsed) };
        }
        return { ...empty, inventaris: normalizeInventarisList(parsed) };
      }

      const root =
        parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
          ? (parsed.data as Record<string, unknown>)
          : parsed;

      const inventaris = normalizeInventarisList(
        root.inventaris ?? root.items ?? (targetHint === 'inventaris' ? root : [])
      );
      const pengajuan = normalizePengajuanList(
        root.pengajuan ?? (targetHint === 'pengajuan' ? root : [])
      );
      const opnameEntries = normalizeOpnameEntries(
        root.opnameEntries ?? root.entries ?? (targetHint === 'opname' ? root : [])
      );
      const roomChecks = normalizeRoomChecks(root.roomChecks ?? root.cekKamar ?? []);
      const rooms = Array.isArray(root.rooms)
        ? (root.rooms as unknown[]).map((r) => String(r || '').trim()).filter(Boolean)
        : [];

      return {
        sourceLabel,
        inventaris,
        pengajuan,
        opnameEntries,
        roomChecks,
        rooms,
      };
    } catch {
      // Lanjutkan coba parse sebagai CSV
    }
  }

  // Parse CSV
  const rows = parseCsvToObjects(trimmed);
  if (rows.length === 0) return empty;

  if (targetHint === 'pengajuan') {
    return { ...empty, pengajuan: normalizePengajuanList(rows) };
  }
  if (targetHint === 'opname') {
    return { ...empty, opnameEntries: normalizeOpnameEntries(rows) };
  }
  return { ...empty, inventaris: normalizeInventarisList(rows) };
}

export function normalizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  // Konversi link Google Spreadsheet biasa (/edit...) menjadi link ekspor CSV langsung
  const sheetMatch = trimmed.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/
  );
  if (sheetMatch && !trimmed.includes('/export') && !trimmed.includes('output=csv')) {
    const id = sheetMatch[1];
    const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gidParam}`;
  }
  return trimmed;
}

export async function pullFromExternalUrl(
  rawUrl: string,
  targetHint: ImportTargetType = 'inventaris'
): Promise<{
  ok: boolean;
  payload?: ParsedExternalPayload;
  error?: string;
}> {
  const url = normalizeExternalUrl(rawUrl);
  if (!/^https?:\/\/.+/i.test(url)) {
    return {
      ok: false,
      error: 'Link tidak valid. Harus diawali http:// atau https://.',
    };
  }

  // Jika link Google Apps Script Web App
  if (isValidAppsScriptUrl(url)) {
    const res = await pullFromAppsScript(url);
    if (!res.ok || !res.data) {
      return {
        ok: false,
        error: res.error || 'Gagal menarik data dari Apps Script tersebut.',
      };
    }
    return {
      ok: true,
      payload: {
        sourceLabel: 'Apps Script Web App',
        inventaris: res.data.inventaris ?? [],
        pengajuan: res.data.pengajuan ?? [],
        opnameEntries: res.data.opnameEntries ?? [],
        roomChecks: res.data.roomChecks ?? [],
        rooms: res.data.rooms ?? [],
      },
    };
  }

  // Link eksternal CSV / JSON / Google Sheet publik
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'follow' });
    if (!res.ok) {
      return {
        ok: false,
        error: `Gagal menarik data (HTTP ${res.status}). Pastikan link bersifat publik / dapat diakses.`,
      };
    }
    const text = await res.text();
    if (text.trim().startsWith('<!doctype') || text.trim().startsWith('<html')) {
      return {
        ok: false,
        error:
          'Link mengembalikan halaman login/HTML, bukan CSV atau JSON. Pastikan Google Sheet dibagikan "Siapa saja yang memiliki link" (Publik).',
      };
    }
    const payload = parseExternalContent(text, targetHint, url);
    const total =
      payload.inventaris.length +
      payload.pengajuan.length +
      payload.opnameEntries.length +
      payload.roomChecks.length;

    if (total === 0) {
      return {
        ok: false,
        error: 'Data berhasil diambil tetapi tidak ada baris yang cocok untuk diimpor.',
      };
    }

    return { ok: true, payload };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Tidak dapat mengakses link eksternal (terkendala koneksi atau izin akses).',
    };
  }
}

// --- EKSPOR DATA KELUAR (CSV EXCEL & JSON) ---

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadBlob(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function toCsvString(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function exportInventarisCsv(items: InventarisItem[]): void {
  const headers = [
    'Nomor',
    'Kelompok',
    'Inspection Date',
    'Nama Barang',
    'Stock',
    'Tanggal Masuk',
    'In',
    'Tanggal Keluar',
    'Out',
    'Baik',
    'Kurang',
    'Buruk',
    'Total Stock',
  ];
  const rows = items.map((it) => [
    it.nomor,
    it.kelompok || 'Pelayanan Residen/Klien',
    it.inspectionDate,
    it.namaBarang,
    it.stock,
    it.tanggalMasuk,
    it.qtyIn,
    it.tanggalKeluar,
    it.qtyOut,
    it.baik,
    it.kurang,
    it.buruk,
    Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0),
  ]);
  downloadBlob(
    `Data_Keluar_Inventaris_${todayISO()}.csv`,
    toCsvString(headers, rows),
    'text/csv;charset=utf-8;'
  );
}

export function exportRoomChecksCsv(checks: RoomGICheck[]): void {
  const headers = [
    'Tanggal Cek',
    'Kamar',
    'Petugas',
    'Barang',
    'Jumlah Mentah',
    'Jumlah Pasti',
    'Baik',
    'Kurang',
    'Buruk',
    'Bersih',
    'Rapi',
    'Dilarang',
    'Keterangan Kamar',
  ];
  const rows: unknown[][] = [];
  checks.forEach((chk) => {
    chk.items.forEach((it) => {
      rows.push([
        chk.periode || chk.tanggal,
        chk.kamar,
        chk.petugas,
        it.barang,
        it.jumlahMentah,
        it.jumlahPasti,
        it.baik,
        it.kurang,
        it.buruk,
        chk.bersih,
        chk.rapi,
        chk.dilarang,
        chk.keteranganKamar,
      ]);
    });
  });
  downloadBlob(
    `Data_Keluar_Cek_Kamar_${todayISO()}.csv`,
    toCsvString(headers, rows),
    'text/csv;charset=utf-8;'
  );
}

export function exportPengajuanCsv(items: PengajuanItem[]): void {
  const headers = [
    'Tanggal',
    'Nama Barang',
    'Jumlah',
    'Estimasi Harga',
    'Jumlah Harga',
    'Description',
    'Status',
    '01_Foto_Barang',
    '02_Foto_Shopee',
    '03_Foto_Nota',
  ];
  const rows = items.map((p) => [
    p.tanggal,
    p.namaBarang,
    p.jumlah,
    p.estimasiHarga,
    p.jumlahHarga,
    p.description,
    p.status,
    p.fotoBarang.startsWith('http') ? p.fotoBarang : p.fotoBarang ? 'Terlampir' : '',
    p.fotoShopee.startsWith('http') ? p.fotoShopee : p.fotoShopee ? 'Terlampir' : '',
    p.fotoNota.startsWith('http') ? p.fotoNota : p.fotoNota ? 'Terlampir' : '',
  ]);
  downloadBlob(
    `Data_Keluar_Pengajuan_${todayISO()}.csv`,
    toCsvString(headers, rows),
    'text/csv;charset=utf-8;'
  );
}

export function exportOpnameCsv(entries: OpnameEntry[]): void {
  const headers = [
    'Kategori',
    'Nama Barang',
    'Tanggal',
    'Nama PJ',
    'Keterangan STP',
    'Jumlah Keluar',
    'Stock Masuk',
    'Total Sebelumnya',
    'Total Keseluruhan',
  ];
  const rows = entries.map((e) => [
    e.group,
    e.kategori,
    e.tanggal,
    e.namaPJ,
    e.keteranganSTP,
    e.jumlah,
    e.stock,
    e.totalSebelumnya,
    e.totalKeseluruhan,
  ]);
  downloadBlob(
    `Data_Keluar_Stok_Opname_${todayISO()}.csv`,
    toCsvString(headers, rows),
    'text/csv;charset=utf-8;'
  );
}

export function exportFullBackupJson(state: AppDataState): void {
  downloadBlob(
    `Backup_Lengkap_Aset_Nawasena_${todayISO()}.json`,
    JSON.stringify(state, null, 2),
    'application/json;charset=utf-8;'
  );
}

export function downloadCsvTemplate(target: 'inventaris' | 'pengajuan' | 'opname'): void {
  if (target === 'pengajuan') {
    const csv = toCsvString(
      ['Tanggal', 'Nama Barang', 'Jumlah', 'Estimasi Harga', 'Description', 'Status'],
      [[todayISO(), 'Contoh Sprei', 5, 65000, 'Katun ukuran single', 'PENGAJUAN']]
    );
    downloadBlob('Template_Impor_Pengajuan.csv', csv, 'text/csv;charset=utf-8;');
    return;
  }
  if (target === 'opname') {
    const csv = toCsvString(
      ['Kategori', 'Nama Barang', 'Tanggal', 'Nama PJ', 'Keterangan STP', 'Jumlah', 'Stock'],
      [['RESIDENT', 'Sabun Mandi', todayISO(), 'Petugas A', 'Stok baru', 2, 10]]
    );
    downloadBlob('Template_Impor_Opname.csv', csv, 'text/csv;charset=utf-8;');
    return;
  }
  const csv = toCsvString(
    [
      'Kelompok',
      'Inspection Date',
      'Nama Barang',
      'Stock',
      'Tanggal Masuk',
      'In',
      'Tanggal Keluar',
      'Out',
      'Baik',
      'Kurang',
      'Buruk',
    ],
    [
      [
        'Pelayanan Residen/Klien',
        todayISO(),
        'Contoh Kasur Busa',
        10,
        todayISO(),
        2,
        '',
        0,
        9,
        1,
        0,
      ],
    ]
  );
  downloadBlob('Template_Impor_Inventaris.csv', csv, 'text/csv;charset=utf-8;');
}

export function buildWhatsappSummary(state: AppDataState): string {
  const totalBarang = state.inventaris.length;
  const totalUnit = state.inventaris.reduce(
    (s, it) => s + Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0),
    0
  );
  const barangHabis = state.inventaris.filter((it) => Number(it.stock || 0) === 0);
  const barangBermasalah = state.inventaris.filter(
    (it) => Number(it.kurang || 0) > 0 || Number(it.buruk || 0) > 0
  );
  const pengajuanMenunggu = state.pengajuan.filter((p) => p.status === 'PENGAJUAN');

  const lines = [
    `*LAPORAN DATA ASET YAYASAN NAWASENA*`,
    `Tanggal: ${todayISO()}`,
    `Total Jenis Barang: ${totalBarang} (${totalUnit} unit)`,
    `Stock Habis (0): ${barangHabis.length} item`,
    `Kondisi Kurang/Buruk: ${barangBermasalah.length} item`,
    `Pengajuan Menunggu ACC: ${pengajuanMenunggu.length} item`,
  ];

  if (barangHabis.length > 0) {
    lines.push(
      '',
      '*Daftar Stock Habis:*',
      ...barangHabis.slice(0, 10).map((it) => `- ${it.namaBarang}`)
    );
  }
  if (barangBermasalah.length > 0) {
    lines.push(
      '',
      '*Perlu Perhatian (Kurang/Buruk):*',
      ...barangBermasalah
        .slice(0, 10)
        .map((it) => `- ${it.namaBarang} (Kurang: ${it.kurang}, Buruk: ${it.buruk})`)
    );
  }

  return lines.join('\n');
}
