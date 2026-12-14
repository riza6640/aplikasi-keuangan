<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Aplikasi Keuangan Warung Teh</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>

<button id="themeToggle" onclick="toggleTheme()">🌙</button>

<div id="loginScreen">
  <div class="login-box">
    <h1>🍵 Warung Teh</h1>
    <p>Masukkan PIN untuk membuka</p>
    <input type="password" id="pinInput" placeholder="****" maxlength="6" onkeypress="handleEnter(event)">
    <button onclick="prosesLogin()">Masuk</button>
    <div class="error-msg" id="loginError"></div>
  </div>
</div>

<div id="appContent" style="display: none;">
  <header>
    <h1>🍵 Aplikasi Keuangan</h1>
    <p>Warung Teh — Pilih menu, otomatis hitung total</p>
  </header>

  <div class="card">
    <div class="saldo-label">Total Saldo (Semua Waktu)</div>
    <div class="saldo" id="saldo">Rp 0</div>
  </div>

  <div class="card">
    <h3 style="font-size:14px; margin-bottom:10px;">📅 Rekap Bulanan</h3>
    <div class="rekap-select">
      <select id="rekapBulan" onchange="muatData()"></select>
      <select id="rekapTahun" onchange="muatData()"></select>
    </div>
    <div class="ringkasan">
      <div class="box masuk"><div class="label">Masuk Bulan Ini</div><div class="val" id="rekapMasuk">Rp 0</div></div>
      <div class="box keluar"><div class="label">Keluar Bulan Ini</div><div class="val" id="rekapKeluar">Rp 0</div></div>
    </div>
    <div class="rekap-untung">
      <span>Keuntungan Bulan Ini</span>
      <strong id="rekapUntung">Rp 0</strong>
    </div>
  </div>

  <div class="card">
    <div class="tabs">
      <button class="tab active" data-tab="minuman" onclick="setTab('minuman', this)">🥤 Minuman</button>
      <button class="tab" data-tab="jajanan" onclick="setTab('jajanan', this)">🍢 Jajanan</button>
      <button class="tab" data-tab="keluar" onclick="setTab('keluar', this)">💸 Pengeluaran</button>
    </div>

    <label>Tanggal Transaksi</label>
    <input type="date" id="tglTransaksi" style="margin-bottom: 12px;">

    <div id="panelPemasukan">
      <label>Pilih Menu</label>
      <div class="input-row">
        <select id="menuPilih" onchange="hitungTotal()"></select>
        <button class="btn-plus" onclick="bukaModalMenu()">+</button>
      </div>
      <button class="btn-kelola-menu" onclick="bukaModalDaftarMenu()">📋 Lihat & Kelola Daftar Menu</button>
      <label>Jumlah</label>
      <input type="number" id="qty" value="1" min="1" oninput="hitungTotal()">
      <div class="total-preview"><span>Total Item Ini</span><strong id="totalPreview">Rp 0</strong></div>
      <button class="btn-keranjang" onclick="tambahKeKeranjang()">🛒 Tambah ke Keranjang</button>
      
      <div id="keranjangArea">
        <div style="font-size:13px; font-weight:bold; margin-bottom:8px;">Daftar Pesanan:</div>
        <div id="listKeranjang"></div>
        
        <div class="keranjang-total">
          <span>Total Belanja</span>
          <span id="totalKeranjang">Rp 0</span>
        </div>

        <div class="box-pembayaran">
          <label>Uang Dibayar (Rp)</label>
          <input type="number" id="uangDibayar" oninput="hitungKembalian()" placeholder="Contoh: 50000" min="0">
          
          <div class="kembalian-row">
            <span>Kembalian:</span>
            <strong id="uangKembalian">Rp 0</strong>
          </div>
        </div>

        <button class="btn-tambah" id="btnSimpanMasuk" onclick="simpanPemasukan()">+ Simpan Semua Pemasukan</button>
      </div>
    </div>

    <div id="panelKeluar" style="display:none;">
      <label>Keterangan</label>
      <input type="text" id="ketKeluar" placeholder="Contoh: Beli stok teh & gula">
      <label>Nominal (Rp)</label>
      <input type="number" id="nominalKeluar" placeholder="0" min="0">
      <button class="btn-tambah" id="btnSimpanKeluar" onclick="simpanPengeluaran()">+ Simpan Pengeluaran</button>
    </div>
    <div class="status" id="status"></div>
  </div>

  <div class="card" style="padding: 12px;">
    <button class="btn-kelola-menu" style="margin-top: 0; font-size: 13px; padding: 12px;" onclick="bukaModalRiwayat()">📜 Lihat Riwayat Transaksi</button>
  </div>

  <div class="logout-container">
    <button class="btn-logout" onclick="prosesLogout()">🚪 Keluar dari Aplikasi</button>
  </div>

  <!-- MODAL TAMBAH MENU -->
  <div class="modal" id="modalMenu">
    <div class="modal-content">
      <h3>➕ Tambah Menu Baru</h3>
      <label>Jenis</label>
      <select id="newJenis"><option value="minuman">Minuman</option><option value="jajanan">Jajanan</option></select>
      <label>Nama Menu</label>
      <input type="text" id="newNama" placeholder="Contoh: Es Teh">
      <label>Harga (Rp)</label>
      <input type="number" id="newHarga" placeholder="3000" min="0">
      <div class="modal-actions">
        <button class="batal" onclick="tutupModalMenu()">Batal</button>
        <button class="simpan" onclick="simpanMenuBaru()">Simpan</button>
      </div>
    </div>
  </div>

  <!-- MODAL DAFTAR MENU (DENGAN TAB) -->
  <div class="modal" id="modalDaftarMenu">
    <div class="modal-content">
      <h3 style="margin-bottom: 10px;">📋 Daftar Menu</h3>
      
      <!-- TAB UNTUK MINUMAN / JAJANAN -->
      <div class="tabs" style="margin-bottom: 10px;">
        <button class="active" onclick="setMenuTab('minuman', this)">🥤 Minuman</button>
        <button onclick="setMenuTab('jajanan', this)">🍢 Jajanan</button>
      </div>

      <div style="overflow-y: auto; max-height: 45vh; padding-right: 5px;">
        <!-- Bagian Minuman -->
        <div id="sectionMinuman">
          <div id="listMinuman"><div class="empty">Memuat menu...</div></div>
        </div>
        <!-- Bagian Jajanan -->
        <div id="sectionJajanan" style="display: none;">
          <div id="listJajanan"><div class="empty">Memuat menu...</div></div>
        </div>
      </div>

      <div class="modal-actions" style="margin-top: 15px; padding-top: 10px; border-top: 1px solid var(--border-color);">
        <button class="batal" onclick="tutupModalDaftarMenu()">Tutup</button>
        <button class="simpan" onclick="tutupModalDaftarMenu(); bukaModalMenu();">+ Tambah Menu</button>
      </div>
    </div>
  </div>

  <!-- MODAL RIWAYAT TRANSAKSI -->
  <div class="modal" id="modalRiwayat">
    <div class="modal-content">
      <h3 style="margin-bottom: 10px;">📜 Riwayat Transaksi</h3>
      <div class="filter">
        <button class="active" data-filter="semua" onclick="setFilter('semua', this)">Semua</button>
        <button data-filter="masuk" onclick="setFilter('masuk', this)">Masuk</button>
        <button data-filter="keluar" onclick="setFilter('keluar', this)">Keluar</button>
      </div>
      <div class="list" id="list" style="overflow-y: auto; max-height: 45vh;"></div>
      <button id="btnLihatTransaksi" class="btn-lihat-menu" onclick="toggleLihatTransaksi()" style="display: none; margin-bottom: 10px;">Tampilkan transaksi lainnya...</button>
      <div style="display:flex; gap:8px; margin-bottom: 10px;">
        <button onclick="muatData()" style="font-size:12px; padding:8px; cursor:pointer; background:var(--input-bg); border:1px solid var(--border-color); color:var(--text-color);">🔄 Muat Ulang</button>
        <button onclick="bukaSheet()" style="font-size:12px; padding:8px; cursor:pointer; background:var(--input-bg); border:1px solid var(--border-color); color:var(--text-color);">📄 Buka Sheet</button>
      </div>
      <div class="modal-actions">
        <button class="batal" onclick="tutupModalRiwayat()">Tutup Riwayat</button>
      </div>
    </div>
  </div>

</div>

<script src="script.js"></script>
</body>
</html>
