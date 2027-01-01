const API_URL = 'https://script.google.com/macros/s/AKfycbzQihhZz_ALQDT2mCm_0hTSp6dtcqZ1_jM_VzHKqsYFBI89PKr1U5FNjctEgMwyzx7U/exec';
const PIN_RAHASIA = '1234';
const CACHE_MENU_STORAGE_KEY = 'warung_teh_menu_cache_v1';
const CACHE_SALDO_STORAGE_KEY = 'warung_teh_saldo_cache_v1';
const CACHE_REKAP_STORAGE_KEY = 'warung_teh_rekap_cache_v1';
const CACHE_TIME_OFFSET_KEY = 'warung_teh_time_offset_v1';
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const formatterIdr = new Intl.NumberFormat('id-ID');

let menuData = { minuman: [], jajanan: [] };
let transaksiBulanIni = [];
let saldoAktif = 0;
let tabAktif = 'minuman';
let menuTabAktif = 'minuman';
let pickerTabAktif = 'minuman';
let filterAktif = 'semua';
let keranjang = [];
let tampilkanSemuaTransaksi = false;
let tanggalTerakhirWib = '';
let periodeAktifKey = '';
let lastSyncMs = 0;
let serverTimeOffsetMs = 0;
let rolloverTimerId = null;

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function rupiah(n) {
  return 'Rp ' + formatterIdr.format(Number(n) || 0);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimestampWib(raw) {
  const str = String(raw || '').trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)(?:\s*WIB)?$/i);
  if (!match) return str;

  const [, tahun, bulan, hari, jam] = match;
  const idxBulan = Number(bulan) - 1;
  const namaBulan = NAMA_BULAN[idxBulan] || bulan;
  return `${jam}, ${Number(hari)} ${namaBulan} ${tahun} WIB`;
}

function muatTimeOffsetDariCacheLokal() {
  try {
    const raw = localStorage.getItem(CACHE_TIME_OFFSET_KEY);
    if (raw !== null && raw !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) serverTimeOffsetMs = parsed;
    }
  } catch (_) {}
}

function updateServerTimeOffset(serverMs) {
  const ms = Number(serverMs);
  if (!Number.isFinite(ms) || ms <= 0) return;
  serverTimeOffsetMs = ms - Date.now();
  try {
    localStorage.setItem(CACHE_TIME_OFFSET_KEY, String(serverTimeOffsetMs));
  } catch (_) {}
}

function syncOffsetFromPeriodeWib(periodeWib) {
  if (!periodeWib || !periodeWib.tanggalIso) return;
  const match = String(periodeWib.tanggalIso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return;

  const [, yStr, mStr, dStr] = match;
  const serverDayStartWibMs = Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)) - WIB_OFFSET_MS;
  const currentIso = getTodayIsoDateWib();

  if (currentIso !== periodeWib.tanggalIso) {
    try { localStorage.removeItem(CACHE_TIME_OFFSET_KEY); } catch (_) {}
    const wibNow = getWibNow();
    const jamMs =
      (wibNow.getUTCHours() * 3600 + wibNow.getUTCMinutes() * 60 + wibNow.getUTCSeconds()) * 1000;
    const clampedJamMs = Math.min(Math.max(jamMs, 60 * 1000), DAY_MS - 60 * 1000);
    updateServerTimeOffset(serverDayStartWibMs + clampedJamMs);
    terapkanTanggalServerWib(periodeWib.tanggalIso);
    sinkronPeriodeSekarang(true);
    return;
  }

  const diffMs = Math.abs((Date.now() + serverTimeOffsetMs) - serverDayStartWibMs);
  if (diffMs > DAY_MS) {
    updateServerTimeOffset(serverDayStartWibMs + 60 * 1000);
  }
}

function terapkanTanggalServerWib(tanggalIso) {
  const match = String(tanggalIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return;

  const [, yStr, mStr, dStr] = match;
  const serverUtcMidnightWib = Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)) - WIB_OFFSET_MS;
  if (getTodayIsoDateWib() !== tanggalIso) {
    updateServerTimeOffset(serverUtcMidnightWib + 60 * 60 * 1000);
  }

  const hiddenPicker = document.getElementById('hiddenDatePicker');
  const displayInput = document.getElementById('tglTransaksi');
  if (hiddenPicker) hiddenPicker.value = tanggalIso;
  if (displayInput) displayInput.value = formatIsoToDdMmYyyy(tanggalIso);
  tanggalTerakhirWib = tanggalIso;
}

