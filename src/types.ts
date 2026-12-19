export type MenuScreen =
  | 'home'
  | 'inventaris'
  | 'data_kamar'
  | 'inventaris_form'
  | 'room_gi'
  | 'cek_barang'
  | 'hasil_cek'
  | 'laporan'
  | 'opname'
  | 'pengajuan'
  | 'pengajuan_form'
  | 'data_transfer'
  | 'settings';

export type CekKamarTab = 'cek_kamar' | 'data_kamar' | 'laporan';

export interface CustomColumn {
  id: string;
  label: string;
  target: 'inventaris' | 'pengajuan';
}

export interface InventarisItem {
  id: string;
  nomor: number;
  kelompok?: string; // Nama Ruangan / Kamar (wajib ada)
  inspectionDate: string;
  namaBarang: string;
  stock: number;
  tanggalMasuk: string;
  qtyIn: number;
  tanggalKeluar: string;
  qtyOut: number;
  baik: number;
  kurang: number; // Kurang Baik
  buruk: number;  // Perlu Diganti / Rusak
  totalStock: number;
  customValues?: Record<string, string>;
  _overwriteExisting?: boolean;
}

export interface RoomItemCheck {
  barang: string;
  jumlahMentah: number; // Stok Awal sebelum cek
  jumlahPasti: number;  // Total hasil cek = baik + kurang + buruk
  baik: number;
  kurang: number;       // Kurang Baik
  buruk: number;        // Perlu Diganti / Rusak
  editedBy?: string;
  editedAt?: string;
  editReason?: string;
}

export type KamarBersihOption = 'Ya' | 'Belum' | 'Tidak';
export type KamarRapiOption = 'Ya' | 'Belum' | 'Tidak';
export type BarangDilarangOption = 'Aman' | 'Ada' | 'Tidak Ada';

export interface RoomGICheck {
  id: string;
  periode: string; // YYYY-MM-DD (tanggal cek)
  petugas: string; // Nama PJ / Petugas (wajib)
  noHp?: string;
  jabatan?: string;
  jamCek?: string; // Jam submit cek, misal "09:42"
  kamar: string;
  tanggal: string;
  items: RoomItemCheck[];
  bersih: KamarBersihOption;
  rapi: KamarRapiOption;
  dilarang: BarangDilarangOption;
  keteranganKamar: string; // Catatan Temuan
  editedBy?: string;
  editedAt?: string;
  editReason?: string;
  approvalStatus?: 'pending' | 'needs_review' | 'approved' | 'rejected';
  approvalDecision?: 'approved_same' | 'accepted_staff' | 'kept_admin' | 'rejected';
  locked?: boolean;
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
}

export type PengajuanStatus =
  | 'Menunggu'
  | 'Disetujui'
  | 'Ditolak'
  | 'Sudah Dibeli'
  | 'PENGAJUAN'
  | 'ACC'
  | 'SELESAI';

export interface PengajuanItem {
  id: string;
  tanggal: string;
  ruangan?: string;
  namaPengaju?: string;
  namaBarang: string;
  jumlah: number;
  estimasiHarga: number;
  jumlahHarga: number;
  description: string;
  fotoBarang: string; // 01_Barang
  fotoShopee: string; // 02_Shopee / Harga Online
  fotoNota: string;   // 03_Nota
  status: PengajuanStatus;
  customValues?: Record<string, string>;
}

export type OpnameGroup = 'RESIDENT' | 'RUMAH TANGGA';

export interface OpnameItemDef {
  group: OpnameGroup;
  name: string;
  minStock?: number;
  unit?: string;
  initialStock?: number;
  createdAt?: string;
  createdBy?: string;
}

export interface OpnameEntry {
  id: string;
  group: OpnameGroup;
  kategori: string;
  tanggal: string;
  namaPJ: string;
  keteranganSTP: string;
  jumlah: number;
  stock: number;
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
  showInventaris: boolean;
  showRoomGi: boolean;
  showHasilCek: boolean;
  showPengajuan: boolean;
  showOpname: boolean;
  showDashboardSearch: boolean;
  showInventarisSummary: boolean;
  showInventarisDiagram: boolean;
  showInventarisStockCols: boolean;
  showRoomItemQty: boolean;
  allowStaffAddRoomItem: boolean;
  showRoomConditionChecks: boolean;
  showHasilCekDiagram: boolean;
  showHasilCekNeraca: boolean;
  allowStaffCreatePengajuan: boolean;
  allowStaffAccOrNota: boolean;
  showPengajuanHarga: boolean;
  showOpnameStokAwal: boolean;
  showOpnameRekap: boolean;
}

export interface AppUserAccount {
  id: string;
  code?: string;
  name: string;
  role: 'admin' | 'staff';
}

export interface AppPreferences {
  foundationName: string;
  activeUserName: string;
  users: AppUserAccount[];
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

export interface UploadProgressInfo {
  current: number;
  total: number;
  succeeded: number;
  failed: number;
  itemLabel?: string;
  errorMessage?: string;
}

