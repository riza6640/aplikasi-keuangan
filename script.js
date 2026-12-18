const URL_API = "https://script.google.com/macros/s/AKfycbzQihhZz_ALQDT2mCm_0hTSp6dtcqZ1_jM_VzHKqsYFBI89PKr1U5FNjctEgMwyzx7U/exec";
const PIN_RAHASIA = '1234';
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WIB_OFFSET = 7 * 60 * 60 * 1000;

let showAllTransaksi = false;
let keranjang = [];
let lastAutoDate = null;
let menu = { minuman: [], jajanan: [] };
let data = [];
let tabAktif = 'minuman';
let filter = 'semua';

const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

/* ============ HELPER WIB ============ */
function getWibNow() {
  const now = new Date();
  const wib = new Date(now.getTime() + WIB_OFFSET);
  return {
    year: wib.getUTCFullYear(),
    month: wib.getUTCMonth(),
    day: wib.getUTCDate(),
    hour: wib.getUTCHours(),
    minute: wib.getUTCMinutes(),
    second: wib.getUTCSeconds()
  };
}

function getTodayWibString() {
  const w = getWibNow();
  const d = String(w.day).padStart(2, '0');
  const m = String(w.month + 1).padStart(2, '0');
  return `${d}/${m}/${w.year}`;
}

function getTodayIsoDateWib() {
  const w = getWibNow();
  const d = String(w.day).padStart(2, '0');
  const m = String(w.month + 1).padStart(2, '0');
  return `${w.year}-${m}-${d}`;
}

function parseTanggalInputWib(str) {
  if (!str) return null;
  const parts = str.split('/');
  if (parts.length !== 3) return null;
  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);
  if (!d || !m || !y) return null;
  if (d < 1 || d > 31 || m < 1 || m > 12 || y < 2000 || y > 2100) return null;
  return { d, m, y };
}

function setTanggalInputKeHariIni() {
  const todayStr = getTodayWibString();
  const tglInput = document.getElementById('tglTransaksi');
  const picker = document.getElementById('hiddenDatePicker');
  if (tglInput) tglInput.value = todayStr;
  if (picker) picker.value = getTodayIsoDateWib();
  lastAutoDate = todayStr;
}

/* ============ KALENDER PICKER ============ */
function cobaShowPicker(e) {
  const el = e.target;
  if (typeof el.showPicker === 'function') {
    try { el.showPicker(); } catch (err) { /* biarkan default */ }
  }
}

function handleKalenderPilih(val) {
  if (!val) return;
  const parts = val.split('-');
  if (parts.length !== 3) return;
  const [y, m, d] = parts;
  document.getElementById('tglTransaksi').value = `${d}/${m}/${y}`;
  lastAutoDate = null;
}

function getTanggalLengkapWib() {
  const tanggalInput = document.getElementById('tglTransaksi').value.trim();
  const w = getWibNow();
  let y, m, d;
  if (!tanggalInput) {
    y = w.year; m = w.month + 1; d = w.day;
  } else {
    const parsed = parseTanggalInputWib(tanggalInput);
    if (!parsed) {
      alert('Format tanggal salah. Gunakan dd/mm/yyyy, contoh: 16/12/2026');
      return null;
    }
    y = parsed.y; m = parsed.m; d = parsed.d;
  }
  const utcMs = Date.UTC(y, m - 1, d, w.hour, w.minute, w.second) - WIB_OFFSET;
  return new Date(utcMs).toISOString();
}

function formatTanggalWib(str) {
  if (!str) return '';
  const parts = String(str).split(' ');
  const datePart = parts[0] || '';
  const timePart = parts[1] || '00:00:00';
  const [y, m, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  if (!y || !m || !d) return escapeHtml(str);
  const dt = new Date(Date.UTC(y, m - 1, d, h || 0, mi || 0, 0));
  const hari = dt.toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'UTC' });
  const tgl = dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const jam = dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(':', '.');
  return `${hari}, ${tgl}, ${jam}`;
}