function setSaldoUI(saldoTotal, simpanCache = true) {
  saldoAktif = Number(saldoTotal) || 0;
  const saldoEl = document.getElementById('saldo');
  if (!saldoEl) return;
  saldoEl.textContent = rupiah(saldoAktif);
  saldoEl.className = 'saldo ' + (saldoAktif >= 0 ? 'plus' : 'minus');
  if (simpanCache) {
    try {
      localStorage.setItem(CACHE_SALDO_STORAGE_KEY, String(saldoAktif));
    } catch (_) {}
  }
}

function muatSaldoDariCacheLokal() {
  try {
    const raw = localStorage.getItem(CACHE_SALDO_STORAGE_KEY);
    if (raw !== null && raw !== '') {
      setSaldoUI(Number(raw), false);
    }
  } catch (_) {}
}

function setRekapUI(periodeKey, masuk, keluar, simpanCache = true) {
  const m = Number(masuk) || 0;
  const k = Number(keluar) || 0;
  const u = m - k;
  document.getElementById('rekapMasuk').textContent = rupiah(m);
  document.getElementById('rekapKeluar').textContent = rupiah(k);
  document.getElementById('rekapUntung').textContent = rupiah(u);

  if (simpanCache && periodeKey) {
    try {
      localStorage.setItem(CACHE_REKAP_STORAGE_KEY, JSON.stringify({
        periodeKey,
        masuk: m,
        keluar: k,
        untung: u
      }));
    } catch (_) {}
  }
}

function muatRekapDariCacheLokal(periodeKey) {
  try {
    const raw = localStorage.getItem(CACHE_REKAP_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.periodeKey === periodeKey) {
      setRekapUI(periodeKey, parsed.masuk, parsed.keluar, false);
    } else {
      localStorage.removeItem(CACHE_REKAP_STORAGE_KEY);
    }
  } catch (_) {}
}

function getEffectiveNowMs() {
  return Date.now() + serverTimeOffsetMs;
}

function getWibNow() {
  const now = new Date(getEffectiveNowMs());
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + WIB_OFFSET_MS);
}

function getTodayIsoDateWib() {
  const wib = getWibNow();
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatIsoToDdMmYyyy(iso) {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function setTanggalInputKeHariIni() {
  const iso = getTodayIsoDateWib();
  const hiddenPicker = document.getElementById('hiddenDatePicker');
  const displayInput = document.getElementById('tglTransaksi');
  if (hiddenPicker) hiddenPicker.value = iso;
  if (displayInput) displayInput.value = formatIsoToDdMmYyyy(iso);
  tanggalTerakhirWib = iso;
}

function handleKalenderPilih(isoValue) {
  const displayInput = document.getElementById('tglTransaksi');
  if (displayInput) displayInput.value = formatIsoToDdMmYyyy(isoValue || getTodayIsoDateWib());
}

function cobaShowPicker(e) {
  if (e && e.target && typeof e.target.showPicker === 'function') {
    try {
      e.target.showPicker();
    } catch (_) {}
  }
}

function toggleTheme() {
  document.body.classList.toggle('dark-mode');
  const isDark = document.body.classList.contains('dark-mode');
  localStorage.setItem('warung_theme', isDark ? 'dark' : 'light');
  updateThemeButton();
}

function updateThemeButton() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;
  btn.textContent = document.body.classList.contains('dark-mode') ? '☀️' : '🌙';
}

function handleEnter(e) {
  if (e.key === 'Enter') prosesLogin();
}

function prosesLogin() {
  const pinInput = document.getElementById('pinInput');
  const errEl = document.getElementById('loginError');
  if (pinInput.value === PIN_RAHASIA) {
    sessionStorage.setItem('warung_auth', 'ok');
    errEl.textContent = '';
    tampilkanAplikasi();
  } else {
    errEl.textContent = 'PIN salah, silakan coba lagi.';
    pinInput.value = '';
    pinInput.focus();
  }
}

function prosesLogout() {
  sessionStorage.removeItem('warung_auth');
  document.getElementById('appContent').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('pinInput').value = '';
}

function tampilkanAplikasi() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appContent').style.display = 'block';
  muatTimeOffsetDariCacheLokal();
  setTanggalInputKeHariIni();
  sinkronPeriodeSekarang(true);
  muatSaldoDariCacheLokal();
  muatRekapDariCacheLokal(periodeAktifKey);
  muatMenuDariCacheLokal();
  jadwalkanCekLewat0001Wib();

  requestAnimationFrame(() => {
    sinkronPeriodeSekarang(false);
    Promise.allSettled([muatMenu(true), muatData(true, true)]);
  });
}

