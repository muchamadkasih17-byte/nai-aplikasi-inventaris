export type MenuScreen =
  | 'home'
  | 'inventaris'
  | 'inventaris_form'
  | 'room_gi'
  | 'hasil_cek'
  | 'pengajuan'
  | 'pengajuan_form'
  | 'opname'
  | 'data_transfer'
  | 'settings';

export interface CustomColumn {
  id: string;
  label: string;
  target: 'inventaris' | 'pengajuan';
}

export interface InventarisItem {
  id: string;
  nomor: number;
  kelompok?: string;
  inspectionDate: string;
  namaBarang: string;
  stock: number;
  tanggalMasuk: string;
  qtyIn: number;
  tanggalKeluar: string;
  qtyOut: number;
  baik: number;
  kurang: number;
  buruk: number;
  totalStock: number;
  customValues?: Record<string, string>;
  _overwriteExisting?: boolean;
}

export interface RoomItemCheck {
  barang: string;
  jumlahMentah: number;
  jumlahPasti: number;
  baik: number;
  kurang: number;
  buruk: number;
}

export interface RoomGICheck {
  id: string;
  periode: string; // YYYY-MM-DD (harian)
  petugas: string;
  kamar: string;
  tanggal: string;
  items: RoomItemCheck[];
  bersih: 'Ya' | 'Tidak';
  rapi: 'Ya' | 'Tidak';
  dilarang: 'Tidak Ada' | 'Ada';
  keteranganKamar: string;
}

export type PengajuanStatus = 'PENGAJUAN' | 'ACC' | 'SELESAI';

export interface PengajuanItem {
  id: string;
  tanggal: string;
  namaBarang: string;
  jumlah: number;
  estimasiHarga: number;
  jumlahHarga: number;
  description: string;
  fotoBarang: string; // 01_Barang
  fotoShopee: string; // 02_Shopee
  fotoNota: string;   // 03_Nota (diupload setelah ACC / beli)
  status: PengajuanStatus;
  customValues?: Record<string, string>;
}

export type OpnameGroup = 'RESIDENT' | 'RUMAH TANGGA';

export interface OpnameItemDef {
  group: OpnameGroup;
  name: string;
}

export interface OpnameEntry {
  id: string;
  group: OpnameGroup;
  kategori: string; // nama barang opname, e.g. Sabun Mandi
  tanggal: string;
  namaPJ: string;
  keteranganSTP: string;
  jumlah: number; // keluar / terpakai
  stock: number;  // masuk / tambah
  totalSebelumnya: number;
  totalKeseluruhan: number;
  useCustomBase?: boolean;
}

export interface HasilCekApiData {
  items: string[];
  rooms: Array<{ name: string; values: Record<string, number> }>;
  totalHasilCek?: Record<string, number>;
  inventarisAwal?: Record<string, number>;
  selisih?: Record<string, number>;
  status?: Record<string, string>;
}

export interface StaffFeatureConfig {
  // 5 Kartu Menu Dashboard Staff
  showInventaris: boolean;
  showRoomGi: boolean;
  showHasilCek: boolean;
  showPengajuan: boolean;
  showOpname: boolean;
  // Fitur Dashboard & Pencarian
  showDashboardSearch: boolean;
  // Sub-fitur di dalam Menu 1: Inventaris Total
  showInventarisSummary: boolean;
  showInventarisDiagram: boolean;
  showInventarisStockCols: boolean;
  // Sub-fitur di dalam Menu 2: Cek Kamar / GI
  showRoomItemQty: boolean;
  allowStaffAddRoomItem: boolean;
  showRoomConditionChecks: boolean;
  // Sub-fitur di dalam Menu 3: Hasil Cek
  showHasilCekDiagram: boolean;
  showHasilCekNeraca: boolean;
  // Sub-fitur di dalam Menu 4: Pengajuan
  allowStaffCreatePengajuan: boolean;
  allowStaffAccOrNota: boolean;
  showPengajuanHarga: boolean;
  // Sub-fitur di dalam Menu 5: Stok Opname
  showOpnameStokAwal: boolean;
  showOpnameRekap: boolean;
}

export interface AppDataState {
  appsScriptUrl: string;
  spreadsheetId: string;
  driveFolderId: string;
  inventaris: InventarisItem[];
  customColumns: CustomColumn[];
  rooms: string[];
  roomChecks: RoomGICheck[];
  pengajuan: PengajuanItem[];
  opnameItems: OpnameItemDef[];
  opnameEntries: OpnameEntry[];
  hasilCekData?: HasilCekApiData | null;
  lastSyncedAt: string | null;
}