function refreshTanggalJikaLewatTengahMalam() {
  const w = getWibNow();
  const isPastGrace = (w.hour >= 1) || (w.hour === 0 && w.minute >= 5);
  if (!isPastGrace) return;

  const today = getTodayWibString();
  const inputVal = document.getElementById('tglTransaksi').value.trim();

  if (lastAutoDate && inputVal === lastAutoDate && today !== lastAutoDate) {
    setTanggalInputKeHariIni();
  }
}

/* ============ TOGGLE REKAP BULANAN ============ */
function toggleRekap() {
  const body = document.getElementById('rekapBody');
  const btn = document.getElementById('btnToggleRekap');
  const hidden = body.style.display === 'none';
  body.style.display = hidden ? 'block' : 'none';
  btn.textContent = hidden ? 'Sembunyikan' : 'Tampilkan';
}

/* ============ THEME ============ */
function toggleTheme() {
  document.body.classList.toggle('dark-mode');
  const isDark = document.body.classList.contains('dark-mode');
  document.getElementById('themeToggle').textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('warung_theme', isDark ? 'dark' : 'light');
}

if (localStorage.getItem('warung_theme') === 'dark') {
  document.body.classList.add('dark-mode');
  document.getElementById('themeToggle').textContent = '☀️';
}

window.onload = function() {
  setTanggalInputKeHariIni();
  inisialisasiDropdownRekap();

  // Rekap Bulanan selalu tersembunyi saat aplikasi dibuka
  document.getElementById('rekapBody').style.display = 'none';
  document.getElementById('btnToggleRekap').textContent = 'Tampilkan';

  // Event delegation untuk hapus menu & transaksi (aman dari karakter khusus)
  document.addEventListener('click', async function(e) {
    const btnHapusMenu = e.target.closest('.btn-hapus-menu');
    if (btnHapusMenu) {
      const jenis = btnHapusMenu.dataset.jenis;
      const nama = decodeURIComponent(btnHapusMenu.dataset.nama || '');
      await hapusMenu(jenis, nama);
      return;
    }

    const btnHapusTrx = e.target.closest('.btn-hapus-trx');
    if (btnHapusTrx) {
      const id = decodeURIComponent(btnHapusTrx.dataset.id || '');
      await hapusTransaksi(id);
    }
  });

  if (sessionStorage.getItem('warung_logged_in') === 'true') {
    tampilkanAplikasi();
  } else {
    document.getElementById('pinInput').focus();
  }
};

function inisialisasiDropdownRekap() {
  const selBulan = document.getElementById('rekapBulan');
  const selTahun = document.getElementById('rekapTahun');
  const w = getWibNow();
  selBulan.innerHTML = NAMA_BULAN.map((b, i) => `<option value="${i}">${b}</option>`).join('');
  selBulan.value = w.month;
  let thnHtml = '';
  for (let i = w.year - 2; i <= w.year + 1; i++) thnHtml += `<option value="${i}">${i}</option>`;
  selTahun.innerHTML = thnHtml;
  selTahun.value = w.year;
}

function handleEnter(e) { if (e.key === 'Enter') prosesLogin(); }

function prosesLogin() {
  const input = document.getElementById('pinInput').value;
  const error = document.getElementById('loginError');
  if (input === PIN_RAHASIA) {
    sessionStorage.setItem('warung_logged_in', 'true');
    error.textContent = '';
    document.getElementById('pinInput').value = '';
    tampilkanAplikasi();
  } else {
    error.textContent = 'PIN salah, silakan coba lagi.';
    document.getElementById('pinInput').value = '';
  }
}

function prosesLogout() {
  if (!confirm('Yakin ingin keluar dari aplikasi?')) return;
  sessionStorage.removeItem('warung_logged_in');
  location.reload();
}

function tampilkanAplikasi() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appContent').style.display = 'block';
  muatMenu();
  muatData();
}

