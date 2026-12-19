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
 * SHEET UTAMA:
 * - Dashboard Neraca         : Ringkasan KPI, Neraca Kondisi, Neraca Cek Kamar, Opname & Grafik Otomatis
 * - Data Per Kamar           : Ruangan | Nama Barang | Baik | Kurang Baik | Perlu Diganti / Rusak | Total
 * - Inventaris Global        : Otomatis dihitung ulang + % Kondisi Baik + Baris TOTAL
 * - Cek Kamar                : Data harian baru SELALU ditulis DI ATAS data kemarin (tidak menimpa!)
 * - Hasil Pengecekan Room GI : Rekap Balance / Selisih per Ruangan & Barang
 * - Pengajuan                : Daftar pengajuan + foto Drive
 * - Opname                   : Log harian stok opname
 * - Ringkasan Opname         : Ringkasan sisa stock terakhir
 *
 * CARA PASANG:
 * 1. Buka Google Spreadsheet -> Ekstensi -> Apps Script.
 * 2. Hapus kode lama, tempel kode ini, lalu Simpan (Ctrl+S).
 * 3. Pilih fungsi "setupSpreadsheet" -> klik "Jalankan" (Run) sekali.
 * 4. Klik "Terapkan" (Deploy) -> "Deployment baru" -> "Aplikasi web".
 *    - Jalankan sebagai: "Saya" (Me)
 *    - Yang memiliki akses: "Siapa saja" (Anyone)
 * 5. Salin URL Web App (/exec) dan tempel di menu Pengaturan Aplikasi.
 * ============================================================================
 */

const SPREADSHEET_ID = '${spreadsheetId}';
const DRIVE_FOLDER_ID = '${driveFolderId}';

const HEADER_ROW = 5;
const DATA_START_ROW = 6;
const KOP_MARKER = 'YAYASAN NAWASENA ARSA INDONESIA';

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
  'Nomor', 'Ruangan', 'Nama Barang', 'Baik', 'Kurang Baik', 'Perlu Diganti / Rusak', 'Total', 'Tanggal Update'
];

