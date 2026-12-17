export const DEFAULT_SPREADSHEET_ID = '1D-ayx41N-lThYGU19QIG1duDzT3u_mUvUug1KsPrljQ';
export const DEFAULT_DRIVE_FOLDER_ID = '1IdBm9zwtWT6LR4y3O9yVxVzDv5meIgGD';

export function buildAppsScriptCode(
  spreadsheetId = DEFAULT_SPREADSHEET_ID,
  driveFolderId = DEFAULT_DRIVE_FOLDER_ID
): string {
  return `/**
 * ============================================================================
 * SISTEM ASET YAYASAN NAWASENA ARSA INDONESIA - GOOGLE APPS SCRIPT (Code.gs)
 * ============================================================================
 * Spreadsheet ID : ${spreadsheetId}
 * Folder Drive   : ${driveFolderId}
 *
 * FITUR SPREADSHEET BERWARNA & KOP RESMI:
 * - Baris 1-3: KOP Resmi Yayasan + Keterangan Fungsi Sheet + Legenda Warna
 * - Baris 4  : Pemisah rapi
 * - Baris 5  : Header Kolom Biru Tua (Dibekukan / Freeze 5 baris teratas)
 * - Baris 6+ : Data rapi, zebra ganjil-genap, warna khusus per kolom, & peringatan merah
 * - Google Drive: Upload foto pengajuan urut otomatis (01_Barang, 02_Shopee, 03_Nota)
 *
 * CARA PASANG:
 * 1. Buka Google Spreadsheet Anda -> menu "Ekstensi" -> "Apps Script".
 * 2. Hapus semua kode lama, tempel kode ini, lalu Simpan (Ctrl+S).
 * 3. Pilih fungsi "setupSpreadsheet" di atas -> klik "Jalankan" (Run) sekali
 *    untuk langsung mempercantik tampilan KOP & warna semua sheet.
 * 4. Klik "Terapkan" (Deploy) -> "Deployment baru" -> "Aplikasi web".
 *    - Jalankan sebagai: "Saya" (Me)
 *    - Yang memiliki akses: "Siapa saja" (Anyone)
 * 5. Salin URL Web App (/exec) dan tempel di Mode Admin aplikasi.
 * ============================================================================
 */

const SPREADSHEET_ID = '${spreadsheetId}';
const DRIVE_FOLDER_ID = '${driveFolderId}';

const HEADER_ROW = 5;
const DATA_START_ROW = 6;
const KOP_MARKER = 'YAYASAN NAWASENA ARSA INDONESIA';

const BASE_INVENTARIS_HEADERS = [
  'Nomor', 'Inspection Date', 'Nama Barang', 'Stock',
  'Tanggal Masuk', 'In', 'Tanggal Keluar', 'Out',
  'Baik', 'Kurang', 'Buruk', 'Total Stock'
];

const ROOM_GI_HEADERS = [
  'KAMAR', 'Barang', 'Jumlah Mentah', 'Jumlah Pasti',
  'Baik', 'Kurang', 'Buruk', 'Keterangan Kamar',
  'Periode', 'Petugas', 'Bersih', 'Rapi', 'Dilarang', 'Tanggal Cek'
];

const BASE_PENGAJUAN_HEADERS = [
  'Tanggal', 'Nama Barang', 'Jumlah', 'Estimasi Harga', 'Jumlah Harga',
  'Description', '01_Foto_Barang', '02_Foto_Shopee', '03_Foto_Nota', 'Status'
];

const OPNAME_HEADERS = [
  'Kategori', 'Nama Barang', 'Tanggal', 'Nama PJ',
  'Keterangan STP', 'Jumlah', 'Stock', 'Total Keseluruhan'
];

const DEFAULT_ROOMS = [
  'Kamar 1', 'Kamar 2', 'Kamar 3',
  'Rg. Konseling', 'Rg. Kesehatan', 'Rg. Laktasi', 'Gudang'
];

const SHEET_KOP_META = {
  'Inventaris Total': {
    title: '1. INVENTARIS TOTAL ASET YAYASAN',
    subtitle: 'Daftar induk seluruh barang yayasan · Total Stock = Baik + Kurang + Buruk (otomatis)',
    legend: 'Legenda: Biru = Nama Barang | Kuning = Stock | Hijau = Baik | Oranye = Kurang | Merah = Buruk / Peringatan Stock Kosong'
  },
  'Room GI': {
    title: '2. LAPORAN CEK KAMAR HARIAN (ROOM GI)',
    subtitle: 'Catatan harian hasil pemeriksaan barang, kebersihan, kerapian, dan barang dilarang per ruangan',
    legend: 'Legenda: Biru = Kamar | Kuning = Jumlah Mentah | Hijau = Jumlah Pasti & Baik | Oranye = Kurang | Merah = Buruk'
  },
  'Hasil Pengecekan': {
    title: '3. HASIL PENGECEKAN INVENTARIS (REKAP SELISIH)',
    subtitle: 'Perbandingan otomatis Total Hasil Cek seluruh ruangan terhadap Inventaris Awal yayasan',
    legend: 'Status Warna: Hijau (pas) = Sama | Biru (menambah) = Lebih banyak | Kuning (mengurang) = Selisih kurang, perlu dicek'
  },
  'List Pengajuan': {
    title: '4. DAFTAR PENGAJUAN PEMBELIAN BARANG',
    subtitle: 'Pengajuan kebutuhan baru lengkap dengan dokumentasi urut di Google Drive (01_Barang, 02_Shopee, 03_Nota)',
    legend: 'Status: Oranye = PENGAJUAN (Menunggu ACC) | Biru = ACC (Disetujui) | Hijau = SELESAI (Nota Sudah Diupload)'
  },
  'Stok Opname': {
    title: '5. LOG HARIAN STOK OPNAME (RESIDENT & RUMAH TANGGA)',
    subtitle: 'Catatan harian barang keluar & masuk · Rumus: Total Baru = Total Sebelumnya - Jumlah + Stock',
    legend: 'Kategori: Ungu = Kebutuhan Resident (Anak) | Oranye = Kebutuhan Rumah Tangga | Hijau Tua = Sisa Stock Akhir'
  },
  'Ringkasan Opname': {
    title: 'RINGKASAN SISA STOCK OPNAME TERKINI',
    subtitle: 'Pantauan cepat sisa stock terakhir seluruh barang kebutuhan Resident dan Rumah Tangga',
    legend: 'Hijau Tua = Stock Aman Tersedia | Merah Muda = Stock Habis (0), Segera Ajukan Pembelian'
  }
};

function getSS() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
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
        return jsonResponse({ ok: true, data: readRoomGIChecks() });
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
      case 'ping':
        return jsonResponse({ ok: true, message: 'Terhubung ke Spreadsheet Nawasena!' });

      case 'addBarangBaru':
      case 'save_inventaris':
        return jsonResponse(handleSaveInventaris(payload.item || payload, payload.customColumns || []));

      case 'deleteBarang':
      case 'delete_inventaris':
        return jsonResponse(handleDeleteInventaris(payload.namaBarang, payload.nomor));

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

      case 'addCekKamar':
      case 'save_room_gi':
        return jsonResponse(handleSaveRoomGI(payload.check || payload, { saveToDrive: payload.saveToDrive === true }));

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

      case 'updateStatusPengajuan':
      case 'update_pengajuan_status':
        return jsonResponse(handleUpdatePengajuanStatus(payload.namaBarang, payload.tanggal, payload.status));

      case 'uploadNota':
      case 'upload_nota':
        return jsonResponse(handleUploadNota(payload.namaBarang, payload.tanggal, payload.fotoNotaBase64 || payload.fotoNota, payload.status));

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

      case 'importDataBatch':
        return jsonResponse(handleImportDataBatch(payload));

      default:
        return jsonResponse({ ok: false, error: 'Aksi tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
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

  if (Array.isArray(payload.rooms)) {
    for (let i = 0; i < payload.rooms.length; i++) {
      const rm = String(payload.rooms[i] || '').trim();
      if (rm) {
        handleAddRoom(rm);
        count++;
      }
    }
  }
  if (Array.isArray(payload.inventaris)) {
    for (let i = 0; i < payload.inventaris.length; i++) {
      const invItem = payload.inventaris[i];
      handleSaveInventaris(invItem, customCols, { skipPostSync: true });
      if (invItem && invItem.namaBarang) touchedItemNames.push(invItem.namaBarang);
      if (invItem && invItem.kelompok && invItem.kelompok !== 'Pelayanan Residen/Klien') {
        handleAddRoom(invItem.kelompok);
      }
      hasInv = true;
      count++;
    }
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

  if (hasInv) {
    const invSheet = ss.getSheetByName('Inventaris Total');
    if (invSheet) formatInventarisSheet(invSheet);
  }
  if (touchedItemNames.length > 0) {
    syncBarangListToHasilPengecekan(touchedItemNames, true);
  }
  if (hasInv || hasRoom) {
    const hasil = ss.getSheetByName('Hasil Pengecekan');
    if (hasil) updateHasilPengecekanFormulas(hasil);
  }
  if (hasOpname) {
    const ringkasan = ss.getSheetByName('Ringkasan Opname');
    if (ringkasan) styleRingkasanOpname(ringkasan);
  }

  let driveResult = {};
  if (hasRoom && payload.saveToDrive !== false) {
    driveResult = saveRoomGICheckReportToDrive(payload.roomChecks, payload.skippedRooms || []);
  }

  return Object.assign({ ok: true, importedCount: count }, driveResult);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Jalankan fungsi ini sekali secara manual di editor Apps Script
 * untuk langsung membuat & merapikan KOP berwarna di seluruh sheet.
 */
function setupSpreadsheet() {
  ensureAllSheetsInitialized();
  const ss = getSS();
  const invSheet = ss.getSheetByName('Inventaris Total');
  if (invSheet) formatInventarisSheet(invSheet);
  const hasilSheet = ss.getSheetByName('Hasil Pengecekan');
  if (hasilSheet) updateHasilPengecekanFormulas(hasilSheet);
  const ringkasanSheet = ss.getSheetByName('Ringkasan Opname');
  if (ringkasanSheet) styleRingkasanOpname(ringkasanSheet);
}

function ensureAllSheetsInitialized() {
  const ss = getSS();

  // 1. Inventaris Total
  let invSheet = ss.getSheetByName('Inventaris Total');
  if (!invSheet) invSheet = ss.insertSheet('Inventaris Total');
  ensureKopAndHeaders(invSheet, BASE_INVENTARIS_HEADERS);

  // 2. Room GI
  let roomSheet = ss.getSheetByName('Room GI');
  if (!roomSheet) roomSheet = ss.insertSheet('Room GI');
  ensureKopAndHeaders(roomSheet, ROOM_GI_HEADERS);

  // 3. Hasil Pengecekan
  let hasilSheet = ss.getSheetByName('Hasil Pengecekan');
  if (!hasilSheet) {
    hasilSheet = ss.insertSheet('Hasil Pengecekan');
    rebuildHasilPengecekanSheet(DEFAULT_ROOMS, ['Kasur Besar', 'Kasur Kecil', 'Bantal', 'Guling', 'Sprei Besar']);
  } else {
    ensureKopOnly(hasilSheet, Math.max(hasilSheet.getLastColumn(), 2));
  }

  // 4. List Pengajuan
  let pengSheet = ss.getSheetByName('List Pengajuan');
  if (!pengSheet) pengSheet = ss.insertSheet('List Pengajuan');
  ensureKopAndHeaders(pengSheet, BASE_PENGAJUAN_HEADERS);

  // 5. Stok Opname & Ringkasan Opname
  let opSheet = ss.getSheetByName('Stok Opname');
  if (!opSheet) opSheet = ss.insertSheet('Stok Opname');
  ensureKopAndHeaders(opSheet, OPNAME_HEADERS);

  let ringkasanSheet = ss.getSheetByName('Ringkasan Opname');
  if (!ringkasanSheet) {
    ringkasanSheet = ss.insertSheet('Ringkasan Opname');
    initDefaultRingkasanOpname(ringkasanSheet);
  } else {
    ensureKopAndHeaders(ringkasanSheet, ['Kategori', 'Nama Barang', 'Sisa Stock Terakhir', 'Tanggal Update']);
  }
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
    // Migrasi aman: sisipkan 4 baris KOP di atas header lama
    sheet.insertRowsBefore(1, 4);
  }
  const numCols = Math.max(sheet.getLastColumn(), defaultHeaders.length);
  applyKopBanner(sheet, numCols);
  if (!sheet.getRange(HEADER_ROW, 1).getValue()) {
    sheet.getRange(HEADER_ROW, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
  }
  styleTableHeaderRow(sheet, numCols);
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
  const cols = Math.max(numCols, 3);
  const meta = SHEET_KOP_META[sheet.getName()] || {
    title: sheet.getName().toUpperCase(),
    subtitle: 'Sistem Pendataan Aset Yayasan Nawasena Arsa Indonesia',
    legend: 'Data tersinkron otomatis dari Aplikasi Sistem Aset'
  };

  const nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm');

  // Unmerge baris 1-4 dulu agar aman saat jumlah kolom bertambah dinamis
  try {
    sheet.getRange(1, 1, 4, sheet.getMaxColumns()).breakApart();
  } catch (e) {}

  // Baris 1: KOP UTAMA
  const r1 = sheet.getRange(1, 1, 1, cols);
  r1.merge();
  sheet.getRange(1, 1).setValue(KOP_MARKER + '   |   ' + meta.title);
  r1.setBackground('#0F3D5E')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(13)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 42);

  // Baris 2: KETERANGAN FUNGSI SHEET
  const r2 = sheet.getRange(2, 1, 1, cols);
  r2.merge();
  sheet.getRange(2, 1).setValue(meta.subtitle);
  r2.setBackground('#D6EAF8')
    .setFontColor('#154360')
    .setFontWeight('bold')
    .setFontStyle('italic')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sheet.setRowHeight(2, 28);

  // Baris 3: LEGENDA WARNA & UPDATE TERAKHIR
  const r3 = sheet.getRange(3, 1, 1, cols);
  r3.merge();
  sheet.getRange(3, 1).setValue(meta.legend + '   •   Update Terakhir: ' + nowStr + ' WIB');
  r3.setBackground('#FEF9E7')
    .setFontColor('#7D6608')
    .setFontWeight('bold')
    .setFontSize(9)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sheet.setRowHeight(3, 24);

  // Baris 4: PEMISAH RAPI
  const r4 = sheet.getRange(4, 1, 1, cols);
  r4.setBackground('#FFFFFF')
    .setBorder(false, false, true, false, false, false, '#0F3D5E', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(4, 10);
}

function styleTableHeaderRow(sheet, numCols) {
  const cols = Math.max(numCols, 1);
  const range = sheet.getRange(HEADER_ROW, 1, 1, cols);
  range
    .setBackground('#1A5276')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, '#0F3D5E', SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(HEADER_ROW, 36);
  sheet.setFrozenRows(HEADER_ROW);

  // Lebar kolom minimal yang nyaman dibaca
  for (let c = 1; c <= cols; c++) {
    if (sheet.getColumnWidth(c) < 120) {
      sheet.setColumnWidth(c, 130);
    }
  }
}

// ============================================================================
// MENU 1: INVENTARIS TOTAL & KOLOM DINAMIS
// ============================================================================

function handleAddCustomColumn(col) {
  const ss = getSS();
  const sheetName = col.target === 'pengajuan' ? 'List Pengajuan' : 'Inventaris Total';
  const sheet = ss.getSheetByName(sheetName);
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

function handleSaveInventaris(item, customColumns, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const sheet = ss.getSheetByName('Inventaris Total');

  let headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  if (item.kelompok && headers.indexOf('Kelompok') === -1) {
    sheet.getRange(HEADER_ROW, headers.length + 1).setValue('Kelompok');
    headers.push('Kelompok');
  }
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
  const totalStock = Number(item.baik || 0) + Number(item.kurang || 0) + Number(item.buruk || 0);
  const rowValues = headers.map(h => {
    switch (h) {
      case 'Nomor': return Number(item.nomor || 1);
      case 'Kelompok': return item.kelompok || 'Pelayanan Residen/Klien';
      case 'Inspection Date': return inspDate;
      case 'Nama Barang': return item.namaBarang || '';
      case 'Stock': return Number(item.stock || 0);
      case 'Tanggal Masuk': return item.tanggalMasuk || '';
      case 'In': return Number(item.qtyIn || 0);
      case 'Tanggal Keluar': return item.tanggalKeluar || '';
      case 'Out': return Number(item.qtyOut || 0);
      case 'Baik': return Number(item.baik || 0);
      case 'Kurang': return Number(item.kurang || 0);
      case 'Buruk': return Number(item.buruk || 0);
      case 'Total Stock': return totalStock;
      default:
        const matched = (customColumns || []).find(c => c.label === h);
        return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
    }
  });

  const idxNo = headers.indexOf('Nomor');
  const idxKel = headers.indexOf('Kelompok');
  const idxInsp = headers.indexOf('Inspection Date');
  const idxNama = headers.indexOf('Nama Barang') !== -1 ? headers.indexOf('Nama Barang') : 2;
  const lastRow = sheet.getLastRow();
  let targetRow = -1;
  let assignedNomor = Number(item.nomor || 0);
  const targetNama = String(item.namaBarang || '').trim().toLowerCase();
  const targetKel = String(item.kelompok || 'Pelayanan Residen/Klien').trim().toLowerCase();
  const targetDate = formatSheetDateCell(inspDate);
  const allowOverwrite = item._overwriteExisting === true;

  if (lastRow >= DATA_START_ROW) {
    const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues();
    let maxNo = 0;
    let collided = false;
    for (let i = 0; i < data.length; i++) {
      const n = idxNo >= 0 ? Number(data[i][idxNo] || 0) : 0;
      if (n > maxNo) maxNo = n;
      if (assignedNomor > 0 && n === assignedNomor) collided = true;

      if (allowOverwrite && targetRow === -1) {
        const rowNama = String(data[i][idxNama] || '').trim().toLowerCase();
        const rowKel = idxKel >= 0 ? String(data[i][idxKel] || 'Pelayanan Residen/Klien').trim().toLowerCase() : targetKel;
        const rowDate = idxInsp >= 0 ? formatSheetDateCell(data[i][idxInsp]) : targetDate;
        if (rowNama && rowNama === targetNama && rowKel === targetKel && rowDate === targetDate) {
          targetRow = i + DATA_START_ROW;
          if (idxNo >= 0 && data[i][idxNo]) assignedNomor = Number(data[i][idxNo]);
        }
      }
    }
    if (targetRow === -1 && (assignedNomor <= 0 || collided)) {
      assignedNomor = maxNo + 1;
    }
  }
  if (!assignedNomor) assignedNomor = Math.max(lastRow - DATA_START_ROW + 2, 1);
  if (idxNo >= 0) rowValues[idxNo] = assignedNomor;
  if (targetRow === -1) targetRow = Math.max(lastRow + 1, DATA_START_ROW);

  sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);
  if (!skipPostSync) {
    formatInventarisSheet(sheet);
    if (item.kelompok && item.kelompok !== 'Pelayanan Residen/Klien') {
      handleAddRoom(item.kelompok);
    }
    syncBarangToHasilPengecekan(item.namaBarang);
  }

  return { ok: true, row: targetRow, nomor: assignedNomor };
}

function handleDeleteInventaris(namaBarang, nomor) {
  const ss = getSS();
  const sheet = ss.getSheetByName('Inventaris Total');
  const lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return { ok: true };
  const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, 3).getValues();
  for (let i = data.length - 1; i >= 0; i--) {
    if (Number(data[i][0]) === Number(nomor) || String(data[i][2]).toLowerCase() === String(namaBarang).toLowerCase()) {
      sheet.deleteRow(i + DATA_START_ROW);
    }
  }
  formatInventarisSheet(sheet);
  return { ok: true };
}

function formatInventarisSheet(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), BASE_INVENTARIS_HEADERS.length);
  applyKopBanner(sheet, lastCol);
  styleTableHeaderRow(sheet, lastCol);
  if (lastRow < DATA_START_ROW) return;

  const headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const values = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, lastCol).getValues();

  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxStock = headers.indexOf('Stock') + 1;
  const idxBaik = headers.indexOf('Baik') + 1;
  const idxKurang = headers.indexOf('Kurang') + 1;
  const idxBuruk = headers.indexOf('Buruk') + 1;
  const idxTotal = headers.indexOf('Total Stock') + 1;

  for (let r = 0; r < values.length; r++) {
    const rowNum = r + DATA_START_ROW;
    const stockVal = Number(values[r][idxStock - 1] || 0);
    const baikVal = Number(values[r][idxBaik - 1] || 0);
    const burukVal = Number(values[r][idxBuruk - 1] || 0);
    const totalVal = Number(values[r][idxTotal - 1] || 0);
    const isAlert = stockVal === 0 || totalVal === 0 || (burukVal > 0 && burukVal >= baikVal);

    const rowRange = sheet.getRange(rowNum, 1, 1, lastCol);
    rowRange.setVerticalAlignment('middle').setFontColor('#0F172A').setFontWeight('normal');
    rowRange.setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    const zebraBg = r % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    rowRange.setBackground(isAlert ? '#FADBD8' : zebraBg);

    if (!isAlert) {
      if (idxNama > 0) sheet.getRange(rowNum, idxNama).setBackground('#AED6F1').setFontWeight('bold');
      if (idxStock > 0) sheet.getRange(rowNum, idxStock).setBackground('#FEF9E7').setFontWeight('bold');
      if (idxBaik > 0) sheet.getRange(rowNum, idxBaik).setBackground('#A9DFBF');
      if (idxKurang > 0) sheet.getRange(rowNum, idxKurang).setBackground('#FAD7A0');
      if (idxBuruk > 0) sheet.getRange(rowNum, idxBuruk).setBackground('#F5B7B1');
    }
    if (idxTotal > 0) {
      sheet.getRange(rowNum, idxTotal)
        .setBackground(isAlert ? '#C0392B' : '#1E8449')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    }

    headers.forEach((h, cIdx) => {
      const cell = sheet.getRange(rowNum, cIdx + 1);
      if (['Nomor', 'Stock', 'In', 'Out', 'Baik', 'Kurang', 'Buruk', 'Total Stock'].indexOf(h) !== -1) {
        cell.setHorizontalAlignment('right').setNumberFormat('#,##0');
      } else if (h.toLowerCase().indexOf('tanggal') !== -1 || h.toLowerCase().indexOf('date') !== -1) {
        cell.setHorizontalAlignment('center');
      } else {
        cell.setHorizontalAlignment('left');
      }
    });
    sheet.setRowHeight(rowNum, 28);
  }
}

// ============================================================================
// MENU 2 & 3: ROOM GI & HASIL PENGECEKAN INVENTARIS
// ============================================================================

function handleAddRoom(roomName) {
  const ss = getSS();
  const hasil = ss.getSheetByName('Hasil Pengecekan');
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
  if (rooms.indexOf(roomName) === -1) {
    rooms.push(roomName);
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

  const hasil = ss.getSheetByName('Hasil Pengecekan');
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

  const roomSheet = ss.getSheetByName('Room GI');
  if (roomSheet && roomSheet.getLastRow() >= DATA_START_ROW) {
    const colA = roomSheet.getRange(DATA_START_ROW, 1, roomSheet.getLastRow() - DATA_START_ROW + 1, 1).getValues();
    for (let r = 0; r < colA.length; r++) {
      if (String(colA[r][0] || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
        roomSheet.getRange(DATA_START_ROW + r, 1).setValue(cleanNew);
      }
    }
  }

  const invSheet = ss.getSheetByName('Inventaris Total');
  if (invSheet && invSheet.getLastRow() >= DATA_START_ROW) {
    const headers = invSheet.getRange(HEADER_ROW, 1, 1, invSheet.getLastColumn()).getValues()[0].map(String);
    const idxKel = headers.indexOf('Kelompok') + 1;
    if (idxKel > 0) {
      const colK = invSheet.getRange(DATA_START_ROW, idxKel, invSheet.getLastRow() - DATA_START_ROW + 1, 1).getValues();
      for (let r = 0; r < colK.length; r++) {
        if (String(colK[r][0] || '').trim().toLowerCase() === cleanOld.toLowerCase()) {
          invSheet.getRange(DATA_START_ROW + r, idxKel).setValue(cleanNew);
        }
      }
    }
  }

  return { ok: true };
}

function handleDeleteRoom(roomName) {
  const target = String(roomName || '').trim().toLowerCase();
  if (!target) return { ok: false, error: 'Nama ruangan kosong' };
  const ss = getSS();

  const hasil = ss.getSheetByName('Hasil Pengecekan');
  if (hasil && hasil.getLastRow() >= DATA_START_ROW) {
    const lastRow = hasil.getLastRow();
    const lastCol = Math.max(hasil.getLastColumn(), 2);
    const oldData = hasil.getRange(HEADER_ROW, 1, lastRow - HEADER_ROW + 1, lastCol).getValues();
    const headers = oldData[0] || ['Ruangan'];
    const itemCols = headers.slice(1).filter(Boolean);
    const rooms = [];
    for (let r = 1; r < oldData.length; r++) {
      const val = String(oldData[r][0] || '').trim();
      if (val === 'TOTAL HASIL CEK') break;
      if (val && val.toLowerCase() !== target) rooms.push(val);
    }
    rebuildHasilPengecekanSheet(rooms, itemCols, oldData);
  }

  return { ok: true };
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
  const hasil = ss.getSheetByName('Hasil Pengecekan');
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
  const sheet = ss.getSheetByName('Hasil Pengecekan');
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

  const invSheet = getSS().getSheetByName('Inventaris Total');
  const invMap = {};
  if (invSheet && invSheet.getLastRow() >= DATA_START_ROW) {
    const invLastCol = Math.max(invSheet.getLastColumn(), 3);
    const invHeaders = invSheet.getRange(HEADER_ROW, 1, 1, invLastCol).getValues()[0].map(h => String(h || '').trim());
    const idxInvKel = invHeaders.indexOf('Kelompok');
    const idxInvNama = invHeaders.indexOf('Nama Barang') !== -1 ? invHeaders.indexOf('Nama Barang') : 2;
    const idxInvTotal = invHeaders.indexOf('Total Stock');
    const idxInvStock = invHeaders.indexOf('Stock');
    const invRows = invSheet.getRange(DATA_START_ROW, 1, invSheet.getLastRow() - DATA_START_ROW + 1, invLastCol).getValues();
    const latestPerGroupItem = {};
    invRows.forEach(r => {
      const nama = String(r[idxInvNama] || '').trim();
      if (nama) {
        const kel = idxInvKel >= 0 ? String(r[idxInvKel] || '__umum__').trim().toLowerCase() : '__umum__';
        const val = idxInvTotal >= 0 ? Number(r[idxInvTotal] || 0) : (idxInvStock >= 0 ? Number(r[idxInvStock] || 0) : 0);
        latestPerGroupItem[kel + '||' + nama.toLowerCase()] = { namaLower: nama.toLowerCase(), val: val };
      }
    });
    Object.keys(latestPerGroupItem).forEach(k => {
      const entry = latestPerGroupItem[k];
      invMap[entry.namaLower] = (invMap[entry.namaLower] || 0) + entry.val;
    });
  }

  for (let r = DATA_START_ROW; r < totalRowIdx; r++) {
    const bg = (r - DATA_START_ROW) % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    sheet.getRange(r, 1, 1, lastCol)
      .setBackground(bg)
      .setFontColor('#0F172A')
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 1).setBackground('#EBF5FB').setFontWeight('bold').setHorizontalAlignment('left');
    if (lastCol > 1) {
      sheet.getRange(r, 2, 1, lastCol - 1).setHorizontalAlignment('center').setNumberFormat('#,##0');
    }
    sheet.setRowHeight(r, 26);
  }

  const headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  for (let c = 2; c <= lastCol; c++) {
    const colLetter = columnToLetter(c);
    const itemName = String(headers[c - 1] || '');
    const invVal = invMap[itemName.toLowerCase()];

    sheet.getRange(totalRowIdx, c)
      .setFormula('=SUM(' + colLetter + DATA_START_ROW + ':' + colLetter + (totalRowIdx - 1) + ')');

    if (invVal !== undefined) {
      sheet.getRange(invAwalRowIdx, c).setValue(invVal);
    } else if (!sheet.getRange(invAwalRowIdx, c).getValue()) {
      sheet.getRange(invAwalRowIdx, c).setValue(0);
    }

    sheet.getRange(selisihRowIdx, c)
      .setFormula('=' + colLetter + totalRowIdx + '-' + colLetter + invAwalRowIdx);

    sheet.getRange(statusRowIdx, c)
      .setFormula('=IF(' + colLetter + selisihRowIdx + '=0,"pas",IF(' + colLetter + selisihRowIdx + '>0,"menambah","mengurang"))');
  }

  sheet.getRange(totalRowIdx, 1, 1, lastCol)
    .setBackground('#1E8449').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(invAwalRowIdx, 1, 1, lastCol)
    .setBackground('#2E86C1').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(selisihRowIdx, 1, 1, lastCol)
    .setBackground('#F4D03F').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center')
    .setNumberFormat('+#,##0;-#,##0;0');

  SpreadsheetApp.flush();
  for (let c = 2; c <= lastCol; c++) {
    const st = String(sheet.getRange(statusRowIdx, c).getValue() || 'pas');
    const cell = sheet.getRange(statusRowIdx, c).setFontWeight('bold').setHorizontalAlignment('center');
    if (st === 'pas') cell.setBackground('#A9DFBF').setFontColor('#145A32');
    else if (st === 'menambah') cell.setBackground('#AED6F1').setFontColor('#1B4F72');
    else cell.setBackground('#F4D03F').setFontColor('#922B21');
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

function handleSaveRoomGI(check, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const sheet = ss.getSheetByName('Room GI');
  const hasil = ss.getSheetByName('Hasil Pengecekan');

  if (!skipPostSync) {
    applyKopBanner(sheet, ROOM_GI_HEADERS.length);
    styleTableHeaderRow(sheet, ROOM_GI_HEADERS.length);
  }
  handleAddRoom(check.kamar);

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const checkDate = check.tanggal || check.periode || todayStr;
  const checkPeriode = check.periode || checkDate;
  const items = check.items || [];
  const startRow = Math.max(sheet.getLastRow() + 1, DATA_START_ROW);
  const rows = items.map(it => [
    check.kamar,
    it.barang,
    Number(it.jumlahMentah || 0),
    Number(it.jumlahPasti || 0),
    Number(it.baik !== undefined ? it.baik : it.jumlahPasti || 0),
    Number(it.kurang || 0),
    Number(it.buruk || 0),
    check.keteranganKamar || '',
    checkPeriode,
    check.petugas || '',
    check.bersih || 'Ya',
    check.rapi || 'Ya',
    check.dilarang || 'Tidak Ada',
    checkDate
  ]);

  if (rows.length > 0) {
    sheet.getRange(startRow, 1, rows.length, ROOM_GI_HEADERS.length).setValues(rows);
    for (let i = 0; i < rows.length; i++) {
      const r = startRow + i;
      const zebra = r % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      sheet.getRange(r, 1, 1, ROOM_GI_HEADERS.length).setBackground(zebra)
        .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
      sheet.getRange(r, 1).setBackground('#AED6F1').setFontWeight('bold');
      sheet.getRange(r, 3).setBackground('#FEF9E7').setHorizontalAlignment('right').setNumberFormat('#,##0');
      sheet.getRange(r, 4).setBackground('#D4EFDF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('#,##0');
      sheet.getRange(r, 5).setBackground('#A9DFBF').setHorizontalAlignment('right').setNumberFormat('#,##0');
      sheet.getRange(r, 6).setBackground('#F9E79F').setHorizontalAlignment('right').setNumberFormat('#,##0');
      sheet.getRange(r, 7).setBackground('#F5B7B1').setHorizontalAlignment('right').setNumberFormat('#,##0');
      sheet.getRange(r, 9).setHorizontalAlignment('center');
      sheet.getRange(r, 14).setHorizontalAlignment('center');
      sheet.setRowHeight(r, 26);
    }
  }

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
          hasil.getRange(roomRow, cIdx).setValue(Number(it.jumlahPasti || 0));
        }
      });
    }
  }
  if (!skipPostSync) {
    updateHasilPengecekanFormulas(hasil);
  }

  let driveResult = {};
  if (options && options.saveToDrive) {
    driveResult = saveRoomGICheckReportToDrive([check], []);
  }

  return Object.assign({ ok: true }, driveResult);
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
  const folderName = 'Laporan Cek Kamar (Room GI)';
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
        const baik = Number(it.baik !== undefined ? it.baik : it.jumlahPasti || 0);
        const sedang = Number(it.kurang || 0);
        const buruk = Number(it.buruk || 0);
        const total = baik + sedang + buruk;
        const prev = Number(it.jumlahMentah || 0);
        return '<tr>' +
          '<td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td style="font-weight:bold;">' + escapeHtmlSafe(it.barang) + '</td>' +
          '<td style="text-align:right;">' + baik + '</td>' +
          '<td style="text-align:right;">' + sedang + '</td>' +
          '<td style="text-align:right;">' + buruk + '</td>' +
          '<td style="text-align:right;font-weight:bold;background:#F3E8FF;">' + total + '</td>' +
          '<td style="text-align:right;color:#475569;">' + prev + '</td>' +
        '</tr>';
      }).join('');

      return '<div style="margin-top:16px;page-break-inside:avoid;">' +
        '<div style="background:#661278;color:#FFFFFF;padding:8px 12px;font-weight:bold;font-size:13px;border-radius:6px 6px 0 0;">' +
          escapeHtmlSafe(chk.kamar) +
          ' <span style="font-weight:normal;font-size:11px;">(Bersih: ' + escapeHtmlSafe(chk.bersih || 'Ya') +
          ' | Rapi: ' + escapeHtmlSafe(chk.rapi || 'Ya') +
          ' | Barang Dilarang: ' + escapeHtmlSafe(chk.dilarang || 'Tidak Ada') + ')</span>' +
        '</div>' +
        (chk.keteranganKamar
          ? '<div style="background:#F8FAFC;border:1px solid #CBD5E1;border-top:none;padding:6px 12px;font-size:11px;color:#334155;">Catatan: ' + escapeHtmlSafe(chk.keteranganKamar) + '</div>'
          : '') +
        '<table style="width:100%;border-collapse:collapse;font-size:11px;" border="1" cellpadding="5" cellspacing="0">' +
          '<thead>' +
            '<tr style="background:#E2E8F0;color:#0F172A;">' +
              '<th style="width:32px;">No</th>' +
              '<th style="text-align:left;">Nama Aset</th>' +
              '<th style="width:55px;">Baik</th>' +
              '<th style="width:55px;">Sedang</th>' +
              '<th style="width:55px;">Buruk</th>' +
              '<th style="width:65px;">Total</th>' +
              '<th style="width:75px;">Sebelumnya</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="7" style="text-align:center;">Tidak ada data barang</td></tr>') + '</tbody>' +
        '</table>' +
      '</div>';
    }).join('');

    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
      'body{font-family:Arial,sans-serif;color:#0F172A;margin:20px;font-size:12px;}' +
      'table,th,td{border:1px solid #CBD5E1;}' +
      '</style></head><body>' +
      '<div style="border-bottom:3px solid #661278;padding-bottom:10px;margin-bottom:12px;">' +
        '<div style="font-size:16px;font-weight:bold;color:#661278;">YAYASAN NAWASENA ARSA INDONESIA</div>' +
        '<div style="font-size:13px;font-weight:bold;color:#1E293B;margin-top:2px;">LAPORAN HASIL CEK KAMAR HARIAN (ROOM GI)</div>' +
        '<div style="font-size:11px;color:#475569;margin-top:4px;">' +
          'Tanggal Cek: <b>' + escapeHtmlSafe(tgl) + '</b> &nbsp;|&nbsp; ' +
          'Nama Petugas: <b>' + escapeHtmlSafe(petugas) + '</b> &nbsp;|&nbsp; ' +
          'Kamar Dicek: <b>' + list.length + '</b>' +
          (skippedList.length > 0 ? ' &nbsp;|&nbsp; Dilewati: <b>' + escapeHtmlSafe(skippedList.join(', ')) + '</b>' : '') +
          ' &nbsp;|&nbsp; Disimpan: ' + escapeHtmlSafe(nowFormatted) + ' WIB' +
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
// MENU 4: PENGAJUAN & URUTAN FOTO DRIVE: 01_Barang, 02_Shopee, 03_Nota
// ============================================================================

function getOrCreatePengajuanSubfolder(namaBarang, tanggal) {
  const parentFolder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const safeName = (tanggal || 'Pengajuan') + ' - ' + String(namaBarang || 'Barang').replace(/[\\\\/:*?"<>|]/g, '_');
  const folders = parentFolder.getFoldersByName(safeName);
  if (folders.hasNext()) return folders.next();
  return parentFolder.createFolder(safeName);
}

function uploadOrderedPhotoToDrive(dataUrl, orderedPrefix, namaBarang, tanggal) {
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

  const cleanItem = String(namaBarang || 'Barang').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = orderedPrefix + '_' + cleanItem + '_' + (tanggal || Date.now()) + '.jpg';

  const targetFolder = getOrCreatePengajuanSubfolder(namaBarang, tanggal);
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const file = targetFolder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function handleSavePengajuan(item, customColumns) {
  const ss = getSS();
  const sheet = ss.getSheetByName('List Pengajuan');

  let headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
  (customColumns || []).forEach(c => {
    if (c.target === 'pengajuan' && headers.indexOf(c.label) === -1) {
      sheet.getRange(HEADER_ROW, headers.length + 1).setValue(c.label);
      headers.push(c.label);
    }
  });
  applyKopBanner(sheet, headers.length);
  styleTableHeaderRow(sheet, headers.length);

  const tgl = item.tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const url01Barang = uploadOrderedPhotoToDrive(item.fotoBarangBase64 || item.fotoBarang, '01_BARANG', item.namaBarang, tgl);
  const url02Shopee = uploadOrderedPhotoToDrive(item.fotoShopeeBase64 || item.fotoShopee, '02_SHOPEE', item.namaBarang, tgl);
  const url03Nota = uploadOrderedPhotoToDrive(item.fotoNotaBase64 || item.fotoNota, '03_NOTA', item.namaBarang, tgl);
  const jumlahHarga = Number(item.jumlah || 0) * Number(item.estimasiHarga || 0);

  const rowValues = headers.map(h => {
    switch (h) {
      case 'Tanggal': return tgl;
      case 'Nama Barang': return item.namaBarang || '';
      case 'Jumlah': return Number(item.jumlah || 0);
      case 'Estimasi Harga': return Number(item.estimasiHarga || 0);
      case 'Jumlah Harga': return jumlahHarga;
      case 'Description': return item.description || '';
      case '01_Foto_Barang': return url01Barang;
      case '02_Foto_Shopee': return url02Shopee;
      case '03_Foto_Nota': return url03Nota;
      case 'Status': return item.status || 'PENGAJUAN';
      default:
        const matched = (customColumns || []).find(c => c.label === h);
        return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
    }
  });

  const newRow = Math.max(sheet.getLastRow() + 1, DATA_START_ROW);
  sheet.getRange(newRow, 1, 1, headers.length).setValues([rowValues]);
  formatPengajuanRow(sheet, newRow, headers, item.status || 'PENGAJUAN');

  return {
    ok: true,
    fotoBarangUrl: url01Barang,
    fotoShopeeUrl: url02Shopee,
    fotoNotaUrl: url03Nota
  };
}

function handleUploadNota(namaBarang, tanggal, fotoNota, status) {
  const ss = getSS();
  const sheet = ss.getSheetByName('List Pengajuan');
  const lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return { ok: false, error: 'Data pengajuan kosong' };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxNota = headers.indexOf('03_Foto_Nota') + 1;
  const idxStatus = headers.indexOf('Status') + 1;

  const tgl = tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  const url03Nota = uploadOrderedPhotoToDrive(fotoNota, '03_NOTA', namaBarang, tgl);

  const data = sheet.getRange(DATA_START_ROW, idxNama, lastRow - DATA_START_ROW + 1, 1).getValues();
  for (let i = data.length - 1; i >= 0; i--) {
    if (String(data[i][0]).toLowerCase() === String(namaBarang).toLowerCase()) {
      const r = i + DATA_START_ROW;
      if (idxNota > 0) sheet.getRange(r, idxNota).setValue(url03Nota);
      if (idxStatus > 0 && status) sheet.getRange(r, idxStatus).setValue(status);
      formatPengajuanRow(sheet, r, headers, status || 'SELESAI');
      break;
    }
  }
  return { ok: true, fotoNotaUrl: url03Nota };
}

function handleUpdatePengajuanStatus(namaBarang, tanggal, status) {
  const ss = getSS();
  const sheet = ss.getSheetByName('List Pengajuan');
  const lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return { ok: false, error: 'Data kosong' };
  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxStatus = headers.indexOf('Status') + 1;
  const data = sheet.getRange(DATA_START_ROW, idxNama, lastRow - DATA_START_ROW + 1, 1).getValues();
  for (let i = data.length - 1; i >= 0; i--) {
    if (String(data[i][0]).toLowerCase() === String(namaBarang).toLowerCase()) {
      const r = i + DATA_START_ROW;
      sheet.getRange(r, idxStatus).setValue(status);
      formatPengajuanRow(sheet, r, headers, status);
      break;
    }
  }
  return { ok: true };
}

function formatPengajuanRow(sheet, rowNum, headers, status) {
  const zebra = rowNum % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
  sheet.getRange(rowNum, 1, 1, headers.length).setBackground(zebra)
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

  const idxTgl = headers.indexOf('Tanggal') + 1;
  const idxNama = headers.indexOf('Nama Barang') + 1;
  const idxJumlah = headers.indexOf('Jumlah') + 1;
  const idxHarga = headers.indexOf('Estimasi Harga') + 1;
  const idxTotal = headers.indexOf('Jumlah Harga') + 1;
  const idxStatus = headers.indexOf('Status') + 1;

  if (idxTgl > 0) sheet.getRange(rowNum, idxTgl).setHorizontalAlignment('center');
  if (idxNama > 0) sheet.getRange(rowNum, idxNama).setBackground('#AED6F1').setFontWeight('bold');
  if (idxJumlah > 0) sheet.getRange(rowNum, idxJumlah).setBackground('#FEF9E7').setHorizontalAlignment('right').setNumberFormat('#,##0');
  if (idxHarga > 0) sheet.getRange(rowNum, idxHarga).setHorizontalAlignment('right').setNumberFormat('"Rp "#,##0');
  if (idxTotal > 0) sheet.getRange(rowNum, idxTotal).setBackground('#A9DFBF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('"Rp "#,##0');
  if (idxStatus > 0) {
    const bg = status === 'SELESAI' ? '#A9DFBF' : (status === 'ACC' ? '#AED6F1' : '#FAD7A0');
    sheet.getRange(rowNum, idxStatus).setBackground(bg).setFontWeight('bold').setHorizontalAlignment('center');
  }
  sheet.setRowHeight(rowNum, 28);
}

// ============================================================================
// MENU 5: STOK OPNAME HARIAN (RESIDENT & RUMAH TANGGA)
// ============================================================================

function initDefaultRingkasanOpname(sheet) {
  const headers = ['Kategori', 'Nama Barang', 'Stok Akhir', 'Tanggal Update'];
  applyKopBanner(sheet, headers.length);
  sheet.getRange(HEADER_ROW, 1, 1, 4).setValues([headers]);
  styleTableHeaderRow(sheet, 4);
  const defaults = [
    ['RESIDENT', 'Sabun Mandi', 0, '-'],
    ['RESIDENT', 'Shampoo', 0, '-'],
    ['RESIDENT', 'Sikat Gigi', 0, '-'],
    ['RUMAH TANGGA', 'Sabun Cuci Baju', 0, '-'],
    ['RUMAH TANGGA', 'Sabun Cuci Piring', 0, '-'],
    ['RUMAH TANGGA', 'Wipol', 0, '-'],
    ['RUMAH TANGGA', 'Sabun Tangan', 0, '-'],
    ['RUMAH TANGGA', 'Pasta Gigi', 0, '-'],
    ['RUMAH TANGGA', 'Antiseptik', 0, '-']
  ];
  sheet.getRange(DATA_START_ROW, 1, defaults.length, 4).setValues(defaults);
  styleRingkasanOpname(sheet);
}

function styleRingkasanOpname(sheet) {
  const lastRow = sheet.getLastRow();
  applyKopBanner(sheet, 4);
  styleTableHeaderRow(sheet, 4);
  if (lastRow < DATA_START_ROW) return;
  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    const kat = String(sheet.getRange(r, 1).getValue() || '');
    const sisa = Number(sheet.getRange(r, 3).getValue() || 0);
    sheet.getRange(r, 1, 1, 4).setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(r, 1).setBackground(kat === 'RESIDENT' ? '#D2B4DE' : '#FAD7A0').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(r, 2).setBackground('#EBF5FB').setFontWeight('bold');
    sheet.getRange(r, 3).setBackground(sisa <= 0 ? '#FADBD8' : '#1E8449').setFontColor(sisa <= 0 ? '#922B21' : '#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('#,##0');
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
  const opSheet = ss.getSheetByName('Stok Opname');
  if (opSheet && opSheet.getLastRow() >= DATA_START_ROW) {
    const data = opSheet.getRange(DATA_START_ROW, 1, opSheet.getLastRow() - DATA_START_ROW + 1, 2).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(group) && String(data[i][1]).trim().toLowerCase() === cleanOld) {
        opSheet.getRange(DATA_START_ROW + i, 2).setValue(cleanNew);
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
  const opSheet = ss.getSheetByName('Stok Opname');
  const ringkasan = ss.getSheetByName('Ringkasan Opname');

  const group = entry.group || 'RESIDENT';
  const barang = entry.kategori || 'Sabun Mandi';
  handleAddOpnameItem(group, barang, skipRingkasanStyle);

  if (!skipRingkasanStyle) {
    applyKopBanner(opSheet, OPNAME_HEADERS.length);
    styleTableHeaderRow(opSheet, OPNAME_HEADERS.length);
  }

  let prevTotal = 0;
  let ringRow = -1;
  const ringLastRow = ringkasan.getLastRow();
  if (ringLastRow >= DATA_START_ROW) {
    const rData = ringkasan.getRange(DATA_START_ROW, 1, ringLastRow - DATA_START_ROW + 1, 3).getValues();
    for (let i = 0; i < rData.length; i++) {
      if (String(rData[i][0]) === String(group) && String(rData[i][1]).toLowerCase() === String(barang).toLowerCase()) {
        prevTotal = Number(rData[i][2] || 0);
        ringRow = i + DATA_START_ROW;
        break;
      }
    }
  }
  if (entry.useCustomBase === true && entry.totalSebelumnya !== undefined) {
    prevTotal = Number(entry.totalSebelumnya || 0);
  }

  const jumlah = Number(entry.jumlah || 0);
  const stock = Number(entry.stock || 0);
  const newTotal = Math.max(0, prevTotal - jumlah + stock);
  const tgl = entry.tanggal || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  const targetRow = Math.max(opSheet.getLastRow() + 1, DATA_START_ROW);
  opSheet.getRange(targetRow, 1, 1, 8).setValues([[
    group,
    barang,
    tgl,
    entry.namaPJ || '',
    entry.keteranganSTP || '',
    jumlah,
    stock,
    newTotal
  ]]);

  const zebra = targetRow % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
  opSheet.getRange(targetRow, 1, 1, 8).setBackground(zebra)
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
  opSheet.getRange(targetRow, 1).setBackground(group === 'RESIDENT' ? '#D2B4DE' : '#FAD7A0').setFontWeight('bold').setHorizontalAlignment('center');
  opSheet.getRange(targetRow, 2).setBackground('#AED6F1').setFontWeight('bold');
  opSheet.getRange(targetRow, 3).setHorizontalAlignment('center');
  opSheet.getRange(targetRow, 6).setBackground('#F9E79F').setHorizontalAlignment('right').setNumberFormat('#,##0');
  opSheet.getRange(targetRow, 7).setBackground('#FEF9E7').setHorizontalAlignment('right').setNumberFormat('#,##0');
  opSheet.getRange(targetRow, 8)
    .setBackground(newTotal <= 0 ? '#FADBD8' : '#1E8449')
    .setFontColor(newTotal <= 0 ? '#922B21' : '#FFFFFF')
    .setFontWeight('bold')
    .setHorizontalAlignment('right')
    .setNumberFormat('#,##0');
  opSheet.setRowHeight(targetRow, 26);

  if (ringRow !== -1) {
    ringkasan.getRange(ringRow, 3, 1, 2).setValues([[newTotal, tgl]]);
    if (!skipRingkasanStyle) styleRingkasanOpname(ringkasan);
  }

  return { ok: true, totalKeseluruhan: newTotal };
}

function formatSheetDateCell(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

/**
 * Trigger otomatis saat admin/staff mengetik atau menambah barang
 * secara manual langsung di Google Spreadsheet (agar tetap terhubung ke aplikasi).
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    const sheet = e.range.getSheet();
    const sheetName = sheet.getName();
    const row = e.range.getRow();
    if (row < DATA_START_ROW) return;

    if (sheetName === 'Inventaris Total') {
      const lastCol = Math.max(sheet.getLastColumn(), BASE_INVENTARIS_HEADERS.length);
      const headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0].map(String);
      const idxNo = headers.indexOf('Nomor') + 1;
      const idxNama = headers.indexOf('Nama Barang') + 1;
      const idxBaik = headers.indexOf('Baik') + 1;
      const idxKurang = headers.indexOf('Kurang') + 1;
      const idxBuruk = headers.indexOf('Buruk') + 1;
      const idxTotal = headers.indexOf('Total Stock') + 1;

      const namaBarang = idxNama > 0 ? String(sheet.getRange(row, idxNama).getValue() || '').trim() : '';
      if (!namaBarang) return;

      if (idxNo > 0 && !sheet.getRange(row, idxNo).getValue()) {
        sheet.getRange(row, idxNo).setValue(row - DATA_START_ROW + 1);
      }

      const baik = idxBaik > 0 ? Number(sheet.getRange(row, idxBaik).getValue() || 0) : 0;
      const kurang = idxKurang > 0 ? Number(sheet.getRange(row, idxKurang).getValue() || 0) : 0;
      const buruk = idxBuruk > 0 ? Number(sheet.getRange(row, idxBuruk).getValue() || 0) : 0;
      if (idxTotal > 0) {
        sheet.getRange(row, idxTotal).setValue(baik + kurang + buruk);
      }

      formatInventarisSheet(sheet);
      syncBarangToHasilPengecekan(namaBarang);
    } else if (sheetName === 'Room GI') {
      const kamarVal = String(sheet.getRange(row, 1).getValue() || '').trim();
      const barangVal = String(sheet.getRange(row, 2).getValue() || '').trim();
      if (kamarVal) handleAddRoom(kamarVal);
      if (barangVal) syncBarangToHasilPengecekan(barangVal);
    } else if (sheetName === 'Ringkasan Opname') {
      styleRingkasanOpname(sheet);
    }
  } catch (err) {
    // Abaikan error ringan pada simple trigger
  }
}

function readAllStateFromSpreadsheet() {
  const ss = getSS();
  const invSheet = ss.getSheetByName('Inventaris Total');
  const inventaris = [];
  const customColumns = [];
  if (invSheet && invSheet.getLastRow() >= HEADER_ROW) {
    const lastCol = invSheet.getLastColumn();
    const headers = invSheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());
    const customHeaders = [];
    headers.forEach((h, hIdx) => {
      if (BASE_INVENTARIS_HEADERS.indexOf(h) === -1 && h && h.toLowerCase() !== 'kelompok') {
        const colDef = { id: 'col_' + h.toLowerCase().replace(/\\W+/g, '_'), label: String(h), target: 'inventaris' };
        customColumns.push(colDef);
        customHeaders.push({ idx: hIdx, id: colDef.id });
      }
    });

    const idxNo = headers.indexOf('Nomor');
    const idxKelompok = headers.indexOf('Kelompok');
    const idxInsp = headers.indexOf('Inspection Date');
    const idxNama = headers.indexOf('Nama Barang') !== -1 ? headers.indexOf('Nama Barang') : 2;
    const idxStock = headers.indexOf('Stock');
    const idxTglMasuk = headers.indexOf('Tanggal Masuk');
    const idxIn = headers.indexOf('In');
    const idxTglKeluar = headers.indexOf('Tanggal Keluar');
    const idxOut = headers.indexOf('Out');
    const idxBaik = headers.indexOf('Baik');
    const idxKurang = headers.indexOf('Kurang');
    const idxBuruk = headers.indexOf('Buruk');
    const idxTotal = headers.indexOf('Total Stock');

    if (invSheet.getLastRow() >= DATA_START_ROW) {
      const rows = invSheet.getRange(DATA_START_ROW, 1, invSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
      let currentGroup = '';
      rows.forEach((r, idx) => {
        const rawNama = String(r[idxNama] || '').trim();
        const colA = String(r[0] || '').trim();
        const stockRaw = idxStock >= 0 ? r[idxStock] : '';
        const baikRaw = idxBaik >= 0 ? r[idxBaik] : '';
        const kurangRaw = idxKurang >= 0 ? r[idxKurang] : '';
        const burukRaw = idxBuruk >= 0 ? r[idxBuruk] : '';

        // Deteksi baris judul kelompok jika user menyisipkan header kelompok di Spreadsheet
        if (!rawNama && colA && stockRaw === '' && baikRaw === '' && kurangRaw === '' && burukRaw === '') {
          currentGroup = colA;
          return;
        }
        if (!rawNama) return;

        const baik = Number(baikRaw || 0);
        const kurang = Number(kurangRaw || 0);
        const buruk = Number(burukRaw || 0);
        const rawTotal = idxTotal >= 0 ? r[idxTotal] : '';
        const totalStock = (rawTotal !== '' && rawTotal !== null) ? Number(rawTotal) : (baik + kurang + buruk);
        const customValues = {};
        customHeaders.forEach(ch => {
          if (r[ch.idx] !== '' && r[ch.idx] !== null && r[ch.idx] !== undefined) {
            customValues[ch.id] = String(r[ch.idx]);
          }
        });

        inventaris.push({
          id: 'inv_r' + (idx + DATA_START_ROW),
          nomor: Number((idxNo >= 0 && r[idxNo]) ? r[idxNo] : idx + 1),
          kelompok: (idxKelompok >= 0 && r[idxKelompok]) ? String(r[idxKelompok]).trim() : (currentGroup || undefined),
          inspectionDate: idxInsp >= 0 ? formatSheetDateCell(r[idxInsp]) : '',
          namaBarang: rawNama,
          stock: Number(stockRaw || 0),
          tanggalMasuk: idxTglMasuk >= 0 ? formatSheetDateCell(r[idxTglMasuk]) : '',
          qtyIn: Number(idxIn >= 0 ? r[idxIn] || 0 : 0),
          tanggalKeluar: idxTglKeluar >= 0 ? formatSheetDateCell(r[idxTglKeluar]) : '',
          qtyOut: Number(idxOut >= 0 ? r[idxOut] || 0 : 0),
          baik: baik,
          kurang: kurang,
          buruk: buruk,
          totalStock: totalStock,
          customValues: customValues
        });
      });
    }
  }

  const hasil = ss.getSheetByName('Hasil Pengecekan');
  const rooms = [];
  const seenRoom = {};
  const pushRoom = (rm) => {
    const clean = String(rm || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (key === 'pelayanan residen/klien' || key === 'umum' || key === 'total hasil cek' || key === 'inventaris awal' || key === 'selisih' || key === 'status') return;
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
  inventaris.forEach(it => {
    if (it.kelompok) pushRoom(it.kelompok);
  });
  const roomGISheet = ss.getSheetByName('Room GI');
  if (roomGISheet && roomGISheet.getLastRow() >= DATA_START_ROW) {
    const giRooms = roomGISheet.getRange(DATA_START_ROW, 1, roomGISheet.getLastRow() - DATA_START_ROW + 1, 1).getValues();
    giRooms.forEach(r => pushRoom(r[0]));
  }

  const pengSheet = ss.getSheetByName('List Pengajuan');
  const pengajuan = [];
  if (pengSheet && pengSheet.getLastRow() >= DATA_START_ROW) {
    const pRows = pengSheet.getRange(DATA_START_ROW, 1, pengSheet.getLastRow() - DATA_START_ROW + 1, 10).getValues();
    pRows.forEach((r, i) => {
      if (!r[1]) return;
      pengajuan.push({
        id: 'peng_r' + (i + DATA_START_ROW),
        tanggal: formatSheetDateCell(r[0]),
        namaBarang: String(r[1] || ''),
        jumlah: Number(r[2] || 0),
        estimasiHarga: Number(r[3] || 0),
        jumlahHarga: Number(r[4] || 0),
        description: String(r[5] || ''),
        fotoBarang: String(r[6] || ''),
        fotoShopee: String(r[7] || ''),
        fotoNota: String(r[8] || ''),
        status: String(r[9] || 'PENGAJUAN')
      });
    });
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

function readRoomGIChecks() {
  const ss = getSS();
  const sheet = ss.getSheetByName('Room GI');
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return [];
  const rows = sheet.getRange(DATA_START_ROW, 1, sheet.getLastRow() - DATA_START_ROW + 1, ROOM_GI_HEADERS.length).getValues();
  return rows.map(r => ({
    KAMAR: String(r[0] || ''),
    Barang: String(r[1] || ''),
    'Jumlah Mentah': Number(r[2] || 0),
    'Jumlah Pasti': Number(r[3] || 0),
    Baik: Number(r[4] || 0),
    Kurang: Number(r[5] || 0),
    Buruk: Number(r[6] || 0),
    'Keterangan Kamar': String(r[7] || ''),
    Periode: formatSheetDateCell(r[8]),
    Petugas: String(r[9] || ''),
    Bersih: String(r[10] || 'Ya'),
    Rapi: String(r[11] || 'Ya'),
    Dilarang: String(r[12] || 'Tidak Ada'),
    'Tanggal Cek': formatSheetDateCell(r[13])
  }));
}

function readHasilCekMatrix() {
  const ss = getSS();
  const hasil = ss.getSheetByName('Hasil Pengecekan');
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
  const opSheet = ss.getSheetByName('Stok Opname');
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
      jumlah: Number(r[5] || 0),
      stock: Number(r[6] || 0),
      totalKeseluruhan: Number(r[7] || 0)
    }));
}
`;
}