function ensureRekapOptions(bulanIni, tahunIni) {
  const selBulan = document.getElementById('rekapBulan');
  const selTahun = document.getElementById('rekapTahun');

  selBulan.innerHTML = NAMA_BULAN.map((nama, idx) =>
    `<option value="${idx}">${nama}</option>`
  ).join('');

  const years = [tahunIni - 1, tahunIni, tahunIni + 1];
  selTahun.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
}

function sinkronPeriodeSekarang(resetRiwayatJikaBeda = true) {
  const selBulan = document.getElementById('rekapBulan');
  const selTahun = document.getElementById('rekapTahun');
  if (!selBulan || !selTahun) return false;

  const wib = getWibNow();
  const bulanIni = wib.getUTCMonth();
  const tahunIni = wib.getUTCFullYear();
  const nextKey = `${tahunIni}-${bulanIni}`;

  ensureRekapOptions(bulanIni, tahunIni);
  selBulan.selectedIndex = bulanIni;
  selBulan.value = String(bulanIni);

  const idxTahun = Array.from(selTahun.options).findIndex(o => Number(o.value) === tahunIni);
  if (idxTahun >= 0) selTahun.selectedIndex = idxTahun;
  selTahun.value = String(tahunIni);

  const changed = Boolean(periodeAktifKey && periodeAktifKey !== nextKey);
  if (changed && resetRiwayatJikaBeda) {
    transaksiBulanIni = [];
    tampilkanSemuaTransaksi = false;
    renderRiwayat();
    setRekapUI(nextKey, 0, 0, true);
  }

  periodeAktifKey = nextKey;
  return changed;
}

function initRekapSelect(forceLatest = false) {
  return sinkronPeriodeSekarang(forceLatest);
}

function toggleRekap() {
  const body = document.getElementById('rekapBody');
  const btn = document.getElementById('btnToggleRekap');
  const isHidden = body.style.display === 'none';
  body.style.display = isHidden ? 'block' : 'none';
  btn.textContent = isHidden ? 'Sembunyikan' : 'Tampilkan';
  if (isHidden) {
    sinkronPeriodeSekarang(true);
    muatData(true, true);
  }
}

function setStatus(msg, isErr = false) {
  const el = document.getElementById('status');
  el.textContent = msg || '';
  el.className = 'status ' + (msg ? (isErr ? 'err' : 'ok') : '');
}

async function callAPI(action, extra = {}) {
  const res = await fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({ action, ...extra })
  });

  const dateHeader = res.headers.get('date');
  if (dateHeader) {
    const parsedHeaderMs = Date.parse(dateHeader);
    if (Number.isFinite(parsedHeaderMs)) updateServerTimeOffset(parsedHeaderMs);
  }

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    throw new Error('Respons server tidak valid');
  }
  if (data && data.error) throw new Error(data.error);
  if (data && data.serverTimeMs) updateServerTimeOffset(data.serverTimeMs);
  return data;
}

function muatMenuDariCacheLokal() {
  try {
    const raw = localStorage.getItem(CACHE_MENU_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.minuman) && Array.isArray(parsed.jajanan)) {
      menuData = parsed;
      renderMenu();
    }
  } catch (_) {}
}

async function muatMenu(forceRefresh = false) {
  try {
    const data = await callAPI('getAllMenu', { forceRefresh });
    menuData = {
      minuman: Array.isArray(data.minuman) ? data.minuman : [],
      jajanan: Array.isArray(data.jajanan) ? data.jajanan : []
    };
    try {
      localStorage.setItem(CACHE_MENU_STORAGE_KEY, JSON.stringify(menuData));
    } catch (_) {}
    renderMenu();
    if (document.getElementById('modalDaftarMenu').classList.contains('show')) {
      renderDaftarMenuModal();
    }
  } catch (err) {
    setStatus('Gagal memuat menu: ' + err.message, true);
  }
}

