export const DEFAULT_SPREADSHEET_ID = '1D-ayx41N-lThYGU19QIG1duDzT3u_mUvUug1KsPrljQ';
export const DEFAULT_DRIVE_FOLDER_ID = '1IdBm9zwtWT6LR4y3O9yVxVzDv5meIgGD';

export function buildAppsScriptCode(
  spreadsheetId = DEFAULT_SPREADSHEET_ID,
  driveFolderId = DEFAULT_DRIVE_FOLDER_ID
): string {
  return `/**
 * ============================================================================
 * SISTEM INVENTARIS ASET YAYASAN NAWASENA ARSA INDONESIA - GOOGLE APPS SCRIPT
 * ============================================================================
 * Spreadsheet ID : ${spreadsheetId}
 * Folder Drive   : ${driveFolderId}
 *
 * URUTAN 8 SHEET UTAMA (SALING TERHUBUNG & SHEET LAIN YANG TIDAK PERLU DIHAPUS OTOMATIS):
 * 1. Dashboard Neraca         : Ringkasan KPI, Neraca Kondisi, Neraca Cek Kamar, Neraca Opname, Neraca Pengajuan & Grafik Otomatis
 * 2. Inventaris Total         : GABUNGAN INVENTARIS TOTAL & GLOBAL (diambil otomatis dari Data Per Kamar, TETAP BISA DIEDIT / DIHAPUS langsung)
 *                               Kolom: Nomor | Inspection Date (otomatis hari ini) | Nama Barang | Stock | Tanggal Masuk | In | Tanggal Keluar | Out | Baik | Kurang | Buruk | Total Stock (=rumus otomatis)
 * 3. Data Per Kamar           : Master per ruangan (Ruangan | Nama Barang | Baik | Kurang Baik | Perlu Diganti / Rusak | Total [=rumus otomatis])
 * 4. Cek Kamar                : Data pertama otomatis masuk dari Data Per Kamar sebagai "Inventaris Awal" (Cek Kamar Pertama).
 *                               Besok saat Staff cek harian, data baru SELALU ditulis DI ATAS data kemarin (tidak menimpa!)
 * 5. Hasil Pengecekan Room GI : Rekap Balance / Selisih per Ruangan & Barang (terisi otomatis Inventaris Awal & rumus live SUMIF ke Inventaris Total)
 * 6. Pengajuan                : Daftar pengajuan + foto Drive (terhubung ke Neraca Pengajuan di Dashboard)
 * 7. Opname                   : Log harian stok opname (terhubung ke Dashboard)
 * 8. Ringkasan Opname         : Ringkasan sisa stock terakhir (terhubung ke Neraca Opname di Dashboard)
 *
 * CATATAN SPREADSHEET BARU & INVENTARIS AWAL:
 * - Kode ini otomatis terhubung ke Spreadsheet tempat kode ditempel (Ekstensi -> Apps Script) lewat getActiveSpreadsheet().
 * - Aman dipasang di Spreadsheet BARU tanpa mengubah data Spreadsheet lama.
 * - Data yang masuk dijadikan Inventaris Awal & sekaligus Cek Kamar Pertama (BUKAN data permanen / TANPA protect) — tetap bisa ditambah, dikurangi, diedit, atau dihapus kapan saja.
 * - Setelah Data Per Kamar diisi, besok Staff bisa langsung mulai Cek Kamar harian.
 *
 * CARA PASANG DI SPREADSHEET BARU:
 * 1. Buat / buka Google Spreadsheet BARU -> Ekstensi -> Apps Script.
 * 2. Hapus kode lama, tempel kode ini, lalu Simpan (Ctrl+S).
 * 3. Pilih fungsi "setupSpreadsheet" -> klik "Jalankan" (Run) sekali.
 *    (Otomatis mengikat ID Spreadsheet baru, menyusun 8 sheet utama saling terhubung & menghapus sheet duplikat.)
 * 4. Klik "Terapkan" (Deploy) -> "Deployment baru" -> "Aplikasi web".
 *    - Jalankan sebagai: "Saya" (Me)
 *    - Yang memiliki akses: "Siapa saja" (Anyone)
 * 5. Salin URL Web App (/exec) dan tempel di menu Pengaturan Aplikasi.
 * ============================================================================
 */

const SPREADSHEET_ID = '${spreadsheetId}';
const DRIVE_FOLDER_ID = '${driveFolderId}';
const BASELINE_PJ_LABEL = 'Inventaris Awal';

const HEADER_ROW = 5;
const DATA_START_ROW = 6;
const KOP_MARKER = 'YAYASAN NAWASENA ARSA INDONESIA';

const CANONICAL_SHEET_ORDER = [
  'Dashboard Neraca',
  'Inventaris Total',
  'Data Per Kamar',
  'Cek Kamar',
  'Hasil Pengecekan Room GI',
  'Pengajuan',
  'Opname',
  'Ringkasan Opname'
];

const DEFAULT_ROOMS = [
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
  'Pantry'
];

const DATA_KAMAR_HEADERS = [
  'Nomor', 'Ruangan', 'Nama Barang', 'Baik', 'Kurang Baik', 'Perlu Diganti / Rusak', 'Total', 'Tanggal Update',
  'Stock', 'Tanggal Masuk', 'In', 'Tanggal Keluar', 'Out'
];

// Inventaris Total = Data Global (gabungan otomatis seluruh ruangan)
const INVENTARIS_GLOBAL_HEADERS = [
  'Nomor',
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
  'Total Stock'
];

const CEK_KAMAR_HEADERS = [
  'Tanggal', 'Nama PJ', 'Ruangan', 'Nama Barang', 'Stok Awal',
  'Hasil Cek Baik', 'Hasil Cek Kurang Baik', 'Hasil Cek Perlu Diganti / Rusak',
  'Selisih', 'Keterangan', 'Kamar Bersih?', 'Kamar Rapi?', 'Ada Barang yang Dilarang?',
  'Catatan Temuan', 'Diedit Oleh', 'Tanggal Edit', 'Alasan Edit'
];

const BASE_PENGAJUAN_HEADERS = [
  'Tanggal Pengajuan',
  'Nama Petugas',
  'Nama Barang',
  'Jumlah',
  'Estimasi Harga',
  'Jumlah Harga',
  'Link Foto Barang',
  'Link Foto Barang di Toko Online',
  'Status'
];

const OPNAME_HEADERS = [
  'Kategori', 'Nama Barang', 'Tanggal', 'Nama PJ',
  'Keterangan STP', 'Jumlah', 'Stock', 'Total Keseluruhan'
];

const SHEET_KOP_META = {
  'Dashboard Neraca': {
    title: 'DASHBOARD NERACA & RINGKASAN INVENTARIS',
    subtitle: 'Ringkasan Otomatis Kondisi Barang, Neraca Verifikasi Cek Kamar & Grafik Sebaran Aset Yayasan',
    legend: 'Hijau = Baik / Aman | Kuning = Kurang Baik | Merah = Rusak / Hilang | Ungu = Identitas Yayasan NAI',
    bannerBg: '#2B5B0C',
    subBg: '#EEF7E2',
    subColor: '#2B5B0C',
    headerBg: '#681882',
    borderColor: '#8A22A7',
    tabColor: '#478A16'
  },
  'Data Per Kamar': {
    title: '1. DATA INVENTARIS PER KAMAR / RUANGAN',
    subtitle: 'Master data barang dikumpulkan per ruangan · Total = Baik + Kurang Baik + Perlu Diganti / Rusak',
    legend: 'Hijau = Baik | Kuning = Kurang Baik | Merah = Perlu Diganti / Rusak | Hijau Tua = Total Unit',
    bannerBg: '#2B5B0C',
    subBg: '#EEF7E2',
    subColor: '#2B5B0C',
    headerBg: '#478A16',
    borderColor: '#8A22A7',
    tabColor: '#2E7D32'
  },
  'Inventaris Total': {
    title: '2. INVENTARIS TOTAL / DATA GLOBAL (OTOMATIS)',
    subtitle: 'Rekap otomatis seluruh barang dari semua ruangan · Inspection Date otomatis hari ini · Keadaan Barang: Baik / Kurang / Buruk · Total Stock = Baik + Kurang + Buruk',
    legend: 'In = Jumlah Masuk | Out = Jumlah Keluar | Keadaan Barang: Baik (Hijau), Kurang (Kuning), Buruk (Merah) | Total Stock = Rumus Otomatis',
    bannerBg: '#3B7712',
    subBg: '#EEF7E2',
    subColor: '#2B5B0C',
    headerBg: '#478A16',
    borderColor: '#8A22A7',
    tabColor: '#5BA21D'
  },
  'Cek Kamar': {
    title: '3. RIWAYAT CEK BARANG PER KAMAR (TERBARU DI ATAS)',
    subtitle: 'Setiap input harian ditulis DI ATAS data kemarin — data lama tetap tersimpan rapi di bawah data baru',
    legend: 'Keterangan: Sama (Hijau) | Bertambah (Biru) | Rusak (Kuning) | Hilang (Merah) · TIDAK MENIMPA DATA LAMA',
    bannerBg: '#681882',
    subBg: '#F5EDFD',
    subColor: '#681882',
    headerBg: '#8A22A7',
    borderColor: '#478A16',
    tabColor: '#8A22A7'
  },
  'Hasil Pengecekan Room GI': {
    title: '4. HASIL PENGECEKAN ROOM GI (BALANCE)',
    subtitle: 'Perbandingan Total Hasil Cek ruangan terhadap Inventaris Awal Yayasan',
    legend: 'Hijau = Pas / BALANCE | Biru = Bertambah | Kuning / Merah = Berkurang / TIDAK BALANCE',
    bannerBg: '#681882',
    subBg: '#F5EDFD',
    subColor: '#681882',
    headerBg: '#478A16',
    borderColor: '#8A22A7',
    tabColor: '#681882'
  },
  'Hasil Pengecekan': {
    title: '4. HASIL PENGECEKAN ROOM GI (BALANCE)',
    subtitle: 'Perbandingan Total Hasil Cek ruangan terhadap Inventaris Awal Yayasan',
    legend: 'Hijau = Pas / BALANCE | Biru = Bertambah | Kuning / Merah = Berkurang / TIDAK BALANCE',
    bannerBg: '#681882',
    subBg: '#F5EDFD',
    subColor: '#681882',
    headerBg: '#478A16',
    borderColor: '#8A22A7',
    tabColor: '#681882'
  },
  'Pengajuan': {
    title: '5. DAFTAR PENGAJUAN PEMBELIAN BARANG',
    subtitle: 'Usulan barang baru atau pengganti beserta dokumentasi foto Google Drive (Folder ID: ${driveFolderId})',
    legend: 'Kuning = Menunggu | Biru = Disetujui | Hijau = Sudah Dibeli | Merah = Ditolak',
    bannerBg: '#8A22A7',
    subBg: '#F5EDFD',
    subColor: '#681882',
    headerBg: '#8A22A7',
    borderColor: '#478A16',
    tabColor: '#D97706'
  },
  'Opname': {
    title: '6. LOG HARIAN STOK OPNAME GUDANG',
    subtitle: 'Catatan harian barang keluar & masuk kebutuhan Resident dan Rumah Tangga (RT)',
    legend: 'Ungu = Resident | Oranye = Rumah Tangga | Hijau Tua = Sisa Stock Akhir',
    bannerBg: '#0F766E',
    subBg: '#E6FFFA',
    subColor: '#115E59',
    headerBg: '#0F766E',
    borderColor: '#8A22A7',
    tabColor: '#0F766E'
  },
  'Ringkasan Opname': {
    title: '7. RINGKASAN SISA STOCK OPNAME TERKINI',
    subtitle: 'Pantauan sisa stock terakhir seluruh barang gudang Resident & RT',
    legend: 'Hijau Tua = Stock Tersedia | Merah Muda = Stock Habis (0)',
    bannerBg: '#15803D',
    subBg: '#DCFCE7',
    subColor: '#166534',
    headerBg: '#15803D',
    borderColor: '#8A22A7',
    tabColor: '#15803D'
  }
};

function getSS() {
  // Prioritas 1: Spreadsheet tempat kode ini ditempel (otomatis aman untuk Spreadsheet BARU!)
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      try {
        PropertiesService.getScriptProperties().setProperty('BOUND_SS_ID', active.getId());
      } catch (e) {}
      return active;
    }
  } catch (e) {}

  // Prioritas 2: ID yang tersimpan saat setupSpreadsheet() dijalankan di Spreadsheet baru
  try {
    const savedId = PropertiesService.getScriptProperties().getProperty('BOUND_SS_ID');
    if (savedId && String(savedId).trim()) {
      return SpreadsheetApp.openById(String(savedId).trim());
    }
  } catch (e) {}

  // Prioritas 3: Fallback SPREADSHEET_ID (jika dipakai sebagai script standalone)
  if (SPREADSHEET_ID && String(SPREADSHEET_ID).trim()) {
    return SpreadsheetApp.openById(String(SPREADSHEET_ID).trim());
  }
  throw new Error('Spreadsheet tidak ditemukan. Jalankan setupSpreadsheet() dari dalam Spreadsheet baru (Ekstensi -> Apps Script).');
}

function ensureSheetRowCapacity(sheet, targetRow) {
  if (!sheet || targetRow <= 0) return;
  const maxRows = sheet.getMaxRows();
  if (maxRows < targetRow) {
    sheet.insertRowsAfter(maxRows, targetRow - maxRows);
  }
}

function ensureSheetColumnCapacity(sheet, targetCol) {
  if (!sheet || targetCol <= 0) return;
  const maxCols = sheet.getMaxColumns();
  if (maxCols < targetCol) {
    sheet.insertColumnsAfter(maxCols, targetCol - maxCols);
  }
}

function safeNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'boolean') return 0;
  if (Object.prototype.toString.call(val) === '[object Date]') return 0;
  if (typeof val === 'number') {
    return isFinite(val) ? val : 0;
  }
  const s = String(val).trim();
  if (!s || s === '-' || s.charAt(0) === '#' || s.charAt(0) === '=') return 0;
  const low = s.toLowerCase();
  if (low === 'nan' || low === 'infinity' || low === '-infinity') return 0;
  let cleaned = s.replace(/\\s+/g, '');
  if (/^-?\\d{1,3}(\\.\\d{3})+(,\\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\\./g, '').replace(',', '.');
  } else if (/^-?\\d{1,3}(,\\d{3})+(\\.\\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (/^-?\\d+,\\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    const m = cleaned.match(/-?\\d+(?:\\.\\d+)?/);
    cleaned = m ? m[0] : '';
  }
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return isFinite(n) ? n : 0;
}

function isTotalOrInvalidItemName(name) {
  const s = String(name === null || name === undefined ? '' : name).trim();
  if (!s) return true;
  if (isSheetErrorDisplay(s) || s.charAt(0) === '=') return true;
  const up = s.toUpperCase();
  return up === 'TOTAL KESELURUHAN' || up === 'TOTAL' || up === 'JUMLAH';
}

function isSheetErrorDisplay(val) {
  const s = String(val === null || val === undefined ? '' : val).trim();
  return /^#(ERROR|REF|VALUE|NAME|DIV\\/0|N\\/A|NUM|NULL)!?/i.test(s);
}

function convertFormulaCommasToSemicolons(formula) {
  let out = '';
  let inQuotes = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula.charAt(i);
    if (ch === '"') inQuotes = !inQuotes;
    if (ch === ',' && !inQuotes) {
      out += ';';
    } else {
      out += ch;
    }
  }
  return out;
}

function setSafeFormula(cell, formulaEn, fallbackVal) {
  try {
    cell.setFormula(formulaEn);
    return true;
  } catch (e1) {
    try {
      cell.setFormula(convertFormulaCommasToSemicolons(String(formulaEn)));
      return true;
    } catch (e2) {
      cell.setValue(fallbackVal !== undefined ? fallbackVal : 0);
      return false;
    }
  }
}

function verifyAndFixCellError(cell, formulaEn, fallbackVal, displayOverride) {
  try {
    const disp = displayOverride !== undefined ? displayOverride : cell.getDisplayValue();
    if (!isSheetErrorDisplay(disp)) return false;
    if (formulaEn && formulaEn.indexOf(',') !== -1) {
      const semi = convertFormulaCommasToSemicolons(String(formulaEn));
      if (semi !== formulaEn) {
        try {
          cell.setFormula(semi);
          SpreadsheetApp.flush();
          if (!isSheetErrorDisplay(cell.getDisplayValue())) {
            return true;
          }
        } catch (eRetry) {}
      }
    }
    cell.setValue(fallbackVal !== undefined ? fallbackVal : 0);
    try {
      Logger.log('Auto-fix error di sel ' + cell.getA1Notation() + ' (' + cell.getSheet().getName() + ') -> ' + String(fallbackVal));
    } catch (eLog) {}
    return true;
  } catch (e) {
    try { cell.setValue(fallbackVal !== undefined ? fallbackVal : 0); } catch (e2) {}
    return true;
  }
}

function isBaselineCheckRow(pj, catatan) {
  const pjLow = String(pj || '').trim().toLowerCase();
  const catLow = String(catatan || '').trim().toLowerCase();
  return (
    pjLow === BASELINE_PJ_LABEL.toLowerCase() ||
    pjLow === 'data awal (master)' ||
    pjLow === 'data awal' ||
    catLow.indexOf('cek kamar pertama') === 0 ||
    catLow.indexOf('inventaris awal') === 0 ||
    catLow.indexOf('data awal') === 0
  );
}

function getOrMigrateSheet(ss, canonicalName, legacyNames) {
  let sh = ss.getSheetByName(canonicalName);
  if (sh) return sh;
  if (Array.isArray(legacyNames)) {
    for (let i = 0; i < legacyNames.length; i++) {
      const old = ss.getSheetByName(legacyNames[i]);
      if (old) {
        try { old.setName(canonicalName); } catch (e) {}
        return old;
      }
    }
  }
  return ss.insertSheet(canonicalName);
}

function getDataPerKamarSheet(ss) {
  return getOrMigrateSheet(ss, 'Data Per Kamar', []);
}

function getInventarisTotalSheet(ss) {
  return getOrMigrateSheet(ss, 'Inventaris Total', ['Inventaris Global']);
}

function consolidateGlobalSheets(ss) {
  const totalSh = getInventarisTotalSheet(ss);
  const oldGlobalSh = ss.getSheetByName('Inventaris Global');
  if (oldGlobalSh && oldGlobalSh.getSheetId() !== totalSh.getSheetId()) {
    try {
      const oldLastRow = oldGlobalSh.getLastRow();
      if (oldLastRow >= DATA_START_ROW) {
        const oldLastCol = Math.max(oldGlobalSh.getLastColumn(), 5);
        const oldHeaders = oldGlobalSh.getRange(HEADER_ROW, 1, 1, oldLastCol).getValues()[0].map(h => String(h || '').trim());
        const oldRows = oldGlobalSh.getRange(DATA_START_ROW, 1, oldLastRow - DATA_START_ROW + 1, oldLastCol).getValues();
        const existingNames = {};
        if (totalSh.getLastRow() >= DATA_START_ROW) {
          const tCols = Math.max(totalSh.getLastColumn(), INVENTARIS_GLOBAL_HEADERS.length);
          const tHeaders = totalSh.getRange(HEADER_ROW, 1, 1, tCols).getValues()[0].map(h => String(h || '').trim());
          const tIdxNama = tHeaders.indexOf('Nama Barang') !== -1 ? tHeaders.indexOf('Nama Barang') : 2;
          const tRows = totalSh.getRange(DATA_START_ROW, 1, totalSh.getLastRow() - DATA_START_ROW + 1, tCols).getValues();
          tRows.forEach(r => {
            const nm = String(r[tIdxNama] || '').trim().toLowerCase();
            if (nm && nm !== 'total keseluruhan') existingNames[nm] = true;
          });
        }
        const gIdxNama = oldHeaders.indexOf('Nama Barang') !== -1 ? oldHeaders.indexOf('Nama Barang') : 0;
        const gIdxBaik = oldHeaders.indexOf('Baik') !== -1 ? oldHeaders.indexOf('Baik') : oldHeaders.indexOf('Total Baik');
        const gIdxKurang = oldHeaders.indexOf('Kurang') !== -1 ? oldHeaders.indexOf('Kurang') : oldHeaders.indexOf('Total Kurang Baik');
        const gIdxBuruk = oldHeaders.indexOf('Buruk') !== -1 ? oldHeaders.indexOf('Buruk') : oldHeaders.indexOf('Total Perlu Diganti / Rusak');
        const gIdxStock = oldHeaders.indexOf('Stock');
        const gIdxTglM = oldHeaders.indexOf('Tanggal Masuk');
        const gIdxIn = oldHeaders.indexOf('In');
        const gIdxTglK = oldHeaders.indexOf('Tanggal Keluar');
        const gIdxOut = oldHeaders.indexOf('Out');
        const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
        const toAppend = [];
        oldRows.forEach(r => {
          const nm = String(r[gIdxNama] || '').trim();
          if (isTotalOrInvalidItemName(nm) || existingNames[nm.toLowerCase()]) return;
          existingNames[nm.toLowerCase()] = true;
          const baik = gIdxBaik >= 0 ? safeNum(r[gIdxBaik]) : 0;
          const kurang = gIdxKurang >= 0 ? safeNum(r[gIdxKurang]) : 0;
          const buruk = gIdxBuruk >= 0 ? safeNum(r[gIdxBuruk]) : 0;
          const tot = baik + kurang + buruk;
          const stock = gIdxStock >= 0 && r[gIdxStock] !== '' ? safeNum(r[gIdxStock]) : tot;
          toAppend.push([
            '',
            todayStr,
            nm,
            stock,
            gIdxTglM >= 0 ? formatSheetDateCell(r[gIdxTglM]) : '',
            gIdxIn >= 0 ? safeNum(r[gIdxIn]) : 0,
            gIdxTglK >= 0 ? formatSheetDateCell(r[gIdxTglK]) : '',
            gIdxOut >= 0 ? safeNum(r[gIdxOut]) : 0,
            baik,
            kurang,
            buruk,
            ''
          ]);
        });
        if (toAppend.length > 0) {
          const startR = Math.max(totalSh.getLastRow() + 1, DATA_START_ROW);
          totalSh.getRange(startR, 1, toAppend.length, INVENTARIS_GLOBAL_HEADERS.length).setValues(toAppend);
        }
      }
      if (ss.getSheets().length > 1) {
        ss.deleteSheet(oldGlobalSh);
      }
    } catch (e) {}
  }
  return totalSh;
}

// Hapus sheet duplikat / tidak terpakai (mis. Sheet1, Sheet2, Inventaris Global lama, dll)
// dan rapikan urutan menjadi tepat 8 sheet utama sesuai CANONICAL_SHEET_ORDER.
function cleanupUnnecessarySheets(ss) {
  const allowed = {};
  CANONICAL_SHEET_ORDER.forEach(name => { allowed[name] = true; });

  // Pastikan data Inventaris Global lama (jika masih ada) sudah digabung terlebih dahulu
  try { consolidateGlobalSheets(ss); } catch (e) {}

  // Hapus sheet selain 8 sheet utama
  const allSheets = ss.getSheets();
  allSheets.forEach(sh => {
    try {
      const nm = sh.getName();
      if (!allowed[nm] && ss.getSheets().length > 1) {
        ss.deleteSheet(sh);
      }
    } catch (e) {}
  });

  // Susun urutan tab 1..8
  CANONICAL_SHEET_ORDER.forEach((name, idx) => {
    const sh = ss.getSheetByName(name);
    if (sh) {
      try {
        ss.setActiveSheet(sh);
        ss.moveActiveSheet(idx + 1);
      } catch (e) {}
    }
  });
}

// Trigger otomatis saat Admin/Staff mengedit langsung Inventaris Total atau Data Per Kamar (TIDAK mengunci data!)
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet();
    if (!sh) return;
    const shName = sh.getName();
    const row = e.range.getRow();
    const col = e.range.getColumn();
    if (row < DATA_START_ROW) return;

    const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

    if (shName === 'Inventaris Total') {
      const nama = String(sh.getRange(row, 3).getValue() || '').trim();
      if (isTotalOrInvalidItemName(nama)) return;

      // Kolom Inspection Date (B) otomatis terisi tanggal hari ini saat baris diubah
      if (col !== 2 && col !== 12) {
        sh.getRange(row, 2).setValue(todayStr).setNumberFormat('yyyy-mm-dd');
      }
      // Pastikan kolom Total Stock (L) selalu memakai rumus bebas separator =SUM(I:K)
      const totalCell = sh.getRange(row, 12);
      if (!totalCell.getFormula() || isSheetErrorDisplay(totalCell.getDisplayValue())) {
        totalCell.setNumberFormat('#,##0');
        totalCell.setFormula('=SUM(I' + row + ':K' + row + ')');
      }
    } else if (shName === 'Data Per Kamar') {
      const nama = String(sh.getRange(row, 3).getValue() || '').trim();
      if (isTotalOrInvalidItemName(nama)) return;

      // Kolom Tanggal Update (H) otomatis terisi tanggal hari ini saat baris diubah
      if (col !== 7 && col !== 8) {
        sh.getRange(row, 8).setValue(todayStr).setNumberFormat('yyyy-mm-dd');
      }
      // Pastikan kolom Total (G) selalu memakai rumus bebas separator =SUM(D:F)
      const totalCell = sh.getRange(row, 7);
      if (!totalCell.getFormula() || isSheetErrorDisplay(totalCell.getDisplayValue())) {
        totalCell.setNumberFormat('#,##0');
        totalCell.setFormula('=SUM(D' + row + ':F' + row + ')');
      }
    }

    // Perbarui angka Dashboard Neraca secara instan saat sheet data diedit manual (tanpa membuat ulang grafik)
    const dashboardTriggerSheets = {
      'Inventaris Total': true,
      'Data Per Kamar': true,
      'Cek Kamar': true,
      'Hasil Pengecekan Room GI': true,
      'Pengajuan': true,
      'Opname': true,
      'Ringkasan Opname': true
    };
    if (dashboardTriggerSheets[shName]) {
      try {
        refreshDashboardValuesOnly(sh.getParent());
      } catch (eDash) {}
    }
  } catch (err) {}
}

function getHasilSheet(ss) {
  return getOrMigrateSheet(ss, 'Hasil Pengecekan Room GI', ['Hasil Pengecekan']);
}

function getPengajuanSheet(ss) {
  return getOrMigrateSheet(ss, 'Pengajuan', ['Pengajuan Barang', 'List Pengajuan']);
}

function getOpnameSheet(ss) {
  return getOrMigrateSheet(ss, 'Opname', ['Stok Opname']);
}

function doGet(e) {
  try {
    ensureAllSheetsInitialized();
    const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : '';
    const state = readAllStateFromSpreadsheet();

    switch (action) {
      case 'getInventaris':
        return jsonResponse({ ok: true, data: state.inventaris, customColumns: state.customColumns });
      case 'getCekKamar':
        return jsonResponse({ ok: true, data: readCekKamarRows() });
      case 'getHasilCek':
        return jsonResponse({ ok: true, data: readHasilCekMatrix() });
      case 'getPengajuan':
        return jsonResponse({ ok: true, data: state.pengajuan });
      case 'getStock': {
        const jenis = (e && e.parameter && e.parameter.jenis) ? String(e.parameter.jenis) : '';
        return jsonResponse({ ok: true, data: readOpnameEntries(jenis) });
      }
      case 'getConfig':
        return jsonResponse({
          ok: true,
          data: {
            rooms: state.rooms,
            opnameItems: state.opnameItems,
            customColumns: state.customColumns
          }
        });
      default:
        return jsonResponse({ ok: true, data: state });
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = payload.action || '';

    ensureAllSheetsInitialized();

    switch (action) {
      case 'ping': {
        const pingSs = getSS();
        return jsonResponse({
          ok: true,
          message: 'Terhubung ke Spreadsheet: ' + pingSs.getName(),
          spreadsheetId: pingSs.getId(),
          spreadsheetName: pingSs.getName()
        });
      }

      case 'addBarangBaru':
      case 'save_inventaris':
        return jsonResponse(handleSaveInventaris(payload.item || payload, payload.customColumns || []));

      case 'deleteBarang':
      case 'delete_inventaris':
        return jsonResponse(handleDeleteInventaris(payload.namaBarang, payload.nomor, payload.kelompok || payload.ruangan));

      case 'deleteBarangBatch':
        return jsonResponse(handleDeleteInventarisBatch(payload.items || []));

      case 'clearRoomData':
        return jsonResponse(handleClearRoomData(payload.roomName || payload.ruangan));

      case 'addKolomBaru':
      case 'add_custom_column':
        return jsonResponse(handleAddCustomColumn(payload.column || { label: payload.label, target: payload.target }));

      case 'addRuanganBaru':
      case 'add_room':
        return jsonResponse(handleAddRoom(payload.roomName || payload.namaRuangan));

      case 'renameRuangan':
      case 'rename_room':
        return jsonResponse(handleRenameRoom(payload.oldName, payload.newName));

      case 'deleteRuangan':
      case 'delete_room':
        return jsonResponse(handleDeleteRoom(payload.roomName || payload.namaRuangan));

      case 'deleteRuanganBatch':
        return jsonResponse(handleDeleteRoomsBatch(payload.roomNames || []));

      case 'addCekKamar':
      case 'save_room_gi':
        return jsonResponse(handleSaveRoomGI(payload.check || payload, { saveToDrive: payload.saveToDrive === true }));

      case 'editCekKamarRow':
      case 'updateCekKamarRow':
        return jsonResponse(handleEditCekKamarRow(payload));

      case 'saveRoomChecksToDrive':
        return jsonResponse(saveRoomGICheckReportToDrive(payload.roomChecks || [], payload.skippedRooms || []));

      case 'addPengajuan':
      case 'save_pengajuan': {
        const pengItem = payload.item || payload;
        if (payload.fotoBarangBase64 && !pengItem.fotoBarang) pengItem.fotoBarang = payload.fotoBarangBase64;
        if (payload.fotoShopeeBase64 && !pengItem.fotoShopee) pengItem.fotoShopee = payload.fotoShopeeBase64;
        if (payload.fotoNotaBase64 && !pengItem.fotoNota) pengItem.fotoNota = payload.fotoNotaBase64;
        return jsonResponse(handleSavePengajuan(pengItem, payload.customColumns || []));
      }

      case 'addPengajuanBatch':
      case 'save_pengajuan_batch': {
        const items = Array.isArray(payload.items) ? payload.items : [];
        const results = items.map(it => handleSavePengajuan(it, payload.customColumns || []));
        return jsonResponse({ ok: true, count: results.length, results: results });
      }

      case 'updateStatusPengajuan':
      case 'update_pengajuan_status':
        return jsonResponse(handleUpdatePengajuanStatus(payload.namaBarang, payload.tanggal, payload.status, payload.namaPetugas || payload.namaPengaju));

      case 'uploadNota':
      case 'upload_nota':
        return jsonResponse(handleUploadNota(payload.namaBarang, payload.tanggal, payload.fotoNotaBase64 || payload.fotoNota, payload.status, payload.namaPetugas || payload.namaPengaju));

      case 'addJenisStock':
      case 'add_opname_item':
      case 'add_opname_category':
        return jsonResponse(handleAddOpnameItem(payload.group || 'RESIDENT', payload.name || payload.categoryName));

      case 'renameJenisStock':
        return jsonResponse(handleRenameOpnameItem(payload.group || 'RESIDENT', payload.oldName, payload.newName));

      case 'deleteJenisStock':
        return jsonResponse(handleDeleteOpnameItem(payload.group || 'RESIDENT', payload.name));

      case 'addStock':
      case 'save_opname':
        return jsonResponse(handleSaveOpname(payload.entry || payload));

      case 'updateStock':
      case 'update_opname':
        return jsonResponse(handleUpdateOpnameEntry(payload.oldEntry, payload.entry));

      case 'deleteStock':
      case 'delete_opname':
        return jsonResponse(handleDeleteOpnameEntry(payload.entry || payload));

      case 'importDataBatch':
        return jsonResponse(handleImportDataBatch(payload));

      case 'syncBaseline': {
        const syncSs = getSS();
        rebuildInventarisGlobalSheet();
        syncInitialBaselineFromDataPerKamar(syncSs, {});
        rebuildDashboardNeracaSheet();
        return jsonResponse({ ok: true, message: 'Data awal berhasil disinkronkan ke Inventaris Total, Cek Kamar & Hasil Pengecekan Room GI.' });
      }

      case 'fixAllTotals':
        return jsonResponse(fixAllTotalsAndDashboard());

      case 'resetAllData':
        return jsonResponse(resetDataUjiCoba());

      default:
        return jsonResponse({ ok: false, error: 'Aksi tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function setupSpreadsheet() {
  const ss = getSS();
  // Simpan ID Spreadsheet ini agar deployment Web App selalu mengarah ke Spreadsheet baru ini
  try {
    PropertiesService.getScriptProperties().setProperty('BOUND_SS_ID', ss.getId());
  } catch (e) {}

  ensureAllSheetsInitialized();
  // Pastikan Inventaris Global lama (jika masih ada) digabung ke Inventaris Total sebelum cleanup
  consolidateGlobalSheets(ss);

  const dk = ss.getSheetByName('Data Per Kamar');
  if (dk) formatDataPerKamarSheet(dk);

  // Merge non-destruktif: data awal & edit manual tetap aman, tetap bisa diedit / dihapus
  rebuildInventarisGlobalSheet();

  // Masukkan data pertama dari Data Per Kamar ke Cek Kamar & Hasil Pengecekan Room GI (non-permanen)
  syncInitialBaselineFromDataPerKamar(ss, {});

  const ck = ss.getSheetByName('Cek Kamar');
  if (ck) formatCekKamarSheet(ck);

  const hasilSheet = getHasilSheet(ss);
  if (hasilSheet) updateHasilPengecekanFormulas(hasilSheet);

  const ringkasanSheet = ss.getSheetByName('Ringkasan Opname');
  if (ringkasanSheet) styleRingkasanOpname(ringkasanSheet);

  rebuildDashboardNeracaSheet();

  // Hapus sheet duplikat/tidak diperlukan dan rapikan tepat 8 sheet utama sesuai urutan
  cleanupUnnecessarySheets(ss);
  applyAllSheetTabColors();

  try {
    Logger.log('Setup selesai untuk Spreadsheet: ' + ss.getName() + ' (ID: ' + ss.getId() + ')');
  } catch (e) {}
}

// Perbaikan aman khusus rumus & total (TIDAK mengubah/menghapus data kamar, cek kamar, pengajuan, maupun opname!)
function fixAllTotalsAndDashboard() {
  const ss = getSS();
  try { rebuildInventarisGlobalSheet(); } catch (e1) { try { Logger.log('Warn Inventaris Total: ' + e1.message); } catch (l1) {} }
  try {
    const hasilSheet = getHasilSheet(ss);
    if (hasilSheet) updateHasilPengecekanFormulas(hasilSheet);
  } catch (e2) { try { Logger.log('Warn Hasil Pengecekan: ' + e2.message); } catch (l2) {} }
  rebuildDashboardNeracaSheet();
  SpreadsheetApp.flush();
  try {
    Logger.log('fixAllTotalsAndDashboard selesai tanpa mengubah data pada: ' + ss.getName());
  } catch (e) {}
  return { ok: true, message: 'Semua rumus total, Hasil Pengecekan Room GI & Dashboard Neraca telah diperbaiki tanpa mengubah data.' };
}

function resetDataUjiCoba() {
  ensureAllSheetsInitialized();
  const ss = getSS();
  const sheetsToClear = [
    'Data Per Kamar',
    'Inventaris Total',
    'Inventaris Global',
    'Cek Kamar',
    'Pengajuan'
  ];
  sheetsToClear.forEach(function(name) {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    const lastRow = sh.getLastRow();
    if (lastRow >= DATA_START_ROW) {
      sh.deleteRows(DATA_START_ROW, lastRow - DATA_START_ROW + 1);
    }
  });
  rebuildHasilPengecekanSheet(DEFAULT_ROOMS, [], {}, false);
  rebuildInventarisGlobalSheet();
  rebuildDashboardNeracaSheet();
  applyAllSheetTabColors();
  return { ok: true, rooms: DEFAULT_ROOMS, message: 'Semua data kamar & pengajuan dikosongkan.' };
}

function applyAllSheetTabColors() {
  const ss = getSS();
  Object.keys(SHEET_KOP_META).forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh && SHEET_KOP_META[name].tabColor) {
      try {
        sh.setTabColor(SHEET_KOP_META[name].tabColor);
      } catch (e) {}
    }
  });
}

function ensureAllSheetsInitialized() {
  const ss = getSS();

  // 1. Data Per Kamar (Master detail per ruangan — terpisah dari Inventaris Total)
  let dkSheet = getDataPerKamarSheet(ss);
  ensureKopAndHeaders(dkSheet, DATA_KAMAR_HEADERS);

  // 2. Inventaris Total (= kesatuan Inventaris Total & Inventaris Global, tetap bisa diedit)
  let globalSheet = consolidateGlobalSheets(ss);
  ensureKopAndHeaders(globalSheet, INVENTARIS_GLOBAL_HEADERS);

  // 3. Cek Kamar
  let ckSheet = getOrMigrateSheet(ss, 'Cek Kamar', []);
  ensureKopAndHeaders(ckSheet, CEK_KAMAR_HEADERS);

  // 4. Hasil Pengecekan Room GI
  let hasilSheet = getHasilSheet(ss);
  if (hasilSheet.getLastRow() === 0) {
    rebuildHasilPengecekanSheet(DEFAULT_ROOMS, []);
  } else {
    ensureKopOnly(hasilSheet, Math.max(hasilSheet.getLastColumn(), 2));
  }

  // 5. Pengajuan
  let pengSheet = getPengajuanSheet(ss);
  ensureKopAndHeaders(pengSheet, BASE_PENGAJUAN_HEADERS);

  // 6. Opname
  let opSheet = getOpnameSheet(ss);
  ensureKopAndHeaders(opSheet, OPNAME_HEADERS);

  // 7. Ringkasan Opname
  let ringkasanSheet = ss.getSheetByName('Ringkasan Opname');
  if (!ringkasanSheet) {
    ringkasanSheet = ss.insertSheet('Ringkasan Opname');
    initDefaultRingkasanOpname(ringkasanSheet);
  } else {
    ensureKopAndHeaders(ringkasanSheet, ['Kategori', 'Nama Barang', 'Sisa Stock Terakhir', 'Tanggal Update']);
  }

  applyAllSheetTabColors();
}

function ensureKopAndHeaders(sheet, defaultHeaders) {
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    applyKopBanner(sheet, defaultHeaders.length);
    sheet.getRange(HEADER_ROW, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
    styleTableHeaderRow(sheet, defaultHeaders.length);
    return;
  }

  const firstCell = String(sheet.getRange(1, 1).getValue() || '');
  if (firstCell.indexOf(KOP_MARKER) === -1) {
    sheet.insertRowsBefore(1, 4);
  }
  const numCols = Math.max(sheet.getLastColumn(), defaultHeaders.length);
  ensureSheetColumnCapacity(sheet, numCols);
  applyKopBanner(sheet, numCols);
  const existingHeaders = sheet.getRange(HEADER_ROW, 1, 1, numCols).getValues()[0].map(h => String(h || '').trim());
  const sheetName = sheet.getName();
  if (sheetName === 'Cek Kamar' || sheetName === 'Pengajuan' || sheetName === 'Inventaris Total') {
    sheet.getRange(HEADER_ROW, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
  } else if (!existingHeaders[0]) {
    sheet.getRange(HEADER_ROW, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
  } else {
    defaultHeaders.forEach(h => {
      if (existingHeaders.indexOf(h) === -1) {
        const nextCol = sheet.getLastColumn() + 1;
        sheet.getRange(HEADER_ROW, nextCol).setValue(h);
        existingHeaders.push(h);
      }
    });
  }
  styleTableHeaderRow(sheet, Math.max(sheet.getLastColumn(), defaultHeaders.length));
}

function ensureKopOnly(sheet, numCols) {
  const firstCell = String(sheet.getRange(1, 1).getValue() || '');
  if (sheet.getLastRow() > 0 && firstCell.indexOf(KOP_MARKER) === -1) {
    sheet.insertRowsBefore(1, 4);
  }
  applyKopBanner(sheet, numCols);
  styleTableHeaderRow(sheet, numCols);
}

function applyKopBanner(sheet, numCols) {
  const cols = Math.max(numCols, 5);
  const meta = SHEET_KOP_META[sheet.getName()] || {
    title: sheet.getName().toUpperCase(),
    subtitle: 'Sistem Pendataan Barang Yayasan Nawasena Arsa Indonesia',
    legend: 'Data tersinkron otomatis dari Aplikasi Inventaris Nawasena',
    bannerBg: '#2B5B0C',
    subBg: '#EEF7E2',
    subColor: '#2B5B0C',
    headerBg: '#478A16',
    borderColor: '#8A22A7'
  };

  const bannerBg = meta.bannerBg || '#2B5B0C';
  const subBg = meta.subBg || '#EEF7E2';
  const subColor = meta.subColor || '#2B5B0C';
  const borderColor = meta.borderColor || '#8A22A7';

  const nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm');
  try {
    sheet.getRange(1, 1, 4, sheet.getMaxColumns()).breakApart();
  } catch (e) {}

  // Baris 1: Kop Utama Yayasan NAI
  const r1 = sheet.getRange(1, 1, 1, cols);
  r1.merge();
  sheet.getRange(1, 1).setValue('✦  ' + KOP_MARKER + '   •   ' + meta.title + '  ✦');
  r1.setBackground(bannerBg)
    .setFontColor('#FFFFFF')
    .setFontFamily('Arial')
    .setFontWeight('bold')
    .setFontSize(13)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setBorder(true, true, false, true, false, false, bannerBg, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(1, 44);

  // Baris 2: Subjudul Deskriptif
  const r2 = sheet.getRange(2, 1, 1, cols);
  r2.merge();
  sheet.getRange(2, 1).setValue(meta.subtitle);
  r2.setBackground(subBg)
    .setFontColor(subColor)
    .setFontFamily('Arial')
    .setFontWeight('bold')
    .setFontStyle('italic')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(false, true, false, true, false, false, bannerBg, SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(2, 28);

  // Baris 3: Legenda Warna + Waktu Update
  const r3 = sheet.getRange(3, 1, 1, cols);
  r3.merge();
  sheet.getRange(3, 1).setValue(meta.legend + '   |   Update Terakhir: ' + nowStr + ' WIB');
  r3.setBackground('#FFFDF7')
    .setFontColor('#475569')
    .setFontFamily('Arial')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(true, true, true, true, false, false, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(3, 24);

  // Baris 4: Pita Aksen Pembatas (Hijau/Ungu Yayasan NAI)
  const r4 = sheet.getRange(4, 1, 1, cols);
  r4.setBackground(borderColor)
    .setBorder(false, false, true, false, false, false, bannerBg, SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(4, 6);
  try {
    sheet.setHiddenGridlines(false);
  } catch (e) {}
}

function styleTableHeaderRow(sheet, numCols) {
  const cols = Math.max(numCols, 1);
  const meta = SHEET_KOP_META[sheet.getName()];
  const headerBg = (meta && meta.headerBg) ? meta.headerBg : '#478A16';
  const range = sheet.getRange(HEADER_ROW, 1, 1, cols);
  range
    .setBackground(headerBg)
    .setFontColor('#FFFFFF')
    .setFontFamily('Arial')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, '#1E293B', SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(HEADER_ROW, 38);
  sheet.setFrozenRows(HEADER_ROW);

  for (let c = 1; c <= cols; c++) {
    if (sheet.getColumnWidth(c) < 120) {
      sheet.setColumnWidth(c, 130);
    }
  }
}

function writeRowMixed(sheet, row, startCol, vals, fallbacks, trackChecks) {
  for (let i = 0; i < vals.length; i++) {
    const col = startCol + i;
    const cell = sheet.getRange(row, col);
    const v = vals[i];
    const fb = Array.isArray(fallbacks) ? fallbacks[i] : undefined;
    if (typeof v === 'string' && v.charAt(0) === '=') {
      setSafeFormula(cell, v, fb !== undefined ? fb : 0);
      if (Array.isArray(trackChecks)) {
        trackChecks.push({ row: row, col: col, formula: v, fallback: fb !== undefined ? fb : 0 });
      }
    } else {
      cell.setValue(v);
    }
  }
}

function computeDashboardFallbackMetrics(ss) {
  const m = {
    jenisBarang: 0,
    totalStock: 0,
    baik: 0,
    kurang: 0,
    buruk: 0,
    pctBaik: 0,
    pctKurang: 0,
    pctBuruk: 0,
    cekTotal: 0,
    cekSama: 0,
    cekBertambah: 0,
    cekRusak: 0,
    cekHilang: 0,
    opTotal: 0,
    opTersedia: 0,
    opHabis: 0,
    pengTotal: 0,
    pengMenunggu: 0,
    pengDisetujui: 0,
    pengSelesai: 0,
    dkBaris: 0,
    dkUnit: 0,
    kamarGI: 0,
    logOpname: 0
  };

  try {
    const invSh = getInventarisTotalSheet(ss);
    if (invSh && invSh.getLastRow() >= DATA_START_ROW) {
      const invCols = Math.max(invSh.getLastColumn(), INVENTARIS_GLOBAL_HEADERS.length);
      const invHdr = invSh.getRange(HEADER_ROW, 1, 1, invCols).getValues()[0].map(h => String(h || '').trim());
      const iNama = invHdr.indexOf('Nama Barang') !== -1 ? invHdr.indexOf('Nama Barang') : 2;
      const iBaik = invHdr.indexOf('Baik') !== -1 ? invHdr.indexOf('Baik') : 8;
      const iKurang = invHdr.indexOf('Kurang') !== -1 ? invHdr.indexOf('Kurang') : 9;
      const iBuruk = invHdr.indexOf('Buruk') !== -1 ? invHdr.indexOf('Buruk') : 10;
      const iTot = invHdr.indexOf('Total Stock') !== -1 ? invHdr.indexOf('Total Stock') : 11;
      const rows = invSh.getRange(DATA_START_ROW, 1, invSh.getLastRow() - DATA_START_ROW + 1, invCols).getValues();
      rows.forEach(r => {
        const nm = String(r[iNama] || '').trim();
        if (isTotalOrInvalidItemName(nm)) return;
        const b = safeNum(r[iBaik]);
        const k = safeNum(r[iKurang]);
        const br = safeNum(r[iBuruk]);
        const t = iTot >= 0 && r[iTot] !== '' && !isSheetErrorDisplay(r[iTot]) ? safeNum(r[iTot]) : (b + k + br);
        const effTot = t > 0 || (b + k + br) === 0 ? t : (b + k + br);
        m.jenisBarang += 1;
        m.baik += b;
        m.kurang += k;
        m.buruk += br;
        m.totalStock += (b + k + br);
      });
      if (m.totalStock > 0) {
        m.pctBaik = m.baik / m.totalStock;
        m.pctKurang = m.kurang / m.totalStock;
        m.pctBuruk = m.buruk / m.totalStock;
      }
    }
  } catch (e) {}

  try {
    const ckSh = ss.getSheetByName('Cek Kamar');
    if (ckSh && ckSh.getLastRow() >= DATA_START_ROW) {
      const ckRows = ckSh.getRange(DATA_START_ROW, 1, ckSh.getLastRow() - DATA_START_ROW + 1, 10).getValues();
      ckRows.forEach(r => {
        if (!String(r[0] || '').trim() && !String(r[3] || '').trim()) return;
        m.cekTotal += 1;
        const ket = String(r[9] || '').trim().toLowerCase();
        if (ket === 'sama') m.cekSama += 1;
        else if (ket === 'bertambah') m.cekBertambah += 1;
        else if (ket === 'rusak') m.cekRusak += 1;
        else if (ket === 'hilang') m.cekHilang += 1;
      });
    }
  } catch (e) {}

  try {
    const roSh = ss.getSheetByName('Ringkasan Opname');
    if (roSh && roSh.getLastRow() >= DATA_START_ROW) {
      const roRows = roSh.getRange(DATA_START_ROW, 1, roSh.getLastRow() - DATA_START_ROW + 1, 3).getValues();
      roRows.forEach(r => {
        if (!String(r[1] || '').trim()) return;
        m.opTotal += 1;
        const sisa = safeNum(r[2]);
        if (sisa > 0) m.opTersedia += 1;
        else m.opHabis += 1;
      });
    }
  } catch (e) {}

  try {
    const pSh = getPengajuanSheet(ss);
    if (pSh && pSh.getLastRow() >= DATA_START_ROW) {
      const pCols = Math.max(pSh.getLastColumn(), BASE_PENGAJUAN_HEADERS.length);
      const pHdr = pSh.getRange(HEADER_ROW, 1, 1, pCols).getValues()[0].map(h => String(h || '').trim().toLowerCase());
      const sIdx = pHdr.indexOf('status');
      const pRows = pSh.getRange(DATA_START_ROW, 1, pSh.getLastRow() - DATA_START_ROW + 1, pCols).getValues();
      pRows.forEach(r => {
        const st = sIdx >= 0 ? String(r[sIdx] || '').trim().toLowerCase() : '';
        if (!st) return;
        if (st === 'menunggu' || st === 'pengajuan') m.pengMenunggu += 1;
        else if (st === 'disetujui' || st === 'acc') m.pengDisetujui += 1;
        else if (st === 'sudah dibeli' || st === 'selesai') m.pengSelesai += 1;
      });
      m.pengTotal = m.pengMenunggu + m.pengDisetujui + m.pengSelesai;
    }
  } catch (e) {}

  try {
    const dkSh = getDataPerKamarSheet(ss);
    if (dkSh && dkSh.getLastRow() >= DATA_START_ROW) {
      const dkCols = Math.max(dkSh.getLastColumn(), DATA_KAMAR_HEADERS.length);
      const dkHdr = dkSh.getRange(HEADER_ROW, 1, 1, dkCols).getValues()[0].map(h => String(h || '').trim());
      const iNama = dkHdr.indexOf('Nama Barang') !== -1 ? dkHdr.indexOf('Nama Barang') : 2;
      const iBaik = dkHdr.indexOf('Baik') !== -1 ? dkHdr.indexOf('Baik') : 3;
      const iKurang = dkHdr.indexOf('Kurang Baik') !== -1 ? dkHdr.indexOf('Kurang Baik') : 4;
      const iBuruk = dkHdr.indexOf('Perlu Diganti / Rusak') !== -1 ? dkHdr.indexOf('Perlu Diganti / Rusak') : 5;
      const dkRows = dkSh.getRange(DATA_START_ROW, 1, dkSh.getLastRow() - DATA_START_ROW + 1, dkCols).getValues();
      dkRows.forEach(r => {
        const nm = String(r[iNama] || '').trim();
        if (isTotalOrInvalidItemName(nm)) return;
        m.dkBaris += 1;
        m.dkUnit += safeNum(r[iBaik]) + safeNum(r[iKurang]) + safeNum(r[iBuruk]);
      });
    }
  } catch (e) {}

  try {
    const hSh = getHasilSheet(ss);
    if (hSh && hSh.getLastRow() >= DATA_START_ROW) {
      const colA = hSh.getRange(DATA_START_ROW, 1, hSh.getLastRow() - DATA_START_ROW + 1, 1).getValues();
      let cnt = 0;
      for (let i = 0; i < colA.length; i++) {
        const v = String(colA[i][0] || '').trim();
        if (v === 'TOTAL HASIL CEK') break;
        if (v) cnt += 1;
      }
      m.kamarGI = cnt;
    }
  } catch (e) {}

  try {
    const opSh = getOpnameSheet(ss);
    if (opSh && opSh.getLastRow() >= DATA_START_ROW) {
      const colB = opSh.getRange(DATA_START_ROW, 2, opSh.getLastRow() - DATA_START_ROW + 1, 1).getValues();
      colB.forEach(r => {
        if (String(r[0] || '').trim()) m.logOpname += 1;
      });
    }
  } catch (e) {}

  return m;
}

function rebuildDashboardNeracaSheet() {
  const ss = getSS();
  // Pastikan seluruh sheet referensi tersedia tanpa mengubah/menghapus data yang sudah ada
  getDataPerKamarSheet(ss);
  getInventarisTotalSheet(ss);
  getOrMigrateSheet(ss, 'Cek Kamar', []);
  getHasilSheet(ss);
  getPengajuanSheet(ss);
  getOpnameSheet(ss);
  if (!ss.getSheetByName('Ringkasan Opname')) {
    const rSh = ss.insertSheet('Ringkasan Opname');
    initDefaultRingkasanOpname(rSh);
  }

  // Hitung cadangan akurat langsung dari data asli (tidak berubah & kebal error locale!)
  const fb = computeDashboardFallbackMetrics(ss);
  const formulaChecks = [];

  let sheet = ss.getSheetByName('Dashboard Neraca');
  if (!sheet) {
    sheet = ss.insertSheet('Dashboard Neraca', 0);
  } else {
    try {
      ss.setActiveSheet(sheet);
      ss.moveActiveSheet(1);
    } catch (e) {}
  }

  // Hapus grafik lama agar tidak menumpuk saat refresh
  try {
    sheet.getCharts().forEach(ch => sheet.removeChart(ch));
  } catch (e) {}

  // Pastikan ukuran minimum & lepas merge/freeze lama agar tidak terjadi error merge
  ensureSheetRowCapacity(sheet, 42);
  if (sheet.getMaxColumns() < 8) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 8 - sheet.getMaxColumns());
  }
  try { sheet.setFrozenRows(0); } catch (e) {}
  try { sheet.getRange(1, 1, Math.min(sheet.getMaxRows(), 60), Math.min(sheet.getMaxColumns(), 20)).breakApart(); } catch (e) {}
  try { sheet.clear(); } catch (e) {}

  const totalCols = 8;
  applyKopBanner(sheet, totalCols);
  sheet.setHiddenGridlines(true);

  const widths = [210, 115, 115, 145, 36, 210, 115, 115];
  widths.forEach((w, idx) => sheet.setColumnWidth(idx + 1, w));
  sheet.setRowHeight(5, 12);

  const cekDenom = fb.cekSama + fb.cekBertambah + fb.cekRusak + fb.cekHilang;
  const pctCekSama = cekDenom > 0 ? fb.cekSama / cekDenom : 0;
  const pctCekBertambah = cekDenom > 0 ? fb.cekBertambah / cekDenom : 0;
  const pctCekRusak = cekDenom > 0 ? fb.cekRusak / cekDenom : 0;
  const pctCekHilang = cekDenom > 0 ? fb.cekHilang / cekDenom : 0;
  const pctOpTersedia = fb.opTotal > 0 ? fb.opTersedia / fb.opTotal : 0;
  const pctOpHabis = fb.opTotal > 0 ? fb.opHabis / fb.opTotal : 0;
  const pctPengMenunggu = fb.pengTotal > 0 ? fb.pengMenunggu / fb.pengTotal : 0;
  const pctPengDisetujui = fb.pengTotal > 0 ? fb.pengDisetujui / fb.pengTotal : 0;
  const pctPengSelesai = fb.pengTotal > 0 ? fb.pengSelesai / fb.pengTotal : 0;

  // KARTU KPI RINGKAS (BARIS 6-8) — BEBAS koma/titik-koma & BEBAS IFERROR/SUMIF/COUNTIF agar 100% anti #ERROR! di semua locale!
  const kpis = [
    { c: 1, label: 'TOTAL JENIS BARANG', val: fb.jenisBarang, isFormula: false, bg: '#EEF7E2', fg: '#2B5B0C', fmt: '#,##0' },
    { c: 2, label: 'TOTAL STOCK GLOBAL', val: '=B14', isFormula: true, fallback: fb.totalStock, bg: '#478A16', fg: '#FFFFFF', fmt: '#,##0' },
    { c: 3, label: '% KONDISI BAIK', val: '=C11', isFormula: true, fallback: fb.pctBaik, bg: '#DCFCE7', fg: '#166534', fmt: '0.0%' },
    { c: 4, label: 'TOTAL BURUK / RUSAK', val: '=B13', isFormula: true, fallback: fb.buruk, bg: '#FEE2E2', fg: '#991B1B', fmt: '#,##0' },
    { c: 6, label: 'TOTAL RIWAYAT CEK', val: '=G15', isFormula: true, fallback: cekDenom, bg: '#F5EDFD', fg: '#681882', fmt: '#,##0' },
    { c: 7, label: 'ITEM OPNAME', val: '=B21', isFormula: true, fallback: fb.opTotal, bg: '#E0F2FE', fg: '#075985', fmt: '#,##0' },
    { c: 8, label: 'OPNAME HABIS (0)', val: '=B20', isFormula: true, fallback: fb.opHabis, bg: '#FFEDD5', fg: '#9A3412', fmt: '#,##0' }
  ];

  sheet.setRowHeight(6, 22);
  sheet.setRowHeight(7, 36);
  sheet.setRowHeight(8, 12);
  kpis.forEach(k => {
    sheet.getRange(6, k.c)
      .setValue(k.label)
      .setBackground(k.bg)
      .setFontColor(k.fg)
      .setFontWeight('bold')
      .setFontSize(8)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setBorder(true, true, false, true, false, false, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    const valCell = sheet.getRange(7, k.c);
    valCell.setNumberFormat(k.fmt);
    if (k.isFormula) {
      valCell.setFormula(k.val);
      formulaChecks.push({ row: 7, col: k.c, formula: k.val, fallback: k.fallback });
    } else {
      valCell.setValue(k.val);
    }
    valCell
      .setBackground(k.bg)
      .setFontColor(k.fg)
      .setFontWeight('bold')
      .setFontSize(16)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setBorder(false, true, true, true, false, false, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
  });

  // TABEL KIRI: NERACA KONDISI INVENTARIS GLOBAL (BARIS 9-14, KOLOM A-D)
  sheet.getRange(9, 1, 1, 4).merge()
    .setValue('NERACA KONDISI INVENTARIS GLOBAL')
    .setBackground('#2B5B0C')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(9, 28);

  sheet.getRange(10, 1, 1, 4).setValues([['Kondisi Barang', 'Jumlah Unit', 'Persentase', 'Keterangan Status']])
    .setBackground('#478A16')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(10, 26);

  const kondisiRows = [
    ['Baik', fb.baik, fb.pctBaik, 'Layak Pakai', '#DCFCE7', '#166534'],
    ['Kurang Baik', fb.kurang, fb.pctKurang, 'Perlu Perawatan', '#FEF9C3', '#854D0E'],
    ['Buruk / Perlu Diganti', fb.buruk, fb.pctBuruk, 'Segera Tindak Lanjut', '#FEE2E2', '#991B1B'],
    ['TOTAL KESELURUHAN', '=SUM(B11:B13)', fb.totalStock > 0 ? 1 : 0, '100% Terdata', '#1B5E20', '#FFFFFF']
  ];
  kondisiRows.forEach((kr, i) => {
    const r = 11 + i;
    sheet.getRange(r, 2).setNumberFormat('#,##0');
    sheet.getRange(r, 3).setNumberFormat('0.0%');
    writeRowMixed(sheet, r, 1, [kr[0], kr[1], kr[2], kr[3]], [kr[0], fb.totalStock, fb.totalStock > 0 ? 1 : 0, kr[3]], formulaChecks);
    sheet.getRange(r, 1, 1, 4)
      .setBackground(kr[4])
      .setFontColor(kr[5])
      .setFontWeight('bold')
      .setFontSize(9)
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 2).setNumberFormat('#,##0').setHorizontalAlignment('right');
    sheet.getRange(r, 3).setNumberFormat('0.0%').setHorizontalAlignment('right');
    sheet.getRange(r, 4).setHorizontalAlignment('center');
    sheet.setRowHeight(r, 26);
  });

  // TABEL KANAN: NERACA HASIL CEK KAMAR (BARIS 9-15, KOLOM F-H)
  sheet.getRange(9, 6, 1, 3).merge()
    .setValue('NERACA BALANCE CEK KAMAR')
    .setBackground('#681882')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  sheet.getRange(10, 6, 1, 3).setValues([['Hasil Pengecekan', 'Jumlah Baris', 'Persentase']])
    .setBackground('#8A22A7')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  const cekRows = [
    ['Sama', fb.cekSama, pctCekSama, '#DCFCE7', '#166534'],
    ['Bertambah', fb.cekBertambah, pctCekBertambah, '#DBEAFE', '#1E40AF'],
    ['Rusak', fb.cekRusak, pctCekRusak, '#FEF9C3', '#854D0E'],
    ['Hilang', fb.cekHilang, pctCekHilang, '#FEE2E2', '#991B1B'],
    ['TOTAL CEK KAMAR', '=SUM(G11:G14)', cekDenom > 0 ? 1 : 0, '#681882', '#FFFFFF']
  ];
  cekRows.forEach((cr, i) => {
    const r = 11 + i;
    sheet.getRange(r, 7).setNumberFormat('#,##0');
    sheet.getRange(r, 8).setNumberFormat('0.0%');
    writeRowMixed(sheet, r, 6, [cr[0], cr[1], cr[2]], [cr[0], cekDenom, cekDenom > 0 ? 1 : 0], formulaChecks);
    sheet.getRange(r, 6, 1, 3)
      .setBackground(cr[3])
      .setFontColor(cr[4])
      .setFontWeight('bold')
      .setFontSize(9)
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 7).setNumberFormat('#,##0').setHorizontalAlignment('right');
    sheet.getRange(r, 8).setNumberFormat('0.0%').setHorizontalAlignment('right');
    sheet.setRowHeight(r, 26);
  });

  // TABEL RINGKASAN STOK OPNAME (BARIS 17-21, KOLOM A-D)
  sheet.setRowHeight(16, 14);
  sheet.getRange(17, 1, 1, 4).merge()
    .setValue('NERACA STOK OPNAME GUDANG')
    .setBackground('#0F766E')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(17, 26);

  sheet.getRange(18, 1, 1, 4).setValues([['Status Stock Gudang', 'Jumlah Jenis', 'Persentase', 'Catatan']])
    .setBackground('#14B8A6')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center');
  sheet.setRowHeight(18, 24);

  const opRows = [
    ['Tersedia (> 0)', fb.opTersedia, pctOpTersedia, 'Stok Aman', '#DCFCE7', '#166534'],
    ['Habis (0)', fb.opHabis, pctOpHabis, 'Perlu Restock', '#FEE2E2', '#991B1B'],
    ['TOTAL JENIS OPNAME', '=SUM(B19:B20)', fb.opTotal > 0 ? 1 : 0, 'Resident + RT', '#0F766E', '#FFFFFF']
  ];
  opRows.forEach((orw, i) => {
    const r = 19 + i;
    sheet.getRange(r, 2).setNumberFormat('#,##0');
    sheet.getRange(r, 3).setNumberFormat('0.0%');
    writeRowMixed(sheet, r, 1, [orw[0], orw[1], orw[2], orw[3]], [orw[0], fb.opTotal, fb.opTotal > 0 ? 1 : 0, orw[3]], formulaChecks);
    sheet.getRange(r, 1, 1, 4)
      .setBackground(orw[4])
      .setFontColor(orw[5])
      .setFontWeight('bold')
      .setFontSize(9)
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 2).setNumberFormat('#,##0').setHorizontalAlignment('right');
    sheet.getRange(r, 3).setNumberFormat('0.0%').setHorizontalAlignment('right');
    sheet.getRange(r, 4).setHorizontalAlignment('center');
    sheet.setRowHeight(r, 24);
  });

  // TABEL KANAN: NERACA PENGAJUAN BARANG (BARIS 17-22, KOLOM F-H)
  sheet.getRange(17, 6, 1, 3).merge()
    .setValue('NERACA PENGAJUAN BARANG')
    .setBackground('#B45309')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  sheet.getRange(18, 6, 1, 3).setValues([['Status Pengajuan', 'Jumlah', 'Persentase']])
    .setBackground('#D97706')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center');

  const pengRows = [
    ['Menunggu / PENGAJUAN', fb.pengMenunggu, pctPengMenunggu, '#FEF9C3', '#854D0E'],
    ['Disetujui / ACC', fb.pengDisetujui, pctPengDisetujui, '#DBEAFE', '#1E40AF'],
    ['Sudah Dibeli / SELESAI', fb.pengSelesai, pctPengSelesai, '#DCFCE7', '#166534'],
    ['TOTAL PENGAJUAN', '=SUM(G19:G21)', fb.pengTotal > 0 ? 1 : 0, '#B45309', '#FFFFFF']
  ];
  pengRows.forEach((pr, i) => {
    const r = 19 + i;
    sheet.getRange(r, 7).setNumberFormat('#,##0');
    sheet.getRange(r, 8).setNumberFormat('0.0%');
    writeRowMixed(sheet, r, 6, [pr[0], pr[1], pr[2]], [pr[0], fb.pengTotal, fb.pengTotal > 0 ? 1 : 0], formulaChecks);
    sheet.getRange(r, 6, 1, 3)
      .setBackground(pr[3])
      .setFontColor(pr[4])
      .setFontWeight('bold')
      .setFontSize(9)
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 7).setNumberFormat('#,##0').setHorizontalAlignment('right');
    sheet.getRange(r, 8).setNumberFormat('0.0%').setHorizontalAlignment('right');
    sheet.setRowHeight(r, 24);
  });

  // BARIS KONEKSI LINTAS SHEET (BARIS 22, KOLOM A-D) — nilai langsung akurat dari semua sheet!
  sheet.setRowHeight(22, 24);
  sheet.getRange(22, 1, 1, 4).setValues([[
    'Data Per Kamar: ' + fb.dkBaris + ' baris',
    'Unit Kamar: ' + fb.dkUnit,
    'Kamar GI: ' + fb.kamarGI,
    'Log Opname: ' + fb.logOpname
  ]]);
  sheet.getRange(22, 1, 1, 4)
    .setBackground('#F8FAFC')
    .setFontColor('#334155')
    .setFontWeight('bold')
    .setFontSize(8)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

  // Verifikasi hasil evaluasi lokal (=SUM, =B14, dll.) — jika ada sel error apa pun, otomatis ganti nilai akurat!
  SpreadsheetApp.flush();
  const displayGrid = sheet.getRange(1, 1, 23, 8).getDisplayValues();
  formulaChecks.forEach(item => {
    const disp = (displayGrid[item.row - 1] && displayGrid[item.row - 1][item.col - 1]) || '';
    if (isSheetErrorDisplay(disp)) {
      sheet.getRange(item.row, item.col).setValue(item.fallback);
    }
  });

  sheet.setRowHeight(23, 12);

  // GRAFIK OTOMATIS (PIE & COLUMN CHART)
  try {
    const pieChart = sheet.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(sheet.getRange('A11:B13'))
      .setPosition(24, 1, 0, 0)
      .setOption('title', 'Persentase Kondisi Barang Global')
      .setOption('pieHole', 0.42)
      .setOption('colors', ['#478A16', '#F59E0B', '#DC2626'])
      .setOption('legend', { position: 'bottom' })
      .setOption('width', 520)
      .setOption('height', 300)
      .build();
    sheet.insertChart(pieChart);

    const cekChart = sheet.newChart()
      .setChartType(Charts.ChartType.COLUMN)
      .addRange(sheet.getRange('F11:G14'))
      .setPosition(24, 6, 0, 0)
      .setOption('title', 'Sebaran Hasil Balance Cek Kamar')
      .setOption('colors', ['#8A22A7'])
      .setOption('legend', { position: 'none' })
      .setOption('width', 440)
      .setOption('height', 300)
      .build();
    sheet.insertChart(cekChart);
  } catch (e) {}
}

function refreshDashboardValuesOnly(ss) {
  const dash = ss.getSheetByName('Dashboard Neraca');
  if (!dash || dash.getLastRow() < 22) return;
  const fb = computeDashboardFallbackMetrics(ss);
  const cekDenom = fb.cekSama + fb.cekBertambah + fb.cekRusak + fb.cekHilang;

  dash.getRange(7, 1).setValue(fb.jenisBarang);
  dash.getRange(11, 2, 3, 2).setValues([
    [fb.baik, fb.pctBaik],
    [fb.kurang, fb.pctKurang],
    [fb.buruk, fb.pctBuruk]
  ]);
  dash.getRange(14, 3).setValue(fb.totalStock > 0 ? 1 : 0);

  dash.getRange(11, 7, 4, 2).setValues([
    [fb.cekSama, cekDenom > 0 ? fb.cekSama / cekDenom : 0],
    [fb.cekBertambah, cekDenom > 0 ? fb.cekBertambah / cekDenom : 0],
    [fb.cekRusak, cekDenom > 0 ? fb.cekRusak / cekDenom : 0],
    [fb.cekHilang, cekDenom > 0 ? fb.cekHilang / cekDenom : 0]
  ]);
  dash.getRange(15, 8).setValue(cekDenom > 0 ? 1 : 0);

  dash.getRange(19, 2, 2, 2).setValues([
    [fb.opTersedia, fb.opTotal > 0 ? fb.opTersedia / fb.opTotal : 0],
    [fb.opHabis, fb.opTotal > 0 ? fb.opHabis / fb.opTotal : 0]
  ]);
  dash.getRange(21, 3).setValue(fb.opTotal > 0 ? 1 : 0);

  dash.getRange(19, 7, 3, 2).setValues([
    [fb.pengMenunggu, fb.pengTotal > 0 ? fb.pengMenunggu / fb.pengTotal : 0],
    [fb.pengDisetujui, fb.pengTotal > 0 ? fb.pengDisetujui / fb.pengTotal : 0],
    [fb.pengSelesai, fb.pengTotal > 0 ? fb.pengSelesai / fb.pengTotal : 0]
  ]);
  dash.getRange(22, 8).setValue(fb.pengTotal > 0 ? 1 : 0);

  dash.getRange(22, 1, 1, 4).setValues([[
    'Data Per Kamar: ' + fb.dkBaris + ' baris',
    'Unit Kamar: ' + fb.dkUnit,
    'Kamar GI: ' + fb.kamarGI,
    'Log Opname: ' + fb.logOpname
  ]]);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// DATA PER KAMAR & INVENTARIS GLOBAL OTOMATIS
// ============================================================================

function handleAddCustomColumn(col) {
  const ss = getSS();
  const sheet = col.target === 'pengajuan' ? getPengajuanSheet(ss) : getDataPerKamarSheet(ss);
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];

  if (headers.indexOf(col.label) === -1) {
    const newColIdx = lastCol + 1;
    sheet.getRange(HEADER_ROW, newColIdx).setValue(col.label);
    applyKopBanner(sheet, newColIdx);
    styleTableHeaderRow(sheet, newColIdx);
    sheet.setColumnWidth(newColIdx, 150);
  }
  return { ok: true };
}

function handleClearRoomData(roomName) {
  const cleanRoom = String(roomName || '').trim().toLowerCase();
  if (!cleanRoom) return { ok: false, error: 'Nama ruangan kosong' };
  const ss = getSS();
  const sheet = getDataPerKamarSheet(ss);
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return { ok: true };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');
  if (idxRoom === -1) return { ok: true };

  const rows = sheet.getRange(DATA_START_ROW, 1, sheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
  const deletedNames = [];
  const deletedPairs = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const rRoom = String(rows[i][idxRoom] || '').trim();
    if (rRoom.toLowerCase() === cleanRoom) {
      const rNama = idxNama >= 0 ? String(rows[i][idxNama] || '').trim() : '';
      if (rNama) {
        deletedNames.push(rNama);
        deletedPairs.push({ ruangan: rRoom, namaBarang: rNama });
      }
      sheet.deleteRow(DATA_START_ROW + i);
    }
  }
  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet({ removeIfEmptyInRooms: deletedNames });
  syncInitialBaselineFromDataPerKamar(ss, { removeBaselinePairs: deletedPairs });
  rebuildDashboardNeracaSheet();
  return { ok: true };
}

function handleSaveInventaris(item, customColumns, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const sheet = getDataPerKamarSheet(ss);
  const ruangan = String(item.kelompok || item.ruangan || '').trim();
  const namaBarang = String(item.namaBarang || '').trim();
  if (!ruangan || !namaBarang) {
    return { ok: false, error: 'Ruangan dan Nama Barang wajib diisi.' };
  }

  let headers = sheet.getRange(HEADER_ROW, 1, 1, Math.max(sheet.getLastColumn(), DATA_KAMAR_HEADERS.length)).getValues()[0].map(String);
  (customColumns || []).forEach(c => {
    if (c.target === 'inventaris' && headers.indexOf(c.label) === -1) {
      sheet.getRange(HEADER_ROW, headers.length + 1).setValue(c.label);
      headers.push(c.label);
    }
  });
  if (!skipPostSync) {
    applyKopBanner(sheet, headers.length);
    styleTableHeaderRow(sheet, headers.length);
  }

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const inspDate = item.inspectionDate || todayStr;
  const baik = safeNum(item.baik);
  const kurang = safeNum(item.kurang);
  const buruk = safeNum(item.buruk);
  const total = baik + kurang + buruk;

  const idxNo = headers.indexOf('Nomor');
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');

  const lastRow = sheet.getLastRow();
  let targetRow = -1;
  let assignedNomor = safeNum(item.nomor);
  const targetRoomLow = ruangan.toLowerCase();
  const targetNamaLow = namaBarang.toLowerCase();

  if (lastRow >= DATA_START_ROW) {
    const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues();
    let maxNo = 0;
    for (let i = 0; i < data.length; i++) {
      const n = idxNo >= 0 ? safeNum(data[i][idxNo]) : 0;
      if (n > maxNo) maxNo = n;
      const rRoom = idxRoom >= 0 ? String(data[i][idxRoom] || '').trim().toLowerCase() : '';
      const rNama = idxNama >= 0 ? String(data[i][idxNama] || '').trim().toLowerCase() : '';
      if (rRoom === targetRoomLow && rNama === targetNamaLow) {
        targetRow = i + DATA_START_ROW;
        if (n > 0) assignedNomor = n;
        break;
      }
    }
    if (targetRow === -1 && assignedNomor <= 0) {
      assignedNomor = maxNo + 1;
    }
  }
  if (!assignedNomor) assignedNomor = Math.max(lastRow - DATA_START_ROW + 2, 1);
  if (targetRow === -1) targetRow = Math.max(lastRow + 1, DATA_START_ROW);

  const rowValues = headers.map(h => {
    switch (h) {
      case 'Nomor': return assignedNomor;
      case 'Ruangan': return ruangan;
      case 'Nama Barang': return namaBarang;
      case 'Baik': return baik;
      case 'Kurang Baik': return kurang;
      case 'Perlu Diganti / Rusak': return buruk;
      case 'Total': return total;
      case 'Tanggal Update': return inspDate;
      case 'Stock': return item.stock !== undefined && item.stock !== '' ? safeNum(item.stock) : total;
      case 'Tanggal Masuk': return item.tanggalMasuk || '';
      case 'In': return safeNum(item.qtyIn);
      case 'Tanggal Keluar': return item.tanggalKeluar || '';
      case 'Out': return safeNum(item.qtyOut);
      default: {
        const matched = (customColumns || []).find(c => c.label === h);
        return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
      }
    }
  });

  ensureSheetRowCapacity(sheet, targetRow);
  sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);

  if (!skipPostSync) {
    formatDataPerKamarSheet(sheet);
    handleAddRoom(ruangan);
    rebuildInventarisGlobalSheet();
    // Masukkan juga ke Cek Kamar (Data Awal) & Hasil Pengecekan Room GI (non-permanen, bisa diedit/dihapus)
    syncInitialBaselineFromDataPerKamar(ss, {});
    rebuildDashboardNeracaSheet();
  }

  return { ok: true, row: targetRow, nomor: assignedNomor };
}

function handleDeleteInventaris(namaBarang, nomor, kelompok) {
  const ss = getSS();
  const sheet = ss.getSheetByName('Data Per Kamar');
  const lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return { ok: true };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const idxNo = headers.indexOf('Nomor');
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');

  const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues();
  const targetNama = String(namaBarang || '').trim().toLowerCase();
  const targetRoom = String(kelompok || '').trim().toLowerCase();

  const deletedNames = [];
  const deletedPairs = [];
  for (let i = data.length - 1; i >= 0; i--) {
    const rowNama = idxNama >= 0 ? String(data[i][idxNama] || '').trim() : '';
    const rowNamaLow = rowNama.toLowerCase();
    const rowRoomRaw = idxRoom >= 0 ? String(data[i][idxRoom] || '').trim() : '';
    const rowRoom = rowRoomRaw.toLowerCase();
    const rowNo = idxNo >= 0 ? safeNum(data[i][idxNo]) : 0;

    const matchName = targetNama && rowNamaLow === targetNama;
    const matchRoom = !targetRoom || rowRoom === targetRoom;
    const matchNo = nomor && rowNo === safeNum(nomor);

    if ((matchName && matchRoom) || (!targetRoom && matchNo)) {
      if (rowNama) {
        deletedNames.push(rowNama);
        if (rowRoomRaw) deletedPairs.push({ ruangan: rowRoomRaw, namaBarang: rowNama });
      }
      sheet.deleteRow(i + DATA_START_ROW);
    }
  }

  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet({ removeIfEmptyInRooms: deletedNames });
  syncInitialBaselineFromDataPerKamar(ss, { removeBaselinePairs: deletedPairs });
  rebuildDashboardNeracaSheet();
  return { ok: true };
}

function formatDataPerKamarSheet(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), DATA_KAMAR_HEADERS.length);
  applyKopBanner(sheet, lastCol);
  styleTableHeaderRow(sheet, lastCol);
  if (lastRow < DATA_START_ROW) return;

  const headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const values = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, lastCol).getValues();

  const idxRoom = headers.indexOf('Ruangan') + 1;
  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxBaik = headers.indexOf('Baik') + 1;
  const idxKurang = headers.indexOf('Kurang Baik') + 1;
  const idxBuruk = headers.indexOf('Perlu Diganti / Rusak') + 1;
  const idxTotal = headers.indexOf('Total') + 1;

  for (let r = 0; r < values.length; r++) {
    const rowNum = r + DATA_START_ROW;
    const zebra = r % 2 === 0 ? '#FFFFFF' : '#FAF8F2';
    const rowRange = sheet.getRange(rowNum, 1, 1, lastCol);
    rowRange.setBackground(zebra).setVerticalAlignment('middle').setFontColor('#0F172A')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    if (idxRoom > 0) sheet.getRange(rowNum, idxRoom).setBackground('#E8F5E9').setFontWeight('bold');
    if (idxNama > 0) sheet.getRange(rowNum, idxNama).setFontWeight('bold');
    if (idxBaik > 0) sheet.getRange(rowNum, idxBaik).setBackground('#C8E6C9').setHorizontalAlignment('right').setNumberFormat('#,##0');
    if (idxKurang > 0) sheet.getRange(rowNum, idxKurang).setBackground('#FFF9C4').setHorizontalAlignment('right').setNumberFormat('#,##0');
    if (idxBuruk > 0) sheet.getRange(rowNum, idxBuruk).setBackground('#FFCDD2').setHorizontalAlignment('right').setNumberFormat('#,##0');
    if (idxTotal > 0) sheet.getRange(rowNum, idxTotal).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('#,##0');
    sheet.setRowHeight(rowNum, 26);
  }
}

function rebuildInventarisGlobalSheet(options) {
  const ss = getSS();
  const dkSheet = getDataPerKamarSheet(ss);
  const globalSheet = consolidateGlobalSheets(ss);
  if (!globalSheet) return;

  const removeSet = {};
  if (options && Array.isArray(options.removeIfEmptyInRooms)) {
    options.removeIfEmptyInRooms.forEach(nm => {
      const k = String(nm || '').trim().toLowerCase();
      if (k) removeSet[k] = true;
    });
  }

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const colCount = INVENTARIS_GLOBAL_HEADERS.length; // 12 kolom (A-L)
  ensureSheetColumnCapacity(globalSheet, colCount);

  // 1. BACA DATA EXISTING DI 'Inventaris Total' TERLEBIH DAHULU (acuan sekarang & edit manual TIDAK HILANG!)
  const existingMap = {};
  const lastRowGlobal = globalSheet.getLastRow();
  if (lastRowGlobal >= DATA_START_ROW) {
    const gLastCol = Math.max(globalSheet.getLastColumn(), colCount);
    ensureSheetColumnCapacity(globalSheet, gLastCol);
    const gHeaders = globalSheet.getRange(HEADER_ROW, 1, 1, gLastCol).getValues()[0].map(h => String(h || '').trim());
    const findIdx = (label, alt, fallbackIdx) => {
      const i = gHeaders.indexOf(label);
      if (i !== -1) return i;
      if (alt && gHeaders.indexOf(alt) !== -1) return gHeaders.indexOf(alt);
      return fallbackIdx;
    };
    const eIdxNama = findIdx('Nama Barang', null, 2);
    const eIdxStock = findIdx('Stock', null, 3);
    const eIdxTglMasuk = findIdx('Tanggal Masuk', null, 4);
    const eIdxIn = findIdx('In', null, 5);
    const eIdxTglKeluar = findIdx('Tanggal Keluar', null, 6);
    const eIdxOut = findIdx('Out', null, 7);
    const eIdxBaik = findIdx('Baik', 'Total Baik', 8);
    const eIdxKurang = findIdx('Kurang', 'Total Kurang Baik', 9);
    const eIdxBuruk = findIdx('Buruk', 'Total Perlu Diganti / Rusak', 10);

    const gRange = globalSheet.getRange(DATA_START_ROW, 1, lastRowGlobal - DATA_START_ROW + 1, gLastCol);
    const gRows = gRange.getValues();
    let gFormulas = [];
    try { gFormulas = gRange.getFormulas(); } catch (eF) { gFormulas = []; }
    gRows.forEach((r, rowIdx) => {
      const nama = eIdxNama >= 0 ? String(r[eIdxNama] || '').trim() : '';
      if (isTotalOrInvalidItemName(nama)) return;
      // Lewati baris total lama yang kolom I/D/F/H-nya berisi rumus =SUM(...)
      const fRow = gFormulas[rowIdx] || [];
      const looksLikeTotalRow = [eIdxStock, eIdxIn, eIdxOut, eIdxBaik].some(ci => {
        const fv = ci >= 0 ? String(fRow[ci] || '').trim().toUpperCase() : '';
        return fv.indexOf('=SUM(') === 0 || fv.indexOf('=IFERROR(SUM(') === 0;
      });
      if (looksLikeTotalRow) return;
      const key = nama.toLowerCase();
      existingMap[key] = {
        nama: nama,
        stock: eIdxStock >= 0 && r[eIdxStock] !== '' ? safeNum(r[eIdxStock]) : null,
        tanggalMasuk: eIdxTglMasuk >= 0 ? formatSheetDateCell(r[eIdxTglMasuk]) : '',
        qtyIn: eIdxIn >= 0 && r[eIdxIn] !== '' ? safeNum(r[eIdxIn]) : 0,
        tanggalKeluar: eIdxTglKeluar >= 0 ? formatSheetDateCell(r[eIdxTglKeluar]) : '',
        qtyOut: eIdxOut >= 0 && r[eIdxOut] !== '' ? safeNum(r[eIdxOut]) : 0,
        baik: eIdxBaik >= 0 ? safeNum(r[eIdxBaik]) : 0,
        kurang: eIdxKurang >= 0 ? safeNum(r[eIdxKurang]) : 0,
        buruk: eIdxBuruk >= 0 ? safeNum(r[eIdxBuruk]) : 0
      };
    });
  }

  // 2. AGREGASI DATA DARI 'Data Per Kamar'
  const dkMap = {};
  if (dkSheet && dkSheet.getLastRow() >= DATA_START_ROW) {
    const lastColDk = Math.max(dkSheet.getLastColumn(), DATA_KAMAR_HEADERS.length);
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, lastColDk).getValues()[0].map(h => String(h || '').trim());
    const idxNama = headers.indexOf('Nama Barang');
    const idxBaik = headers.indexOf('Baik');
    const idxKurang = headers.indexOf('Kurang Baik') !== -1 ? headers.indexOf('Kurang Baik') : headers.indexOf('Kurang');
    const idxBuruk = headers.indexOf('Perlu Diganti / Rusak') !== -1 ? headers.indexOf('Perlu Diganti / Rusak') : headers.indexOf('Buruk');
    const idxStock = headers.indexOf('Stock');
    const idxTglMasuk = headers.indexOf('Tanggal Masuk');
    const idxIn = headers.indexOf('In');
    const idxTglKeluar = headers.indexOf('Tanggal Keluar');
    const idxOut = headers.indexOf('Out');

    const rows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
    rows.forEach(r => {
      const nama = idxNama >= 0 ? String(r[idxNama] || '').trim() : '';
      if (isTotalOrInvalidItemName(nama)) return;
      const key = nama.toLowerCase();
      const baik = idxBaik >= 0 ? safeNum(r[idxBaik]) : 0;
      const kurang = idxKurang >= 0 ? safeNum(r[idxKurang]) : 0;
      const buruk = idxBuruk >= 0 ? safeNum(r[idxBuruk]) : 0;
      const rowTotal = baik + kurang + buruk;
      const rowHasStock = idxStock >= 0 && r[idxStock] !== '';
      const rowStock = rowHasStock ? safeNum(r[idxStock]) : rowTotal;
      const rowTglMasuk = idxTglMasuk >= 0 ? formatSheetDateCell(r[idxTglMasuk]) : '';
      const rowIn = idxIn >= 0 ? safeNum(r[idxIn]) : 0;
      const rowTglKeluar = idxTglKeluar >= 0 ? formatSheetDateCell(r[idxTglKeluar]) : '';
      const rowOut = idxOut >= 0 ? safeNum(r[idxOut]) : 0;

      if (!dkMap[key]) {
        dkMap[key] = {
          nama: nama,
          stock: 0,
          hasExplicitStock: false,
          tanggalMasuk: '',
          qtyIn: 0,
          tanggalKeluar: '',
          qtyOut: 0,
          baik: 0,
          kurang: 0,
          buruk: 0
        };
      }
      dkMap[key].stock += rowStock;
      if (rowHasStock) dkMap[key].hasExplicitStock = true;
      dkMap[key].qtyIn += rowIn;
      dkMap[key].qtyOut += rowOut;
      dkMap[key].baik += baik;
      dkMap[key].kurang += kurang;
      dkMap[key].buruk += buruk;
      if (rowTglMasuk && (!dkMap[key].tanggalMasuk || rowTglMasuk > dkMap[key].tanggalMasuk)) {
        dkMap[key].tanggalMasuk = rowTglMasuk;
      }
      if (rowTglKeluar && (!dkMap[key].tanggalKeluar || rowTglKeluar > dkMap[key].tanggalKeluar)) {
        dkMap[key].tanggalKeluar = rowTglKeluar;
      }
    });
  }

  // 3. GABUNGKAN SECARA NON-DESTRUKTIF (data acuan & edit manual di Inventaris Total tetap aman!)
  const mergedMap = {};
  Object.keys(existingMap).forEach(k => {
    // Jika barang memang sengaja dihapus dari aplikasi dan tidak ada lagi di kamar manapun, baru keluarkan
    if (removeSet[k] && !dkMap[k]) return;
    mergedMap[k] = Object.assign({}, existingMap[k]);
  });
  Object.keys(dkMap).forEach(k => {
    const dk = dkMap[k];
    const ex = existingMap[k];
    if (!ex) {
      mergedMap[k] = {
        nama: dk.nama,
        stock: dk.stock,
        tanggalMasuk: dk.tanggalMasuk,
        qtyIn: dk.qtyIn,
        tanggalKeluar: dk.tanggalKeluar,
        qtyOut: dk.qtyOut,
        baik: dk.baik,
        kurang: dk.kurang,
        buruk: dk.buruk
      };
    } else {
      mergedMap[k] = {
        nama: dk.nama,
        stock: dk.hasExplicitStock ? dk.stock : (ex.stock !== null ? ex.stock : dk.stock),
        tanggalMasuk: dk.tanggalMasuk || ex.tanggalMasuk || '',
        qtyIn: dk.qtyIn > 0 ? dk.qtyIn : ex.qtyIn,
        tanggalKeluar: dk.tanggalKeluar || ex.tanggalKeluar || '',
        qtyOut: dk.qtyOut > 0 ? dk.qtyOut : ex.qtyOut,
        baik: dk.baik,
        kurang: dk.kurang,
        buruk: dk.buruk
      };
    }
  });

  if (lastRowGlobal >= DATA_START_ROW) {
    const clrRange = globalSheet.getRange(
      DATA_START_ROW,
      1,
      lastRowGlobal - DATA_START_ROW + 1,
      Math.max(globalSheet.getLastColumn(), colCount)
    );
    try { clrRange.breakApart(); } catch (eB) {}
    try { clrRange.clearDataValidations(); } catch (eV) {}
    clrRange.clearContent();
    clrRange.setBackground('#FFFFFF').setFontColor('#000000');
  }

  applyKopBanner(globalSheet, colCount);
  globalSheet.getRange(HEADER_ROW, 1, 1, colCount).setValues([INVENTARIS_GLOBAL_HEADERS]);
  styleTableHeaderRow(globalSheet, colCount);

  // Aksen warna header per grup (In / Out / Keadaan Barang: Baik, Kurang, Buruk / Total Stock)
  globalSheet.getRange(HEADER_ROW, 6).setBackground('#0F766E'); // In
  globalSheet.getRange(HEADER_ROW, 8).setBackground('#C2410C'); // Out
  globalSheet.getRange(HEADER_ROW, 9).setBackground('#166534'); // Baik
  globalSheet.getRange(HEADER_ROW, 10).setBackground('#B45309'); // Kurang
  globalSheet.getRange(HEADER_ROW, 11).setBackground('#B91C1C'); // Buruk
  globalSheet.getRange(HEADER_ROW, 12).setBackground('#681882'); // Total Stock

  const widths = [62, 122, 230, 90, 122, 76, 122, 76, 82, 82, 82, 108];
  widths.forEach((w, idx) => globalSheet.setColumnWidth(idx + 1, w));

  const keys = Object.keys(mergedMap).sort();
  if (keys.length === 0) return;

  const neededMaxRow = DATA_START_ROW + keys.length + 2;
  ensureSheetRowCapacity(globalSheet, neededMaxRow);

  let sumD = 0;
  let sumF = 0;
  let sumH = 0;
  let sumI = 0;
  let sumJ = 0;
  let sumK = 0;
  let sumL = 0;
  const rowTotalsFallback = [];

  const outRows = keys.map((k, idx) => {
    const it = mergedMap[k];
    const bVal = safeNum(it.baik);
    const kVal = safeNum(it.kurang);
    const brVal = safeNum(it.buruk);
    const rowTot = bVal + kVal + brVal;
    const stockVal = it.stock !== null && it.stock !== undefined ? safeNum(it.stock) : rowTot;
    const inVal = safeNum(it.qtyIn);
    const outVal = safeNum(it.qtyOut);

    sumD += stockVal;
    sumF += inVal;
    sumH += outVal;
    sumI += bVal;
    sumJ += kVal;
    sumK += brVal;
    sumL += rowTot;
    rowTotalsFallback.push(rowTot);

    return [
      idx + 1,                 // A: Nomor
      todayStr,                // B: Inspection Date (otomatis hari ini)
      it.nama,                 // C: Nama Barang
      stockVal,                // D: Stock (masih bisa diedit)
      it.tanggalMasuk || '',   // E: Tanggal Masuk (masih bisa diedit)
      inVal,                   // F: In (jumlah masuk, masih bisa diedit)
      it.tanggalKeluar || '',  // G: Tanggal Keluar (masih bisa diedit)
      outVal,                  // H: Out (jumlah keluar, masih bisa diedit)
      bVal,                    // I: Baik (masih bisa diedit)
      kVal,                    // J: Kurang (masih bisa diedit)
      brVal,                   // K: Buruk (masih bisa diedit)
      ''                       // L: Total Stock diisi rumus bebas separator =SUM(I:K)
    ];
  });

  // Set format numerik SEBELUM menulis rumus agar tidak terjebak format teks (@)
  globalSheet.getRange(DATA_START_ROW, 12, outRows.length, 1).setNumberFormat('#,##0');
  [4, 6, 8, 9, 10, 11].forEach(c => {
    globalSheet.getRange(DATA_START_ROW, c, outRows.length, 1).setNumberFormat('#,##0');
  });

  globalSheet.getRange(DATA_START_ROW, 1, outRows.length, colCount).setValues(outRows);
  const totalFormulas = keys.map((_, idx) => ['=SUM(I' + (DATA_START_ROW + idx) + ':K' + (DATA_START_ROW + idx) + ')']);
  try {
    globalSheet.getRange(DATA_START_ROW, 12, totalFormulas.length, 1).setFormulas(totalFormulas);
  } catch (eFormulaBatch) {
    for (let i = 0; i < totalFormulas.length; i++) {
      setSafeFormula(globalSheet.getRange(DATA_START_ROW + i, 12), totalFormulas[i][0], rowTotalsFallback[i]);
    }
  }

  for (let i = 0; i < outRows.length; i++) {
    const r = DATA_START_ROW + i;
    const zebra = i % 2 === 0 ? '#FFFFFF' : '#F7F9F4';
    globalSheet.getRange(r, 1, 1, colCount)
      .setBackground(zebra)
      .setFontColor('#0F172A')
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    globalSheet.getRange(r, 1).setHorizontalAlignment('center').setFontWeight('bold');
    globalSheet.getRange(r, 2).setHorizontalAlignment('center').setNumberFormat('yyyy-mm-dd');
    globalSheet.getRange(r, 3).setFontWeight('bold');
    globalSheet.getRange(r, 4).setHorizontalAlignment('right').setNumberFormat('#,##0');
    globalSheet.getRange(r, 5).setHorizontalAlignment('center').setNumberFormat('yyyy-mm-dd');
    globalSheet.getRange(r, 6).setBackground('#CCFBF1').setFontColor('#115E59').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.getRange(r, 7).setHorizontalAlignment('center').setNumberFormat('yyyy-mm-dd');
    globalSheet.getRange(r, 8).setBackground('#FFEDD5').setFontColor('#9A3412').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.getRange(r, 9).setBackground('#DCFCE7').setFontColor('#166534').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.getRange(r, 10).setBackground('#FEF9C3').setFontColor('#854D0E').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.getRange(r, 11).setBackground('#FEE2E2').setFontColor('#991B1B').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.getRange(r, 12).setBackground('#2B5B0C').setFontColor('#FFFFFF').setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('#,##0');
    globalSheet.setRowHeight(r, 26);
  }

  // Baris TOTAL KESELURUHAN memakai rumus bebas separator =SUM(...) agar aman 100% di semua locale (termasuk Indonesia!)
  const lastDataRow = DATA_START_ROW + outRows.length - 1;
  const totalRowNum = lastDataRow + 1;
  try { globalSheet.getRange(totalRowNum, 1, 1, colCount).breakApart(); } catch (eBT) {}
  [4, 6, 8, 9, 10, 11, 12].forEach(c => {
    globalSheet.getRange(totalRowNum, c).setNumberFormat('#,##0');
  });
  const totalRowChecks = [];
  writeRowMixed(
    globalSheet,
    totalRowNum,
    1,
    [
      '',
      '',
      'TOTAL KESELURUHAN',
      '=SUM(D' + DATA_START_ROW + ':D' + lastDataRow + ')',
      '',
      '=SUM(F' + DATA_START_ROW + ':F' + lastDataRow + ')',
      '',
      '=SUM(H' + DATA_START_ROW + ':H' + lastDataRow + ')',
      '=SUM(I' + DATA_START_ROW + ':I' + lastDataRow + ')',
      '=SUM(J' + DATA_START_ROW + ':J' + lastDataRow + ')',
      '=SUM(K' + DATA_START_ROW + ':K' + lastDataRow + ')',
      '=SUM(L' + DATA_START_ROW + ':L' + lastDataRow + ')'
    ],
    ['', '', 'TOTAL KESELURUHAN', sumD, '', sumF, '', sumH, sumI, sumJ, sumK, sumL],
    totalRowChecks
  );
  globalSheet.getRange(totalRowNum, 1, 1, colCount)
    .setBackground('#681882')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, '#2B5B0C', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  [4, 6, 8, 9, 10, 11, 12].forEach(c => {
    globalSheet.getRange(totalRowNum, c).setHorizontalAlignment('right').setNumberFormat('#,##0');
  });
  globalSheet.setRowHeight(totalRowNum, 30);

  // Verifikasi seluruh area data + TOTAL KESELURUHAN setelah flush — perbaiki otomatis jika ADA 1 pun sel error!
  SpreadsheetApp.flush();
  const fullBlockDisp = globalSheet.getRange(DATA_START_ROW, 1, outRows.length, colCount).getDisplayValues();
  for (let i = 0; i < fullBlockDisp.length; i++) {
    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      if (isSheetErrorDisplay(fullBlockDisp[i][cIdx])) {
        const fixVal = cIdx === 11 ? rowTotalsFallback[i] : ([3, 5, 7, 8, 9, 10].indexOf(cIdx) !== -1 ? 0 : '');
        globalSheet.getRange(DATA_START_ROW + i, cIdx + 1).setValue(fixVal);
        try { Logger.log('Auto-fix Inventaris Total R' + (DATA_START_ROW + i) + 'C' + (cIdx + 1) + ' (' + fullBlockDisp[i][cIdx] + ') -> ' + fixVal); } catch (eLog) {}
      }
    }
  }
  const totRowDisp = globalSheet.getRange(totalRowNum, 1, 1, colCount).getDisplayValues()[0];
  totalRowChecks.forEach(item => {
    const disp = totRowDisp[item.col - 1];
    if (isSheetErrorDisplay(disp)) {
      globalSheet.getRange(item.row, item.col).setValue(item.fallback);
      try { Logger.log('Auto-fix Inventaris Total TOTAL R' + item.row + 'C' + item.col + ' (' + disp + ') -> ' + item.fallback); } catch (eLog) {}
    }
  });
}

// ============================================================================
// CEK KAMAR & HASIL PENGECEKAN
// ============================================================================

function handleSaveInventarisBatch(items, customColumns) {
  if (!Array.isArray(items) || items.length === 0) return { ok: true, count: 0 };
  const ss = getSS();
  const sheet = getDataPerKamarSheet(ss);
  let headers = sheet.getRange(HEADER_ROW, 1, 1, Math.max(sheet.getLastColumn(), DATA_KAMAR_HEADERS.length)).getValues()[0].map(String);
  (customColumns || []).forEach(c => {
    if (c && c.target === 'inventaris' && headers.indexOf(c.label) === -1) {
      sheet.getRange(HEADER_ROW, headers.length + 1).setValue(c.label);
      headers.push(c.label);
    }
  });

  const idxNo = headers.indexOf('Nomor');
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  const lastRow = sheet.getLastRow();
  const existingRows = lastRow >= DATA_START_ROW
    ? sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues()
    : [];

  const rowMap = {};
  let maxNo = 0;
  for (let i = 0; i < existingRows.length; i++) {
    const n = idxNo >= 0 ? safeNum(existingRows[i][idxNo]) : 0;
    if (n > maxNo) maxNo = n;
    const rRoom = idxRoom >= 0 ? String(existingRows[i][idxRoom] || '').trim().toLowerCase() : '';
    const rNama = idxNama >= 0 ? String(existingRows[i][idxNama] || '').trim().toLowerCase() : '';
    if (rRoom && rNama) rowMap[rRoom + '__' + rNama] = i;
  }

  let savedCount = 0;
  items.forEach(item => {
    if (!item) return;
    const ruangan = String(item.kelompok || item.ruangan || '').trim();
    const namaBarang = String(item.namaBarang || '').trim();
    if (!ruangan || !namaBarang) return;

    const baik = safeNum(item.baik);
    const kurang = safeNum(item.kurang);
    const buruk = safeNum(item.buruk);
    const total = baik + kurang + buruk;
    const inspDate = item.inspectionDate || todayStr;
    const key = ruangan.toLowerCase() + '__' + namaBarang.toLowerCase();

    let assignedNomor = safeNum(item.nomor);
    const hitIdx = rowMap[key];
    if (hitIdx !== undefined) {
      const oldNo = idxNo >= 0 ? safeNum(existingRows[hitIdx][idxNo]) : 0;
      if (oldNo > 0) assignedNomor = oldNo;
    }
    if (!assignedNomor) {
      maxNo += 1;
      assignedNomor = maxNo;
    } else if (assignedNomor > maxNo) {
      maxNo = assignedNomor;
    }

    const rowValues = headers.map(h => {
      switch (h) {
        case 'Nomor': return assignedNomor;
        case 'Ruangan': return ruangan;
        case 'Nama Barang': return namaBarang;
        case 'Baik': return baik;
        case 'Kurang Baik': return kurang;
        case 'Perlu Diganti / Rusak': return buruk;
        case 'Total': return total;
        case 'Tanggal Update': return inspDate;
        case 'Stock': return item.stock !== undefined && item.stock !== '' ? safeNum(item.stock) : total;
        case 'Tanggal Masuk': return item.tanggalMasuk || '';
        case 'In': return safeNum(item.qtyIn);
        case 'Tanggal Keluar': return item.tanggalKeluar || '';
        case 'Out': return safeNum(item.qtyOut);
        default: {
          const matched = (customColumns || []).find(c => c && c.label === h);
          return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
        }
      }
    });

    if (hitIdx !== undefined) {
      existingRows[hitIdx] = rowValues;
    } else {
      rowMap[key] = existingRows.length;
      existingRows.push(rowValues);
    }
    savedCount += 1;
  });

  if (existingRows.length > 0) {
    ensureSheetRowCapacity(sheet, DATA_START_ROW + existingRows.length - 1);
    sheet.getRange(DATA_START_ROW, 1, existingRows.length, headers.length).setValues(existingRows);
  }
  return { ok: true, count: savedCount };
}

function handleDeleteInventarisBatch(items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return { ok: true, deleted: 0 };
  const ss = getSS();
  const sheet = getDataPerKamarSheet(ss);
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return { ok: true, deleted: 0 };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');
  const targetSet = {};
  list.forEach(it => {
    const r = String(it.kelompok || it.ruangan || '').trim().toLowerCase();
    const n = String(it.namaBarang || '').trim().toLowerCase();
    if (n) targetSet[r + '__' + n] = true;
  });

  const rows = sheet.getRange(DATA_START_ROW, 1, sheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
  let deleted = 0;
  const deletedNames = [];
  const deletedPairs = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const rRaw = idxRoom >= 0 ? String(rows[i][idxRoom] || '').trim() : '';
    const r = rRaw.toLowerCase();
    const nRaw = idxNama >= 0 ? String(rows[i][idxNama] || '').trim() : '';
    const n = nRaw.toLowerCase();
    if (targetSet[r + '__' + n]) {
      if (nRaw) {
        deletedNames.push(nRaw);
        if (rRaw) deletedPairs.push({ ruangan: rRaw, namaBarang: nRaw });
      }
      sheet.deleteRow(DATA_START_ROW + i);
      deleted += 1;
    }
  }
  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet({ removeIfEmptyInRooms: deletedNames });
  syncInitialBaselineFromDataPerKamar(ss, { removeBaselinePairs: deletedPairs });
  rebuildDashboardNeracaSheet();
  return { ok: true, deleted: deleted };
}

function handleDeleteRoomsBatch(roomNames) {
  const list = Array.isArray(roomNames) ? roomNames : [];
  if (list.length === 0) return { ok: true, deleted: 0 };
  const targetMap = {};
  list.forEach(rn => {
    const k = String(rn || '').trim().toLowerCase();
    if (k) targetMap[k] = true;
  });

  const ss = getSS();
  const dkSheet = ss.getSheetByName('Data Per Kamar');
  if (dkSheet && dkSheet.getLastRow() >= DATA_START_ROW) {
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, dkSheet.getLastColumn()).getValues()[0].map(String);
    const idxRoom = headers.indexOf('Ruangan');
    if (idxRoom >= 0) {
      const rows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = String(rows[i][idxRoom] || '').trim().toLowerCase();
        if (targetMap[r]) dkSheet.deleteRow(DATA_START_ROW + i);
      }
      formatDataPerKamarSheet(dkSheet);
    }
  }

  const hasil = getHasilSheet(ss);
  if (hasil && hasil.getLastRow() >= DATA_START_ROW) {
    const lastRow = hasil.getLastRow();
    const lastCol = Math.max(hasil.getLastColumn(), 2);
    const oldData = hasil.getRange(HEADER_ROW, 1, lastRow - HEADER_ROW + 1, lastCol).getValues();
    const itemCols = (oldData[0] || ['Ruangan']).slice(1).filter(Boolean);
    const rooms = [];
    for (let r = 1; r < oldData.length; r++) {
      const val = String(oldData[r][0] || '').trim();
      if (val === 'TOTAL HASIL CEK') break;
      if (val && !targetMap[val.toLowerCase()]) rooms.push(val);
    }
    rebuildHasilPengecekanSheet(rooms, itemCols, oldData);
  }

  rebuildInventarisGlobalSheet();
  syncInitialBaselineFromDataPerKamar(ss, { removeBaselineRooms: Object.keys(targetMap) });
  rebuildDashboardNeracaSheet();
  return { ok: true, deleted: Object.keys(targetMap).length };
}

function handleAddRoom(roomName) {
  const clean = String(roomName || '').trim();
  if (!clean) return { ok: true };
  const ss = getSS();
  const hasil = getHasilSheet(ss);
  const lastRow = hasil.getLastRow();
  const lastCol = Math.max(hasil.getLastColumn(), 2);
  const headers = hasil.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const rooms = [];
  const oldData = lastRow >= HEADER_ROW ? hasil.getRange(HEADER_ROW, 1, lastRow - HEADER_ROW + 1, lastCol).getValues() : [];

  for (let r = 1; r < oldData.length; r++) {
    const val = String(oldData[r][0] || '');
    if (val === 'TOTAL HASIL CEK') break;
    if (val) rooms.push(val);
  }
  if (rooms.map(x => x.toLowerCase()).indexOf(clean.toLowerCase()) === -1) {
    rooms.push(clean);
    const itemCols = headers.slice(1).filter(Boolean);
    rebuildHasilPengecekanSheet(rooms, itemCols, oldData);
  }
  return { ok: true };
}

function handleRenameRoom(oldName, newName) {
  const cleanOld = String(oldName || '').trim();
  const cleanNew = String(newName || '').trim();
  if (!cleanOld || !cleanNew) return { ok: false, error: 'Nama ruangan tidak lengkap' };
  const ss = getSS();

  const hasil = getHasilSheet(ss);
  if (hasil && hasil.getLastRow() >= DATA_START_ROW) {
    const colA = hasil.getRange(DATA_START_ROW, 1, hasil.getLastRow() - DATA_START_ROW + 1, 1).getValues();
    for (let r = 0; r < colA.length; r++) {
      const val = String(colA[r][0] || '').trim();
      if (val === 'TOTAL HASIL CEK') break;
      if (val.toLowerCase() === cleanOld.toLowerCase()) {
        hasil.getRange(DATA_START_ROW + r, 1).setValue(cleanNew);
      }
    }
  }

  const dkSheet = ss.getSheetByName('Data Per Kamar');
  if (dkSheet && dkSheet.getLastRow() >= DATA_START_ROW) {
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, dkSheet.getLastColumn()).getValues()[0].map(String);
    const idxRoom = headers.indexOf('Ruangan') + 1;
    if (idxRoom > 0) {
      const col = dkSheet.getRange(DATA_START_ROW, idxRoom, dkSheet.getLastRow() - DATA_START_ROW + 1, 1).getValues();
      for (let r = 0; r < col.length; r++) {
        if (String(col[r][0] || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
          dkSheet.getRange(DATA_START_ROW + r, idxRoom).setValue(cleanNew);
        }
      }
    }
  }

  const ckSheet = ss.getSheetByName('Cek Kamar');
  if (ckSheet && ckSheet.getLastRow() >= DATA_START_ROW) {
    const col = ckSheet.getRange(DATA_START_ROW, 3, ckSheet.getLastRow() - DATA_START_ROW + 1, 1).getValues();
    for (let r = 0; r < col.length; r++) {
      if (String(col[r][0] || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
        ckSheet.getRange(DATA_START_ROW + r, 3).setValue(cleanNew);
      }
    }
  }

  return { ok: true };
}

function handleDeleteRoom(roomName) {
  return handleDeleteRoomsBatch([roomName]);
}

function syncBarangListToHasilPengecekan(namaBarangList, skipFormulaRefresh) {
  const cleanNames = [];
  const seenInput = {};
  (namaBarangList || []).forEach(n => {
    const s = String(n || '').trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (!seenInput[k]) {
      seenInput[k] = true;
      cleanNames.push(s);
    }
  });
  if (cleanNames.length === 0) return;

  const ss = getSS();
  const hasil = getHasilSheet(ss);
  const lastRow = hasil.getLastRow();
  const lastCol = Math.max(hasil.getLastColumn(), 2);
  const oldData = lastRow >= HEADER_ROW ? hasil.getRange(HEADER_ROW, 1, lastRow - HEADER_ROW + 1, lastCol).getValues() : [];
  const headers = oldData.length ? oldData[0] : ['Ruangan'];
  const itemCols = headers.slice(1).filter(Boolean);
  const existingMap = {};
  itemCols.forEach(col => {
    existingMap[String(col).trim().toLowerCase()] = true;
  });

  let addedAny = false;
  cleanNames.forEach(name => {
    if (!existingMap[name.toLowerCase()]) {
      existingMap[name.toLowerCase()] = true;
      itemCols.push(name);
      addedAny = true;
    }
  });

  if (addedAny) {
    const rooms = [];
    for (let r = 1; r < oldData.length; r++) {
      const val = String(oldData[r][0] || '');
      if (val === 'TOTAL HASIL CEK') break;
      if (val) rooms.push(val);
    }
    rebuildHasilPengecekanSheet(rooms.length ? rooms : DEFAULT_ROOMS, itemCols, oldData, skipFormulaRefresh);
  } else if (!skipFormulaRefresh) {
    updateHasilPengecekanFormulas(hasil);
  }
}

function syncBarangToHasilPengecekan(namaBarang) {
  if (!namaBarang) return;
  syncBarangListToHasilPengecekan([namaBarang], false);
}

function rebuildHasilPengecekanSheet(rooms, items, oldData, skipFormulaRefresh) {
  const ss = getSS();
  const sheet = getHasilSheet(ss);
  sheet.clear();

  const headers = ['Ruangan'].concat(items);
  applyKopBanner(sheet, headers.length);
  sheet.getRange(HEADER_ROW, 1, 1, headers.length).setValues([headers]);

  const oldMap = {};
  if (oldData && oldData.length > 1) {
    const oldHeaders = oldData[0];
    for (let r = 1; r < oldData.length; r++) {
      const rName = String(oldData[r][0] || '');
      if (!rName || rName === 'TOTAL HASIL CEK' || rName === 'Inventaris Awal' || rName === 'Selisih' || rName === 'Status') continue;
      oldMap[rName] = {};
      for (let c = 1; c < oldHeaders.length; c++) {
        oldMap[rName][oldHeaders[c]] = oldData[r][c];
      }
    }
  }

  rooms.forEach((rm, idx) => {
    const rowVals = [rm].concat(items.map(it => (oldMap[rm] && oldMap[rm][it] !== undefined ? oldMap[rm][it] : 0)));
    sheet.getRange(DATA_START_ROW + idx, 1, 1, headers.length).setValues([rowVals]);
  });

  const baseRow = DATA_START_ROW + rooms.length;
  sheet.getRange(baseRow, 1).setValue('TOTAL HASIL CEK');
  sheet.getRange(baseRow + 1, 1).setValue('Inventaris Awal');
  sheet.getRange(baseRow + 2, 1).setValue('Selisih');
  sheet.getRange(baseRow + 3, 1).setValue('Status');

  if (!skipFormulaRefresh) {
    updateHasilPengecekanFormulas(sheet);
  }
}

function updateHasilPengecekanFormulas(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 2);
  const lastRow = sheet.getLastRow();
  applyKopBanner(sheet, lastCol);
  styleTableHeaderRow(sheet, lastCol);
  if (lastRow < DATA_START_ROW) return;

  const colA = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, 1).getValues();
  let totalRowIdx = -1;
  for (let r = 0; r < colA.length; r++) {
    if (String(colA[r][0]) === 'TOTAL HASIL CEK') {
      totalRowIdx = r + DATA_START_ROW;
      break;
    }
  }
  if (totalRowIdx === -1) return;

  const invAwalRowIdx = totalRowIdx + 1;
  const selisihRowIdx = totalRowIdx + 2;
  const statusRowIdx = totalRowIdx + 3;

  for (let r = DATA_START_ROW; r < totalRowIdx; r++) {
    const bg = (r - DATA_START_ROW) % 2 === 0 ? '#FFFFFF' : '#FAF8F2';
    sheet.getRange(r, 1, 1, lastCol)
      .setBackground(bg)
      .setFontColor('#0F172A')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 1).setBackground('#E8F5E9').setFontWeight('bold').setHorizontalAlignment('left');
    if (lastCol > 1) {
      sheet.getRange(r, 2, 1, lastCol - 1).setHorizontalAlignment('center').setNumberFormat('#,##0');
    }
    sheet.setRowHeight(r, 26);
  }

  // Siapkan peta fallback Inventaris Total agar rumus live SUMIF punya cadangan akurat jika locale error
  const invTotalsByName = {};
  try {
    const ssH = getSS();
    const invSh = getInventarisTotalSheet(ssH);
    if (invSh && invSh.getLastRow() >= DATA_START_ROW) {
      const invCols = Math.max(invSh.getLastColumn(), INVENTARIS_GLOBAL_HEADERS.length);
      const invHdr = invSh.getRange(HEADER_ROW, 1, 1, invCols).getValues()[0].map(h => String(h || '').trim());
      const iNama = invHdr.indexOf('Nama Barang') !== -1 ? invHdr.indexOf('Nama Barang') : 2;
      const iBaik = invHdr.indexOf('Baik') !== -1 ? invHdr.indexOf('Baik') : 8;
      const iKurang = invHdr.indexOf('Kurang') !== -1 ? invHdr.indexOf('Kurang') : 9;
      const iBuruk = invHdr.indexOf('Buruk') !== -1 ? invHdr.indexOf('Buruk') : 10;
      const invRows = invSh.getRange(DATA_START_ROW, 1, invSh.getLastRow() - DATA_START_ROW + 1, invCols).getValues();
      invRows.forEach(r => {
        const nm = String(r[iNama] || '').trim();
        if (!nm || nm.toUpperCase() === 'TOTAL KESELURUHAN') return;
        const k = nm.toLowerCase();
        invTotalsByName[k] = (invTotalsByName[k] || 0) + safeNum(r[iBaik]) + safeNum(r[iKurang]) + safeNum(r[iBuruk]);
      });
    }
  } catch (e) {}

  const headerVals = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const matrixHeight = Math.max(0, totalRowIdx - DATA_START_ROW);
  const matrixVals = matrixHeight > 0 ? sheet.getRange(DATA_START_ROW, 1, matrixHeight, lastCol).getValues() : [];
  const hasilChecks = [];

  for (let c = 2; c <= lastCol; c++) {
    const colLetter = columnToLetter(c);
    const itemNameKey = String(headerVals[c - 1] || '').trim().toLowerCase();
    let colSum = 0;
    for (let rIdx = 0; rIdx < matrixVals.length; rIdx++) {
      colSum += safeNum(matrixVals[rIdx][c - 1]);
    }
    const invAwalVal = invTotalsByName[itemNameKey] !== undefined ? invTotalsByName[itemNameKey] : 0;
    const selVal = colSum - invAwalVal;
    const statusVal = selVal === 0 ? 'BALANCE' : 'TIDAK BALANCE';

    const fTotal = '=SUM(' + colLetter + DATA_START_ROW + ':' + colLetter + (totalRowIdx - 1) + ')';
    const fInvAwal = '=IFERROR(SUMIF(\\'Inventaris Total\\'!$C$6:$C,' + colLetter + HEADER_ROW + ',\\'Inventaris Total\\'!$L$6:$L),0)';
    const fSelisih = '=IFERROR(' + colLetter + totalRowIdx + '-' + colLetter + invAwalRowIdx + ',0)';
    const fStatus = '=IFERROR(IF(' + colLetter + selisihRowIdx + '=0,"BALANCE","TIDAK BALANCE"),"TIDAK BALANCE")';

    setSafeFormula(sheet.getRange(totalRowIdx, c), fTotal, colSum);
    setSafeFormula(sheet.getRange(invAwalRowIdx, c), fInvAwal, invAwalVal);
    setSafeFormula(sheet.getRange(selisihRowIdx, c), fSelisih, selVal);
    setSafeFormula(sheet.getRange(statusRowIdx, c), fStatus, statusVal);

    hasilChecks.push({ row: totalRowIdx, col: c, formula: fTotal, fallback: colSum });
    hasilChecks.push({ row: invAwalRowIdx, col: c, formula: fInvAwal, fallback: invAwalVal });
    hasilChecks.push({ row: selisihRowIdx, col: c, formula: fSelisih, fallback: selVal });
    hasilChecks.push({ row: statusRowIdx, col: c, formula: fStatus, fallback: statusVal });
  }

  sheet.getRange(totalRowIdx, 1, 1, lastCol)
    .setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(invAwalRowIdx, 1, 1, lastCol)
    .setBackground('#1565C0').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(selisihRowIdx, 1, 1, lastCol)
    .setBackground('#FFF9C4').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center')
    .setNumberFormat('+#,##0;-#,##0;0');

  SpreadsheetApp.flush();
  const sumDispBlock = sheet.getRange(totalRowIdx, 1, 4, lastCol).getDisplayValues();
  hasilChecks.forEach(item => {
    const rOffset = item.row - totalRowIdx;
    const disp = (sumDispBlock[rOffset] && sumDispBlock[rOffset][item.col - 1]) || '';
    if (isSheetErrorDisplay(disp)) {
      verifyAndFixCellError(sheet.getRange(item.row, item.col), item.formula, item.fallback, disp);
    }
  });
  SpreadsheetApp.flush();
  for (let c = 2; c <= lastCol; c++) {
    const st = String(sheet.getRange(statusRowIdx, c).getDisplayValue() || 'BALANCE');
    const cell = sheet.getRange(statusRowIdx, c).setFontWeight('bold').setHorizontalAlignment('center');
    if (st === 'BALANCE') cell.setBackground('#C8E6C9').setFontColor('#1B5E20');
    else cell.setBackground('#FFCDD2').setFontColor('#B71C1C');
  }
  sheet.getRange(statusRowIdx, 1).setBackground('#E2E8F0').setFontWeight('bold').setHorizontalAlignment('center');
}

function columnToLetter(column) {
  let temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

function normalizeBersihLabel(val) {
  const low = String(val || '').trim().toLowerCase();
  return (low === 'belum' || low === 'tidak') ? 'Belum' : 'Ya';
}

function normalizeDilarangLabel(val) {
  const low = String(val || '').trim().toLowerCase();
  return low === 'ada' ? 'Ada' : 'Aman';
}

// Sinkronisasi DATA AWAL (bukan data permanen — tetap bisa ditambah/dikurangi/diubah!)
// Setiap input di Data Per Kamar otomatis mengisi:
// 1) Sheet 'Cek Kamar' sebagai baris "Data Awal (Master)" (jika belum ada cek harian asli dari Staff)
// 2) Sheet 'Hasil Pengecekan Room GI' dengan jumlah barang ruangan + rumus live SUMIF ke 'Inventaris Total'
function syncInitialBaselineFromDataPerKamar(ss, opts) {
  const options = opts || {};
  const removePairsMap = {};
  const removeRoomsMap = {};
  if (Array.isArray(options.removeBaselinePairs)) {
    options.removeBaselinePairs.forEach(p => {
      if (!p) return;
      const rk = String(p.ruangan || '').trim().toLowerCase();
      const nk = String(p.namaBarang || '').trim().toLowerCase();
      if (rk && nk) removePairsMap[rk + '__' + nk] = true;
    });
  }
  if (Array.isArray(options.removeBaselineRooms)) {
    options.removeBaselineRooms.forEach(rn => {
      const rk = String(rn || '').trim().toLowerCase();
      if (rk) removeRoomsMap[rk] = true;
    });
  }

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  // 1. Baca seluruh Data Per Kamar
  const dkSheet = getDataPerKamarSheet(ss);
  const dkItems = [];
  const dkMap = {};
  const dkRooms = [];
  const dkRoomSeen = {};
  const dkItemNames = [];
  const dkItemSeen = {};

  if (dkSheet && dkSheet.getLastRow() >= DATA_START_ROW) {
    const lastColDk = Math.max(dkSheet.getLastColumn(), DATA_KAMAR_HEADERS.length);
    const dkHeaders = dkSheet.getRange(HEADER_ROW, 1, 1, lastColDk).getValues()[0].map(h => String(h || '').trim());
    const idxRoom = dkHeaders.indexOf('Ruangan');
    const idxNama = dkHeaders.indexOf('Nama Barang');
    const idxBaik = dkHeaders.indexOf('Baik');
    const idxKurang = dkHeaders.indexOf('Kurang Baik') !== -1 ? dkHeaders.indexOf('Kurang Baik') : dkHeaders.indexOf('Kurang');
    const idxBuruk = dkHeaders.indexOf('Perlu Diganti / Rusak') !== -1 ? dkHeaders.indexOf('Perlu Diganti / Rusak') : dkHeaders.indexOf('Buruk');
    const idxTgl = dkHeaders.indexOf('Tanggal Update');
    const dkRows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, dkHeaders.length).getValues();

    dkRows.forEach(r => {
      const ruangan = idxRoom >= 0 ? String(r[idxRoom] || '').trim() : '';
      const namaBarang = idxNama >= 0 ? String(r[idxNama] || '').trim() : '';
      if (!ruangan || !namaBarang || namaBarang.toUpperCase() === 'TOTAL KESELURUHAN') return;
      const baik = idxBaik >= 0 ? safeNum(r[idxBaik]) : 0;
      const kurang = idxKurang >= 0 ? safeNum(r[idxKurang]) : 0;
      const buruk = idxBuruk >= 0 ? safeNum(r[idxBuruk]) : 0;
      const total = baik + kurang + buruk;
      const tgl = idxTgl >= 0 ? formatSheetDateCell(r[idxTgl]) : '';
      const key = ruangan.toLowerCase() + '__' + namaBarang.toLowerCase();
      const rec = {
        ruangan: ruangan,
        namaBarang: namaBarang,
        baik: baik,
        kurang: kurang,
        buruk: buruk,
        total: total,
        tanggal: tgl || todayStr
      };
      if (!dkMap[key]) dkItems.push(key);
      dkMap[key] = rec;
      if (!dkRoomSeen[ruangan.toLowerCase()]) {
        dkRoomSeen[ruangan.toLowerCase()] = true;
        dkRooms.push(ruangan);
      }
      if (!dkItemSeen[namaBarang.toLowerCase()]) {
        dkItemSeen[namaBarang.toLowerCase()] = true;
        dkItemNames.push(namaBarang);
      }
    });
  }

  // 2. Sinkronkan sheet 'Cek Kamar' (hanya kelola baris "Data Awal (Master)", JANGAN sentuh riwayat cek harian Staff!)
  const ckSheet = getOrMigrateSheet(ss, 'Cek Kamar', []);
  ensureKopAndHeaders(ckSheet, CEK_KAMAR_HEADERS);

  const hasRealCheck = {};
  const baselineRowIdx = {};
  let ckRows = [];
  if (ckSheet.getLastRow() >= DATA_START_ROW) {
    const ckCols = Math.max(ckSheet.getLastColumn(), CEK_KAMAR_HEADERS.length);
    ckRows = ckSheet.getRange(DATA_START_ROW, 1, ckSheet.getLastRow() - DATA_START_ROW + 1, CEK_KAMAR_HEADERS.length).getValues();
    if (ckCols < CEK_KAMAR_HEADERS.length) {
      ckSheet.getRange(HEADER_ROW, 1, 1, CEK_KAMAR_HEADERS.length).setValues([CEK_KAMAR_HEADERS]);
    }
    // Hapus baris "Data Awal (Master)" yang barang/kamarnya sengaja dihapus Admin
    for (let i = ckRows.length - 1; i >= 0; i--) {
      const pj = String(ckRows[i][1] || '').trim();
      const rm = String(ckRows[i][2] || '').trim().toLowerCase();
      const nm = String(ckRows[i][3] || '').trim().toLowerCase();
      const cat = String(ckRows[i][13] || '').trim();
      const key = rm + '__' + nm;
      if (isBaselineCheckRow(pj, cat) && (removePairsMap[key] || removeRoomsMap[rm])) {
        ckSheet.deleteRow(DATA_START_ROW + i);
        ckRows.splice(i, 1);
      }
    }
    // Petakan cek harian asli vs baris Data Awal
    for (let i = 0; i < ckRows.length; i++) {
      const pj = String(ckRows[i][1] || '').trim();
      const rm = String(ckRows[i][2] || '').trim().toLowerCase();
      const nm = String(ckRows[i][3] || '').trim().toLowerCase();
      const cat = String(ckRows[i][13] || '').trim();
      if (!rm || !nm) continue;
      const key = rm + '__' + nm;
      if (isBaselineCheckRow(pj, cat)) {
        if (baselineRowIdx[key] === undefined) baselineRowIdx[key] = i;
      } else {
        hasRealCheck[key] = true;
      }
    }
  }

  let modifiedExisting = false;
  const newBaselineRows = [];
  dkItems.forEach(key => {
    const rec = dkMap[key];
    // Jika Staff sudah pernah input cek harian asli untuk barang ini, jangan timpa riwayatnya
    if (hasRealCheck[key]) return;
    const rowData = [
      rec.tanggal || todayStr,
      BASELINE_PJ_LABEL,
      rec.ruangan,
      rec.namaBarang,
      rec.total,
      rec.baik,
      rec.kurang,
      rec.buruk,
      0,
      'Sama',
      'Ya',
      'Ya',
      'Aman',
      'Cek Kamar Pertama - Inventaris Awal',
      '',
      '',
      ''
    ];
    if (baselineRowIdx[key] !== undefined) {
      const bIdx = baselineRowIdx[key];
      const existing = ckRows[bIdx];
      const same =
        String(existing[1]) === String(rowData[1]) &&
        String(existing[4]) === String(rowData[4]) &&
        String(existing[5]) === String(rowData[5]) &&
        String(existing[6]) === String(rowData[6]) &&
        String(existing[7]) === String(rowData[7]) &&
        String(existing[13]) === String(rowData[13]);
      if (!same) {
        ckRows[bIdx] = rowData;
        modifiedExisting = true;
      }
    } else {
      newBaselineRows.push(rowData);
    }
  });

  if (modifiedExisting && ckRows.length > 0) {
    ensureSheetRowCapacity(ckSheet, DATA_START_ROW + ckRows.length - 1);
    ckSheet.getRange(DATA_START_ROW, 1, ckRows.length, CEK_KAMAR_HEADERS.length).setValues(ckRows);
    formatCekKamarSheetRows(ckSheet, DATA_START_ROW, ckRows.length);
  }
  if (newBaselineRows.length > 0) {
    // Sisipkan Data Awal di bagian bawah agar cek harian baru dari Staff tetap berada DI PALING ATAS
    const startR = Math.max(ckSheet.getLastRow() + 1, DATA_START_ROW);
    ensureSheetRowCapacity(ckSheet, startR + newBaselineRows.length - 1);
    ckSheet.getRange(startR, 1, newBaselineRows.length, CEK_KAMAR_HEADERS.length).setValues(newBaselineRows);
    formatCekKamarSheetRows(ckSheet, startR, newBaselineRows.length);
  }

  // 3. Sinkronkan sheet 'Hasil Pengecekan Room GI' (matrix ruangan x barang + rumus live SUMIF)
  const hasil = getHasilSheet(ss);
  const lastRowH = hasil.getLastRow();
  const lastColH = Math.max(hasil.getLastColumn(), 1);
  const oldData = lastRowH >= HEADER_ROW ? hasil.getRange(HEADER_ROW, 1, lastRowH - HEADER_ROW + 1, lastColH).getValues() : [];

  const rooms = [];
  const roomSeen = {};
  const addRoomUnique = (rn) => {
    const clean = String(rn || '').trim();
    if (!clean) return;
    if (clean === 'TOTAL HASIL CEK' || clean === 'Inventaris Awal' || clean === 'Selisih' || clean === 'Status') return;
    const low = clean.toLowerCase();
    if (!roomSeen[low]) {
      roomSeen[low] = true;
      rooms.push(clean);
    }
  };
  if (oldData.length > 1) {
    for (let r = 1; r < oldData.length; r++) {
      const rn = String(oldData[r][0] || '').trim();
      if (rn === 'TOTAL HASIL CEK') break;
      if (rn && !removeRoomsMap[rn.toLowerCase()]) addRoomUnique(rn);
    }
  }
  dkRooms.forEach(addRoomUnique);
  if (rooms.length === 0) DEFAULT_ROOMS.forEach(addRoomUnique);

  const itemCols = [];
  const itemSeen = {};
  const addItemUnique = (it) => {
    const clean = String(it || '').trim();
    if (!clean) return;
    const low = clean.toLowerCase();
    if (!itemSeen[low]) {
      itemSeen[low] = true;
      itemCols.push(clean);
    }
  };
  if (oldData.length > 0) {
    for (let c = 1; c < oldData[0].length; c++) {
      addItemUnique(oldData[0][c]);
    }
  }
  dkItemNames.forEach(addItemUnique);

  const oldMatrix = {};
  if (oldData.length > 1) {
    const oldHeaders = oldData[0];
    for (let r = 1; r < oldData.length; r++) {
      const rn = String(oldData[r][0] || '').trim();
      if (!rn || rn === 'TOTAL HASIL CEK' || rn === 'Inventaris Awal' || rn === 'Selisih' || rn === 'Status') continue;
      oldMatrix[rn.toLowerCase()] = {};
      for (let c = 1; c < oldHeaders.length; c++) {
        const hName = String(oldHeaders[c] || '').trim();
        if (hName) oldMatrix[rn.toLowerCase()][hName.toLowerCase()] = oldData[r][c];
      }
    }
  }

  // Terapkan nilai Data Per Kamar untuk sel yang belum memiliki cek harian asli Staff
  dkItems.forEach(key => {
    const rec = dkMap[key];
    const rLow = rec.ruangan.toLowerCase();
    const nLow = rec.namaBarang.toLowerCase();
    if (!oldMatrix[rLow]) oldMatrix[rLow] = {};
    if (!hasRealCheck[key]) {
      oldMatrix[rLow][nLow] = rec.total;
    }
  });
  Object.keys(removePairsMap).forEach(key => {
    if (hasRealCheck[key] || dkMap[key]) return;
    const parts = key.split('__');
    if (parts.length === 2 && oldMatrix[parts[0]]) {
      oldMatrix[parts[0]][parts[1]] = 0;
    }
  });

  // Bangun ulang matrix Hasil Pengecekan Room GI secara rapi + rumus live SUMIF ke Inventaris Total
  const formattedOldData = [['Ruangan'].concat(itemCols)];
  rooms.forEach(rm => {
    const rLow = rm.toLowerCase();
    formattedOldData.push(
      [rm].concat(itemCols.map(it => {
        const val = oldMatrix[rLow] ? oldMatrix[rLow][it.toLowerCase()] : undefined;
        return val !== undefined && val !== '' ? safeNum(val) : 0;
      }))
    );
  });
  rebuildHasilPengecekanSheet(rooms, itemCols, formattedOldData, false);
}

function handleSaveRoomGI(check, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const ckSheet = getOrMigrateSheet(ss, 'Cek Kamar', []);
  const hasil = getHasilSheet(ss);

  if (!skipPostSync) {
    applyKopBanner(ckSheet, CEK_KAMAR_HEADERS.length);
    ckSheet.getRange(HEADER_ROW, 1, 1, CEK_KAMAR_HEADERS.length).setValues([CEK_KAMAR_HEADERS]);
    styleTableHeaderRow(ckSheet, CEK_KAMAR_HEADERS.length);
  }
  handleAddRoom(check.kamar);

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const checkDate = check.tanggal || check.periode || todayStr;
  const items = check.items || [];
  const bersihLabel = normalizeBersihLabel(check.bersih);
  const rapiLabel = normalizeBersihLabel(check.rapi);
  const dilarangLabel = normalizeDilarangLabel(check.dilarang);
  const catatanVal = String(check.keteranganKamar || check.catatan || '').trim();

  const rowsToInsertTop = [];
  items.forEach(it => {
    const baik = safeNum(it.baik);
    const kurang = safeNum(it.kurang);
    const buruk = safeNum(it.buruk);
    const totalHasil = baik + kurang + buruk;
    const stokAwal = safeNum(it.jumlahMentah);
    const selisih = totalHasil - stokAwal;
    const ket = selisih < 0 ? 'Hilang' : (selisih > 0 ? 'Bertambah' : (buruk > 0 ? 'Rusak' : 'Sama'));

    rowsToInsertTop.push([
      checkDate,
      check.petugas || '',
      check.kamar || '',
      it.barang || '',
      stokAwal,
      baik,
      kurang,
      buruk,
      selisih,
      ket,
      bersihLabel,
      rapiLabel,
      dilarangLabel,
      catatanVal,
      it.editedBy || check.editedBy || '',
      it.editedAt || check.editedAt || '',
      it.editReason || check.editReason || ''
    ]);
  });

  // PENTING: Data baru SELALU disisipkan DI ATAS data sebelumnya (tidak pernah menimpa hari kemarin!)
  if (rowsToInsertTop.length > 0) {
    if (ckSheet.getLastRow() >= DATA_START_ROW) {
      ckSheet.insertRowsBefore(DATA_START_ROW, rowsToInsertTop.length);
    } else if (ckSheet.getMaxRows() < DATA_START_ROW + rowsToInsertTop.length - 1) {
      ckSheet.insertRowsAfter(
        ckSheet.getMaxRows(),
        (DATA_START_ROW + rowsToInsertTop.length - 1) - ckSheet.getMaxRows()
      );
    }
    ckSheet.getRange(DATA_START_ROW, 1, rowsToInsertTop.length, CEK_KAMAR_HEADERS.length).setValues(rowsToInsertTop);
    formatCekKamarSheetRows(ckSheet, DATA_START_ROW, rowsToInsertTop.length);
  }

  // Perbarui Data Per Kamar hanya untuk ruangan yang dicek (kamar lain tetap mempertahankan data terakhirnya!)
  items.forEach(it => {
    handleSaveInventaris({
      kelompok: check.kamar,
      namaBarang: it.barang,
      inspectionDate: checkDate,
      baik: safeNum(it.baik),
      kurang: safeNum(it.kurang),
      buruk: safeNum(it.buruk)
    }, [], { skipPostSync: true });
  });

  // Update matrix Hasil Pengecekan untuk kamar ini
  syncBarangListToHasilPengecekan(items.map(it => it.barang), true);
  const lastRowHasil = hasil.getLastRow();
  const lastColHasil = Math.max(hasil.getLastColumn(), 2);
  if (lastRowHasil >= DATA_START_ROW) {
    const headers = hasil.getRange(HEADER_ROW, 1, 1, lastColHasil).getValues()[0];
    const colA = hasil.getRange(DATA_START_ROW, 1, lastRowHasil - DATA_START_ROW + 1, 1).getValues();
    let roomRow = -1;
    for (let r = 0; r < colA.length; r++) {
      if (String(colA[r][0]).toLowerCase() === String(check.kamar).toLowerCase()) {
        roomRow = r + DATA_START_ROW;
        break;
      }
    }
    if (roomRow !== -1) {
      items.forEach(it => {
        const cIdx = headers.indexOf(it.barang) + 1;
        if (cIdx > 0) {
          const totalHasil = safeNum(it.baik) + safeNum(it.kurang) + safeNum(it.buruk);
          hasil.getRange(roomRow, cIdx).setValue(totalHasil);
        }
      });
    }
  }

  if (!skipPostSync) {
    const dk = ss.getSheetByName('Data Per Kamar');
    if (dk) formatDataPerKamarSheet(dk);
    rebuildInventarisGlobalSheet();
    updateHasilPengecekanFormulas(hasil);
    rebuildDashboardNeracaSheet();
  }

  let driveResult = {};
  if (options && options.saveToDrive) {
    driveResult = saveRoomGICheckReportToDrive([check], []);
  }

  return Object.assign({ ok: true }, driveResult);
}

function handleEditCekKamarRow(payload) {
  const ss = getSS();
  const ckSheet = ss.getSheetByName('Cek Kamar');
  if (!ckSheet) return { ok: false, error: 'Sheet Cek Kamar tidak ditemukan' };

  const tanggal = String(payload.tanggal || '').trim();
  const namaPJ = String(payload.namaPJ || '').trim().toLowerCase();
  const ruangan = String(payload.ruangan || '').trim();
  const namaBarang = String(payload.namaBarang || '').trim();
  if (!ruangan || !namaBarang) {
    return { ok: false, error: 'Ruangan dan Nama Barang wajib ada' };
  }

  const baik = safeNum(payload.hasilBaik);
  const kurang = safeNum(payload.hasilKurang);
  const buruk = safeNum(payload.hasilBuruk);
  const totalHasil = baik + kurang + buruk;
  const stokAwal = safeNum(payload.stokAwal);
  const selisih = totalHasil - stokAwal;
  const ket = selisih < 0 ? 'Hilang' : (selisih > 0 ? 'Bertambah' : (buruk > 0 ? 'Rusak' : 'Sama'));
  const bersihLabel = normalizeBersihLabel(payload.bersih);
  const rapiLabel = normalizeBersihLabel(payload.rapi);
  const dilarangLabel = normalizeDilarangLabel(payload.dilarang);
  const catatanVal = String(payload.catatan || '').trim();
  const editedBy = String(payload.editedBy || 'Admin').trim();
  const editedAt = String(payload.editedAt || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm')).trim();
  const editReason = String(payload.editReason || '').trim();

  const lastRow = ckSheet.getLastRow();
  let targetRow = -1;
  if (lastRow >= DATA_START_ROW) {
    const data = ckSheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, CEK_KAMAR_HEADERS.length).getValues();
    for (let i = data.length - 1; i >= 0; i--) {
      const rTgl = formatSheetDateCell(data[i][0]);
      const rPJ = String(data[i][1] || '').trim().toLowerCase();
      const rRoom = String(data[i][2] || '').trim().toLowerCase();
      const rBarang = String(data[i][3] || '').trim().toLowerCase();
      const matchDate = !tanggal || rTgl === tanggal;
      const matchPJ = !namaPJ || rPJ === namaPJ;
      if (matchDate && matchPJ && rRoom === ruangan.toLowerCase() && rBarang === namaBarang.toLowerCase()) {
        targetRow = i + DATA_START_ROW;
        break;
      }
    }
  }

  const updatedRow = [
    tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
    payload.namaPJ || '',
    ruangan,
    namaBarang,
    stokAwal,
    baik,
    kurang,
    buruk,
    selisih,
    ket,
    bersihLabel,
    rapiLabel,
    dilarangLabel,
    catatanVal,
    editedBy,
    editedAt,
    editReason
  ];

  if (targetRow >= DATA_START_ROW) {
    ckSheet.getRange(targetRow, 1, 1, CEK_KAMAR_HEADERS.length).setValues([updatedRow]);
    formatCekKamarSheetRows(ckSheet, targetRow, 1);
  } else {
    const newRow = Math.max(ckSheet.getLastRow() + 1, DATA_START_ROW);
    ckSheet.getRange(newRow, 1, 1, CEK_KAMAR_HEADERS.length).setValues([updatedRow]);
    formatCekKamarSheetRows(ckSheet, newRow, 1);
  }

  handleSaveInventaris({
    kelompok: ruangan,
    namaBarang: namaBarang,
    inspectionDate: tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
    baik: baik,
    kurang: kurang,
    buruk: buruk
  }, [], { skipPostSync: true });

  const hasil = getHasilSheet(ss);
  if (hasil) {
    const lastRowHasil = hasil.getLastRow();
    const lastColHasil = Math.max(hasil.getLastColumn(), 2);
    if (lastRowHasil >= DATA_START_ROW) {
      const headers = hasil.getRange(HEADER_ROW, 1, 1, lastColHasil).getValues()[0];
      const colA = hasil.getRange(DATA_START_ROW, 1, lastRowHasil - DATA_START_ROW + 1, 1).getValues();
      let roomRow = -1;
      for (let r = 0; r < colA.length; r++) {
        if (String(colA[r][0]).toLowerCase() === ruangan.toLowerCase()) {
          roomRow = r + DATA_START_ROW;
          break;
        }
      }
      if (roomRow !== -1) {
        const cIdx = headers.indexOf(namaBarang) + 1;
        if (cIdx > 0) hasil.getRange(roomRow, cIdx).setValue(totalHasil);
      }
    }
    updateHasilPengecekanFormulas(hasil);
  }

  const dk = ss.getSheetByName('Data Per Kamar');
  if (dk) formatDataPerKamarSheet(dk);
  rebuildInventarisGlobalSheet();

  return { ok: true, editedBy: editedBy, editedAt: editedAt };
}

function formatCekKamarSheet(sheet) {
  const lastRow = sheet.getLastRow();
  applyKopBanner(sheet, CEK_KAMAR_HEADERS.length);
  sheet.getRange(HEADER_ROW, 1, 1, CEK_KAMAR_HEADERS.length).setValues([CEK_KAMAR_HEADERS]);
  styleTableHeaderRow(sheet, CEK_KAMAR_HEADERS.length);
  if (lastRow >= DATA_START_ROW) {
    // Urutkan otomatis agar tanggal terbaru berada di PALING ATAS & data lama turun ke bawah
    try {
      const dataRange = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, CEK_KAMAR_HEADERS.length);
      dataRange.sort({ column: 1, ascending: false });
    } catch (e) {}
    formatCekKamarSheetRows(sheet, DATA_START_ROW, lastRow - DATA_START_ROW + 1);
  }
}

function formatCekKamarSheetRows(sheet, startRow, count) {
  const vals = sheet.getRange(startRow, 1, count, CEK_KAMAR_HEADERS.length).getValues();
  for (let i = 0; i < vals.length; i++) {
    const r = startRow + i;
    const zebra = r % 2 === 0 ? '#FFFFFF' : '#FAF8F2';
    sheet.getRange(r, 1, 1, CEK_KAMAR_HEADERS.length)
      .setBackground(zebra)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 1).setHorizontalAlignment('center');
    sheet.getRange(r, 3).setBackground('#E8F5E9').setFontWeight('bold');
    sheet.getRange(r, 5, 1, 5).setHorizontalAlignment('right').setNumberFormat('#,##0');
    sheet.getRange(r, 6).setBackground('#C8E6C9');
    sheet.getRange(r, 7).setBackground('#FFF9C4');
    sheet.getRange(r, 8).setBackground('#FFCDD2');

    const ket = String(vals[i][9] || 'Sama');
    const ketCell = sheet.getRange(r, 10).setFontWeight('bold').setHorizontalAlignment('center');
    if (ket === 'Sama') ketCell.setBackground('#C8E6C9').setFontColor('#1B5E20');
    else if (ket === 'Bertambah') ketCell.setBackground('#BBDEFB').setFontColor('#0D47A1');
    else if (ket === 'Rusak') ketCell.setBackground('#FFF9C4').setFontColor('#F57F17');
    else ketCell.setBackground('#FFCDD2').setFontColor('#B71C1C');

    // Kolom Kamar Bersih?, Rapi?, Barang Dilarang?
    const bersihCell = sheet.getRange(r, 11).setHorizontalAlignment('center').setFontWeight('bold');
    if (String(vals[i][10]) === 'Belum') bersihCell.setBackground('#FFF9C4').setFontColor('#E65100');
    else bersihCell.setBackground('#E8F5E9').setFontColor('#1B5E20');

    const rapiCell = sheet.getRange(r, 12).setHorizontalAlignment('center').setFontWeight('bold');
    if (String(vals[i][11]) === 'Belum') rapiCell.setBackground('#FFF9C4').setFontColor('#E65100');
    else rapiCell.setBackground('#E8F5E9').setFontColor('#1B5E20');

    const dilarangCell = sheet.getRange(r, 13).setHorizontalAlignment('center').setFontWeight('bold');
    if (String(vals[i][12]) === 'Ada') dilarangCell.setBackground('#FFCDD2').setFontColor('#B71C1C');
    else dilarangCell.setBackground('#E8F5E9').setFontColor('#1B5E20');

    if (String(vals[i][14] || '').trim()) {
      sheet.getRange(r, 15, 1, 3).setBackground('#E0F2FE');
    }

    sheet.setRowHeight(r, 26);
  }
}

function handleImportDataBatch(payload) {
  const customCols = payload.customColumns || [];
  const ss = getSS();
  let count = 0;
  let hasInv = false;
  let hasRoom = false;
  let hasOpname = false;
  const touchedItemNames = [];

  if (Array.isArray(payload.rooms) && payload.rooms.length > 0) {
    const uniqueRooms = [];
    const seen = {};
    payload.rooms.forEach(rm => {
      const clean = String(rm || '').trim();
      if (clean && !seen[clean.toLowerCase()]) {
        seen[clean.toLowerCase()] = true;
        uniqueRooms.push(clean);
      }
    });
    uniqueRooms.forEach(rm => {
      handleAddRoom(rm);
      count++;
    });
  }
  if (Array.isArray(payload.inventaris) && payload.inventaris.length > 0) {
    const roomSet = {};
    payload.inventaris.forEach(invItem => {
      if (!invItem) return;
      if (invItem.namaBarang) touchedItemNames.push(invItem.namaBarang);
      const rm = String(invItem.kelompok || invItem.ruangan || '').trim();
      if (rm) roomSet[rm.toLowerCase()] = rm;
    });
    Object.keys(roomSet).forEach(k => handleAddRoom(roomSet[k]));
    const batchRes = handleSaveInventarisBatch(payload.inventaris, customCols);
    hasInv = true;
    count += safeNum(batchRes.count);
  }
  if (Array.isArray(payload.roomChecks)) {
    for (let i = 0; i < payload.roomChecks.length; i++) {
      const chk = payload.roomChecks[i];
      handleSaveRoomGI(chk, { skipPostSync: true });
      if (chk && Array.isArray(chk.items)) {
        for (let j = 0; j < chk.items.length; j++) {
          if (chk.items[j] && chk.items[j].barang) touchedItemNames.push(chk.items[j].barang);
        }
      }
      hasRoom = true;
      count++;
    }
  }
  if (Array.isArray(payload.pengajuan)) {
    for (let i = 0; i < payload.pengajuan.length; i++) {
      handleSavePengajuan(payload.pengajuan[i], customCols);
      count++;
    }
  }
  if (Array.isArray(payload.opnameEntries)) {
    for (let i = 0; i < payload.opnameEntries.length; i++) {
      handleSaveOpname(payload.opnameEntries[i], { skipRingkasanStyle: true });
      hasOpname = true;
      count++;
    }
  }

  const skipHeavyRebuild = payload.skipPostSync === true;
  if (!skipHeavyRebuild) {
    if (hasInv || hasRoom) {
      const dk = getDataPerKamarSheet(ss);
      if (dk) formatDataPerKamarSheet(dk);
      rebuildInventarisGlobalSheet();
    }
    if (hasInv) {
      // Masukkan otomatis data pertama dari Data Per Kamar ke Cek Kamar (Data Awal) & Hasil Pengecekan Room GI
      syncInitialBaselineFromDataPerKamar(ss, {});
    } else if (touchedItemNames.length > 0) {
      syncBarangListToHasilPengecekan(touchedItemNames, true);
      if (hasRoom) {
        const hasil = getHasilSheet(ss);
        if (hasil) updateHasilPengecekanFormulas(hasil);
      }
    }
    if (hasOpname) {
      const ringkasan = ss.getSheetByName('Ringkasan Opname');
      if (ringkasan) styleRingkasanOpname(ringkasan);
    }
    if (hasInv || hasRoom || hasOpname) {
      rebuildDashboardNeracaSheet();
    }
  }

  let driveResult = {};
  if (hasRoom && payload.saveToDrive === true) {
    driveResult = saveRoomGICheckReportToDrive(payload.roomChecks, payload.skippedRooms || []);
  }

  return Object.assign({ ok: true, importedCount: count }, driveResult);
}

function escapeHtmlSafe(val) {
  return String(val === null || val === undefined ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOrCreateRoomGIFolder() {
  const parentFolder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const folderName = 'Laporan Cek Kamar (NAI)';
  const folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return parentFolder.createFolder(folderName);
}

function saveRoomGICheckReportToDrive(checks, skippedRooms) {
  try {
    const list = Array.isArray(checks) ? checks : [];
    if (list.length === 0) return {};

    const first = list[0] || {};
    const tgl = String(first.tanggal || first.periode || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'));
    const petugas = String(first.petugas || 'Petugas').trim() || 'Petugas';
    const timeStamp = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HHmmss');
    const nowFormatted = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm');
    const safePetugas = petugas.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Petugas';
    const pdfName = 'Laporan_Cek_Kamar_' + tgl + '_' + safePetugas + '_' + timeStamp + '.pdf';

    const skippedList = Array.isArray(skippedRooms) ? skippedRooms.filter(Boolean) : [];
    const roomBlocksHtml = list.map(function(chk) {
      const items = Array.isArray(chk.items) ? chk.items : [];
      const rowsHtml = items.map(function(it, idx) {
        const baik = safeNum(it.baik);
        const kurang = safeNum(it.kurang);
        const buruk = safeNum(it.buruk);
        const total = baik + kurang + buruk;
        const stokAwal = safeNum(it.jumlahMentah);
        const selisih = total - stokAwal;
        return '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td style="font-weight:bold;">' + escapeHtmlSafe(it.barang) + '</td>' +
          '<td style="text-align:right;">' + stokAwal + '</td>' +
          '<td style="text-align:right;background:#E8F5E9;">' + baik + '</td>' +
          '<td style="text-align:right;background:#FFFDE7;">' + kurang + '</td>' +
          '<td style="text-align:right;background:#FFEBEE;">' + buruk + '</td>' +
          '<td style="text-align:right;font-weight:bold;background:#C8E6C9;">' + total + '</td>' +
          '<td style="text-align:right;font-weight:bold;">' + (selisih > 0 ? '+' + selisih : selisih) + '</td>' +
        '</tr>';
      }).join('');

      return '<div style="margin-top:16px;page-break-inside:avoid;">' +
        '<div style="background:#2E7D32;color:#FFFFFF;padding:8px 12px;font-weight:bold;font-size:13px;border-radius:6px 6px 0 0;">' +
          escapeHtmlSafe(chk.kamar) +
          ' <span style="font-weight:normal;font-size:11px;">(PJ: ' + escapeHtmlSafe(chk.petugas || '-') +
          ' | Jam: ' + escapeHtmlSafe(chk.jamCek || '-') + ')</span>' +
        '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:11px;" border="1" cellpadding="5" cellspacing="0">' +
          '<thead>' +
            '<tr style="background:#E8F5E9;color:#1B5E20;">' +
              '<th style="width:32px;">No</th>' +
              '<th style="text-align:left;">Nama Barang</th>' +
              '<th style="width:60px;">Stok Awal</th>' +
              '<th style="width:55px;">Baik</th>' +
              '<th style="width:70px;">Kurang Baik</th>' +
              '<th style="width:80px;">Perlu Diganti</th>' +
              '<th style="width:55px;">Total</th>' +
              '<th style="width:55px;">Selisih</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="8" style="text-align:center;">Tidak ada data barang</td></tr>') + '</tbody>' +
        '</table>' +
      '</div>';
    }).join('');

    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
      'body{font-family:Arial,sans-serif;color:#0F172A;margin:20px;font-size:12px;}' +
      'table,th,td{border:1px solid #CBD5E1;}' +
      '</style></head><body>' +
      '<div style="border-bottom:3px solid #2E7D32;padding-bottom:10px;margin-bottom:12px;display:flex;align-items:center;gap:12px;">' +
        '<div style="width:46px;height:46px;border-radius:10px;background:#2E7D32;color:#FFFFFF;font-weight:bold;font-size:14px;display:inline-flex;align-items:center;justify-content:center;text-align:center;line-height:46px;">NAI</div>' +
        '<div>' +
          '<div style="font-size:16px;font-weight:bold;color:#1B5E20;">YAYASAN NAWASENA ARSA INDONESIA</div>' +
          '<div style="font-size:13px;font-weight:bold;color:#2E7D32;margin-top:2px;">LAPORAN HASIL CEK INVENTARIS PER KAMAR</div>' +
          '<div style="font-size:11px;color:#475569;margin-top:4px;">' +
            'Tanggal Cek: <b>' + escapeHtmlSafe(tgl) + '</b> &nbsp;|&nbsp; ' +
            'Nama PJ: <b>' + escapeHtmlSafe(petugas) + '</b> &nbsp;|&nbsp; ' +
            'Kamar Dicek: <b>' + list.length + '</b>' +
            (skippedList.length > 0 ? ' &nbsp;|&nbsp; Belum Dicek: <b>' + escapeHtmlSafe(skippedList.join(', ')) + '</b>' : '') +
            ' &nbsp;|&nbsp; Disimpan: ' + escapeHtmlSafe(nowFormatted) + ' WIB' +
          '</div>' +
        '</div>' +
      '</div>' +
      roomBlocksHtml +
    '</body></html>';

    const pdfBlob = Utilities.newBlob(html, 'text/html', pdfName).getAs('application/pdf');
    pdfBlob.setName(pdfName);
    const folder = getOrCreateRoomGIFolder();
    const file = folder.createFile(pdfBlob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return {
      ok: true,
      driveFileUrl: file.getUrl(),
      driveFileName: file.getName(),
      driveFileId: file.getId()
    };
  } catch (err) {
    return {
      driveError: err && err.message ? err.message : String(err)
    };
  }
}

// ============================================================================
// PENGAJUAN & OPNAME
// ============================================================================

function cleanDriveToken(val, fallback) {
  const parts = String(val || '')
    .trim()
    .split(/\s+/)
    .map(function(w) { return w.replace(/[^a-zA-Z0-9-]/g, ''); })
    .filter(Boolean);
  return parts.length > 0 ? parts.join('') : (fallback || 'Item');
}

function uploadOrderedPhotoToDrive(dataUrl, orderedPrefix, namaBarang, tanggal, _ruangan, namaPengaju) {
  if (!dataUrl) return '';
  if (String(dataUrl).indexOf('http://') === 0 || String(dataUrl).indexOf('https://') === 0) {
    return dataUrl;
  }
  let mimeType = 'image/jpeg';
  let base64Body = String(dataUrl);
  if (base64Body.indexOf('data:image') === 0) {
    const parts = base64Body.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    base64Body = parts[1] || '';
  }
  if (!base64Body) return '';
  const bytes = Utilities.base64Decode(base64Body);
  const cleanUser = cleanDriveToken(namaPengaju, 'Petugas');
  const cleanItem = cleanDriveToken(namaBarang, 'Barang');
  const tglPart = String(tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd')).trim();

  let suffix = '';
  if (orderedPrefix === '02_HARGA_ONLINE' || orderedPrefix === 'ONLINE') {
    suffix = '_ONLINE';
  } else if (orderedPrefix === '03_NOTA' || orderedPrefix === 'NOTA') {
    suffix = '_NOTA';
  }

  const fileName = tglPart + '_' + cleanUser + '_' + cleanItem + suffix + '.jpg';
  const targetFolder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const file = targetFolder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function handleSavePengajuan(item, customColumns) {
  const ss = getSS();
  let sheet = getPengajuanSheet(ss);
  ensureKopAndHeaders(sheet, BASE_PENGAJUAN_HEADERS);

  let headers = sheet.getRange(HEADER_ROW, 1, 1, Math.max(sheet.getLastColumn(), BASE_PENGAJUAN_HEADERS.length)).getValues()[0].map(String);
  (customColumns || []).forEach(c => {
    if (c.target === 'pengajuan' && headers.indexOf(c.label) === -1) {
      sheet.getRange(HEADER_ROW, headers.length + 1).setValue(c.label);
      headers.push(c.label);
    }
  });
  applyKopBanner(sheet, headers.length);
  styleTableHeaderRow(sheet, headers.length);

  const tgl = item.tanggalPengajuan || item.tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const namaPetugas = String(item.namaPetugas || item.namaPengaju || '').trim();
  const namaBarang = String(item.namaBarang || '').trim();
  const url01Barang = uploadOrderedPhotoToDrive(item.fotoBarangBase64 || item.fotoBarang, '01_BARANG', namaBarang, tgl, '', namaPetugas);
  const url02Shopee = uploadOrderedPhotoToDrive(item.fotoShopeeBase64 || item.fotoShopee, 'ONLINE', namaBarang, tgl, '', namaPetugas);
  const url03Nota = uploadOrderedPhotoToDrive(item.fotoNotaBase64 || item.fotoNota, 'NOTA', namaBarang, tgl, '', namaPetugas);

  if (url03Nota && headers.indexOf('Link Foto Nota') === -1 && headers.indexOf('03_Foto_Nota') === -1) {
    sheet.getRange(HEADER_ROW, headers.length + 1).setValue('Link Foto Nota');
    headers.push('Link Foto Nota');
    applyKopBanner(sheet, headers.length);
    styleTableHeaderRow(sheet, headers.length);
  }

  const jumlah = safeNum(item.jumlah);
  const estimasiHarga = safeNum(item.estimasiHarga);
  const jumlahHarga = jumlah * estimasiHarga;
  const statusVal = item.status || 'Menunggu';

  const rowValues = headers.map(h => {
    switch (h) {
      case 'Tanggal Pengajuan':
      case 'Tanggal': return tgl;
      case 'Nama Petugas':
      case 'Nama Pengaju': return namaPetugas;
      case 'Nama Barang': return namaBarang;
      case 'Jumlah': return jumlah;
      case 'Estimasi Harga': return estimasiHarga;
      case 'Jumlah Harga': return jumlahHarga;
      case 'Link Foto Barang':
      case '01_Foto_Barang': return url01Barang;
      case 'Link Foto Barang di Toko Online':
      case '02_Harga_Online':
      case '02_Foto_Shopee': return url02Shopee;
      case 'Status': return statusVal;
      case 'Link Foto Nota':
      case '03_Foto_Nota': return url03Nota;
      default: {
        const matched = (customColumns || []).find(c => c.label === h);
        return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
      }
    }
  });

  // Selalu tambahkan baris baru (tidak menimpa pengajuan sebelumnya)
  const newRow = Math.max(sheet.getLastRow() + 1, DATA_START_ROW);
  sheet.getRange(newRow, 1, 1, headers.length).setValues([rowValues]);
  formatPengajuanRow(sheet, newRow, headers, statusVal);

  return { ok: true, fotoBarangUrl: url01Barang, fotoShopeeUrl: url02Shopee, fotoNotaUrl: url03Nota };
}

function getActivePengajuanSheetForLookup(ss) {
  return getPengajuanSheet(ss);
}

function findPengajuanRowIndex(sheet, headers, namaBarang, tanggal, namaPetugas) {
  const lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return -1;
  const idxNama = headers.indexOf('Nama Barang');
  if (idxNama === -1) return -1;
  const idxTgl = headers.indexOf('Tanggal Pengajuan') !== -1 ? headers.indexOf('Tanggal Pengajuan') : headers.indexOf('Tanggal');
  const idxPetugas = headers.indexOf('Nama Petugas') !== -1 ? headers.indexOf('Nama Petugas') : headers.indexOf('Nama Pengaju');

  const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues();
  const targetNama = String(namaBarang || '').trim().toLowerCase();
  const targetTgl = String(tanggal || '').trim();
  const targetPetugas = String(namaPetugas || '').trim().toLowerCase();

  for (let i = data.length - 1; i >= 0; i--) {
    const rNama = String(data[i][idxNama] || '').trim().toLowerCase();
    if (rNama !== targetNama) continue;
    const rTgl = idxTgl >= 0 ? formatSheetDateCell(data[i][idxTgl]) : '';
    const rPetugas = idxPetugas >= 0 ? String(data[i][idxPetugas] || '').trim().toLowerCase() : '';
    if ((!targetTgl || rTgl === targetTgl) && (!targetPetugas || rPetugas === targetPetugas)) {
      return i + DATA_START_ROW;
    }
  }
  for (let i = data.length - 1; i >= 0; i--) {
    if (String(data[i][idxNama] || '').trim().toLowerCase() === targetNama) {
      return i + DATA_START_ROW;
    }
  }
  return -1;
}

function handleUploadNota(namaBarang, tanggal, fotoNota, status, namaPetugas) {
  const ss = getSS();
  const sheet = getActivePengajuanSheetForLookup(ss);
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return { ok: false, error: 'Data pengajuan kosong' };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  let idxNota = headers.indexOf('Link Foto Nota');
  if (idxNota === -1) idxNota = headers.indexOf('03_Foto_Nota');
  if (idxNota === -1) {
    sheet.getRange(HEADER_ROW, headers.length + 1).setValue('Link Foto Nota');
    headers.push('Link Foto Nota');
    idxNota = headers.length - 1;
    applyKopBanner(sheet, headers.length);
    styleTableHeaderRow(sheet, headers.length);
  }
  const idxStatus = headers.indexOf('Status') + 1;

  const tgl = tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const url03Nota = uploadOrderedPhotoToDrive(fotoNota, 'NOTA', namaBarang, tgl, '', namaPetugas || '');

  const rowIdx = findPengajuanRowIndex(sheet, headers, namaBarang, tanggal, namaPetugas);
  if (rowIdx >= DATA_START_ROW) {
    sheet.getRange(rowIdx, idxNota + 1).setValue(url03Nota);
    if (idxStatus > 0 && status) sheet.getRange(rowIdx, idxStatus).setValue(status);
    formatPengajuanRow(sheet, rowIdx, headers, status || 'Sudah Dibeli');
  }
  return { ok: true, fotoNotaUrl: url03Nota };
}

function handleUpdatePengajuanStatus(namaBarang, tanggal, status, namaPetugas) {
  const ss = getSS();
  const sheet = getActivePengajuanSheetForLookup(ss);
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return { ok: false, error: 'Data kosong' };
  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const idxStatus = headers.indexOf('Status') + 1;
  const rowIdx = findPengajuanRowIndex(sheet, headers, namaBarang, tanggal, namaPetugas);
  if (rowIdx >= DATA_START_ROW && idxStatus > 0) {
    sheet.getRange(rowIdx, idxStatus).setValue(status);
    formatPengajuanRow(sheet, rowIdx, headers, status);
  }
  return { ok: true };
}

function formatPengajuanRow(sheet, rowNum, headers, status) {
  const zebra = rowNum % 2 === 0 ? '#FFFFFF' : '#FAF8F2';
  sheet.getRange(rowNum, 1, 1, headers.length).setBackground(zebra)
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

  const idxTgl = (headers.indexOf('Tanggal Pengajuan') !== -1 ? headers.indexOf('Tanggal Pengajuan') : headers.indexOf('Tanggal')) + 1;
  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxJumlah = headers.indexOf('Jumlah') + 1;
  const idxHarga = headers.indexOf('Estimasi Harga') + 1;
  const idxTotal = headers.indexOf('Jumlah Harga') + 1;
  const idxStatus = headers.indexOf('Status') + 1;

  if (idxTgl > 0) sheet.getRange(rowNum, idxTgl).setHorizontalAlignment('center');
  if (idxNama > 0) sheet.getRange(rowNum, idxNama).setBackground('#E8F5E9').setFontWeight('bold');
  if (idxJumlah > 0) sheet.getRange(rowNum, idxJumlah).setHorizontalAlignment('right').setNumberFormat('#,##0');
  if (idxHarga > 0) sheet.getRange(rowNum, idxHarga).setHorizontalAlignment('right').setNumberFormat('"Rp "#,##0');
  if (idxTotal > 0) sheet.getRange(rowNum, idxTotal).setBackground('#C8E6C9').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('"Rp "#,##0');
  if (idxStatus > 0) {
    const low = String(status || '').toUpperCase();
    const bg = (low === 'SELESAI' || low === 'SUDAH DIBELI') ? '#C8E6C9'
      : (low === 'DITOLAK' ? '#FFCDD2'
      : ((low === 'ACC' || low === 'DISETUJUI') ? '#BBDEFB' : '#FFF9C4'));
    sheet.getRange(rowNum, idxStatus).setBackground(bg).setFontWeight('bold').setHorizontalAlignment('center');
  }
  sheet.setRowHeight(rowNum, 28);
}

function initDefaultRingkasanOpname(sheet) {
  const headers = ['Kategori', 'Nama Barang', 'Sisa Stock Terakhir', 'Tanggal Update'];
  applyKopBanner(sheet, headers.length);
  sheet.getRange(HEADER_ROW, 1, 1, 4).setValues([headers]);
  styleTableHeaderRow(sheet, 4);
}

function styleRingkasanOpname(sheet) {
  const lastRow = sheet.getLastRow();
  applyKopBanner(sheet, 4);
  styleTableHeaderRow(sheet, 4);
  if (lastRow < DATA_START_ROW) return;
  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    const kat = String(sheet.getRange(r, 1).getValue() || '');
    const sisa = safeNum(sheet.getRange(r, 3).getValue());
    sheet.getRange(r, 1, 1, 4).setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 1).setBackground(kat === 'RESIDENT' ? '#E8F5E9' : '#FFF9C4').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(r, 2).setFontWeight('bold');
    sheet.getRange(r, 3).setBackground(sisa <= 0 ? '#FFCDD2' : '#2E7D32').setFontColor(sisa <= 0 ? '#B71C1C' : '#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('#,##0');
    sheet.getRange(r, 4).setHorizontalAlignment('center');
    sheet.setRowHeight(r, 26);
  }
}

function handleAddOpnameItem(group, name, skipStyle) {
  if (!name) return { ok: false, error: 'Nama barang kosong' };
  const ss = getSS();
  const ringkasan = ss.getSheetByName('Ringkasan Opname');
  const lastRow = ringkasan.getLastRow();
  if (lastRow >= DATA_START_ROW) {
    const data = ringkasan.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, 2).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(group) && String(data[i][1]).toLowerCase() === String(name).toLowerCase()) {
        return { ok: true };
      }
    }
  }
  const nextRow = Math.max(lastRow + 1, DATA_START_ROW);
  ringkasan.getRange(nextRow, 1, 1, 4).setValues([[group, name, 0, '-']]);
  if (!skipStyle) styleRingkasanOpname(ringkasan);
  return { ok: true };
}

function handleRenameOpnameItem(group, oldName, newName) {
  const cleanOld = String(oldName || '').trim().toLowerCase();
  const cleanNew = String(newName || '').trim();
  if (!cleanOld || !cleanNew) return { ok: false, error: 'Nama tidak lengkap' };
  const ss = getSS();
  const ringkasan = ss.getSheetByName('Ringkasan Opname');
  if (ringkasan && ringkasan.getLastRow() >= DATA_START_ROW) {
    const data = ringkasan.getRange(DATA_START_ROW, 1, ringkasan.getLastRow() - DATA_START_ROW + 1, 2).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(group) && String(data[i][1]).trim().toLowerCase() === cleanOld) {
        ringkasan.getRange(DATA_START_ROW + i, 2).setValue(cleanNew);
      }
    }
  }
  return { ok: true };
}

function handleDeleteOpnameItem(group, name) {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return { ok: false, error: 'Nama barang kosong' };
  const ss = getSS();
  const ringkasan = ss.getSheetByName('Ringkasan Opname');
  if (ringkasan && ringkasan.getLastRow() >= DATA_START_ROW) {
    const data = ringkasan.getRange(DATA_START_ROW, 1, ringkasan.getLastRow() - DATA_START_ROW + 1, 2).getValues();
    for (let i = data.length - 1; i >= 0; i--) {
      if (String(data[i][0]) === String(group) && String(data[i][1]).trim().toLowerCase() === target) {
        ringkasan.deleteRow(DATA_START_ROW + i);
      }
    }
  }
  return { ok: true };
}

function handleSaveOpname(entry, options) {
  const skipRingkasanStyle = Boolean(options && options.skipRingkasanStyle);
  const ss = getSS();
  const opSheet = getOpnameSheet(ss);
  const ringkasan = ss.getSheetByName('Ringkasan Opname');

  const group = entry.group || 'RESIDENT';
  const barang = entry.kategori || 'Barang';
  handleAddOpnameItem(group, barang, skipRingkasanStyle);

  let prevTotal = 0;
  let ringRow = -1;
  const ringLastRow = ringkasan.getLastRow();
  if (ringLastRow >= DATA_START_ROW) {
    const rData = ringkasan.getRange(DATA_START_ROW, 1, ringLastRow - DATA_START_ROW + 1, 3).getValues();
    for (let i = 0; i < rData.length; i++) {
      if (String(rData[i][0]) === String(group) && String(rData[i][1]).toLowerCase() === String(barang).toLowerCase()) {
        prevTotal = safeNum(rData[i][2]);
        ringRow = i + DATA_START_ROW;
        break;
      }
    }
  }
  if (entry.useCustomBase === true && entry.totalSebelumnya !== undefined) {
    prevTotal = safeNum(entry.totalSebelumnya);
  }

  const jumlah = safeNum(entry.jumlah);
  const stock = safeNum(entry.stock);
  const newTotal = Math.max(0, prevTotal - jumlah + stock);
  const tgl = entry.tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  const targetRow = Math.max(opSheet.getLastRow() + 1, DATA_START_ROW);
  opSheet.getRange(targetRow, 1, 1, 8).setValues([[
    group, barang, tgl, entry.namaPJ || '', entry.keteranganSTP || '', jumlah, stock, newTotal
  ]]);

  if (ringRow !== -1) {
    ringkasan.getRange(ringRow, 3, 1, 2).setValues([[newTotal, tgl]]);
    if (!skipRingkasanStyle) styleRingkasanOpname(ringkasan);
  }

  return { ok: true, totalKeseluruhan: newTotal };
}

function recomputeOpnameSheetItemTotals(ss, group, barang) {
  const opSheet = getOpnameSheet(ss);
  const ringkasan = ss.getSheetByName('Ringkasan Opname');
  const gNorm = String(group || 'RESIDENT').trim();
  const bNorm = String(barang || '').trim().toLowerCase();
  if (!bNorm) return 0;

  let running = 0;
  let lastDate = '-';
  const lastRow = opSheet.getLastRow();
  if (lastRow >= DATA_START_ROW) {
    const count = lastRow - DATA_START_ROW + 1;
    const rows = opSheet.getRange(DATA_START_ROW, 1, count, 8).getValues();
    const matched = [];
    for (let i = 0; i < rows.length; i++) {
      if (
        String(rows[i][0] || '').trim() === gNorm &&
        String(rows[i][1] || '').trim().toLowerCase() === bNorm
      ) {
        const dStr = formatSheetDateCell(rows[i][2]) || '';
        const noteStr = String(rows[i][4] || '').trim().toLowerCase();
        const isInit = noteStr === 'stok awal' && safeNum(rows[i][5]) === 0 ? 0 : 1;
        matched.push({ rowNum: DATA_START_ROW + i, row: rows[i], dStr, isInit, idx: i });
      }
    }
    matched.sort(function(a, b) {
      if (a.dStr !== b.dStr) return a.dStr.localeCompare(b.dStr);
      if (a.isInit !== b.isInit) return a.isInit - b.isInit;
      return a.idx - b.idx;
    });
    for (let m = 0; m < matched.length; m++) {
      const item = matched[m];
      const keluar = Math.max(0, safeNum(item.row[5]));
      const masuk = Math.max(0, safeNum(item.row[6]));
      running = Math.max(0, running + masuk - keluar);
      if (item.dStr) lastDate = item.dStr;
      opSheet.getRange(item.rowNum, 8).setValue(running);
    }
  }

  if (ringkasan && ringkasan.getLastRow() >= DATA_START_ROW) {
    const rData = ringkasan.getRange(DATA_START_ROW, 1, ringkasan.getLastRow() - DATA_START_ROW + 1, 2).getValues();
    for (let i = 0; i < rData.length; i++) {
      if (
        String(rData[i][0] || '').trim() === gNorm &&
        String(rData[i][1] || '').trim().toLowerCase() === bNorm
      ) {
        ringkasan.getRange(DATA_START_ROW + i, 3, 1, 2).setValues([[running, lastDate]]);
        break;
      }
    }
    styleRingkasanOpname(ringkasan);
  }
  return running;
}

function findMatchingOpnameRow(opSheet, target) {
  if (!target) return -1;
  const lastRow = opSheet.getLastRow();
  if (lastRow < DATA_START_ROW) return -1;
  const tGroup = String(target.group || 'RESIDENT').trim();
  const tBarang = String(target.kategori || '').trim().toLowerCase();
  const tDate = String(target.tanggal || '').trim().slice(0, 10);
  const tPJ = String(target.namaPJ || '').trim().toLowerCase();
  const tNote = String(target.keteranganSTP || '').trim().toLowerCase();
  const tKeluar = Math.max(0, safeNum(target.jumlah));
  const tMasuk = Math.max(0, safeNum(target.stock));

  const rows = opSheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, 8).getValues();
  // Prioritaskan kecocokan penuh (group, barang, tanggal, PJ, ket, keluar, masuk)
  for (let i = rows.length - 1; i >= 0; i--) {
    const rGroup = String(rows[i][0] || '').trim();
    const rBarang = String(rows[i][1] || '').trim().toLowerCase();
    const rDate = formatSheetDateCell(rows[i][2]).slice(0, 10);
    const rPJ = String(rows[i][3] || '').trim().toLowerCase();
    const rNote = String(rows[i][4] || '').trim().toLowerCase();
    const rKeluar = Math.max(0, safeNum(rows[i][5]));
    const rMasuk = Math.max(0, safeNum(rows[i][6]));
    if (
      rGroup === tGroup &&
      rBarang === tBarang &&
      rDate === tDate &&
      rPJ === tPJ &&
      rNote === tNote &&
      rKeluar === tKeluar &&
      rMasuk === tMasuk
    ) {
      return DATA_START_ROW + i;
    }
  }
  // Fallback: kecocokan group, barang, tanggal, keluar, masuk
  for (let i = rows.length - 1; i >= 0; i--) {
    const rGroup = String(rows[i][0] || '').trim();
    const rBarang = String(rows[i][1] || '').trim().toLowerCase();
    const rDate = formatSheetDateCell(rows[i][2]).slice(0, 10);
    const rKeluar = Math.max(0, safeNum(rows[i][5]));
    const rMasuk = Math.max(0, safeNum(rows[i][6]));
    if (
      rGroup === tGroup &&
      rBarang === tBarang &&
      rDate === tDate &&
      rKeluar === tKeluar &&
      rMasuk === tMasuk
    ) {
      return DATA_START_ROW + i;
    }
  }
  return -1;
}

function handleUpdateOpnameEntry(oldEntry, newEntry) {
  if (!newEntry) return { ok: false, error: 'Data revisi kosong' };
  const ss = getSS();
  const opSheet = getOpnameSheet(ss);
  const group = newEntry.group || (oldEntry && oldEntry.group) || 'RESIDENT';
  const barang = newEntry.kategori || (oldEntry && oldEntry.kategori) || 'Barang';
  handleAddOpnameItem(group, barang, true);

  const rowIdx = findMatchingOpnameRow(opSheet, oldEntry || newEntry);
  const tgl = newEntry.tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const keluar = Math.max(0, safeNum(newEntry.jumlah));
  const masuk = Math.max(0, safeNum(newEntry.stock));

  if (rowIdx !== -1) {
    opSheet.getRange(rowIdx, 1, 1, 7).setValues([[
      group, barang, tgl, newEntry.namaPJ || '', newEntry.keteranganSTP || '', keluar, masuk
    ]]);
  } else {
    const targetRow = Math.max(opSheet.getLastRow() + 1, DATA_START_ROW);
    opSheet.getRange(targetRow, 1, 1, 8).setValues([[
      group, barang, tgl, newEntry.namaPJ || '', newEntry.keteranganSTP || '', keluar, masuk, 0
    ]]);
  }

  const newTotal = recomputeOpnameSheetItemTotals(ss, group, barang);
  return { ok: true, totalKeseluruhan: newTotal };
}

function handleDeleteOpnameEntry(entry) {
  if (!entry) return { ok: false, error: 'Data hapus kosong' };
  const ss = getSS();
  const opSheet = getOpnameSheet(ss);
  const group = entry.group || 'RESIDENT';
  const barang = entry.kategori || '';
  const rowIdx = findMatchingOpnameRow(opSheet, entry);
  if (rowIdx !== -1) {
    opSheet.deleteRow(rowIdx);
  }
  const newTotal = recomputeOpnameSheetItemTotals(ss, group, barang);
  return { ok: true, totalKeseluruhan: newTotal };
}

function formatSheetDateCell(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (!s || isSheetErrorDisplay(s) || s.charAt(0) === '=') return '';
  return s;
}

function readAllStateFromSpreadsheet() {
  const ss = getSS();
  const dkSheet = ss.getSheetByName('Data Per Kamar');
  const inventaris = [];
  const customColumns = [];
  if (dkSheet && dkSheet.getLastRow() >= HEADER_ROW) {
    const lastCol = Math.max(dkSheet.getLastColumn(), DATA_KAMAR_HEADERS.length);
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());
    const idxNo = headers.indexOf('Nomor');
    const idxRoom = headers.indexOf('Ruangan') !== -1 ? headers.indexOf('Ruangan') : headers.indexOf('Kelompok');
    const idxNama = headers.indexOf('Nama Barang');
    const idxBaik = headers.indexOf('Baik');
    const idxKurang = headers.indexOf('Kurang Baik') !== -1 ? headers.indexOf('Kurang Baik') : headers.indexOf('Kurang');
    const idxBuruk = headers.indexOf('Perlu Diganti / Rusak') !== -1 ? headers.indexOf('Perlu Diganti / Rusak') : headers.indexOf('Buruk');
    const idxTotal = headers.indexOf('Total') !== -1 ? headers.indexOf('Total') : headers.indexOf('Total Stock');
    const idxTgl = headers.indexOf('Tanggal Update') !== -1 ? headers.indexOf('Tanggal Update') : headers.indexOf('Inspection Date');
    const idxStock = headers.indexOf('Stock');
    const idxTglMasuk = headers.indexOf('Tanggal Masuk');
    const idxIn = headers.indexOf('In');
    const idxTglKeluar = headers.indexOf('Tanggal Keluar');
    const idxOut = headers.indexOf('Out');

    if (dkSheet.getLastRow() >= DATA_START_ROW && idxNama >= 0) {
      const rows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
      rows.forEach((r, idx) => {
        const nama = String(r[idxNama] || '').trim();
        if (!nama) return;
        const baik = idxBaik >= 0 ? safeNum(r[idxBaik]) : 0;
        const kurang = idxKurang >= 0 ? safeNum(r[idxKurang]) : 0;
        const buruk = idxBuruk >= 0 ? safeNum(r[idxBuruk]) : 0;
        const total = idxTotal >= 0 && r[idxTotal] !== '' && !isSheetErrorDisplay(r[idxTotal]) ? safeNum(r[idxTotal]) : (baik + kurang + buruk);
        const stock = idxStock >= 0 && r[idxStock] !== '' && !isSheetErrorDisplay(r[idxStock]) ? safeNum(r[idxStock]) : total;
        inventaris.push({
          id: 'inv_r' + (idx + DATA_START_ROW),
          nomor: idxNo >= 0 && r[idxNo] ? safeNum(r[idxNo]) || (idx + 1) : (idx + 1),
          kelompok: idxRoom >= 0 ? String(r[idxRoom] || '').trim() : '',
          inspectionDate: idxTgl >= 0 ? formatSheetDateCell(r[idxTgl]) : '',
          namaBarang: nama,
          stock: stock,
          tanggalMasuk: idxTglMasuk >= 0 ? formatSheetDateCell(r[idxTglMasuk]) : '',
          qtyIn: idxIn >= 0 ? safeNum(r[idxIn]) : 0,
          tanggalKeluar: idxTglKeluar >= 0 ? formatSheetDateCell(r[idxTglKeluar]) : '',
          qtyOut: idxOut >= 0 ? safeNum(r[idxOut]) : 0,
          baik: baik,
          kurang: kurang,
          buruk: buruk,
          totalStock: total,
          customValues: {}
        });
      });
    }
  }

  const hasil = getHasilSheet(ss);
  const rooms = [];
  const seenRoom = {};
  const pushRoom = (rm) => {
    const clean = String(rm || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (key === 'total hasil cek' || key === 'inventaris awal' || key === 'selisih' || key === 'status') return;
    if (!seenRoom[key]) {
      seenRoom[key] = true;
      rooms.push(clean);
    }
  };
  if (hasil && hasil.getLastRow() >= DATA_START_ROW) {
    const colA = hasil.getRange(DATA_START_ROW, 1, hasil.getLastRow() - DATA_START_ROW + 1, 1).getValues();
    for (let i = 0; i < colA.length; i++) {
      const name = String(colA[i][0] || '').trim();
      if (name === 'TOTAL HASIL CEK') break;
      pushRoom(name);
    }
  }
  inventaris.forEach(it => { if (it.kelompok) pushRoom(it.kelompok); });

  const pengSheetPrimary = getPengajuanSheet(ss);
  const pengSheetLegacy = null;
  const pengajuan = [];
  const appendFromPengSheet = (pengSheet, prefix) => {
    if (!pengSheet || pengSheet.getLastRow() < DATA_START_ROW) return;
    const pLastCol = Math.max(pengSheet.getLastColumn(), BASE_PENGAJUAN_HEADERS.length);
    const pHeaders = pengSheet.getRange(HEADER_ROW, 1, 1, pLastCol).getValues()[0].map(h => String(h || '').trim());
    const pRows = pengSheet.getRange(DATA_START_ROW, 1, pengSheet.getLastRow() - DATA_START_ROW + 1, pLastCol).getValues();
    const pIdx = (name, alt1, alt2) => {
      const i = pHeaders.indexOf(name);
      if (i !== -1) return i;
      if (alt1 && pHeaders.indexOf(alt1) !== -1) return pHeaders.indexOf(alt1);
      return alt2 ? pHeaders.indexOf(alt2) : -1;
    };
    const idxTgl = pIdx('Tanggal Pengajuan', 'Tanggal');
    const idxRoom = pIdx('Ruangan');
    const idxPengaju = pIdx('Nama Petugas', 'Nama Pengaju');
    const idxNama = pIdx('Nama Barang');
    const idxJml = pIdx('Jumlah');
    const idxEst = pIdx('Estimasi Harga');
    const idxTot = pIdx('Jumlah Harga');
    const idxDesc = pIdx('Description');
    const idxF1 = pIdx('Link Foto Barang', '01_Foto_Barang');
    const idxF2 = pIdx('Link Foto Barang di Toko Online', '02_Harga_Online', '02_Foto_Shopee');
    const idxF3 = pIdx('Link Foto Nota', '03_Foto_Nota');
    const idxSt = pIdx('Status');

    pRows.forEach((r, i) => {
      const nama = idxNama >= 0 ? String(r[idxNama] || '').trim() : '';
      if (!nama) return;
      pengajuan.push({
        id: prefix + (i + DATA_START_ROW),
        tanggal: idxTgl >= 0 ? formatSheetDateCell(r[idxTgl]) : '',
        ruangan: idxRoom >= 0 ? String(r[idxRoom] || '') : '',
        namaPengaju: idxPengaju >= 0 ? String(r[idxPengaju] || '') : '',
        namaBarang: nama,
        jumlah: idxJml >= 0 ? safeNum(r[idxJml]) : 0,
        estimasiHarga: idxEst >= 0 ? safeNum(r[idxEst]) : 0,
        jumlahHarga: idxTot >= 0 ? safeNum(r[idxTot]) : 0,
        description: idxDesc >= 0 ? String(r[idxDesc] || '') : '',
        fotoBarang: idxF1 >= 0 ? String(r[idxF1] || '') : '',
        fotoShopee: idxF2 >= 0 ? String(r[idxF2] || '') : '',
        fotoNota: idxF3 >= 0 ? String(r[idxF3] || '') : '',
        status: idxSt >= 0 ? String(r[idxSt] || 'Menunggu') : 'Menunggu'
      });
    });
  };
  appendFromPengSheet(pengSheetPrimary, 'peng_r');
  if (pengajuan.length === 0 && pengSheetLegacy) {
    appendFromPengSheet(pengSheetLegacy, 'peng_leg_');
  }

  const ringkasan = ss.getSheetByName('Ringkasan Opname');
  const opnameItems = [];
  if (ringkasan && ringkasan.getLastRow() >= DATA_START_ROW) {
    const rRows = ringkasan.getRange(DATA_START_ROW, 1, ringkasan.getLastRow() - DATA_START_ROW + 1, 4).getValues();
    rRows.forEach(r => {
      if (r[0] && r[1]) opnameItems.push({ group: String(r[0]), name: String(r[1]) });
    });
  }

  return {
    inventaris,
    customColumns,
    rooms: rooms.length ? rooms : DEFAULT_ROOMS,
    pengajuan,
    opnameItems
  };
}

function readCekKamarRows() {
  const ss = getSS();
  const sheet = ss.getSheetByName('Cek Kamar');
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return [];
  const colCount = Math.max(sheet.getLastColumn(), CEK_KAMAR_HEADERS.length);
  const rows = sheet.getRange(DATA_START_ROW, 1, sheet.getLastRow() - DATA_START_ROW + 1, colCount).getValues();
  return rows.map(r => ({
    Tanggal: formatSheetDateCell(r[0]),
    'Nama PJ': String(r[1] || ''),
    Ruangan: String(r[2] || ''),
    'Nama Barang': String(r[3] || ''),
    'Stok Awal': safeNum(r[4]),
    'Hasil Cek Baik': safeNum(r[5]),
    'Hasil Cek Kurang Baik': safeNum(r[6]),
    'Hasil Cek Perlu Diganti / Rusak': safeNum(r[7]),
    Selisih: safeNum(r[8]),
    Keterangan: String(r[9] || 'Sama'),
    'Kamar Bersih?': normalizeBersihLabel(r[10]),
    'Kamar Rapi?': normalizeBersihLabel(r[11]),
    'Ada Barang yang Dilarang?': normalizeDilarangLabel(r[12]),
    'Catatan Temuan': String(r[13] || ''),
    'Diedit Oleh': String(r[14] || ''),
    'Tanggal Edit': String(r[15] || ''),
    'Alasan Edit': String(r[16] || '')
  }));
}

function readHasilCekMatrix() {
  const ss = getSS();
  const hasil = getHasilSheet(ss);
  if (!hasil || hasil.getLastRow() < HEADER_ROW) return { headers: [], rows: [] };
  const lastCol = Math.max(hasil.getLastColumn(), 2);
  const headers = hasil.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0].map(String);
  const rows = hasil.getLastRow() >= DATA_START_ROW
    ? hasil.getRange(DATA_START_ROW, 1, hasil.getLastRow() - DATA_START_ROW + 1, lastCol).getValues()
    : [];
  return { headers: headers, rows: rows };
}

function readOpnameEntries(jenis) {
  const ss = getSS();
  const opSheet = getOpnameSheet(ss);
  if (!opSheet || opSheet.getLastRow() < DATA_START_ROW) return [];
  const rows = opSheet.getRange(DATA_START_ROW, 1, opSheet.getLastRow() - DATA_START_ROW + 1, OPNAME_HEADERS.length).getValues();
  const target = String(jenis || '').trim().toUpperCase();
  return rows
    .filter(r => {
      if (!r[1]) return false;
      if (!target) return true;
      const combined = (String(r[0] || '').toUpperCase() + ' - ' + String(r[1] || '').toUpperCase());
      return combined === target || String(r[1] || '').toUpperCase() === target;
    })
    .map((r, i) => ({
      id: 'op_r' + (i + DATA_START_ROW),
      group: String(r[0] || 'RESIDENT'),
      kategori: String(r[1] || ''),
      tanggal: formatSheetDateCell(r[2]),
      namaPJ: String(r[3] || ''),
      keteranganSTP: String(r[4] || ''),
      jumlah: safeNum(r[5]),
      stock: safeNum(r[6]),
      totalKeseluruhan: safeNum(r[7])
    }));
}
`;
}