const INVENTARIS_GLOBAL_HEADERS = [
  'Nama Barang', 'Total Baik', 'Total Kurang Baik', 'Total Perlu Diganti / Rusak', 'Total Keseluruhan', '% Kondisi Baik', 'Status Kondisi'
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
  'Inventaris Global': {
    title: '2. DATA INVENTARIS GLOBAL & PERSENTASE (OTOMATIS)',
    subtitle: 'Rekap otomatis seluruh barang dari semua ruangan lengkap dengan % Kondisi Baik & baris TOTAL',
    legend: 'Dihitung ulang otomatis setiap ada perubahan Data Per Kamar atau Cek Kamar',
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
  return SpreadsheetApp.openById(SPREADSHEET_ID);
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
      case 'ping':
        return jsonResponse({ ok: true, message: 'Terhubung ke Spreadsheet Nawasena!' });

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

      case 'importDataBatch':
        return jsonResponse(handleImportDataBatch(payload));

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
  ensureAllSheetsInitialized();
  const ss = getSS();
  const dk = ss.getSheetByName('Data Per Kamar');
  if (dk) formatDataPerKamarSheet(dk);
  rebuildInventarisGlobalSheet();
  const ck = ss.getSheetByName('Cek Kamar');
  if (ck) formatCekKamarSheet(ck);
  const hasilSheet = getHasilSheet(ss);
  if (hasilSheet) updateHasilPengecekanFormulas(hasilSheet);
  const ringkasanSheet = ss.getSheetByName('Ringkasan Opname');
  if (ringkasanSheet) styleRingkasanOpname(ringkasanSheet);
  rebuildDashboardNeracaSheet();
  applyAllSheetTabColors();
}

function resetDataUjiCoba() {
  ensureAllSheetsInitialized();
  const ss = getSS();
  const sheetsToClear = [
    'Data Per Kamar',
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

  // 1. Data Per Kamar
  let dkSheet = getOrMigrateSheet(ss, 'Data Per Kamar', ['Inventaris Total']);
  ensureKopAndHeaders(dkSheet, DATA_KAMAR_HEADERS);

  // 2. Inventaris Global
  let globalSheet = getOrMigrateSheet(ss, 'Inventaris Global', []);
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
  applyKopBanner(sheet, numCols);
  const existingHeaders = sheet.getRange(HEADER_ROW, 1, 1, numCols).getValues()[0].map(h => String(h || '').trim());
  const sheetName = sheet.getName();
  if (sheetName === 'Cek Kamar' || sheetName === 'Pengajuan Barang') {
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

function rebuildDashboardNeracaSheet() {
  const ss = getSS();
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

  try {
    sheet.clear();
  } catch (e) {}

  const totalCols = 8;
  applyKopBanner(sheet, totalCols);
  sheet.setHiddenGridlines(true);

  const widths = [210, 115, 115, 145, 36, 210, 115, 115];
  widths.forEach((w, idx) => sheet.setColumnWidth(idx + 1, w));
  sheet.setRowHeight(5, 12);

  // KARTU KPI RINGKAS (BARIS 6-8)
  const kpis = [
    { c: 1, label: 'TOTAL JENIS BARANG', formula: '=COUNTIFS(\\'Inventaris Global\\'!A6:A1000,"<>",\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN")', bg: '#EEF7E2', fg: '#2B5B0C', fmt: '#,##0' },
    { c: 2, label: 'TOTAL UNIT GLOBAL', formula: '=SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!E6:E1000)', bg: '#478A16', fg: '#FFFFFF', fmt: '#,##0' },
    { c: 3, label: '% KONDISI BAIK', formula: '=IFERROR(SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!B6:B1000)/SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!E6:E1000),0)', bg: '#DCFCE7', fg: '#166534', fmt: '0.0%' },
    { c: 4, label: 'TOTAL PERLU DIGANTI', formula: '=SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!D6:D1000)', bg: '#FEE2E2', fg: '#991B1B', fmt: '#,##0' },
    { c: 6, label: 'TOTAL RIWAYAT CEK', formula: '=COUNTA(\\'Cek Kamar\\'!A6:A5000)', bg: '#F5EDFD', fg: '#681882', fmt: '#,##0' },
    { c: 7, label: 'ITEM OPNAME', formula: '=COUNTA(\\'Ringkasan Opname\\'!B6:B1000)', bg: '#E0F2FE', fg: '#075985', fmt: '#,##0' },
    { c: 8, label: 'OPNAME HABIS (0)', formula: '=COUNTIF(\\'Ringkasan Opname\\'!C6:C1000,0)', bg: '#FFEDD5', fg: '#9A3412', fmt: '#,##0' }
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
    sheet.getRange(7, k.c)
      .setFormula(k.formula)
      .setNumberFormat(k.fmt)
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
    ['Baik', '=SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!B6:B1000)', '=IFERROR(B11/$B$14,0)', 'Layak Pakai', '#DCFCE7', '#166534'],
    ['Kurang Baik', '=SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!C6:C1000)', '=IFERROR(B12/$B$14,0)', 'Perlu Perawatan', '#FEF9C3', '#854D0E'],
    ['Perlu Diganti / Rusak', '=SUMIF(\\'Inventaris Global\\'!A6:A1000,"<>TOTAL KESELURUHAN",\\'Inventaris Global\\'!D6:D1000)', '=IFERROR(B13/$B$14,0)', 'Segera Tindak Lanjut', '#FEE2E2', '#991B1B'],
    ['TOTAL KESELURUHAN', '=SUM(B11:B13)', '=IF(B14>0,SUM(C11:C13),0)', '100% Terdata', '#1B5E20', '#FFFFFF']
  ];
  kondisiRows.forEach((kr, i) => {
    const r = 11 + i;
    sheet.getRange(r, 1, 1, 4)
      .setValues([[kr[0], kr[1], kr[2], kr[3]]])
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

  // TABEL KANAN: NERACA HASIL CEK KAMAR (BARIS 9-14, KOLOM F-H)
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
    ['Sama', '=COUNTIF(\\'Cek Kamar\\'!J6:J5000,"Sama")', '=IFERROR(G11/$G$15,0)', '#DCFCE7', '#166534'],
    ['Bertambah', '=COUNTIF(\\'Cek Kamar\\'!J6:J5000,"Bertambah")', '=IFERROR(G12/$G$15,0)', '#DBEAFE', '#1E40AF'],
    ['Rusak', '=COUNTIF(\\'Cek Kamar\\'!J6:J5000,"Rusak")', '=IFERROR(G13/$G$15,0)', '#FEF9C3', '#854D0E'],
    ['Hilang', '=COUNTIF(\\'Cek Kamar\\'!J6:J5000,"Hilang")', '=IFERROR(G14/$G$15,0)', '#FEE2E2', '#991B1B'],
    ['TOTAL CEK KAMAR', '=SUM(G11:G14)', '=IF(G15>0,SUM(H11:H14),0)', '#681882', '#FFFFFF']
  ];
  cekRows.forEach((cr, i) => {
    const r = 11 + i;
    sheet.getRange(r, 6, 1, 3)
      .setValues([[cr[0], cr[1], cr[2]]])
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

  // TABEL RINGKASAN STOK OPNAME (BARIS 17-20, KOLOM A-D)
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
    ['Tersedia (> 0)', '=COUNTIF(\\'Ringkasan Opname\\'!C6:C1000,">0")', '=IFERROR(B19/$B$21,0)', 'Stok Aman', '#DCFCE7', '#166534'],
    ['Habis (0)', '=COUNTIF(\\'Ringkasan Opname\\'!C6:C1000,0)', '=IFERROR(B20/$B$21,0)', 'Perlu Restock', '#FEE2E2', '#991B1B'],
    ['TOTAL JENIS OPNAME', '=SUM(B19:B20)', '=IF(B21>0,SUM(C19:C20),0)', 'Resident + RT', '#0F766E', '#FFFFFF']
  ];
  opRows.forEach((orw, i) => {
    const r = 19 + i;
    sheet.getRange(r, 1, 1, 4)
      .setValues([[orw[0], orw[1], orw[2], orw[3]]])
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

  // GRAFIK OTOMATIS (PIE & COLUMN CHART)
  try {
    const pieChart = sheet.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(sheet.getRange('A11:B13'))
      .setPosition(23, 1, 0, 0)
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
      .setPosition(23, 6, 0, 0)
      .setOption('title', 'Sebaran Hasil Balance Cek Kamar')
      .setOption('colors', ['#8A22A7'])
      .setOption('legend', { position: 'none' })
      .setOption('width', 440)
      .setOption('height', 300)
      .build();
    sheet.insertChart(cekChart);
  } catch (e) {}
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
  const sheetName = col.target === 'pengajuan' ? 'Pengajuan Barang' : 'Data Per Kamar';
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

function handleClearRoomData(roomName) {
  const cleanRoom = String(roomName || '').trim().toLowerCase();
  if (!cleanRoom) return { ok: false, error: 'Nama ruangan kosong' };
  const ss = getSS();
  const sheet = ss.getSheetByName('Data Per Kamar');
  if (!sheet || sheet.getLastRow() < DATA_START_ROW) return { ok: true };

  const headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const idxRoom = headers.indexOf('Ruangan');
  if (idxRoom === -1) return { ok: true };

  const rows = sheet.getRange(DATA_START_ROW, 1, sheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][idxRoom] || '').trim().toLowerCase() === cleanRoom) {
      sheet.deleteRow(DATA_START_ROW + i);
    }
  }
  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet();
  return { ok: true };
}

function handleSaveInventaris(item, customColumns, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const sheet = ss.getSheetByName('Data Per Kamar');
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
  const baik = Number(item.baik || 0);
  const kurang = Number(item.kurang || 0);
  const buruk = Number(item.buruk || 0);
  const total = baik + kurang + buruk;

  const idxNo = headers.indexOf('Nomor');
  const idxRoom = headers.indexOf('Ruangan');
  const idxNama = headers.indexOf('Nama Barang');

  const lastRow = sheet.getLastRow();
  let targetRow = -1;
  let assignedNomor = Number(item.nomor || 0);
  const targetRoomLow = ruangan.toLowerCase();
  const targetNamaLow = namaBarang.toLowerCase();

  if (lastRow >= DATA_START_ROW) {
    const data = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, headers.length).getValues();
    let maxNo = 0;
    for (let i = 0; i < data.length; i++) {
      const n = idxNo >= 0 ? Number(data[i][idxNo] || 0) : 0;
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
      default: {
        const matched = (customColumns || []).find(c => c.label === h);
        return matched && item.customValues ? (item.customValues[matched.id] || '') : '';
      }
    }
  });

  sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);

  if (!skipPostSync) {
    formatDataPerKamarSheet(sheet);
    handleAddRoom(ruangan);
    rebuildInventarisGlobalSheet();
    syncBarangToHasilPengecekan(namaBarang);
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

  for (let i = data.length - 1; i >= 0; i--) {
    const rowNama = idxNama >= 0 ? String(data[i][idxNama] || '').trim().toLowerCase() : '';
    const rowRoom = idxRoom >= 0 ? String(data[i][idxRoom] || '').trim().toLowerCase() : '';
    const rowNo = idxNo >= 0 ? Number(data[i][idxNo] || 0) : 0;

    const matchName = targetNama && rowNama === targetNama;
    const matchRoom = !targetRoom || rowRoom === targetRoom;
    const matchNo = nomor && rowNo === Number(nomor);

    if ((matchName && matchRoom) || (!targetRoom && matchNo)) {
      sheet.deleteRow(i + DATA_START_ROW);
    }
  }

  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet();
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

function rebuildInventarisGlobalSheet() {
  const ss = getSS();
  const dkSheet = ss.getSheetByName('Data Per Kamar');
  const globalSheet = ss.getSheetByName('Inventaris Global');
  if (!globalSheet) return;

  const map = {};
  if (dkSheet && dkSheet.getLastRow() >= DATA_START_ROW) {
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, dkSheet.getLastColumn()).getValues()[0].map(String);
    const idxNama = headers.indexOf('Nama Barang');
    const idxBaik = headers.indexOf('Baik');
    const idxKurang = headers.indexOf('Kurang Baik');
    const idxBuruk = headers.indexOf('Perlu Diganti / Rusak');

    const rows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
    rows.forEach(r => {
      const nama = idxNama >= 0 ? String(r[idxNama] || '').trim() : '';
      if (!nama) return;
      const key = nama.toLowerCase();
      if (!map[key]) {
        map[key] = { nama: nama, baik: 0, kurang: 0, buruk: 0 };
      }
      map[key].baik += idxBaik >= 0 ? Number(r[idxBaik] || 0) : 0;
      map[key].kurang += idxKurang >= 0 ? Number(r[idxKurang] || 0) : 0;
      map[key].buruk += idxBuruk >= 0 ? Number(r[idxBuruk] || 0) : 0;
    });
  }

  const lastRowGlobal = globalSheet.getLastRow();
  if (lastRowGlobal >= DATA_START_ROW) {
    globalSheet.getRange(DATA_START_ROW, 1, lastRowGlobal - DATA_START_ROW + 1, Math.max(globalSheet.getLastColumn(), INVENTARIS_GLOBAL_HEADERS.length)).clearContent();
    globalSheet.getRange(DATA_START_ROW, 1, lastRowGlobal - DATA_START_ROW + 1, Math.max(globalSheet.getLastColumn(), INVENTARIS_GLOBAL_HEADERS.length)).setBackground('#FFFFFF').setFontColor('#000000');
  }

  applyKopBanner(globalSheet, INVENTARIS_GLOBAL_HEADERS.length);
  globalSheet.getRange(HEADER_ROW, 1, 1, INVENTARIS_GLOBAL_HEADERS.length).setValues([INVENTARIS_GLOBAL_HEADERS]);
  styleTableHeaderRow(globalSheet, INVENTARIS_GLOBAL_HEADERS.length);

  const keys = Object.keys(map).sort();
  if (keys.length === 0) return;

  let grandBaik = 0;
  let grandKurang = 0;
  let grandBuruk = 0;
  const outRows = keys.map(k => {
    const it = map[k];
    const total = it.baik + it.kurang + it.buruk;
    grandBaik += it.baik;
    grandKurang += it.kurang;
    grandBuruk += it.buruk;
    const pctBaik = total > 0 ? it.baik / total : 0;
    const status = total === 0 ? 'Kosong' : (it.buruk > 0 ? 'Ada Rusak' : (it.kurang > 0 ? 'Perlu Cek' : 'Prima'));
    return [it.nama, it.baik, it.kurang, it.buruk, total, pctBaik, status];
  });

  globalSheet.getRange(DATA_START_ROW, 1, outRows.length, INVENTARIS_GLOBAL_HEADERS.length).setValues(outRows);
  for (let i = 0; i < outRows.length; i++) {
    const r = DATA_START_ROW + i;
    const zebra = i % 2 === 0 ? '#FFFFFF' : '#F7F9F4';
    globalSheet.getRange(r, 1, 1, 7).setBackground(zebra).setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    globalSheet.getRange(r, 1).setFontWeight('bold');
    globalSheet.getRange(r, 2).setBackground('#DCFCE7').setFontColor('#166534').setHorizontalAlignment('right').setNumberFormat('#,##0');
    globalSheet.getRange(r, 3).setBackground('#FEF9C3').setFontColor('#854D0E').setHorizontalAlignment('right').setNumberFormat('#,##0');
    globalSheet.getRange(r, 4).setBackground('#FEE2E2').setFontColor('#991B1B').setHorizontalAlignment('right').setNumberFormat('#,##0');
    globalSheet.getRange(r, 5).setBackground('#2B5B0C').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('#,##0');
    globalSheet.getRange(r, 6).setHorizontalAlignment('right').setFontWeight('bold').setNumberFormat('0.0%');
    const st = String(outRows[i][6]);
    const stCell = globalSheet.getRange(r, 7).setHorizontalAlignment('center').setFontWeight('bold');
    if (st === 'Prima') stCell.setBackground('#DCFCE7').setFontColor('#166534');
    else if (st === 'Ada Rusak') stCell.setBackground('#FEE2E2').setFontColor('#991B1B');
    else if (st === 'Perlu Cek') stCell.setBackground('#FEF9C3').setFontColor('#854D0E');
    else stCell.setBackground('#F1F5F9').setFontColor('#475569');
    globalSheet.setRowHeight(r, 26);
  }

  // Baris TOTAL KESELURUHAN
  const totalRowNum = DATA_START_ROW + outRows.length;
  const grandTotal = grandBaik + grandKurang + grandBuruk;
  const grandPct = grandTotal > 0 ? grandBaik / grandTotal : 0;
  globalSheet.getRange(totalRowNum, 1, 1, 7)
    .setValues([['TOTAL KESELURUHAN', grandBaik, grandKurang, grandBuruk, grandTotal, grandPct, 'REKAP GLOBAL']])
    .setBackground('#681882')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setBorder(true, true, true, true, true, true, '#2B5B0C', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  globalSheet.getRange(totalRowNum, 2, 1, 4).setHorizontalAlignment('right').setNumberFormat('#,##0');
  globalSheet.getRange(totalRowNum, 6).setHorizontalAlignment('right').setNumberFormat('0.0%');
  globalSheet.getRange(totalRowNum, 7).setHorizontalAlignment('center');
  globalSheet.setRowHeight(totalRowNum, 30);
}

// ============================================================================
// CEK KAMAR & HASIL PENGECEKAN
// ============================================================================

function handleSaveInventarisBatch(items, customColumns) {
  if (!Array.isArray(items) || items.length === 0) return { ok: true, count: 0 };
  const ss = getSS();
  const sheet = getOrMigrateSheet(ss, 'Data Per Kamar', ['Inventaris Total']);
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
    const n = idxNo >= 0 ? Number(existingRows[i][idxNo] || 0) : 0;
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

    const baik = Number(item.baik || 0);
    const kurang = Number(item.kurang || 0);
    const buruk = Number(item.buruk || 0);
    const total = baik + kurang + buruk;
    const inspDate = item.inspectionDate || todayStr;
    const key = ruangan.toLowerCase() + '__' + namaBarang.toLowerCase();

    let assignedNomor = Number(item.nomor || 0);
    const hitIdx = rowMap[key];
    if (hitIdx !== undefined) {
      const oldNo = idxNo >= 0 ? Number(existingRows[hitIdx][idxNo] || 0) : 0;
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
    sheet.getRange(DATA_START_ROW, 1, existingRows.length, headers.length).setValues(existingRows);
  }
  return { ok: true, count: savedCount };
}

function handleDeleteInventarisBatch(items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return { ok: true, deleted: 0 };
  const ss = getSS();
  const sheet = ss.getSheetByName('Data Per Kamar');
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
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = idxRoom >= 0 ? String(rows[i][idxRoom] || '').trim().toLowerCase() : '';
    const n = idxNama >= 0 ? String(rows[i][idxNama] || '').trim().toLowerCase() : '';
    if (targetSet[r + '__' + n]) {
      sheet.deleteRow(DATA_START_ROW + i);
      deleted += 1;
    }
  }
  formatDataPerKamarSheet(sheet);
  rebuildInventarisGlobalSheet();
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

  const globalSheet = getSS().getSheetByName('Inventaris Global');
  const invMap = {};
  if (globalSheet && globalSheet.getLastRow() >= DATA_START_ROW) {
    const gRows = globalSheet.getRange(DATA_START_ROW, 1, globalSheet.getLastRow() - DATA_START_ROW + 1, 5).getValues();
    gRows.forEach(r => {
      const nama = String(r[0] || '').trim().toLowerCase();
      if (nama) invMap[nama] = Number(r[4] || 0);
    });
  }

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
      .setFormula('=IF(' + colLetter + selisihRowIdx + '=0,"BALANCE","TIDAK BALANCE")');
  }

  sheet.getRange(totalRowIdx, 1, 1, lastCol)
    .setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(invAwalRowIdx, 1, 1, lastCol)
    .setBackground('#1565C0').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange(selisihRowIdx, 1, 1, lastCol)
    .setBackground('#FFF9C4').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center')
    .setNumberFormat('+#,##0;-#,##0;0');

  SpreadsheetApp.flush();
  for (let c = 2; c <= lastCol; c++) {
    const st = String(sheet.getRange(statusRowIdx, c).getValue() || 'BALANCE');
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

function handleSaveRoomGI(check, options) {
  const skipPostSync = Boolean(options && options.skipPostSync);
  const ss = getSS();
  const ckSheet = ss.getSheetByName('Cek Kamar');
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
    const baik = Number(it.baik || 0);
    const kurang = Number(it.kurang || 0);
    const buruk = Number(it.buruk || 0);
    const totalHasil = baik + kurang + buruk;
    const stokAwal = Number(it.jumlahMentah || 0);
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
      baik: Number(it.baik || 0),
      kurang: Number(it.kurang || 0),
      buruk: Number(it.buruk || 0)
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
          const totalHasil = Number(it.baik || 0) + Number(it.kurang || 0) + Number(it.buruk || 0);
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

  const baik = Number(payload.hasilBaik || 0);
  const kurang = Number(payload.hasilKurang || 0);
  const buruk = Number(payload.hasilBuruk || 0);
  const totalHasil = baik + kurang + buruk;
  const stokAwal = Number(payload.stokAwal || 0);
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
    count += Number(batchRes.count || 0);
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
      const dk = ss.getSheetByName('Data Per Kamar');
      if (dk) formatDataPerKamarSheet(dk);
      rebuildInventarisGlobalSheet();
    }
    if (touchedItemNames.length > 0) {
      syncBarangListToHasilPengecekan(touchedItemNames, true);
    }
    if (hasInv || hasRoom) {
      const hasil = getHasilSheet(ss);
      if (hasil) updateHasilPengecekanFormulas(hasil);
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
        const baik = Number(it.baik || 0);
        const kurang = Number(it.kurang || 0);
        const buruk = Number(it.buruk || 0);
        const total = baik + kurang + buruk;
        const stokAwal = Number(it.jumlahMentah || 0);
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

  const jumlah = Number(item.jumlah || 0);
  const estimasiHarga = Number(item.estimasiHarga || 0);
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
    const sisa = Number(sheet.getRange(r, 3).getValue() || 0);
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
    group, barang, tgl, entry.namaPJ || '', entry.keteranganSTP || '', jumlah, stock, newTotal
  ]]);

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

function readAllStateFromSpreadsheet() {
  const ss = getSS();
  const dkSheet = ss.getSheetByName('Data Per Kamar') || ss.getSheetByName('Inventaris Total');
  const inventaris = [];
  const customColumns = [];
  if (dkSheet && dkSheet.getLastRow() >= HEADER_ROW) {
    const lastCol = dkSheet.getLastColumn();
    const headers = dkSheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());
    const idxNo = headers.indexOf('Nomor');
    const idxRoom = headers.indexOf('Ruangan') !== -1 ? headers.indexOf('Ruangan') : headers.indexOf('Kelompok');
    const idxNama = headers.indexOf('Nama Barang');
    const idxBaik = headers.indexOf('Baik');
    const idxKurang = headers.indexOf('Kurang Baik') !== -1 ? headers.indexOf('Kurang Baik') : headers.indexOf('Kurang');
    const idxBuruk = headers.indexOf('Perlu Diganti / Rusak') !== -1 ? headers.indexOf('Perlu Diganti / Rusak') : headers.indexOf('Buruk');
    const idxTotal = headers.indexOf('Total') !== -1 ? headers.indexOf('Total') : headers.indexOf('Total Stock');
    const idxTgl = headers.indexOf('Tanggal Update') !== -1 ? headers.indexOf('Tanggal Update') : headers.indexOf('Inspection Date');

    if (dkSheet.getLastRow() >= DATA_START_ROW && idxNama >= 0) {
      const rows = dkSheet.getRange(DATA_START_ROW, 1, dkSheet.getLastRow() - DATA_START_ROW + 1, headers.length).getValues();
      rows.forEach((r, idx) => {
        const nama = String(r[idxNama] || '').trim();
        if (!nama) return;
        const baik = Number(idxBaik >= 0 ? r[idxBaik] || 0 : 0);
        const kurang = Number(idxKurang >= 0 ? r[idxKurang] || 0 : 0);
        const buruk = Number(idxBuruk >= 0 ? r[idxBuruk] || 0 : 0);
        const total = idxTotal >= 0 && r[idxTotal] !== '' ? Number(r[idxTotal] || 0) : (baik + kurang + buruk);
        inventaris.push({
          id: 'inv_r' + (idx + DATA_START_ROW),
          nomor: Number(idxNo >= 0 && r[idxNo] ? r[idxNo] : idx + 1),
          kelompok: idxRoom >= 0 ? String(r[idxRoom] || '').trim() : '',
          inspectionDate: idxTgl >= 0 ? formatSheetDateCell(r[idxTgl]) : '',
          namaBarang: nama,
          stock: total,
          tanggalMasuk: '',
          qtyIn: 0,
          tanggalKeluar: '',
          qtyOut: 0,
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
        jumlah: Number(idxJml >= 0 ? r[idxJml] || 0 : 0),
        estimasiHarga: Number(idxEst >= 0 ? r[idxEst] || 0 : 0),
        jumlahHarga: Number(idxTot >= 0 ? r[idxTot] || 0 : 0),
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
    'Stok Awal': Number(r[4] || 0),
    'Hasil Cek Baik': Number(r[5] || 0),
    'Hasil Cek Kurang Baik': Number(r[6] || 0),
    'Hasil Cek Perlu Diganti / Rusak': Number(r[7] || 0),
    Selisih: Number(r[8] || 0),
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
      jumlah: Number(r[5] || 0),
      stock: Number(r[6] || 0),
      totalKeseluruhan: Number(r[7] || 0)
    }));
}
`;
}