function setTab(tab, el) {
  tabAktif = tab;
  document.querySelectorAll('.tabs .tab').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');

  const isKeluar = tab === 'keluar';
  document.getElementById('panelPemasukan').style.display = isKeluar ? 'none' : 'block';
  document.getElementById('panelKeluar').style.display = isKeluar ? 'block' : 'none';
  document.getElementById('cariMenu').value = '';
  renderMenu();
}

function sinkronLabelMenuTerpilih() {
  const info = getSelectedMenuInfo();
  const labelEl = document.getElementById('labelMenuTerpilih');
  if (!labelEl) return;
  labelEl.textContent = info ? `${info.nama} — ${rupiah(info.harga)}` : '— Pilih menu —';
}

function renderMenu() {
  const keyword = (document.getElementById('cariMenu').value || '').trim().toLowerCase();
  let listForDropdown = [];

  if (keyword) {
    const semua = [
      ...menuData.minuman.map(m => ({ ...m, _jenis: 'minuman' })),
      ...menuData.jajanan.map(m => ({ ...m, _jenis: 'jajanan' }))
    ];
    listForDropdown = semua.filter(m => m.nama.toLowerCase().includes(keyword));
  } else {
    const sumber = tabAktif === 'jajanan' ? menuData.jajanan : menuData.minuman;
    listForDropdown = sumber.map(m => ({ ...m, _jenis: tabAktif === 'jajanan' ? 'jajanan' : 'minuman' }));
  }

  const sel = document.getElementById('menuPilih');
  if (listForDropdown.length === 0) {
    sel.innerHTML = '<option value="">— Menu tidak ditemukan —</option>';
  } else {
    sel.innerHTML = listForDropdown.map(m => {
      const badge = keyword ? (m._jenis === 'minuman' ? '🥤' : '🍢') : '';
      const label = keyword
        ? `${escapeHtml(m.nama)} [${badge}] — ${rupiah(m.harga)}`
        : `${escapeHtml(m.nama)} — ${rupiah(m.harga)}`;
      return `<option value="${escapeHtml(m.nama)}" data-harga="${Number(m.harga) || 0}" data-jenis="${m._jenis}">${label}</option>`;
    }).join('');
  }
  sinkronLabelMenuTerpilih();
  hitungTotal();
}

function bukaModalPilihMenu() {
  const keyword = (document.getElementById('cariMenu').value || '').trim();
  const searchEl = document.getElementById('pickerCariMenu');
  if (searchEl) searchEl.value = keyword;
  setPickerTab(tabAktif === 'jajanan' ? 'jajanan' : 'minuman');
  document.getElementById('modalPilihMenu').classList.add('show');
}

function tutupModalPilihMenu() {
  document.getElementById('modalPilihMenu').classList.remove('show');
}

function setPickerTab(jenis) {
  pickerTabAktif = jenis === 'jajanan' ? 'jajanan' : 'minuman';
  const btnMinuman = document.getElementById('pickerTabMinuman');
  const btnJajanan = document.getElementById('pickerTabJajanan');
  if (btnMinuman) btnMinuman.classList.toggle('active', pickerTabAktif === 'minuman');
  if (btnJajanan) btnJajanan.classList.toggle('active', pickerTabAktif === 'jajanan');
  renderModalPilihMenu();
}

function renderModalPilihMenu() {
  const listEl = document.getElementById('listPickerMenu');
  if (!listEl) return;

  const keyword = ((document.getElementById('pickerCariMenu') && document.getElementById('pickerCariMenu').value) || '')
    .trim()
    .toLowerCase();

  const sumber = keyword
    ? [
        ...menuData.minuman.map(m => ({ ...m, _jenis: 'minuman' })),
        ...menuData.jajanan.map(m => ({ ...m, _jenis: 'jajanan' }))
      ].filter(m => m.nama.toLowerCase().includes(keyword))
    : (pickerTabAktif === 'jajanan' ? menuData.jajanan : menuData.minuman).map(m => ({
        ...m,
        _jenis: pickerTabAktif
      }));

  if (sumber.length === 0) {
    listEl.innerHTML = '<div class="empty">Menu tidak ditemukan.</div>';
    return;
  }

  const infoAktif = getSelectedMenuInfo();
  listEl.innerHTML = sumber.map(m => {
    const isSelected = infoAktif && infoAktif.nama === m.nama && infoAktif.jenis === m._jenis;
    const badge = keyword ? (m._jenis === 'minuman' ? '🥤 ' : '🍢 ') : '';
    return `
      <button type="button" class="picker-option${isSelected ? ' selected' : ''}" onclick="pilihMenuDariModal('${escapeHtml(m.nama)}', ${Number(m.harga) || 0}, '${m._jenis}')">
        <span>${badge}${escapeHtml(m.nama)}</span>
        <span class="harga">${rupiah(m.harga)}</span>
      </button>
    `;
  }).join('');
}