/* ============ API ============ */
async function callAPI(action, payloadData = {}) {
  try {
    const res = await fetch(URL_API, {
      method: 'POST',
      body: JSON.stringify({ action, ...payloadData })
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      return { error: `Respon server tidak valid (HTTP ${res.status})` };
    }
    if (!res.ok && !json.error) {
      return { error: `HTTP ${res.status}` };
    }
    return json;
  } catch (err) {
    console.error(err);
    alert('Gagal terhubung ke server. Periksa koneksi internet.');
    return { error: err.message };
  }
}

async function muatData() {
  const bulan = parseInt(document.getElementById('rekapBulan').value, 10);
  const tahun = parseInt(document.getElementById('rekapTahun').value, 10);
  document.getElementById('list').innerHTML = '<div class="empty">Memuat data…</div>';

  const res = await callAPI('getDataByMonth', { bulan, tahun });
  if (res.error) {
    document.getElementById('list').innerHTML = `<div class="empty">Gagal: ${escapeHtml(res.error)}</div>`;
    return;
  }

  const saldoTotal = Number(res.saldoTotal) || 0;
  const s = document.getElementById('saldo');
  s.textContent = rupiah(saldoTotal);
  s.className = 'saldo ' + (saldoTotal >= 0 ? 'plus' : 'minus');

  data = Array.isArray(res.data) ? res.data : [];
  data.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  renderRekap();
  renderRiwayat();
}

async function muatMenu() {
  const res = await callAPI('getAllMenu');
  if (res.error) {
    alert('Gagal memuat menu: ' + res.error);
    return;
  }
  menu.minuman = Array.isArray(res.minuman) ? res.minuman : [];
  menu.jajanan = Array.isArray(res.jajanan) ? res.jajanan : [];
  renderMenu();
}

function renderMenu() {
  const keyword = (document.getElementById('cariMenu')?.value || '').toLowerCase().trim();
  let listForDropdown;

  if (keyword) {
    const minumanMatch = menu.minuman
      .filter(m => String(m.nama || '').toLowerCase().includes(keyword))
      .map(m => ({ ...m, _jenis: 'minuman' }));
    const jajananMatch = menu.jajanan
      .filter(m => String(m.nama || '').toLowerCase().includes(keyword))
      .map(m => ({ ...m, _jenis: 'jajanan' }));
    listForDropdown = [...minumanMatch, ...jajananMatch];
  } else {
    listForDropdown = tabAktif === 'minuman' ? menu.minuman : menu.jajanan;
  }

  const sel = document.getElementById('menuPilih');
  if (listForDropdown.length === 0) {
    sel.innerHTML = '<option value="">— Menu tidak ditemukan —</option>';
  } else {
    sel.innerHTML = listForDropdown.map(m => {
      const badge = keyword ? (m._jenis === 'minuman' ? '🥤 Minuman' : '🍢 Jajanan') : '';
      const label = keyword
        ? `${escapeHtml(m.nama)} [${badge}] — ${rupiah(m.harga)}`
        : `${escapeHtml(m.nama)} — ${rupiah(m.harga)}`;
      return `<option value="${escapeHtml(m.nama)}">${label}</option>`;
    }).join('');
  }

  hitungTotal();
  document.getElementById('listMinuman').innerHTML =
    menu.minuman.length === 0 ? '<div class="empty">Belum ada menu</div>' : menu.minuman.map(m => menuItemHtml('minuman', m)).join('');
  document.getElementById('listJajanan').innerHTML =
    menu.jajanan.length === 0 ? '<div class="empty">Belum ada menu</div>' : menu.jajanan.map(m => menuItemHtml('jajanan', m)).join('');
}

function setMenuTab(tab) {
  const btnMin = document.getElementById('tabMenuMinuman');
  const btnJaj = document.getElementById('tabMenuJajanan');
  const secMin = document.getElementById('sectionMinuman');
  const secJaj = document.getElementById('sectionJajanan');
  if (tab === 'minuman') {
    btnMin.classList.add('active'); btnJaj.classList.remove('active');
    secMin.style.display = 'block'; secJaj.style.display = 'none';
  } else {
    btnMin.classList.remove('active'); btnJaj.classList.add('active');
    secMin.style.display = 'none'; secJaj.style.display = 'block';
  }
}

function menuItemHtml(jenis, m) {
  const encodedNama = encodeURIComponent(m.nama);
  return `<div class="menu-item">
    <span>${escapeHtml(m.nama)}</span>
    <div style="display:flex; align-items:center; gap:8px;">
      <span class="harga">${rupiah(m.harga)}</span>
      <button type="button" class="x btn-hapus-menu" data-jenis="${escapeHtml(jenis)}" data-nama="${encodedNama}" aria-label="Hapus ${escapeHtml(m.nama)}">✕</button>
    </div>
  </div>`;
}

function hitungTotal() {
  const m = menuSaatIni();
  const qty = parseInt(document.getElementById('qty').value, 10) || 0;
  document.getElementById('totalPreview').textContent = rupiah((m ? Number(m.harga) || 0 : 0) * qty);
}

function menuSaatIni() {
  const nama = document.getElementById('menuPilih').value;
  if (!nama) return null;
  return menu.minuman.find(m => m.nama === nama) || menu.jajanan.find(m => m.nama === nama);
}

function tambahKeKeranjang() {
  const m = menuSaatIni();
  const qty = parseInt(document.getElementById('qty').value, 10) || 0;
  if (!m) { alert('Pilih menu terlebih dahulu!'); return; }
  if (qty <= 0) { alert('Jumlah pesanan harus lebih dari 0!'); return; }

  const harga = Number(m.harga) || 0;
  const existingIndex = keranjang.findIndex(item => item.nama === m.nama);
  if (existingIndex !== -1) {
    keranjang[existingIndex].qty += qty;
  } else {
    keranjang.push({ nama: m.nama, harga, qty });
  }
  document.getElementById('qty').value = 1;
  hitungTotal();
  renderKeranjang();
}

function hapusDariKeranjang(index) {
  keranjang.splice(index, 1);
  renderKeranjang();
}

function renderKeranjang() {
  const area = document.getElementById('keranjangArea');
  const list = document.getElementById('listKeranjang');
  const elTotal = document.getElementById('totalKeranjang');

  if (keranjang.length === 0) {
    area.style.display = 'none';
    document.getElementById('uangDibayar').value = '';
    document.getElementById('uangKembalian').textContent = 'Rp 0';
    document.getElementById('uangKembalian').className = '';
    return;
  }

  area.style.display = 'block';
  list.innerHTML = keranjang.map((item, index) => `
    <div class="keranjang-item">
      <div>
        <strong>${item.qty}x</strong> ${escapeHtml(item.nama)} <br>
        <span style="font-size:11px;color:var(--text-muted);">@ ${rupiah(item.harga)}</span>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        <span style="font-weight:bold; color:var(--primary);">${rupiah(item.harga * item.qty)}</span>
        <button type="button" class="x" onclick="hapusDariKeranjang(${index})" aria-label="Hapus item">✕</button>
      </div>
    </div>
  `).join('');

  const total = keranjang.reduce((sum, item) => sum + (item.harga * item.qty), 0);
  elTotal.textContent = rupiah(total);
  hitungKembalian();
}

function hitungKembalian() {
  const total = keranjang.reduce((sum, item) => sum + (item.harga * item.qty), 0);
  const dibayar = parseInt(document.getElementById('uangDibayar').value, 10) || 0;
  const kembalian = dibayar - total;
  const elKembalian = document.getElementById('uangKembalian');

  if (dibayar === 0) {
    elKembalian.textContent = 'Rp 0';
    elKembalian.className = '';
  } else if (kembalian >= 0) {
    elKembalian.textContent = rupiah(kembalian);
    elKembalian.className = 'plus';
  } else {
    elKembalian.textContent = 'Kurang ' + rupiah(Math.abs(kembalian));
    elKembalian.className = 'minus';
  }
}

async function simpanPemasukan() {
  if (keranjang.length === 0) { alert('Keranjang masih kosong'); return; }
  refreshTanggalJikaLewatTengahMalam();

  const btn = document.getElementById('btnSimpanMasuk');
  const status = document.getElementById('status');
  const totalBayar = keranjang.reduce((sum, item) => sum + (item.harga * item.qty), 0);
  const dibayar = parseInt(document.getElementById('uangDibayar').value, 10) || 0;

  const tanggalISO = getTanggalLengkapWib();
  if (!tanggalISO) return;

  if (dibayar > 0 && dibayar < totalBayar) {
    if (!confirm('Uang yang dibayar kurang dari total belanja. Lanjutkan simpan?')) return;
  }

  let detailPesanan = keranjang.map(item => `${item.qty} ${item.nama}`).join(', ');
  if (dibayar > 0) {
    const kembalian = dibayar - totalBayar;
    detailPesanan += ` (Bayar: ${dibayar}, Kembali: ${kembalian})`;
  }

  const payload = { jenis: 'masuk', keterangan: 'Jual: ' + detailPesanan, nominal: totalBayar, tanggal: tanggalISO };

  btn.disabled = true; btn.textContent = 'Menyimpan…'; status.textContent = '';
  const res = await callAPI('addTransaction', { payload });
  btn.disabled = false; btn.textContent = '+ Simpan Semua Pemasukan';

  if (res.success) {
    keranjang = [];
    renderKeranjang();
    setTanggalInputKeHariIni();
    status.textContent = `✅ Tersimpan: Jual: ${detailPesanan}`;
    status.className = 'status ok';
    muatData();
  } else {
    status.textContent = '❌ ' + (res.error || 'Gagal menyimpan');
    status.className = 'status err';
  }
}

async function simpanPengeluaran() {
  refreshTanggalJikaLewatTengahMalam();

  const btn = document.getElementById('btnSimpanKeluar');
  const status = document.getElementById('status');
  const ket = document.getElementById('ketKeluar').value.trim();
  const nominal = parseInt(document.getElementById('nominalKeluar').value, 10);

  if (!ket) { status.textContent = 'Keterangan wajib diisi'; status.className = 'status err'; return; }
  if (!nominal || nominal <= 0) { status.textContent = 'Nominal harus > 0'; status.className = 'status err'; return; }

  const tanggalISO = getTanggalLengkapWib();
  if (!tanggalISO) return;

  const payload = { jenis: 'keluar', keterangan: ket, nominal, tanggal: tanggalISO };
  btn.disabled = true; btn.textContent = 'Menyimpan…'; status.textContent = '';

  const res = await callAPI('addTransaction', { payload });
  btn.disabled = false; btn.textContent = '+ Simpan Pengeluaran';

  if (res.success) {
    document.getElementById('ketKeluar').value = '';
    document.getElementById('nominalKeluar').value = '';
    setTanggalInputKeHariIni();
    status.textContent = '✅ Pengeluaran tersimpan: ' + rupiah(nominal);
    status.className = 'status ok';
    muatData();
  } else {
    status.textContent = '❌ ' + (res.error || 'Gagal menyimpan');
    status.className = 'status err';
  }
}

function setTab(tab, btn) {
  tabAktif = tab;
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('panelPemasukan').style.display = tab === 'keluar' ? 'none' : 'block';
  document.getElementById('panelKeluar').style.display = tab === 'keluar' ? 'block' : 'none';
  if (tab !== 'keluar') {
    const cariEl = document.getElementById('cariMenu');
    if (cariEl) cariEl.value = '';
    renderMenu();
  }
  document.getElementById('status').textContent = '';
}

function bukaModalMenu() {
  document.getElementById('modalMenu').classList.add('show');
  document.getElementById('newJenis').value = tabAktif === 'keluar' ? 'minuman' : tabAktif;
  document.getElementById('newNama').value = '';
  document.getElementById('newHarga').value = '';
  setTimeout(() => document.getElementById('newNama').focus(), 100);
}
function tutupModalMenu() { document.getElementById('modalMenu').classList.remove('show'); }
function bukaModalDaftarMenu() { document.getElementById('modalDaftarMenu').classList.add('show'); setMenuTab('minuman'); }
function tutupModalDaftarMenu() { document.getElementById('modalDaftarMenu').classList.remove('show'); }
function bukaModalRiwayat() { document.getElementById('modalRiwayat').classList.add('show'); }
function tutupModalRiwayat() { document.getElementById('modalRiwayat').classList.remove('show'); }

async function simpanMenuBaru() {
  const jenis = document.getElementById('newJenis').value;
  const nama = document.getElementById('newNama').value.trim();
  const harga = parseInt(document.getElementById('newHarga').value, 10);
  if (!nama || !harga || harga <= 0) { alert('Nama & harga wajib diisi dengan benar'); return; }
  const res = await callAPI('addMenu', { jenis, nama, harga });
  if (res.success) { tutupModalMenu(); muatMenu(); } else { alert('Gagal: ' + (res.error || 'Terjadi kesalahan')); }
}

async function hapusMenu(jenis, nama) {
  if (!confirm('Hapus menu "' + nama + '"?')) return;
  const res = await callAPI('deleteMenu', { jenis, nama });
  if (res.success) muatMenu(); else alert('Gagal: ' + (res.error || 'Terjadi kesalahan'));
}

async function hapusTransaksi(id) {
  if (!confirm('Hapus transaksi ini?')) return;
  const res = await callAPI('deleteTransaction', { id });
  if (res.success) muatData(); else alert('Gagal: ' + (res.error || 'Terjadi kesalahan'));
}

function setFilter(f, btn) {
  filter = f;
  document.querySelectorAll('.filter button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  showAllTransaksi = false;
  renderRiwayat();
}

function renderRekap() {
  const masuk = data.filter(t => t.jenis === 'masuk').reduce((a, b) => a + (Number(b.nominal) || 0), 0);
  const keluar = data.filter(t => t.jenis === 'keluar').reduce((a, b) => a + (Number(b.nominal) || 0), 0);
  const untung = masuk - keluar;
  document.getElementById('rekapMasuk').textContent = rupiah(masuk);
  document.getElementById('rekapKeluar').textContent = rupiah(keluar);
  const elUntung = document.getElementById('rekapUntung');
  elUntung.textContent = rupiah(untung);
  elUntung.style.color = untung >= 0 ? 'var(--primary)' : 'var(--danger)';
}

function toggleLihatTransaksi() {
  showAllTransaksi = !showAllTransaksi;
  renderRiwayat();
}

function renderRiwayat() {
  const list = document.getElementById('list');
  const tampil = filter === 'semua' ? data : data.filter(t => t.jenis === filter);
  const btnLihat = document.getElementById('btnLihatTransaksi');

  if (tampil.length === 0) {
    list.innerHTML = '<div class="empty">Belum ada transaksi di bulan ini</div>';
    btnLihat.style.display = 'none';
    return;
  }

  const limit = 2;
  const ditampilkan = showAllTransaksi ? tampil : tampil.slice(0, limit);
  list.innerHTML = ditampilkan.map(t => {
    const ket = (t.keterangan && String(t.keterangan).trim() !== '') ? t.keterangan : 'Tanpa Keterangan';
    const tgl = formatTanggalWib(t.timestamp);
    const encodedId = encodeURIComponent(t.id ?? '');
    const jenisClass = t.jenis === 'keluar' ? 'keluar' : 'masuk';
    const tanda = jenisClass === 'masuk' ? '+' : '-';

    return `<div class="item">
      <div class="info">
        <div class="ket">${escapeHtml(ket)}</div>
        <div class="meta">${tgl}</div>
      </div>
      <div class="action-right">
        <div class="nominal ${jenisClass}">${tanda} ${rupiah(t.nominal)}</div>
        <button type="button" class="hapus btn-hapus-trx" data-id="${encodedId}" aria-label="Hapus transaksi">✕</button>
      </div>
    </div>`;
  }).join('');

  if (tampil.length > limit) {
    btnLihat.style.display = 'block';
    btnLihat.textContent = showAllTransaksi ? 'Sembunyikan transaksi lainnya' : 'Tampilkan transaksi lainnya...';
  } else {
    btnLihat.style.display = 'none';
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function bukaSheet() {
  const res = await callAPI('getSheetUrl');
  if (res.url) {
    window.open(res.url, '_blank', 'noopener,noreferrer');
  } else {
    alert('URL Sheet tidak tersedia: ' + (res.error || 'Periksa Apps Script'));
  }
}
