interface SingleFileHtmlOptions {
  appsScriptUrl: string;
  spreadsheetId: string;
  driveFolderId: string;
}

/**
 * Menghasilkan 1 file HTML + CSS + JavaScript mandiri (5 menu lengkap + Mode Staff/Admin password 123456)
 * yang langsung terhubung ke Google Apps Script Web App.
 */
export function generateSingleFileHtml(opts: SingleFileHtmlOptions): string {
  const safeUrl = (opts.appsScriptUrl || 'https://script.google.com/macros/s/AKfycbzdIPbDX_i3Vhqlm-Vdq6Zy6k8nQLyH3lTOQgCHUc_7PZSMSHWO4CZy0CSDFXOqHerN/exec').replace(/'/g, "\\'");
  const safeSs = (opts.spreadsheetId || '1D-ayx41N-lThYGU19QIG1duDzT3u_mUvUug1KsPrljQ').replace(/'/g, "\\'");
  const safeDrive = (opts.driveFolderId || '1IdBm9zwtWT6LR4y3O9yVxVzDv5meIgGD').replace(/'/g, "\\'");

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Sistem Aset Nawasena Arsa Indonesia</title>
<style>
  *{box-sizing:border-box;font-family:'Segoe UI',Arial,sans-serif}
  body{margin:0;background:#F8F9FA;color:#222}
  .header{background:#1A5276;color:white;padding:24px 16px 20px;text-align:center}
  .header h1{margin:0;font-size:22px;line-height:1.25}
  .header p{margin:8px 0 14px;opacity:.9;font-size:13px}
  .stats{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
  .stat{background:white;color:#222;border-radius:12px;padding:10px 14px;min-width:96px}
  .stat b{font-size:20px;display:block}
  .stat span{font-size:12px;color:#666}
  .container{max-width:1040px;margin:0 auto;padding:14px 14px 40px}
  .searchWrap input{width:100%;padding:14px 16px;border-radius:14px;border:2px solid #1A5276;font-size:15px;outline:none}
  .filterRow{display:flex;gap:6px;margin:10px 0;overflow:auto;padding-bottom:4px}
  .filterRow button{white-space:nowrap;padding:8px 14px;border-radius:12px;border:1px solid #ddd;background:white;cursor:pointer;font-weight:700}
  .filterRow button.active{background:#1A5276;color:white}
  .menu{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
  @media(max-width:640px){.menu{grid-template-columns:1fr}.card.full{grid-column:auto !important}}
  .card{background:white;border-radius:16px;padding:16px;box-shadow:0 2px 10px rgba(0,0,0,.06);cursor:pointer;border:2px solid #e2e8f0}
  .card h3{margin:6px 0 4px;font-size:17px}
  .card p{margin:0;font-size:13px;color:#555;line-height:1.4}
  .card small{display:inline-block;margin-top:10px;padding:6px 10px;border-radius:10px;font-size:12px;font-weight:800}
  .c1 small{background:#AED6F1}.c2 small{background:#D2B4DE}.c3 small{background:#A9DFBF}.c4 small{background:#FAD7A0}.c5 small{background:#CCFBF1}
  .card.full{grid-column:1/3}
  .page{display:none}
  .page.active{display:block}
  .back{border:1px solid #cbd5e1;background:#fff;padding:10px 16px;border-radius:12px;cursor:pointer;font-weight:700;font-size:15px}
  .searchLocal{width:100%;padding:12px;border-radius:12px;border:1px solid #cbd5e1;margin:12px 0;font-size:14px}
  input,select,textarea{width:100%;padding:12px;border-radius:12px;border:2px solid #cbd5e1;margin:6px 0;font-size:15px}
  label{font-size:14px;font-weight:700;margin-top:10px;display:block}
  .btn{width:100%;min-height:48px;padding:13px;border:none;border-radius:12px;font-size:15px;font-weight:800;cursor:pointer;margin-top:10px}
  .btnHijau{background:#1E8449;color:white}.btnBiru{background:#1A5276;color:white}.btnKuning{background:#F4D03F;color:#111}
  .kondisi{display:flex;gap:8px;margin-top:6px}
  .kondisi button{flex:1;padding:12px;border-radius:10px;border:2px solid #ddd;background:white;font-weight:800;cursor:pointer}
  .kondisi button.baik.active{background:#58D68D;color:white;border-color:#58D68D}
  .kondisi button.kurang.active{background:#F4D03F}
  .kondisi button.buruk.active{background:#EC7063;color:white;border-color:#EC7063}
  .info{background:#FEF9E7;border:1px solid #F9E79F;padding:12px;border-radius:12px;font-size:13px;line-height:1.5;margin:10px 0}
  table{width:100%;border-collapse:collapse;background:white;border-radius:12px;overflow:hidden;font-size:13px}
  th,td{border:1px solid #ddd;padding:8px;text-align:center}
  th{background:#1A5276;color:white}
  .badge{padding:4px 8px;border-radius:8px;font-size:12px;font-weight:800}
  .pas{background:#A9DFBF;color:#145A32}.menambah{background:#AED6F1;color:#1B4F72}.mengurang{background:#F4D03F;color:#922B21}
  .modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:99}
  .modal-bg.open{display:flex}
  .success-box{background:#16a34a;color:#fff;border-radius:24px;padding:30px 24px;max-width:440px;width:100%;text-align:center}
  .admin-only{display:none}
  body.is-admin .admin-only{display:block}
  body.is-admin .admin-only-flex{display:flex}
  .admin-only-flex{display:none}
</style>
</head>
<body>
  <div class="header">
    <h1>SISTEM ASET NAWASENA ARSA INDONESIA</h1>
    <p id="modeSubtitle">Mode Staff · Cek & Input Harian</p>
    <div style="margin-bottom:12px">
      <button id="btnModeSwitch" onclick="toggleAdminMode()" style="border:none;border-radius:12px;padding:10px 18px;font-weight:800;cursor:pointer;background:#F4D03F;color:#111">Masuk Mode Admin</button>
    </div>
    <div class="stats">
      <div class="stat"><b id="totalBarang">0</b><span>Total Barang</span></div>
      <div class="stat"><b id="barangKurang">0</b><span>Barang Kurang</span></div>
      <div class="stat"><b id="pengajuanBaru">0</b><span>Pengajuan Baru</span></div>
    </div>
  </div>

  <div class="container">
    <div id="home">
      <div class="searchWrap">
        <input id="searchUtama" placeholder="Cari barang apa? Contoh: kasur..." oninput="cariUtama(this.value)">
        <div class="filterRow">
          <button class="active" onclick="setFilter(this,'Semua')">Semua</button>
          <button onclick="setFilter(this,'Inventaris')">Inventaris</button>
          <button onclick="setFilter(this,'Kamar')">Kamar</button>
          <button onclick="setFilter(this,'Pengajuan')">Pengajuan</button>
          <button onclick="setFilter(this,'Stok Opname')">Stok Opname</button>
        </div>
        <div id="hasilCari"></div>
      </div>

      <div class="menu">
        <div class="card c1" onclick="buka('inventaris')"><h3>1. Inventaris Total</h3><p id="invCardDesc">Lihat daftar barang yayasan (hanya lihat untuk Staff)</p><small>LIHAT BARANG →</small></div>
        <div class="card c2" onclick="buka('cekKamar')"><h3>2. Cek Kamar / GI</h3><p>Cek kamar harian, hitung barang, cek kondisi</p><small>CEK KAMAR →</small></div>
        <div class="card c3 full" onclick="buka('hasilCek')"><h3>3. Hasil Pengecekan Inventaris</h3><p>Hasil cek kamar jadi tabel otomatis, dicocokkan dengan inventaris awal. Selisih & status pas / menambah / mengurang.</p><small>LIHAT HASIL →</small></div>
        <div class="card c4" onclick="buka('pengajuan')"><h3>4. List Pengajuan Beli</h3><p>Ajukan barang baru + 01_Barang + 02_Shopee + 03_Nota</p><small>AJUKAN →</small></div>
        <div class="card c5" onclick="buka('stock')"><h3>5. Stok Opname Harian</h3><p>Resident & Rumah Tangga. Sabun, shampoo, sikat, dll.</p><small>OPNAME →</small></div>
      </div>

      <!-- Hanya muncul di Mode Admin -->
      <div class="admin-only">
        <div class="card" style="margin-top:14px;cursor:default">
          <h3 style="margin-top:0">Tombol Cepat Tambah Data Baru (Mode Admin)</h3>
          <button class="btn btnHijau" onclick="buka('inventaris');tambahBarang()">+ TAMBAH BARANG BARU</button>
          <button class="btn btnBiru" onclick="tambahKolom()">+ TAMBAH KOLOM BARU</button>
          <button class="btn btnKuning" onclick="tambahRuangan()">+ TAMBAH RUANGAN BARU</button>
        </div>
        <button class="btn btnBiru" onclick="buka('settings')">Pasang Link Google Sheet (Khusus Admin)</button>
      </div>
    </div>

    <div id="inventaris" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>1. Inventaris Total</h2>
      <div id="staffInvInfo" class="info">Mode Staff: Anda hanya dapat melihat data barang. Untuk mengubah atau menambah barang, masuk ke Mode Admin.</div>
      <input class="searchLocal" placeholder="Cari di Inventaris..." oninput="renderInventaris(this.value)">
      <div class="admin-only">
        <button class="btn btnBiru" onclick="tambahBarang()">+ TAMBAH BARANG BARU</button>
        <button class="btn btnKuning" onclick="tambahKolom()">+ TAMBAH KOLOM BARU</button>
      </div>
      <div id="listInventaris" style="margin-top:12px"></div>
    </div>

    <div id="cekKamar" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>2. Cek Kamar / GI</h2>
      <div class="info">Periode cek adalah <b>HARIAN</b>. Tanggal otomatis hari ini, tapi bisa diganti kalau lupa cek kemarin.</div>
      <label>1. Periode Cek / Tanggal</label><input type="date" id="periodeCek">
      <label>2. Nama Petugas yang Mengecek</label><input id="petugas" placeholder="Tulis nama petugas...">
      <label>3. Pilih Kamar / Ruangan</label>
      <select id="pilihKamar" onchange="gantiJudulKamar()"></select>
      <div class="admin-only"><button class="btn btnKuning" onclick="tambahRuangan()">+ TAMBAH RUANGAN BARU</button></div>
      <h3 id="judulHitung">Hitung Barang di Kamar 1</h3>
      <div id="listCekBarang"></div>
      <label>Keterangan Kamar</label><textarea id="ketKamar" placeholder="Bersih? Rapi? Ada barang dilarang?"></textarea>
      <button class="btn btnHijau" onclick="simpanCek()">SIMPAN HASIL CEK</button>
    </div>

    <div id="hasilCek" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>3. Hasil Pengecekan Inventaris</h2>
      <p style="font-size:13px;color:#666">Pengecekan Inventaris: <b id="tglHasil"></b></p>
      <div id="tabelHasil" style="overflow:auto"></div>
    </div>

    <div id="pengajuan" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>4. List Pengajuan Beli</h2>
      <div class="info"><b>3 Foto Wajib:</b> 1. Foto Barang · 2. Foto / SS Shopee (harga) · 3. Foto Nota (setelah ACC). Di Drive otomatis urut: 01_Barang, 02_Shopee, 03_Nota.</div>
      <label>Nama Barang</label><input id="pNama" placeholder="Contoh: Sprei">
      <label>Jumlah</label><input type="number" id="pJumlah" placeholder="5" oninput="hitungHarga()">
      <label>Estimasi Harga (per pcs)</label><input type="number" id="pHarga" placeholder="50000" oninput="hitungHarga()">
      <label>Jumlah Harga (Otomatis)</label><input id="pTotal" readonly value="Rp 0">
      <label>Description</label><textarea id="pDesc" placeholder="Warna apa, ukuran apa..."></textarea>
      <label>1. Foto Barang (01_Barang)</label><input type="file" accept="image/*" onchange="kompresFoto(this,'barang')">
      <label>2. Foto / SS Shopee (02_Shopee)</label><input type="file" accept="image/*" onchange="kompresFoto(this,'shopee')">
      <button class="btn btnBiru" onclick="simpanPengajuan()">KIRIM PENGAJUAN</button>
      <h3>Daftar Pengajuan</h3>
      <div id="listPengajuan"></div>
    </div>

    <div id="stock" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>5. Stok Opname Harian</h2>
      <label>Pilih Kategori</label>
      <select id="kategoriStock" onchange="gantiBarangStock()">
        <option value="RESIDENT">KEBUTUHAN RESIDENT - Untuk anak</option>
        <option value="RUMAH TANGGA">KEBUTUHAN RUMAH TANGGA - Barang habis pakai</option>
      </select>
      <label>Pilih Barang</label><select id="barangStock"></select>
      <button class="btn btnKuning" onclick="tambahBarangStock()">+ TAMBAH BARANG BARU DI KATEGORI INI</button>
      <label>Tanggal</label><input type="date" id="sTanggal">
      <label>Nama PJ</label><input id="sPJ" placeholder="Nama penanggung jawab">
      <label>Keterangan STP</label><input id="sKet" placeholder="Keterangan...">
      <label>Jumlah (yang keluar / dipakai)</label><input type="number" id="sJumlah" value="0">
      <label>Stock (yang masuk / sisa gudang)</label><input type="number" id="sStock" value="0">
      <div class="info">Rumus: <b>Total Baru = Total Sebelumnya - Jumlah + Stock</b>. Dihitung otomatis.</div>
      <button class="btn btnHijau" onclick="simpanStock()">SIMPAN OPNAME</button>
    </div>

    <div id="settings" class="page">
      <button class="back" onclick="kembali()">← Kembali</button>
      <h2>Pengaturan Google Apps Script (Mode Admin)</h2>
      <label>Apps Script Web App URL</label>
      <input id="apiUrlInput" placeholder="https://script.google.com/macros/s/.../exec">
      <p style="font-size:13px;color:#666">Spreadsheet ID: ${safeSs} · Drive Folder: ${safeDrive}</p>
      <button class="btn btnHijau" onclick="simpanUrl()">SIMPAN URL</button>
    </div>
  </div>

  <!-- MODAL PASSWORD ADMIN -->
  <div id="adminPassModal" class="modal-bg">
    <div style="background:#fff;border-radius:22px;padding:26px;max-width:380px;width:100%;">
      <h2 style="margin-top:0">Masuk Mode Admin</h2>
      <p style="color:#555;font-size:14px">Masukkan password Admin untuk ubah inventaris, tambah data, dan atur link Google Sheet.</p>
      <input type="password" id="adminPassInput" placeholder="Password..." style="text-align:center;font-size:20px;font-weight:800">
      <button class="btn btnBiru" onclick="cekPasswordAdmin()">MASUK ADMIN</button>
      <button class="btn" style="background:#e2e8f0;color:#222" onclick="document.getElementById('adminPassModal').classList.remove('open')">Batal</button>
    </div>
  </div>

  <div id="successModal" class="modal-bg">
    <div class="success-box">
      <div style="font-size:48px;">✓</div>
      <h2 id="successTitle" style="margin:8px 0;">BERHASIL DISIMPAN</h2>
      <p id="successDesc"></p>
      <button class="btn" style="background:#fff;color:#16a34a;" onclick="tutupSuccess()">OKE, LANJUT</button>
    </div>
  </div>

<script>
let API_URL = localStorage.getItem('nawasena_api_url') || '${safeUrl}';
if (!API_URL || API_URL.indexOf('http') !== 0) {
  API_URL = 'https://script.google.com/macros/s/AKfycbzdIPbDX_i3Vhqlm-Vdq6Zy6k8nQLyH3lTOQgCHUc_7PZSMSHWO4CZy0CSDFXOqHerN/exec';
}
let isAdmin = false;
const today = () => new Date().toISOString().slice(0, 10);
let activeFilter = 'Semua';
let fotoBarangB64 = '', fotoShopeeB64 = '';

let state = JSON.parse(localStorage.getItem('nawasena_v3_html') || 'null') || {
  inventaris: [],
  rooms: [],
  roomChecks: {},
  pengajuan: [],
  opnameItems: {
    'RESIDENT': [],
    'RUMAH TANGGA': []
  },
  opnameTotals: {}
};

function toggleAdminMode(){
  if(isAdmin){
    isAdmin = false;
    document.body.classList.remove('is-admin');
    document.getElementById('modeSubtitle').innerText = 'Mode Staff · Cek & Input Harian';
    document.getElementById('btnModeSwitch').innerText = 'Masuk Mode Admin';
    document.getElementById('btnModeSwitch').style.background = '#F4D03F';
    document.getElementById('btnModeSwitch').style.color = '#111';
    document.getElementById('staffInvInfo').style.display = 'block';
    kembali();
  } else {
    document.getElementById('adminPassInput').value = '';
    document.getElementById('adminPassModal').classList.add('open');
  }
}
function cekPasswordAdmin(){
  if(document.getElementById('adminPassInput').value.trim() === '123456'){
    isAdmin = true;
    document.body.classList.add('is-admin');
    document.getElementById('adminPassModal').classList.remove('open');
    document.getElementById('modeSubtitle').innerText = 'Mode Admin · Akses Penuh';
    document.getElementById('btnModeSwitch').innerText = 'Keluar Mode Admin';
    document.getElementById('btnModeSwitch').style.background = '#16a34a';
    document.getElementById('btnModeSwitch').style.color = '#fff';
    document.getElementById('staffInvInfo').style.display = 'none';
    showSuccess('MODE ADMIN AKTIF', 'Fitur edit inventaris, tambah data, dan pengaturan Google Sheet sudah terbuka.');
  } else {
    alert('Password salah! Coba masukkan 123456.');
  }
}

function saveState(){ localStorage.setItem('nawasena_v3_html', JSON.stringify(state)); updateStats(); }
function updateStats(){
  document.getElementById('totalBarang').innerText = state.inventaris.length;
  document.getElementById('barangKurang').innerText = state.inventaris.filter(i => i.kurang > 0 || i.buruk > 0).length;
  document.getElementById('pengajuanBaru').innerText = state.pengajuan.filter(p => p.status === 'PENGAJUAN').length;
}
function showSuccess(title, desc){
  document.getElementById('successTitle').innerText = title || 'BERHASIL DISIMPAN';
  document.getElementById('successDesc').innerText = desc || '';
  document.getElementById('successModal').classList.add('open');
}
function tutupSuccess(){ document.getElementById('successModal').classList.remove('open'); }
async function postGS(payload){
  if(!API_URL || !API_URL.startsWith('https://script.google.com/')) return;
  try { await fetch(API_URL, { method:'POST', redirect:'follow', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(payload) }); } catch(e){}
}

function buka(id){
  if(id === 'settings' && !isAdmin){ toggleAdminMode(); return; }
  document.getElementById('home').style.display='none';
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0,0);
  if(id==='inventaris') renderInventaris('');
  if(id==='cekKamar'){ renderRoomsSelect(); renderCekBarang(); }
  if(id==='hasilCek') renderHasil();
  if(id==='pengajuan') renderPengajuan();
  if(id==='stock') gantiBarangStock();
  if(id==='settings') document.getElementById('apiUrlInput').value = API_URL;
}
function kembali(){ document.querySelectorAll('.page').forEach(p=>p.classList.remove('active')); document.getElementById('home').style.display='block'; }
function setFilter(btn,kat){ activeFilter=kat; document.querySelectorAll('.filterRow button').forEach(b=>b.classList.remove('active')); btn.classList.add('active'); cariUtama(document.getElementById('searchUtama').value); }
function cariUtama(v){
  const el=document.getElementById('hasilCari');
  if(!v.trim()){ el.innerHTML=''; return; }
  const q=v.toLowerCase();
  const hits = state.inventaris.filter(i=>i.namaBarang.toLowerCase().includes(q));
  el.innerHTML = hits.map(i=>\`<div style="background:white;border-radius:12px;padding:12px;margin-bottom:8px;border:1px solid #cbd5e1"><b>\${i.namaBarang}</b> - Stock: \${i.stock}, Baik: \${i.baik}, Kurang: \${i.kurang}</div>\`).join('') || '<div style="background:white;border-radius:12px;padding:12px">Tidak ada barang yang cocok.</div>';
}

function renderInventaris(q){
  const list = state.inventaris.filter(i=>!q || i.namaBarang.toLowerCase().includes(q.toLowerCase()));
  document.getElementById('listInventaris').innerHTML = list.length === 0
    ? '<div class="card" style="text-align:center;cursor:default"><b>Belum ada data, silakan tambah dulu ya</b></div>'
    : list.map((it)=>\`
    <div class="card" style="margin-bottom:10px;cursor:default">
      <h3>\${it.namaBarang}</h3>
      <p>Stock: <b>\${it.stock}</b> · Baik: <b>\${it.baik}</b> · Kurang: <b>\${it.kurang}</b> · Buruk: <b>\${it.buruk}</b> · Total: <b>\${it.baik+it.kurang+it.buruk}</b></p>
    </div>
  \`).join('');
}
async function tambahBarang(){
  if(!isAdmin) return;
  const n = prompt("Nama barang baru?");
  if(!n || !n.trim()) return;
  const item = { nomor: state.inventaris.length + 1, inspectionDate: today(), namaBarang: n.trim(), stock: 0, baik: 0, kurang: 0, buruk: 0, totalStock: 0 };
  state.inventaris.push(item); saveState(); renderInventaris('');
  await postGS({ action:'save_inventaris', item, customColumns:[] });
  showSuccess('BERHASIL DISIMPAN', 'Barang ' + n + ' ditambahkan.');
}
async function tambahKolom(){
  if(!isAdmin) return;
  const n = prompt("Nama kolom baru? Contoh: Lokasi Rak");
  if(!n || !n.trim()) return;
  await postGS({ action:'add_custom_column', column:{ id:'col_'+Date.now(), label:n.trim(), target:'inventaris' } });
  showSuccess('BERHASIL DISIMPAN', 'Kolom ' + n + ' ditambahkan ke Spreadsheet.');
}

function renderRoomsSelect(){
  const s = document.getElementById('pilihKamar');
  const prev = s.value;
  s.innerHTML = state.rooms.map(r=>\`<option>\${r}</option>\`).join('');
  if(prev && state.rooms.includes(prev)) s.value = prev;
}
function gantiJudulKamar(){ document.getElementById('judulHitung').innerText = "Hitung Barang di " + document.getElementById('pilihKamar').value; renderCekBarang(); }
async function tambahRuangan(){
  if(!isAdmin) return;
  const n = prompt("Nama ruangan baru? Contoh: Kamar 4");
  if(!n || !n.trim()) return;
  state.rooms.push(n.trim()); saveState(); renderRoomsSelect();
  document.getElementById('pilihKamar').value = n.trim(); gantiJudulKamar();
  await postGS({ action:'add_room', roomName:n.trim() });
  showSuccess('BERHASIL DISIMPAN', 'Ruangan ' + n + ' ditambahkan.');
}

function renderCekBarang(){
  let html="";
  state.inventaris.forEach((b,i)=>{
    html+=\`<div style="background:white;border-radius:12px;padding:12px;margin-bottom:10px;border:1px solid #cbd5e1">
      <b>\${b.namaBarang}</b>
      <label>Jumlah Mentah (Hari Sebelumnya / Kemarin)</label><input type="number" id="mentah\${i}" value="0">
      <label>Jumlah Pasti (Hari Ini)</label><input type="number" id="pasti\${i}" value="0" oninput="klikBaik(\${i})">
      <label>Kondisi - Klik saja, otomatis terisi</label>
      <div class="kondisi">
        <button type="button" class="baik active" onclick="klikBaik(\${i})">BAIK<br><span id="valBaik\${i}">0</span></button>
        <button type="button" class="kurang" onclick="isiKurang(\${i})">KURANG<br><span id="valKurang\${i}">0</span></button>
        <button type="button" class="buruk" onclick="isiBuruk(\${i})">BURUK<br><span id="valBuruk\${i}">0</span></button>
      </div>
      <input type="number" id="inputKurang\${i}" placeholder="Jumlah Kurang" style="display:none" oninput="hitungBaik(\${i})">
      <input type="number" id="inputBuruk\${i}" placeholder="Jumlah Buruk" style="display:none" oninput="hitungBaik(\${i})">
    </div>\`;
  });
  document.getElementById('listCekBarang').innerHTML=html;
}
function klikBaik(i){
  const p=Number(document.getElementById('pasti'+i).value||0);
  document.getElementById('valBaik'+i).innerText=p; document.getElementById('valKurang'+i).innerText=0; document.getElementById('valBuruk'+i).innerText=0;
  document.getElementById('inputKurang'+i).style.display='none'; document.getElementById('inputBuruk'+i).style.display='none';
}
function isiKurang(i){ const el=document.getElementById('inputKurang'+i); el.style.display='block'; el.focus(); }
function isiBuruk(i){ const el=document.getElementById('inputBuruk'+i); el.style.display='block'; el.focus(); }
function hitungBaik(i){
  const p=Number(document.getElementById('pasti'+i).value||0);
  const k=Number(document.getElementById('inputKurang'+i).value||0);
  const b=Number(document.getElementById('inputBuruk'+i).value||0);
  document.getElementById('valBaik'+i).innerText = Math.max(0, p-k-b);
  document.getElementById('valKurang'+i).innerText = k;
  document.getElementById('valBuruk'+i).innerText = b;
}
async function simpanCek(){
  const petugas = document.getElementById('petugas').value.trim();
  if(!petugas){ alert('Nama petugas belum diisi, tolong diisi dulu ya'); return; }
  const kamar = document.getElementById('pilihKamar').value;
  const items = state.inventaris.map((b,i)=>({
    barang: b.namaBarang,
    jumlahMentah: Number(document.getElementById('mentah'+i).value||0),
    jumlahPasti: Number(document.getElementById('pasti'+i).value||0),
    baik: Number(document.getElementById('valBaik'+i).innerText||0),
    kurang: Number(document.getElementById('valKurang'+i).innerText||0),
    buruk: Number(document.getElementById('valBuruk'+i).innerText||0)
  }));
  state.roomChecks[kamar] = items; saveState();
  await postGS({ action:'save_room_gi', check:{ periode:document.getElementById('periodeCek').value, petugas, kamar, tanggal:document.getElementById('periodeCek').value, items, keteranganKamar:document.getElementById('ketKamar').value } });
  showSuccess('BERHASIL DISIMPAN', 'Hasil cek ' + kamar + ' masuk ke Spreadsheet & Hasil Pengecekan.');
}

function renderHasil(){
  const items = state.inventaris.map(i=>i.namaBarang);
  let html = '<table><tr><th>Ruangan</th>' + items.map(n=>'<th>'+n+'</th>').join('') + '</tr>';
  state.rooms.forEach(r=>{
    const rc = state.roomChecks[r] || [];
    html += '<tr><td><b>'+r+'</b></td>' + items.map(n=>{ const f=rc.find(x=>x.barang===n); return '<td>'+(f?f.jumlahPasti:0)+'</td>'; }).join('') + '</tr>';
  });
  const totals = items.map(n=>state.rooms.reduce((s,r)=>{ const f=(state.roomChecks[r]||[]).find(x=>x.barang===n); return s+(f?f.jumlahPasti:0); },0));
  const awals = state.inventaris.map(i=>i.totalStock||i.stock||0);
  html += '<tr style="background:#1E8449;color:#fff;font-weight:800"><td>TOTAL HASIL CEK</td>'+totals.map(t=>'<td>'+t+'</td>').join('')+'</tr>';
  html += '<tr style="background:#2E86C1;color:#fff;font-weight:800"><td>Inventaris Awal</td>'+awals.map(a=>'<td>'+a+'</td>').join('')+'</tr>';
  html += '<tr style="background:#F4D03F;font-weight:800"><td>Selisih</td>'+totals.map((t,i)=>{const d=t-awals[i];return '<td>'+(d>0?'+'+d:d)+'</td>';}).join('')+'</tr>';
  html += '<tr><td><b>Status</b></td>'+totals.map((t,i)=>{const d=t-awals[i]; const st=d===0?'pas':(d>0?'menambah':'mengurang'); return '<td><span class="badge '+st+'">'+st+'</span></td>';}).join('')+'</tr></table>';
  document.getElementById('tabelHasil').innerHTML = html;
}

function hitungHarga(){ const j=Number(document.getElementById('pJumlah').value||0); const h=Number(document.getElementById('pHarga').value||0); document.getElementById('pTotal').value='Rp '+(j*h).toLocaleString('id-ID'); }
function kompresFoto(inp, kind, callback){
  const f = inp.files[0]; if(!f) return;
  const r = new FileReader();
  r.onload=()=>{ const img=new Image(); img.onload=()=>{
    let w=img.width, h=img.height, max=800; if(w>max){ h=Math.round(h*max/w); w=max; }
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,w,h); ctx.drawImage(img,0,0,w,h);
    let q=0.7, b64=c.toDataURL('image/jpeg',q);
    while(Math.round((b64.length*3)/4)>300*1024 && q>0.35){ q=Math.max(0.35,q-0.1); b64=c.toDataURL('image/jpeg',q); }
    if(callback) callback(b64);
    else if(kind==='barang') fotoBarangB64=b64; else fotoShopeeB64=b64;
  }; img.src=r.result; };
  r.readAsDataURL(f);
}
async function simpanPengajuan(){
  const nama = document.getElementById('pNama').value.trim();
  if(!nama){ alert('Nama barang belum diisi, tolong diisi dulu ya'); return; }
  const jumlah = Number(document.getElementById('pJumlah').value||0);
  const estimasiHarga = Number(document.getElementById('pHarga').value||0);
  const itemMeta = { tanggal:today(), namaBarang:nama, jumlah, estimasiHarga, jumlahHarga:jumlah*estimasiHarga, description:document.getElementById('pDesc').value, status:'PENGAJUAN' };
  state.pengajuan.unshift({ ...itemMeta, fotoBarang:fotoBarangB64, fotoShopee:fotoShopeeB64, fotoNota:'' }); saveState(); renderPengajuan();
  await postGS({ action:'addPengajuan', item: itemMeta, ...itemMeta, fotoBarangBase64:fotoBarangB64, fotoShopeeBase64:fotoShopeeB64, customColumns:[] });
  fotoBarangB64=''; fotoShopeeB64='';
  showSuccess('PENGAJUAN BERHASIL DIKIRIM', 'Foto 01_Barang dan 02_Shopee tersimpan urut di Drive.');
}
function renderPengajuan(){
  document.getElementById('listPengajuan').innerHTML = state.pengajuan.length === 0
    ? '<div class="card" style="text-align:center;cursor:default"><b>Belum ada data, silakan tambah dulu ya</b></div>'
    : state.pengajuan.map((p,i)=>\`
    <div class="card" style="margin-bottom:10px;cursor:default">
      <b>\${p.namaBarang}</b> (\${p.status}) - Rp \${(p.jumlahHarga||0).toLocaleString('id-ID')}
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
        \${p.status==='PENGAJUAN'?'<button class="btn btnBiru" style="margin:0;flex:1" onclick="ubahStatusPeng('+i+',\\'ACC\\')">ACC</button>':''}
        \${p.status==='ACC'?'<label class="btn btnKuning" style="margin:0;flex:1;text-align:center">Upload 03_Nota<input type="file" accept="image/*" style="display:none" onchange="uploadNota('+i+',this)"></label>':''}
      </div>
    </div>
  \`).join('');
}
async function ubahStatusPeng(i, st){
  state.pengajuan[i].status = st; saveState(); renderPengajuan();
  await postGS({ action:'updateStatusPengajuan', namaBarang:state.pengajuan[i].namaBarang, tanggal:state.pengajuan[i].tanggal, status:st });
  showSuccess('BERHASIL DISIMPAN', 'Status diubah jadi ' + st);
}
function uploadNota(i, inp){
  kompresFoto(inp, 'nota', async (b64)=>{
    state.pengajuan[i].fotoNota = b64; state.pengajuan[i].status = 'SELESAI'; saveState(); renderPengajuan();
    await postGS({ action:'uploadNota', namaBarang:state.pengajuan[i].namaBarang, tanggal:state.pengajuan[i].tanggal, fotoNotaBase64:b64, status:'SELESAI' });
    showSuccess('BERHASIL DISIMPAN', '03_Nota terupload urut di Drive dan status SELESAI.');
  });
}

function gantiBarangStock(){
  const kat = document.getElementById('kategoriStock').value;
  const list = state.opnameItems[kat] || [];
  document.getElementById('barangStock').innerHTML = list.map(n=>\`<option>\${n}</option>\`).join('');
}
async function tambahBarangStock(){
  const kat = document.getElementById('kategoriStock').value;
  const n = prompt('Nama barang baru di kategori ' + kat + '?');
  if(!n || !n.trim()) return;
  state.opnameItems[kat].push(n.trim()); saveState(); gantiBarangStock();
  await postGS({ action:'add_opname_item', group:kat, name:n.trim() });
  showSuccess('BERHASIL DISIMPAN', 'Barang ' + n + ' ditambahkan.');
}
async function simpanStock(){
  const pj = document.getElementById('sPJ').value.trim();
  if(!pj){ alert('Nama PJ belum diisi, tolong diisi dulu ya'); return; }
  const group = document.getElementById('kategoriStock').value;
  const kat = document.getElementById('barangStock').value;
  const key = group + '::' + kat;
  const prev = state.opnameTotals[key] || 0;
  const j = Number(document.getElementById('sJumlah').value||0);
  const s = Number(document.getElementById('sStock').value||0);
  const totalBaru = prev - j + s;
  state.opnameTotals[key] = totalBaru; saveState();
  await postGS({ action:'save_opname', entry:{ group, kategori:kat, tanggal:document.getElementById('sTanggal').value, namaPJ:pj, keteranganSTP:document.getElementById('sKet').value, jumlah:j, stock:s } });
  showSuccess('OPNAME BERHASIL DISIMPAN', 'Sisa ' + kat + ' sekarang: ' + totalBaru);
}
function simpanUrl(){ if(!isAdmin) return; API_URL=document.getElementById('apiUrlInput').value.trim(); localStorage.setItem('nawasena_api_url', API_URL); showSuccess('BERHASIL DISIMPAN','URL Apps Script disimpan.'); }

document.getElementById('periodeCek').valueAsDate=new Date();
document.getElementById('sTanggal').valueAsDate=new Date();
document.getElementById('tglHasil').innerText=new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
updateStats();
</script>
</body>
</html>`;
}