function pilihMenuDariModal(nama, harga, jenis) {
  const sel = document.getElementById('menuPilih');
  const cariInput = document.getElementById('cariMenu');
  if (cariInput) cariInput.value = '';

  tabAktif = jenis === 'jajanan' ? 'jajanan' : 'minuman';
  document.querySelectorAll('.tabs .tab').forEach((b, idx) => {
    if (idx < 2) {
      const isMatch = (idx === 0 && tabAktif === 'minuman') || (idx === 1 && tabAktif === 'jajanan');
      b.classList.toggle('active', isMatch);
    }
  });

  renderMenu();
  if (sel) {
    const matchOpt = Array.from(sel.options).find(o => o.value === nama);
    if (matchOpt) {
      sel.value = nama;
    } else {
      sel.innerHTML = `<option value="${escapeHtml(nama)}" data-harga="${Number(harga) || 0}" data-jenis="${tabAktif}">${escapeHtml(nama)} — ${rupiah(harga)}</option>`;
    }
  }
  sinkronLabelMenuTerpilih();
  hitungTotal();
  tutupModalPilihMenu();
}

function getSelectedMenuInfo() {
  const sel = document.getElementById('menuPilih');
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.value) return null;
  return {
    nama: opt.value,
    harga: Number(opt.dataset.harga) || 0,
    jenis: opt.dataset.jenis || tabAktif
  };
}

function hitungTotal() {
  const info = getSelectedMenuInfo();
  const qty = Math.max(1, Number(document.getElementById('qty').value) || 1);
  const total = info ? info.harga * qty : 0;
  document.getElementById('totalPreview').textContent = rupiah(total);
}

function tambahKeKeranjang() {
  const info = getSelectedMenuInfo();
  const qty = Math.max(1, Number(document.getElementById('qty').value) || 1);
  if (!info) {
    setStatus('Pilih menu terlebih dahulu.', true);
    return;
  }

  const existing = keranjang.find(item => item.nama === info.nama && item.jenis === info.jenis);
  if (existing) {
    existing.qty += qty;
  } else {
    keranjang.push({ nama: info.nama, harga: info.harga, qty, jenis: info.jenis });
  }
  document.getElementById('qty').value = 1;
  hitungTotal();
  renderKeranjang();
  setStatus('');
}

function hapusItemKeranjang(index) {
  keranjang.splice(index, 1);
  renderKeranjang();
}

function renderKeranjang() {
  const area = document.getElementById('keranjangArea');
  const listEl = document.getElementById('listKeranjang');
  if (keranjang.length === 0) {
    area.style.display = 'none';
    listEl.innerHTML = '';
    document.getElementById('totalKeranjang').textContent = rupiah(0);
    hitungKembalian();
    return;
  }

  area.style.display = 'block';
  let grandTotal = 0;
  listEl.innerHTML = keranjang.map((item, idx) => {
    const subtotal = item.harga * item.qty;
    grandTotal += subtotal;
    return `
      <div class="keranjang-item">
        <span>${escapeHtml(item.nama)} × ${item.qty}</span>
        <span>${rupiah(subtotal)} <button type="button" class="x" onclick="hapusItemKeranjang(${idx})">✕</button></span>
      </div>
    `;
  }).join('');
  document.getElementById('totalKeranjang').textContent = rupiah(grandTotal);
  hitungKembalian();
}

