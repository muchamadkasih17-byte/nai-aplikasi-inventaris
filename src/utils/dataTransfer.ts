import * as XLSX from 'xlsx';
import {
  AppDataState,
  CustomColumn,
  InventarisItem,
  OpnameEntry,
  OpnameGroup,
  PengajuanItem,
  PengajuanStatus,
  RoomGICheck,
  RoomItemCheck,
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
  | 'room_gi'
  | 'pengajuan'
  | 'opname'
  | 'backup_json';

export type SheetImportTarget = Exclude<ImportTargetType, 'backup_json'>;

export interface ParsedExternalPayload {
  sourceLabel: string;
  inventaris: InventarisItem[];
  pengajuan: PengajuanItem[];
  opnameEntries: OpnameEntry[];
  roomChecks: RoomGICheck[];
  rooms: string[];
}

export interface TargetFieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

export interface ParsedSheetData {
  sheetName: string;
  detectedTarget: SheetImportTarget;
  headers: string[];
  rows: Record<string, string>[];
  suggestedMapping: Record<string, string>;
  include: boolean;
  defaultGroupOrRoom: string;
}

export interface ParsedWorkbookSession {
  sourceLabel: string;
  sheets: ParsedSheetData[];
  fullBackupPayload?: ParsedExternalPayload;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeHeaderToken(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const offset = val.getTimezoneOffset() * 60000;
    return new Date(val.getTime() - offset).toISOString().slice(0, 10);
  }
  return String(val).trim();
}

function parseNumberLoose(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '')
    .replace(/rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(/,/g, '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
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
  'nomor',
  'kelompok',
  'inspection date',
  'nama barang',
  'namabarang',
  'barang',
  'stock',
  'stok',
  'baik',
  'kurang',
  'buruk',
  'total stock',
  'jumlah',
  'estimasi harga',
  'nama pj',
  'kategori',
  'kamar',
  'ruangan',
  'jumlah mentah',
  'jumlah pasti',
  'petugas',
  'tanggal',
  'keterangan stp',
];

function findHeaderRowIndex(matrix: string[][]): number {
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(matrix.length, 12); i++) {
    const row = matrix[i];
    const nonEmpty = row.filter((c) => c.trim() !== '');
    if (nonEmpty.length < 2) continue;
    const lowered = nonEmpty.map((c) => c.toLowerCase().trim());
    const knownMatches = lowered.filter((c) => KNOWN_HEADERS.includes(c)).length;
    const score = knownMatches * 10 + nonEmpty.length;
    if (knownMatches >= 2 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    } else if (bestScore === -1 && nonEmpty.length >= 2) {
      bestScore = nonEmpty.length;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function matrixToHeadersAndRows(matrix: string[][]): {
  headers: string[];
  rows: Record<string, string>[];
} {
  if (matrix.length < 2) return { headers: [], rows: [] };
  const headerIdx = findHeaderRowIndex(matrix);
  const rawHeaders = matrix[headerIdx].map((h, idx) =>
    h.trim() || `Kolom_${idx + 1}`
  );
  // Pastikan nama header unik
  const used = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = used.get(h) || 0;
    used.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rows: Record<string, string>[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const vals = matrix[r];
    if (!vals || vals.every((v) => !String(v || '').trim())) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = String(vals[idx] ?? '').trim();
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export function getTargetFieldDefs(
  target: SheetImportTarget,
  customColumns: CustomColumn[] = []
): TargetFieldDef[] {
  if (target === 'room_gi') {
    return [
      {
        key: 'kamar',
        label: 'KAMAR / Ruangan',
        required: true,
        aliases: ['kamar', 'ruangan', 'ruang', 'room', 'lokasi', 'kelompok'],
      },
      {
        key: 'barang',
        label: 'Barang / Benda di Kamar',
        required: true,
        aliases: ['barang', 'namabarang', 'nama', 'benda', 'item', 'aset'],
      },
      {
        key: 'jumlahMentah',
        label: 'Jumlah Mentah (Kemarin)',
        aliases: ['jumlahmentah', 'mentah', 'awal', 'sebelumnya'],
      },
      {
        key: 'jumlahPasti',
        label: 'Jumlah Pasti (Hari Ini)',
        aliases: ['jumlahpasti', 'pasti', 'jumlah', 'qty', 'total', 'stock'],
      },
      {
        key: 'baik',
        label: 'Baik',
        aliases: ['baik', 'kondisibaik', 'bagus'],
      },
      {
        key: 'kurang',
        label: 'Kurang',
        aliases: ['kurang', 'kondisikurang', 'rusakringan'],
      },
      {
        key: 'buruk',
        label: 'Buruk',
        aliases: ['buruk', 'kondisiburuk', 'rusak', 'rusakberat'],
      },
      {
        key: 'keteranganKamar',
        label: 'Keterangan Kamar',
        aliases: ['keterangankamar', 'keterangan', 'catatan', 'notes'],
      },
      {
        key: 'periode',
        label: 'Periode / Tanggal Cek',
        aliases: ['periode', 'tanggalcek', 'tanggal', 'tgl', 'date'],
      },
      {
        key: 'petugas',
        label: 'Petugas',
        aliases: ['petugas', 'pic', 'namapetugas', 'pemeriksa'],
      },
      {
        key: 'bersih',
        label: 'Bersih (Ya/Tidak)',
        aliases: ['bersih'],
      },
      {
        key: 'rapi',
        label: 'Rapi (Ya/Tidak)',
        aliases: ['rapi'],
      },
      {
        key: 'dilarang',
        label: 'Barang Dilarang',
        aliases: ['dilarang', 'barangdilarang'],
      },
    ];
  }

  if (target === 'pengajuan') {
    const base: TargetFieldDef[] = [
      {
        key: 'tanggal',
        label: 'Tanggal Pengajuan',
        aliases: ['tanggalpengajuan', 'tanggal', 'tgl', 'date'],
      },
      {
        key: 'namaPengaju',
        label: 'Nama Petugas',
        aliases: ['namapetugas', 'namapengaju', 'petugas', 'pengaju'],
      },
      {
        key: 'namaBarang',
        label: 'Nama Barang',
        required: true,
        aliases: ['namabarang', 'barang', 'nama', 'item', 'kebutuhan'],
      },
      {
        key: 'jumlah',
        label: 'Jumlah',
        aliases: ['jumlah', 'qty', 'banyak'],
      },
      {
        key: 'estimasiHarga',
        label: 'Estimasi Harga',
        aliases: ['estimasiharga', 'harga', 'hargasatuan'],
      },
      {
        key: 'jumlahHarga',
        label: 'Jumlah Harga (Total)',
        aliases: ['jumlahharga', 'totalharga', 'subtotal'],
      },
      {
        key: 'description',
        label: 'Description / Keterangan',
        aliases: ['description', 'deskripsi', 'keterangan', 'catatan'],
      },
      {
        key: 'status',
        label: 'Status',
        aliases: ['status'],
      },
    ];
    customColumns
      .filter((c) => c.target === 'pengajuan')
      .forEach((c) => {
        base.push({
          key: `custom_${c.id}`,
          label: `${c.label} (Kolom Tambahan)`,
          aliases: [normalizeHeaderToken(c.label)],
        });
      });
    return base;
  }

  if (target === 'opname') {
    return [
      {
        key: 'group',
        label: 'Kategori (RESIDENT / RUMAH TANGGA)',
        aliases: ['kategori', 'group', 'kategorigroup', 'jenis'],
      },
      {
        key: 'kategori',
        label: 'Nama Barang Opname',
        required: true,
        aliases: ['namabarang', 'barang', 'nama', 'item'],
      },
      {
        key: 'tanggal',
        label: 'Tanggal',
        aliases: ['tanggal', 'tgl', 'date'],
      },
      {
        key: 'namaPJ',
        label: 'Nama PJ',
        aliases: ['namapj', 'pj', 'petugas', 'penanggungjawab'],
      },
      {
        key: 'keteranganSTP',
        label: 'Keterangan STP',
        aliases: ['keteranganstp', 'keterangan', 'catatan'],
      },
      {
        key: 'jumlah',
        label: 'Jumlah Keluar',
        aliases: ['jumlah', 'keluar', 'out'],
      },
      {
        key: 'stock',
        label: 'Stock Masuk',
        aliases: ['stock', 'stok', 'masuk', 'in'],
      },
      {
        key: 'totalKeseluruhan',
        label: 'Total Keseluruhan',
        aliases: ['totalkeseluruhan', 'sisastockterakhir', 'sisastock', 'total'],
      },
    ];
  }

  // Default: 'inventaris'
  const baseInv: TargetFieldDef[] = [
    {
      key: 'kelompok',
      label: 'Kelompok / Ruangan / Kamar',
      aliases: ['kelompok', 'kamar', 'ruangan', 'lokasi', 'bagian', 'group'],
    },
    {
      key: 'inspectionDate',
      label: 'Inspection Date (Tanggal Cek)',
      aliases: ['inspectiondate', 'tanggalcek', 'tglcek', 'tanggal'],
    },
    {
      key: 'namaBarang',
      label: 'Nama Barang',
      required: true,
      aliases: ['namabarang', 'barang', 'nama', 'item', 'namaaset', 'uraian'],
    },
    {
      key: 'stock',
      label: 'Stock',
      aliases: ['stock', 'stok', 'stockgudang', 'jumlahawal', 'jumlah'],
    },
    {
      key: 'tanggalMasuk',
      label: 'Tanggal Masuk',
      aliases: ['tanggalmasuk', 'tglmasuk'],
    },
    {
      key: 'qtyIn',
      label: 'In (Masuk)',
      aliases: ['in', 'qtyin', 'masuk', 'jumlahmasuk'],
    },
    {
      key: 'tanggalKeluar',
      label: 'Tanggal Keluar',
      aliases: ['tanggalkeluar', 'tglkeluar'],
    },
    {
      key: 'qtyOut',
      label: 'Out (Keluar)',
      aliases: ['out', 'qtyout', 'keluar', 'jumlahkeluar'],
    },
    {
      key: 'baik',
      label: 'Baik',
      aliases: ['baik', 'kondisibaik', 'bagus'],
    },
    {
      key: 'kurang',
      label: 'Kurang',
      aliases: ['kurang', 'kondisikurang'],
    },
    {
      key: 'buruk',
      label: 'Buruk',
      aliases: ['buruk', 'kondisiburuk', 'rusak'],
    },
    {
      key: 'totalStock',
      label: 'Total Stock',
      aliases: ['totalstock', 'total', 'jumlahkeseluruhan'],
    },
  ];
  customColumns
    .filter((c) => c.target === 'inventaris')
    .forEach((c) => {
      baseInv.push({
        key: `custom_${c.id}`,
        label: `${c.label} (Kolom Tambahan)`,
        aliases: [normalizeHeaderToken(c.label)],
      });
    });
  return baseInv;
}

export function autoMatchSheetColumns(
  sourceHeaders: string[],
  target: SheetImportTarget,
  customColumns: CustomColumn[] = []
): Record<string, string> {
  const defs = getTargetFieldDefs(target, customColumns);
  const normalizedMap = new Map<string, string>();
  sourceHeaders.forEach((h) => {
    const tok = normalizeHeaderToken(h);
    if (tok && !normalizedMap.has(tok)) {
      normalizedMap.set(tok, h);
    }
  });

  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  defs.forEach((def) => {
    // 1. Exact alias match
    for (const alias of def.aliases) {
      const matched = normalizedMap.get(alias);
      if (matched && !usedHeaders.has(matched)) {
        mapping[def.key] = matched;
        usedHeaders.add(matched);
        return;
      }
    }
    // 2. Partial contains match
    for (const h of sourceHeaders) {
      if (usedHeaders.has(h)) continue;
      const tok = normalizeHeaderToken(h);
      if (
        def.aliases.some(
          (al) => al.length >= 4 && (tok.includes(al) || al.includes(tok))
        )
      ) {
        mapping[def.key] = h;
        usedHeaders.add(h);
        return;
      }
    }
    mapping[def.key] = '';
  });

  return mapping;
}

export function detectSheetTarget(
  sheetName: string,
  headers: string[]
): SheetImportTarget {
  const sLow = sheetName.toLowerCase();
  const normHeaders = headers.map((h) => normalizeHeaderToken(h));

  if (
    sLow.includes('room') ||
    sLow.includes('kamar') ||
    sLow.includes('ruang') ||
    normHeaders.includes('kamar') ||
    normHeaders.includes('jumlahpasti') ||
    normHeaders.includes('jumlahmentah')
  ) {
    // Jika sheet khusus kamar tapi kolomnya persis kolom Inventaris Total (ada Stock/In/Out tanpa Jumlah Pasti)
    const hasInvCols =
      normHeaders.includes('stock') &&
      (normHeaders.includes('inspectiondate') ||
        normHeaders.includes('tanggalmasuk') ||
        normHeaders.includes('in'));
    if (hasInvCols && !normHeaders.includes('jumlahpasti') && !normHeaders.includes('kamar')) {
      return 'inventaris';
    }
    return 'room_gi';
  }

  if (
    sLow.includes('pengajuan') ||
    sLow.includes('beli') ||
    normHeaders.includes('estimasiharga') ||
    normHeaders.includes('jumlahharga')
  ) {
    return 'pengajuan';
  }

  if (
    sLow.includes('opname') ||
    sLow.includes('stock') ||
    normHeaders.includes('namapj') ||
    normHeaders.includes('keteranganstp')
  ) {
    return 'opname';
  }

  return 'inventaris';
}

function guessDefaultGroupOrRoom(sheetName: string): string {
  const clean = sheetName.trim();
  const low = clean.toLowerCase();
  if (
    !clean ||
    low === 'sheet1' ||
    low === 'inventaris total' ||
    low === 'room gi' ||
    low === 'list pengajuan' ||
    low === 'pengajuan barang' ||
    low === 'stok opname' ||
    low === 'data'
  ) {
    return '';
  }
  return clean;
}

function rowsToSheetData(
  sheetName: string,
  headers: string[],
  rows: Record<string, string>[],
  customColumns: CustomColumn[],
  forcedTarget?: ImportTargetType
): ParsedSheetData {
  const detectedTarget: SheetImportTarget =
    forcedTarget && forcedTarget !== 'backup_json'
      ? forcedTarget
      : detectSheetTarget(sheetName, headers);
  const suggestedMapping = autoMatchSheetColumns(
    headers,
    detectedTarget,
    customColumns
  );
  return {
    sheetName,
    detectedTarget,
    headers,
    rows,
    suggestedMapping,
    include: rows.length > 0,
    defaultGroupOrRoom: guessDefaultGroupOrRoom(sheetName),
  };
}

export async function parseUploadedFileToWorkbook(
  file: File,
  customColumns: CustomColumn[] = []
): Promise<ParsedWorkbookSession> {
  const nameLower = file.name.toLowerCase();

  // File Excel (.xlsx / .xls) multi-sheet
  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const sheets: ParsedSheetData[] = [];

    wb.SheetNames.forEach((sheetName) => {
      const ws = wb.Sheets[sheetName];
      if (!ws) return;
      const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      const strMatrix = rawMatrix.map((row) =>
        (Array.isArray(row) ? row : []).map((cell) => formatCellValue(cell))
      );
      const { headers, rows } = matrixToHeadersAndRows(strMatrix);
      if (headers.length > 0 && rows.length > 0) {
        sheets.push(rowsToSheetData(sheetName, headers, rows, customColumns));
      }
    });

    return { sourceLabel: file.name, sheets };
  }

  // File teks (.csv, .tsv, .json)
  const text = await file.text();
  return parseExternalTextToWorkbook(text, 'inventaris', file.name, customColumns);
}

export function parseExternalTextToWorkbook(
  text: string,
  targetHint: ImportTargetType,
  sourceLabel: string,
  customColumns: CustomColumn[] = []
): ParsedWorkbookSession {
  const trimmed = stripBom(text).trim();
  if (!trimmed) {
    return { sourceLabel, sheets: [] };
  }

  // Coba parse JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown> | unknown[];
      if (Array.isArray(parsed)) {
        const objRows = parsed.filter(
          (x): x is Record<string, unknown> => !!x && typeof x === 'object'
        );
        if (objRows.length === 0) return { sourceLabel, sheets: [] };
        const headerSet = new Set<string>();
        objRows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
        const headers = Array.from(headerSet);
        const rows = objRows.map((r) => {
          const rec: Record<string, string> = {};
          headers.forEach((h) => {
            rec[h] = formatCellValue(r[h]);
          });
          return rec;
        });
        return {
          sourceLabel,
          sheets: [
            rowsToSheetData(
              'Data JSON',
              headers,
              rows,
              customColumns,
              targetHint
            ),
          ],
        };
      }

      const root =
        parsed.data &&
        typeof parsed.data === 'object' &&
        !Array.isArray(parsed.data)
          ? (parsed.data as Record<string, unknown>)
          : parsed;

      const inventaris = normalizeInventarisList(root.inventaris ?? root.items ?? []);
      const pengajuan = normalizePengajuanList(root.pengajuan ?? []);
      const opnameEntries = normalizeOpnameEntries(
        root.opnameEntries ?? root.entries ?? []
      );
      const roomChecks = normalizeRoomChecks(
        root.roomChecks ?? root.cekKamar ?? []
      );
      const rooms = Array.isArray(root.rooms)
        ? (root.rooms as unknown[])
            .map((r) => String(r || '').trim())
            .filter(Boolean)
        : [];

      const sheets: ParsedSheetData[] = [];
      const pushJsonArr = (
        arr: unknown,
        sheetName: string,
        tgt: SheetImportTarget
      ) => {
        if (!Array.isArray(arr) || arr.length === 0) return;
        const objs = arr.filter(
          (x): x is Record<string, unknown> => !!x && typeof x === 'object'
        );
        if (objs.length === 0) return;
        const hSet = new Set<string>();
        objs.forEach((o) => Object.keys(o).forEach((k) => hSet.add(k)));
        const headers = Array.from(hSet);
        const rows = objs.map((o) => {
          const rec: Record<string, string> = {};
          headers.forEach((h) => {
            rec[h] = formatCellValue(o[h]);
          });
          return rec;
        });
        sheets.push(rowsToSheetData(sheetName, headers, rows, customColumns, tgt));
      };

      pushJsonArr(root.inventaris ?? root.items, 'Inventaris Total', 'inventaris');
      pushJsonArr(root.pengajuan, 'List Pengajuan', 'pengajuan');
      pushJsonArr(root.opnameEntries ?? root.entries, 'Stok Opname', 'opname');

      const totalFull =
        inventaris.length +
        pengajuan.length +
        opnameEntries.length +
        roomChecks.length +
        rooms.length;

      return {
        sourceLabel,
        sheets,
        fullBackupPayload:
          totalFull > 0
            ? {
                sourceLabel,
                inventaris,
                pengajuan,
                opnameEntries,
                roomChecks,
                rooms,
              }
            : undefined,
      };
    } catch {
      // Lanjut parse CSV
    }
  }

  // Parse CSV / TSV
  const matrix = parseCsvRows(trimmed);
  const { headers, rows } = matrixToHeadersAndRows(matrix);
  if (headers.length === 0 || rows.length === 0) {
    return { sourceLabel, sheets: [] };
  }
  const sheetName =
    sourceLabel.replace(/\.(csv|tsv|txt)$/i, '') || 'Sheet CSV';
  return {
    sourceLabel,
    sheets: [
      rowsToSheetData(sheetName, headers, rows, customColumns, targetHint),
    ],
  };
}

export interface SheetMappingConfig {
  sheetName: string;
  target: SheetImportTarget;
  rows: Record<string, string>[];
  mapping: Record<string, string>;
  defaultGroupOrRoom?: string;
  include: boolean;
}

export function buildPayloadFromMappedSheets(
  configs: SheetMappingConfig[],
  sourceLabel: string,
  customColumns: CustomColumn[] = []
): ParsedExternalPayload {
  const inventaris: InventarisItem[] = [];
  const pengajuan: PengajuanItem[] = [];
  const opnameEntries: OpnameEntry[] = [];
  const roomChecks: RoomGICheck[] = [];
  const roomSet = new Set<string>();

  const getVal = (
    row: Record<string, string>,
    mapping: Record<string, string>,
    key: string
  ): string => {
    const col = mapping[key];
    if (!col) return '';
    return String(row[col] ?? '').trim();
  };

  configs.forEach((cfg, sIdx) => {
    if (!cfg.include) return;

    if (cfg.target === 'inventaris') {
      const invCustomCols = customColumns.filter((c) => c.target === 'inventaris');
      cfg.rows.forEach((row, rIdx) => {
        const namaBarang = getVal(row, cfg.mapping, 'namaBarang');
        if (!namaBarang) return;

        const kelompok =
          getVal(row, cfg.mapping, 'kelompok') ||
          cfg.defaultGroupOrRoom?.trim() ||
          '';
        if (
          kelompok &&
          kelompok.toLowerCase() !== 'pelayanan residen/klien' &&
          kelompok.toLowerCase() !== 'umum'
        ) {
          roomSet.add(kelompok);
        }

        const baik = parseNumberLoose(getVal(row, cfg.mapping, 'baik'));
        const kurang = parseNumberLoose(getVal(row, cfg.mapping, 'kurang'));
        const buruk = parseNumberLoose(getVal(row, cfg.mapping, 'buruk'));
        const stock = parseNumberLoose(getVal(row, cfg.mapping, 'stock'));
        const totalMapped = parseNumberLoose(getVal(row, cfg.mapping, 'totalStock'));
        const totalStock =
          totalMapped > 0 || baik + kurang + buruk === 0
            ? totalMapped || stock
            : baik + kurang + buruk;

        const customValues: Record<string, string> = {};
        invCustomCols.forEach((col) => {
          const cv = getVal(row, cfg.mapping, `custom_${col.id}`);
          if (cv) customValues[col.id] = cv;
        });

        inventaris.push({
          id: `imp_${Date.now()}_${sIdx}_${rIdx}`,
          nomor: inventaris.length + 1,
          kelompok: kelompok || undefined,
          inspectionDate:
            getVal(row, cfg.mapping, 'inspectionDate') || todayISO(),
          namaBarang,
          stock,
          tanggalMasuk: getVal(row, cfg.mapping, 'tanggalMasuk'),
          qtyIn: parseNumberLoose(getVal(row, cfg.mapping, 'qtyIn')),
          tanggalKeluar: getVal(row, cfg.mapping, 'tanggalKeluar'),
          qtyOut: parseNumberLoose(getVal(row, cfg.mapping, 'qtyOut')),
          baik: baik === 0 && kurang === 0 && buruk === 0 ? stock : baik,
          kurang,
          buruk,
          totalStock:
            baik + kurang + buruk > 0 ? baik + kurang + buruk : totalStock,
          customValues,
        });
      });
    } else if (cfg.target === 'room_gi') {
      const grouped = new Map<string, RoomGICheck>();
      cfg.rows.forEach((row, rIdx) => {
        const barang = getVal(row, cfg.mapping, 'barang');
        if (!barang) return;
        const kamar =
          getVal(row, cfg.mapping, 'kamar') ||
          cfg.defaultGroupOrRoom?.trim() ||
          cfg.sheetName ||
          'Kamar 1';
        roomSet.add(kamar);

        const periode = getVal(row, cfg.mapping, 'periode') || todayISO();
        const petugas = getVal(row, cfg.mapping, 'petugas') || 'Admin';
        const key = `${kamar.toLowerCase()}__${periode}__${petugas.toLowerCase()}`;

        if (!grouped.has(key)) {
          const bersihRaw = getVal(row, cfg.mapping, 'bersih').toLowerCase();
          const rapiRaw = getVal(row, cfg.mapping, 'rapi').toLowerCase();
          const dilarangRaw = getVal(row, cfg.mapping, 'dilarang').toLowerCase();
          grouped.set(key, {
            id: `gi_imp_${Date.now()}_${sIdx}_${rIdx}`,
            periode,
            petugas,
            kamar,
            tanggal: periode,
            items: [],
            bersih: bersihRaw === 'tidak' || bersihRaw === 'belum' ? 'Tidak' : 'Ya',
            rapi: rapiRaw === 'tidak' || rapiRaw === 'belum' ? 'Tidak' : 'Ya',
            dilarang: dilarangRaw === 'ada' ? 'Ada' : 'Tidak Ada',
            keteranganKamar: getVal(row, cfg.mapping, 'keteranganKamar'),
          });
        }

        const jumlahPastiRaw = getVal(row, cfg.mapping, 'jumlahPasti');
        const jumlahMentahRaw = getVal(row, cfg.mapping, 'jumlahMentah');
        const baikRaw = getVal(row, cfg.mapping, 'baik');
        const kurang = parseNumberLoose(getVal(row, cfg.mapping, 'kurang'));
        const buruk = parseNumberLoose(getVal(row, cfg.mapping, 'buruk'));

        let jumlahPasti = parseNumberLoose(jumlahPastiRaw);
        const jumlahMentah = jumlahMentahRaw
          ? parseNumberLoose(jumlahMentahRaw)
          : jumlahPasti;
        let baik = baikRaw ? parseNumberLoose(baikRaw) : 0;

        if (!jumlahPastiRaw && (baik > 0 || kurang > 0 || buruk > 0)) {
          jumlahPasti = baik + kurang + buruk;
        }
        if (!baikRaw && jumlahPasti > 0) {
          baik = Math.max(0, jumlahPasti - kurang - buruk);
        }

        const itemCheck: RoomItemCheck = {
          barang,
          jumlahMentah,
          jumlahPasti,
          baik,
          kurang,
          buruk,
        };
        grouped.get(key)!.items.push(itemCheck);
      });

      grouped.forEach((chk) => roomChecks.push(chk));
    } else if (cfg.target === 'pengajuan') {
      const pengCustomCols = customColumns.filter((c) => c.target === 'pengajuan');
      cfg.rows.forEach((row, rIdx) => {
        const namaBarang = getVal(row, cfg.mapping, 'namaBarang');
        if (!namaBarang) return;

        const jumlah = parseNumberLoose(getVal(row, cfg.mapping, 'jumlah')) || 1;
        const estimasiHarga = parseNumberLoose(
          getVal(row, cfg.mapping, 'estimasiHarga')
        );
        const jumlahHarga =
          parseNumberLoose(getVal(row, cfg.mapping, 'jumlahHarga')) ||
          jumlah * estimasiHarga;

        const rawSt = getVal(row, cfg.mapping, 'status').trim().toUpperCase();
        const status: PengajuanStatus =
          rawSt === 'ACC' || rawSt === 'DISETUJUI'
            ? 'Disetujui'
            : rawSt === 'DITOLAK' || rawSt === 'TOLAK'
            ? 'Ditolak'
            : rawSt === 'SELESAI' || rawSt === 'SUDAH DIBELI'
            ? 'Sudah Dibeli'
            : 'Menunggu';

        const customValues: Record<string, string> = {};
        pengCustomCols.forEach((col) => {
          const cv = getVal(row, cfg.mapping, `custom_${col.id}`);
          if (cv) customValues[col.id] = cv;
        });

        pengajuan.push({
          id: `peng_imp_${Date.now()}_${sIdx}_${rIdx}`,
          tanggal: getVal(row, cfg.mapping, 'tanggal') || todayISO(),
          namaPengaju: getVal(row, cfg.mapping, 'namaPengaju') || undefined,
          namaBarang,
          jumlah,
          estimasiHarga,
          jumlahHarga,
          description: getVal(row, cfg.mapping, 'description'),
          fotoBarang: '',
          fotoShopee: '',
          fotoNota: '',
          status,
          customValues,
        });
      });
    } else if (cfg.target === 'opname') {
      cfg.rows.forEach((row, rIdx) => {
        const kategori = getVal(row, cfg.mapping, 'kategori');
        if (!kategori) return;

        const rawGroup = (
          getVal(row, cfg.mapping, 'group') ||
          cfg.defaultGroupOrRoom ||
          'RESIDENT'
        ).toUpperCase();
        const group: OpnameGroup = rawGroup.includes('RUMAH')
          ? 'RUMAH TANGGA'
          : 'RESIDENT';

        const jumlah = parseNumberLoose(getVal(row, cfg.mapping, 'jumlah'));
        const stock = parseNumberLoose(getVal(row, cfg.mapping, 'stock'));
        const totalKeseluruhan = parseNumberLoose(
          getVal(row, cfg.mapping, 'totalKeseluruhan')
        );

        opnameEntries.push({
          id: `op_imp_${Date.now()}_${sIdx}_${rIdx}`,
          group,
          kategori,
          tanggal: getVal(row, cfg.mapping, 'tanggal') || todayISO(),
          namaPJ: getVal(row, cfg.mapping, 'namaPJ') || 'Admin',
          keteranganSTP: getVal(row, cfg.mapping, 'keteranganSTP'),
          jumlah,
          stock,
          totalSebelumnya: 0,
          totalKeseluruhan: totalKeseluruhan || Math.max(0, stock - jumlah),
        });
      });
    }
  });

  return {
    sourceLabel,
    inventaris,
    pengajuan,
    opnameEntries,
    roomChecks,
    rooms: Array.from(roomSet),
  };
}

export function parseExternalContent(
  text: string,
  targetHint: ImportTargetType,
  sourceLabel: string
): ParsedExternalPayload {
  const session = parseExternalTextToWorkbook(text, targetHint, sourceLabel);
  if (session.fullBackupPayload) {
    return session.fullBackupPayload;
  }
  return buildPayloadFromMappedSheets(
    session.sheets.map((s) => ({
      sheetName: s.sheetName,
      target: s.detectedTarget,
      rows: s.rows,
      mapping: s.suggestedMapping,
      defaultGroupOrRoom: s.defaultGroupOrRoom,
      include: s.include,
    })),
    sourceLabel
  );
}

export function normalizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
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

export async function pullWorkbookFromExternalUrl(
  rawUrl: string,
  targetHint: ImportTargetType = 'inventaris',
  customColumns: CustomColumn[] = []
): Promise<{
  ok: boolean;
  session?: ParsedWorkbookSession;
  directPayload?: ParsedExternalPayload;
  error?: string;
}> {
  const url = normalizeExternalUrl(rawUrl);
  if (!/^https?:\/\/.+/i.test(url)) {
    return {
      ok: false,
      error: 'Link tidak valid. Harus diawali http:// atau https://.',
    };
  }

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
      directPayload: {
        sourceLabel: 'Apps Script Web App',
        inventaris: res.data.inventaris ?? [],
        pengajuan: res.data.pengajuan ?? [],
        opnameEntries: res.data.opnameEntries ?? [],
        roomChecks: res.data.roomChecks ?? [],
        rooms: res.data.rooms ?? [],
      },
    };
  }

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
    const session = parseExternalTextToWorkbook(
      text,
      targetHint,
      url,
      customColumns
    );
    if (session.sheets.length === 0 && !session.fullBackupPayload) {
      return {
        ok: false,
        error: 'Data berhasil diambil tetapi tidak ada baris yang cocok untuk dicocokkan.',
      };
    }
    return { ok: true, session };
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

export async function pullFromExternalUrl(
  rawUrl: string,
  targetHint: ImportTargetType = 'inventaris'
): Promise<{
  ok: boolean;
  payload?: ParsedExternalPayload;
  error?: string;
}> {
  const res = await pullWorkbookFromExternalUrl(rawUrl, targetHint);
  if (!res.ok) return { ok: false, error: res.error };
  if (res.directPayload) return { ok: true, payload: res.directPayload };
  if (res.session?.fullBackupPayload) {
    return { ok: true, payload: res.session.fullBackupPayload };
  }
  if (res.session) {
    const payload = buildPayloadFromMappedSheets(
      res.session.sheets.map((s) => ({
        sheetName: s.sheetName,
        target: s.detectedTarget,
        rows: s.rows,
        mapping: s.suggestedMapping,
        defaultGroupOrRoom: s.defaultGroupOrRoom,
        include: s.include,
      })),
      res.session.sourceLabel
    );
    return { ok: true, payload };
  }
  return { ok: false, error: 'Tidak ada data yang dapat dibaca.' };
}

// --- EKSPOR DATA KELUAR (CSV EXCEL & JSON & TEMPLATE XLSX) ---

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
    'KAMAR',
    'Barang',
    'Jumlah Mentah',
    'Jumlah Pasti',
    'Baik',
    'Kurang',
    'Buruk',
    'Keterangan Kamar',
    'Periode',
    'Petugas',
    'Bersih',
    'Rapi',
    'Dilarang',
    'Tanggal Cek',
  ];
  const rows: unknown[][] = [];
  checks.forEach((chk) => {
    chk.items.forEach((it) => {
      rows.push([
        chk.kamar,
        it.barang,
        it.jumlahMentah,
        it.jumlahPasti,
        it.baik,
        it.kurang,
        it.buruk,
        chk.keteranganKamar,
        chk.periode || chk.tanggal,
        chk.petugas,
        chk.bersih,
        chk.rapi,
        chk.dilarang,
        chk.tanggal || chk.periode,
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
    'Tanggal Pengajuan',
    'Nama Petugas',
    'Nama Barang',
    'Jumlah',
    'Estimasi Harga',
    'Jumlah Harga',
    'Link Foto Barang',
    'Link Foto Barang di Toko Online',
    'Status',
  ];
  const rows = items.map((p) => [
    p.tanggal,
    p.namaPengaju || '',
    p.namaBarang,
    p.jumlah,
    p.estimasiHarga,
    p.jumlahHarga,
    p.fotoBarang.startsWith('http') ? p.fotoBarang : p.fotoBarang ? 'Terlampir' : '',
    p.fotoShopee.startsWith('http') ? p.fotoShopee : p.fotoShopee ? 'Terlampir' : '',
    p.status,
  ]);
  downloadBlob(
    `Data_Keluar_Pengajuan_Barang_${todayISO()}.csv`,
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
    'Jumlah',
    'Stock',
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

export function downloadCsvTemplate(
  target: 'inventaris' | 'room_gi' | 'pengajuan' | 'opname',
  rooms: string[] = []
): void {
  if (target === 'room_gi') {
    const sampleRoom = rooms[0] || 'Kamar 1';
    const csv = toCsvString(
      [
        'KAMAR',
        'Barang',
        'Jumlah Mentah',
        'Jumlah Pasti',
        'Baik',
        'Kurang',
        'Buruk',
        'Keterangan Kamar',
        'Periode',
        'Petugas',
        'Bersih',
        'Rapi',
        'Dilarang',
        'Tanggal Cek',
      ],
      [
        [
          sampleRoom,
          'Contoh Kasur Busa',
          4,
          4,
          4,
          0,
          0,
          'Rapi dan lengkap',
          todayISO(),
          'Petugas A',
          'Ya',
          'Ya',
          'Tidak Ada',
          todayISO(),
        ],
      ]
    );
    downloadBlob(
      'Template_Cek_Kamar_Barang.csv',
      csv,
      'text/csv;charset=utf-8;'
    );
    return;
  }
  if (target === 'pengajuan') {
    const csv = toCsvString(
      ['Tanggal Pengajuan', 'Nama Petugas', 'Nama Barang', 'Jumlah', 'Estimasi Harga', 'Status'],
      [[todayISO(), 'Hakiki', 'Contoh Kipas Angin', 2, 150000, 'Menunggu']]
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
  const sampleRoom = rooms[0] || 'Kamar 1';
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
        sampleRoom,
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

export function downloadSpreadsheetTemplateXlsx(
  rooms: string[] = [],
  customColumns: CustomColumn[] = []
): void {
  const wb = XLSX.utils.book_new();
  const invCustomLabels = customColumns
    .filter((c) => c.target === 'inventaris')
    .map((c) => c.label);
  const pengCustomLabels = customColumns
    .filter((c) => c.target === 'pengajuan')
    .map((c) => c.label);

  const sampleRooms = rooms.length > 0 ? rooms : ['Kamar 1', 'Kamar 2'];

  const invHeaders = [
    'Nomor',
    'Kelompok',
    'Inspection Date',
    'Nama Barang',
    'Stock',
    'Tanggal Masuk',
    'In',
    'Tanggal Keluar',
    'Out',
    ...invCustomLabels,
    'Baik',
    'Kurang',
    'Buruk',
    'Total Stock',
  ];
  const invRows = sampleRooms.slice(0, 2).map((rm, idx) => [
    idx + 1,
    rm,
    todayISO(),
    `Contoh Barang ${rm}`,
    5,
    todayISO(),
    1,
    '',
    0,
    ...invCustomLabels.map(() => ''),
    5,
    0,
    0,
    5,
  ]);
  const wsInv = XLSX.utils.aoa_to_sheet([invHeaders, ...invRows]);
  XLSX.utils.book_append_sheet(wb, wsInv, 'Inventaris Total');

  const roomHeaders = [
    'KAMAR',
    'Barang',
    'Jumlah Mentah',
    'Jumlah Pasti',
    'Baik',
    'Kurang',
    'Buruk',
    'Keterangan Kamar',
    'Periode',
    'Petugas',
    'Bersih',
    'Rapi',
    'Dilarang',
    'Tanggal Cek',
  ];
  const roomRows = sampleRooms.map((rm) => [
    rm,
    'Contoh Kasur',
    2,
    2,
    2,
    0,
    0,
    'Rapi dan bersih',
    todayISO(),
    'Petugas',
    'Ya',
    'Ya',
    'Tidak Ada',
    todayISO(),
  ]);
  const wsRoom = XLSX.utils.aoa_to_sheet([roomHeaders, ...roomRows]);
  XLSX.utils.book_append_sheet(wb, wsRoom, 'Room GI');

  const pengHeaders = [
    'Tanggal Pengajuan',
    'Nama Petugas',
    'Nama Barang',
    'Jumlah',
    'Estimasi Harga',
    'Jumlah Harga',
    'Link Foto Barang',
    'Link Foto Barang di Toko Online',
    ...pengCustomLabels,
    'Status',
  ];
  const wsPeng = XLSX.utils.aoa_to_sheet([
    pengHeaders,
    [
      todayISO(),
      'Hakiki',
      'Contoh Kipas Angin',
      2,
      150000,
      300000,
      '',
      '',
      ...pengCustomLabels.map(() => ''),
      'Menunggu',
    ],
  ]);
  XLSX.utils.book_append_sheet(wb, wsPeng, 'Pengajuan Barang');

  const opHeaders = [
    'Kategori',
    'Nama Barang',
    'Tanggal',
    'Nama PJ',
    'Keterangan STP',
    'Jumlah',
    'Stock',
    'Total Keseluruhan',
  ];
  const wsOp = XLSX.utils.aoa_to_sheet([
    opHeaders,
    ['RESIDENT', 'Sabun Mandi', todayISO(), 'Petugas', 'Stok masuk', 0, 12, 12],
  ]);
  XLSX.utils.book_append_sheet(wb, wsOp, 'Stok Opname');

  XLSX.writeFile(wb, `Template_Spreadsheet_Nawasena_${todayISO()}.xlsx`);
}

export function downloadRoomTemplateXlsx(roomName: string): void {
  const wb = XLSX.utils.book_new();
  const headers = ['Nama Barang', 'Baik', 'Kurang Baik', 'Perlu Diganti'];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  ws['!cols'] = [{ wch: 32 }, { wch: 12 }, { wch: 16 }, { wch: 18 }];
  const safeSheetName =
    String(roomName || 'Template Kamar')
      .replace(/[\\/*?:\[\]]/g, '')
      .slice(0, 31) || 'Template Kamar';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  const safeFile = String(roomName || 'Kamar').replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Template_Barang_${safeFile}.xlsx`);
}

export interface RoomTemplateRow {
  namaBarang: string;
  baik: number;
  kurang: number;
  buruk: number;
}

export async function parseRoomTemplateFile(
  file: File
): Promise<RoomTemplateRow[]> {
  const nameLower = file.name.toLowerCase();
  let matrix: string[][] = [];

  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) return [];
    const ws = wb.Sheets[firstSheetName];
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    matrix = rawMatrix.map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => formatCellValue(cell))
    );
  } else {
    const text = await file.text();
    matrix = parseCsvRows(text);
  }

  if (matrix.length < 2) return [];
  const headerIdx = findHeaderRowIndex(matrix);
  const headers = matrix[headerIdx].map((h) => normalizeHeaderToken(h));

  const idxNama = headers.findIndex((h) =>
    ['namabarang', 'barang', 'nama', 'item', 'aset'].includes(h)
  );
  const idxBaik = headers.findIndex((h) => ['baik', 'kondisibaik'].includes(h));
  const idxKurang = headers.findIndex((h) =>
    ['kurangbaik', 'kurang', 'sedang'].includes(h)
  );
  const idxBuruk = headers.findIndex((h) =>
    ['perludiganti', 'perludigantirusak', 'rusak', 'buruk'].includes(h)
  );

  const nameCol = idxNama >= 0 ? idxNama : 0;
  const baikCol = idxBaik >= 0 ? idxBaik : 1;
  const kurangCol = idxKurang >= 0 ? idxKurang : 2;
  const burukCol = idxBuruk >= 0 ? idxBuruk : 3;

  const result: RoomTemplateRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row) continue;
    const namaBarang = String(row[nameCol] || '').trim();
    if (!namaBarang) continue;
    result.push({
      namaBarang,
      baik: Math.max(0, Math.round(parseNumberLoose(row[baikCol]))),
      kurang: Math.max(0, Math.round(parseNumberLoose(row[kurangCol]))),
      buruk: Math.max(0, Math.round(parseNumberLoose(row[burukCol]))),
    });
  }
  return result;
}

export interface AllRoomsTemplateRow {
  ruangan: string;
  namaBarang: string;
  baik: number;
  kurang: number;
  buruk: number;
}

export function downloadAllRoomsTemplateXlsx(
  rooms: string[],
  inventaris: InventarisItem[]
): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Ruangan',
    'Nama Barang',
    'Baik',
    'Kurang Baik',
    'Perlu Diganti',
    'Total',
  ];

  const dataRows: Array<(string | number)[]> = [];
  const sortedRooms = rooms.length > 0 ? rooms : ['Kamar 1'];

  // Kelompokkan data saat ini per ruangan (jika kosong, sertakan 1 baris kosong per kamar siap isi)
  sortedRooms.forEach((rm) => {
    const rmLow = rm.trim().toLowerCase();
    const itemsInRoom = inventaris.filter(
      (it) => String(it.kelompok || '').trim().toLowerCase() === rmLow
    );
    if (itemsInRoom.length === 0) {
      dataRows.push([rm, '', 0, 0, 0, 0]);
    } else {
      itemsInRoom.forEach((it) => {
        const b = Number(it.baik || 0);
        const k = Number(it.kurang || 0);
        const r = Number(it.buruk || 0);
        dataRows.push([rm, it.namaBarang, b, k, r, b + k + r]);
      });
    }
  });

  // Sertakan juga kamar dari inventaris yang mungkin belum ada di daftar rooms
  const knownKeys = new Set(sortedRooms.map((r) => r.trim().toLowerCase()));
  inventaris.forEach((it) => {
    const rm = String(it.kelompok || '').trim();
    if (!rm || knownKeys.has(rm.toLowerCase())) return;
    const b = Number(it.baik || 0);
    const k = Number(it.kurang || 0);
    const r = Number(it.buruk || 0);
    dataRows.push([rm, it.namaBarang, b, k, r, b + k + r]);
  });

  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 30 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Template Seluruh Kamar');
  XLSX.writeFile(wb, `Template_Seluruh_Kamar_${todayISO()}.xlsx`);
}

export async function parseAllRoomsTemplateFile(
  file: File
): Promise<AllRoomsTemplateRow[]> {
  const nameLower = file.name.toLowerCase();
  let matrix: string[][] = [];

  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) return [];
    const ws = wb.Sheets[firstSheetName];
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    matrix = rawMatrix.map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => formatCellValue(cell))
    );
  } else {
    const text = await file.text();
    matrix = parseCsvRows(text);
  }

  if (matrix.length < 2) return [];
  const headerIdx = findHeaderRowIndex(matrix);
  const headers = matrix[headerIdx].map((h) => normalizeHeaderToken(h));

  const idxRoom = headers.findIndex((h) =>
    ['ruangan', 'kamar', 'namakamar', 'namaruangan', 'kelompok', 'room'].includes(h)
  );
  const idxNama = headers.findIndex((h) =>
    ['namabarang', 'barang', 'nama', 'item', 'aset'].includes(h)
  );
  const idxBaik = headers.findIndex((h) => ['baik', 'kondisibaik'].includes(h));
  const idxKurang = headers.findIndex((h) =>
    ['kurangbaik', 'kurang', 'sedang'].includes(h)
  );
  const idxBuruk = headers.findIndex((h) =>
    ['perludiganti', 'perludigantirusak', 'rusak', 'buruk'].includes(h)
  );

  const roomCol = idxRoom >= 0 ? idxRoom : 0;
  const nameCol = idxNama >= 0 ? idxNama : 1;
  const baikCol = idxBaik >= 0 ? idxBaik : 2;
  const kurangCol = idxKurang >= 0 ? idxKurang : 3;
  const burukCol = idxBuruk >= 0 ? idxBuruk : 4;

  const result: AllRoomsTemplateRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row) continue;
    const ruangan = String(row[roomCol] || '').trim();
    const namaBarang = String(row[nameCol] || '').trim();
    if (!ruangan || !namaBarang) continue;
    result.push({
      ruangan,
      namaBarang,
      baik: Math.max(0, Math.round(parseNumberLoose(row[baikCol]))),
      kurang: Math.max(0, Math.round(parseNumberLoose(row[kurangCol]))),
      buruk: Math.max(0, Math.round(parseNumberLoose(row[burukCol]))),
    });
  }
  return result;
}

export function exportDataPerKamarXlsx(
  rows: Array<{
    ruangan: string;
    namaBarang: string;
    baik: number;
    kurang: number;
    buruk: number;
    total: number;
  }>,
  label = 'Semua_Ruangan'
): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Ruangan',
    'Nama Barang',
    'Baik',
    'Kurang Baik',
    'Perlu Diganti / Rusak',
    'Total',
  ];
  const data = rows.map((r) => [
    r.ruangan,
    r.namaBarang,
    r.baik,
    r.kurang,
    r.buruk,
    r.total,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 28 },
    { wch: 10 },
    { wch: 14 },
    { wch: 22 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Data Per Kamar');
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Data_Per_Kamar_${safeLabel}_${todayISO()}.xlsx`);
}

export function exportInventarisGlobalXlsx(
  rows: Array<{
    namaBarang: string;
    totalBaik: number;
    totalKurang: number;
    totalBuruk: number;
    totalKeseluruhan: number;
  }>
): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Nama Barang',
    'Total Baik',
    'Total Kurang Baik',
    'Total Perlu Diganti / Rusak',
    'Total Keseluruhan',
  ];
  const data = rows.map((r) => [
    r.namaBarang,
    r.totalBaik,
    r.totalKurang,
    r.totalBuruk,
    r.totalKeseluruhan,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
  ws['!cols'] = [
    { wch: 30 },
    { wch: 14 },
    { wch: 18 },
    { wch: 26 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Inventaris Global');
  XLSX.writeFile(wb, `Inventaris_Global_${todayISO()}.xlsx`);
}

export function exportCekBarangXlsx(
  rows: Array<{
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
    keterangan: string;
    bersih?: string;
    rapi?: string;
    dilarang?: string;
    catatan?: string;
    editedBy?: string;
    editedAt?: string;
    editReason?: string;
  }>,
  filenamePrefix = 'Rekap_Cek_Barang'
): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Tanggal',
    'Jam Cek',
    'Nama PJ',
    'Ruangan',
    'Nama Barang',
    'Stok Awal',
    'Hasil Cek Baik',
    'Hasil Cek Kurang Baik',
    'Hasil Cek Perlu Diganti / Rusak',
    'Total Hasil Cek',
    'Selisih',
    'Keterangan',
    'Kamar Bersih?',
    'Kamar Rapi?',
    'Ada Barang yang Dilarang?',
    'Catatan Temuan',
    'Diedit Oleh',
    'Tanggal Edit',
    'Alasan Edit',
  ];
  const data = rows.map((r) => [
    r.tanggal,
    r.jamCek,
    r.namaPJ,
    r.ruangan,
    r.namaBarang,
    r.stokAwal,
    r.hasilBaik,
    r.hasilKurang,
    r.hasilBuruk,
    r.hasilTotal,
    r.selisih,
    r.keterangan,
    r.bersih || 'Ya',
    r.rapi || 'Ya',
    r.dilarang || 'Aman',
    r.catatan || '',
    r.editedBy || '',
    r.editedAt || '',
    r.editReason || '',
  ]);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 18 },
    { wch: 24 },
    { wch: 26 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 28 },
    { wch: 20 },
    { wch: 18 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Cek Barang');
  XLSX.writeFile(wb, `${filenamePrefix}_${todayISO()}.xlsx`);
}

export function exportBalanceXlsx(
  rows: Array<{
    tanggal: string;
    namaPJ: string;
    ruangan: string;
    namaBarang: string;
    stokAwal: number;
    hasilTotal: number;
    selisih: number;
    statusBalance: string;
    keterangan: string;
    bersih?: string;
    rapi?: string;
    dilarang?: string;
    catatan?: string;
    editedBy?: string;
    editedAt?: string;
    editReason?: string;
  }>
): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Tanggal',
    'Nama PJ',
    'Ruangan',
    'Nama Barang',
    'Stok Awal (Data Inventaris)',
    'Hasil Cek',
    'Selisih',
    'Status',
    'Keterangan',
    'Kamar Bersih?',
    'Kamar Rapi?',
    'Ada Barang yang Dilarang?',
    'Catatan Temuan',
    'Diedit Oleh',
    'Tanggal Edit',
    'Alasan Edit',
  ];
  const data = rows.map((r) => [
    r.tanggal,
    r.namaPJ,
    r.ruangan,
    r.namaBarang,
    r.stokAwal,
    r.hasilTotal,
    r.selisih,
    r.statusBalance,
    r.keterangan,
    r.bersih || 'Ya',
    r.rapi || 'Ya',
    r.dilarang || 'Aman',
    r.catatan || '',
    r.editedBy || '',
    r.editedAt || '',
    r.editReason || '',
  ]);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 18 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 28 },
    { wch: 20 },
    { wch: 18 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Hasil Pengecekan Balance');
  XLSX.writeFile(wb, `Hasil_Pengecekan_Balance_${todayISO()}.xlsx`);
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
  const pengajuanMenunggu = state.pengajuan.filter(
    (p) => p.status === 'Menunggu' || p.status === 'PENGAJUAN'
  );

  const lines = [
    `*LAPORAN DATA ASET YAYASAN NAWASENA*`,
    `Tanggal: ${todayISO()}`,
    `Total Jenis Barang: ${totalBarang} (${totalUnit} unit)`,
    `Stock Habis (0): ${barangHabis.length} item`,
    `Kondisi Kurang Baik / Perlu Diganti: ${barangBermasalah.length} item`,
    `Pengajuan Menunggu Persetujuan: ${pengajuanMenunggu.length} item`,
  ];

  if (barangHabis.length > 0) {
    lines.push(
      '',
      '*Daftar Stock Habis:*',
      ...barangHabis.slice(0, 10).map((it) => `- ${it.namaBarang} (${it.kelompok || 'Ruangan'})`)
    );
  }
  if (barangBermasalah.length > 0) {
    lines.push(
      '',
      '*Perlu Perhatian (Kurang Baik / Perlu Diganti):*',
      ...barangBermasalah
        .slice(0, 10)
        .map((it) => `- ${it.namaBarang} (Kurang Baik: ${it.kurang}, Perlu Diganti: ${it.buruk})`)
    );
  }

  return lines.join('\n');
}