function hitungKembalian() {
  const total = keranjang.reduce((sum, item) => sum + item.harga * item.qty, 0);
  const dibayar = Number(document.getElementById('uangDibayar').value) || 0;
  const el = document.getElementById('uangKembalian');
  el.className = '';

  if (!dibayar) {
    el.textContent = rupiah(0);
    return;
  }
  const selisih = dibayar - total;
  if (selisih >= 0) {
    el.textContent = rupiah(selisih);
    el.classList.add('plus');
  } else {
    el.textContent = 'Kurang ' + rupiah(Math.abs(selisih));
    el.classList.add('minus');
  }
}

async function simpanPemasukan() {
  if (keranjang.length === 0) return;
  const btn = document.getElementById('btnSimpanMasuk');
  btn.disabled = true;
  setStatus('Menyimpan pemasukan...');

  const saldoSebelum = saldoAktif;
  const totalNominal = keranjang.reduce((sum, item) => sum + item.harga * item.qty, 0);
  const ringkasan = keranjang.map(item => `${item.qty} ${item.nama}`).join(', ');
  const keterangan = keranjang.length > 1
    ? `Jual: ${ringkasan}`
    : `${keranjang[0].nama} (${keranjang[0].qty}x)`;

  setSaldoUI(saldoAktif + totalNominal);

  try {
    const res = await callAPI('addTransaction', {
      payload: {
        jenis: 'masuk',
        keterangan,
        nominal: totalNominal
      }
    });
    if (res && res.success === false) throw new Error(res.error || 'Gagal menyimpan transaksi');

    keranjang = [];
    document.getElementById('uangDibayar').value = '';
    renderKeranjang();
    setTanggalInputKeHariIni();
    sinkronPeriodeSekarang(true);
    setStatus('Semua pemasukan tersimpan.');
    muatData(false, true);
  } catch (err) {
    setSaldoUI(saldoSebelum);
    setStatus('Gagal menyimpan: ' + err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function simpanPengeluaran() {
  const ket = (document.getElementById('ketKeluar').value || '').trim();
  const nominal = Number(document.getElementById('nominalKeluar').value) || 0;
  if (!ket || nominal <= 0) {
    setStatus('Isi keterangan dan nominal pengeluaran.', true);
    return;
  }

  const btn = document.getElementById('btnSimpanKeluar');
  btn.disabled = true;
  setStatus('Menyimpan pengeluaran...');

  const saldoSebelum = saldoAktif;
  setSaldoUI(saldoAktif - nominal);

  try {
    const res = await callAPI('addTransaction', {
      payload: {
        jenis: 'keluar',
        keterangan: ket,
        nominal
      }
    });
    if (res && res.success === false) throw new Error(res.error || 'Gagal menyimpan transaksi');

    document.getElementById('ketKeluar').value = '';
    document.getElementById('nominalKeluar').value = '';
    setTanggalInputKeHariIni();
    sinkronPeriodeSekarang(true);
    setStatus('Pengeluaran tersimpan.');
    muatData(false, true);
  } catch (err) {
    setSaldoUI(saldoSebelum);
    setStatus('Gagal menyimpan: ' + err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function muatData(forceRefresh = false, summaryOnly = false) {
  const bulan = Number(document.getElementById('rekapBulan').value);
  const tahun = Number(document.getElementById('rekapTahun').value);
  const periodeKey = `${tahun}-${bulan}`;
  const isModalRiwayatOpen = document.getElementById('modalRiwayat').classList.contains('show');
  const onlySummary = summaryOnly && !isModalRiwayatOpen;

  try {
    const res = await callAPI('getDataByMonth', {
      bulan,
      tahun,
      forceRefresh,
      summaryOnly: onlySummary
    });
    lastSyncMs = Date.now();
    setSaldoUI(Number(res.saldoTotal) || 0);

    if (res.periodeWib && typeof res.periodeWib.bulan === 'number' && typeof res.periodeWib.tahun === 'number') {
      syncOffsetFromPeriodeWib(res.periodeWib);
      const serverKey = `${res.periodeWib.tahun}-${res.periodeWib.bulan}`;
      const serverIso = res.periodeWib.tanggalIso;
      if (serverIso && tanggalTerakhirWib !== serverIso) {
        terapkanTanggalServerWib(serverIso);
      }
      if (periodeAktifKey && periodeAktifKey !== serverKey) {
        sinkronPeriodeSekarang(true);
      }
    }

    const masuk = Number(res.masukBulanIni) || 0;
    const keluar = Number(res.keluarBulanIni) || 0;
    setRekapUI(periodeKey, masuk, keluar, true);

    if (!onlySummary) {
      transaksiBulanIni = Array.isArray(res.data) ? res.data.slice().reverse() : [];
      if (isModalRiwayatOpen) {
        renderRiwayat();
      }
    }
  } catch (err) {
    setStatus('Gagal memuat data: ' + err.message, true);
  }
}

function setFilter(filter, el) {
  filterAktif = filter;
  tampilkanSemuaTransaksi = false;
  document.querySelectorAll('.filter button').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  renderRiwayat();
}

function toggleLihatTransaksi() {
  tampilkanSemuaTransaksi = !tampilkanSemuaTransaksi;
  renderRiwayat();
}

function renderRiwayat() {
  const listEl = document.getElementById('list');
  const btnMore = document.getElementById('btnLihatTransaksi');
  const filtered = transaksiBulanIni.filter(t => filterAktif === 'semua' || t.jenis === filterAktif);

  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="empty">Belum ada transaksi.</div>';
    btnMore.style.display = 'none';
    return;
  }

  const limit = tampilkanSemuaTransaksi ? filtered.length : 15;
  const visible = filtered.slice(0, limit);

  listEl.innerHTML = visible.map(t => `
    <div class="item">
      <div class="info">
        <div class="ket">${escapeHtml(t.keterangan)}</div>
        <div class="meta">${escapeHtml(formatTimestampWib(t.timestamp))}</div>
      </div>
      <div class="action-right">
        <span class="nominal ${t.jenis === 'masuk' ? 'masuk' : 'keluar'}">${t.jenis === 'masuk' ? '+' : '-'}${rupiah(t.nominal)}</span>
        <button type="button" class="hapus" onclick="hapusTransaksi('${escapeHtml(t.id)}')" aria-label="Hapus">🗑️</button>
      </div>
    </div>
  `).join('');

  if (filtered.length > 15) {
    btnMore.style.display = 'block';
    btnMore.textContent = tampilkanSemuaTransaksi ? 'Sembunyikan sebagian' : `Tampilkan transaksi lainnya (${filtered.length - 15})...`;
  } else {
    btnMore.style.display = 'none';
  }
}

async function hapusTransaksi(id) {
  if (!id) return;
  const saldoSebelum = saldoAktif;
  const target = transaksiBulanIni.find(t => t.id === id);

  if (target) {
    const delta = target.jenis === 'masuk' ? -(Number(target.nominal) || 0) : (Number(target.nominal) || 0);
    setSaldoUI(saldoAktif + delta);
    transaksiBulanIni = transaksiBulanIni.filter(t => t.id !== id);
    renderRiwayat();
  }

  try {
    const res = await callAPI('deleteTransaction', { id });
    if (res && res.success === false) throw new Error(res.error || 'Gagal menghapus transaksi');
    muatData(false, false);
  } catch (err) {
    setSaldoUI(saldoSebelum);
    setStatus('Gagal menghapus transaksi: ' + err.message, true);
    muatData(true, false);
  }
}

function bukaModalMenu() {
  document.getElementById('newJenis').value = tabAktif === 'jajanan' ? 'jajanan' : 'minuman';
  document.getElementById('newNama').value = '';
  document.getElementById('newHarga').value = '';
  document.getElementById('modalMenu').classList.add('show');
}

function tutupModalMenu() {
  document.getElementById('modalMenu').classList.remove('show');
}

async function simpanMenuBaru() {
  const jenis = document.getElementById('newJenis').value;
  const nama = (document.getElementById('newNama').value || '').trim();
  const harga = Number(document.getElementById('newHarga').value) || 0;
  if (!nama || harga <= 0) return;

  try {
    const res = await callAPI('addMenu', { jenis, nama, harga });
    if (res && res.success === false) throw new Error(res.error);
    tutupModalMenu();
    await muatMenu(true);
  } catch (err) {
    setStatus('Gagal menambah menu: ' + err.message, true);
  }
}

function bukaModalDaftarMenu() {
  renderDaftarMenuModal();
  document.getElementById('modalDaftarMenu').classList.add('show');
  muatMenu(true);
}

function tutupModalDaftarMenu() {
  document.getElementById('modalDaftarMenu').classList.remove('show');
}

function setMenuTab(jenis) {
  menuTabAktif = jenis;
  document.getElementById('tabMenuMinuman').classList.toggle('active', jenis === 'minuman');
  document.getElementById('tabMenuJajanan').classList.toggle('active', jenis === 'jajanan');
  document.getElementById('sectionMinuman').style.display = jenis === 'minuman' ? 'block' : 'none';
  document.getElementById('sectionJajanan').style.display = jenis === 'jajanan' ? 'block' : 'none';
}

function renderDaftarMenuModal() {
  const renderList = (items, jenis) => {
    if (!items || items.length === 0) return '<div class="empty">Belum ada menu.</div>';
    return items.map(m => `
      <div class="menu-item">
        <span>${escapeHtml(m.nama)}</span>
        <span>
          <span class="harga">${rupiah(m.harga)}</span>
          <button type="button" class="x" onclick="hapusMenu('${jenis}', '${escapeHtml(m.nama)}')">✕</button>
        </span>
      </div>
    `).join('');
  };
  document.getElementById('listMinuman').innerHTML = renderList(menuData.minuman, 'minuman');
  document.getElementById('listJajanan').innerHTML = renderList(menuData.jajanan, 'jajanan');
}

async function hapusMenu(jenis, nama) {
  try {
    const res = await callAPI('deleteMenu', { jenis, nama });
    if (res && res.success === false) throw new Error(res.error);
    await muatMenu(true);
  } catch (err) {
    setStatus('Gagal menghapus menu: ' + err.message, true);
  }
}

function bukaModalRiwayat() {
  renderRiwayat();
  document.getElementById('modalRiwayat').classList.add('show');
  muatData(true, false);
}

function tutupModalRiwayat() {
  document.getElementById('modalRiwayat').classList.remove('show');
}

async function bukaSheet() {
  try {
    const res = await callAPI('getSheetUrl');
    if (res && res.url) window.open(res.url, '_blank', 'noopener');
  } catch (err) {
    setStatus('Gagal membuka Sheet: ' + err.message, true);
  }
}

function cekPergantianHariWib() {
  const today = getTodayIsoDateWib();
  if (tanggalTerakhirWib && today !== tanggalTerakhirWib) {
    setTanggalInputKeHariIni();
    sinkronPeriodeSekarang(true);
    if (sessionStorage.getItem('warung_auth') === 'ok') {
      muatData(true, true);
    }
  }
}

function jadwalkanCekLewat0001Wib() {
  if (rolloverTimerId) clearTimeout(rolloverTimerId);
  const wib = getWibNow();
  const next0001WibUtcMs = Date.UTC(
    wib.getUTCFullYear(),
    wib.getUTCMonth(),
    wib.getUTCDate() + 1,
    0, 1, 0, 0
  ) - WIB_OFFSET_MS;
  const delayMs = Math.max(1000, next0001WibUtcMs - getEffectiveNowMs());

  rolloverTimerId = setTimeout(() => {
    cekPergantianHariWib();
    jadwalkanCekLewat0001Wib();
  }, delayMs);
}

function sinkronSaatKembali() {
  if (sessionStorage.getItem('warung_auth') !== 'ok') return;
  if (Date.now() - lastSyncMs < 4000) return;
  setTanggalInputKeHariIni();
  const changed = sinkronPeriodeSekarang(true);
  jadwalkanCekLewat0001Wib();
  const isModalRiwayatOpen = document.getElementById('modalRiwayat').classList.contains('show');
  Promise.allSettled([
    muatMenu(true),
    muatData(true, changed ? true : !isModalRiwayatOpen)
  ]);
}

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('warung_theme') === 'dark') {
    document.body.classList.add('dark-mode');
  }
  updateThemeButton();
  muatTimeOffsetDariCacheLokal();
  setTanggalInputKeHariIni();
  sinkronPeriodeSekarang(false);
  jadwalkanCekLewat0001Wib();

  if (sessionStorage.getItem('warung_auth') === 'ok') {
    tampilkanAplikasi();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sinkronSaatKembali();
  });
  window.addEventListener('focus', sinkronSaatKembali);

  setInterval(() => {
    cekPergantianHariWib();
  }, 30000);
});
