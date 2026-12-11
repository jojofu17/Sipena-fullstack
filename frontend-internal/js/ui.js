// ============================================================
// ui.js (PORTAL INTERNAL) — Komponen tampilan bersama: toast, badge,
// format, sidebar petugas/admin, modal, paginasi, keadaan kosong/memuat.
// ============================================================
const UI = {
  // ---------- Keamanan tampilan ----------
  escapeHtml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  },

  refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
  },

  // ---------- Toast (kanan atas) ----------
  toast(pesan, jenis = 'sukses') {
    let wadah = document.querySelector('.wadah-toast');
    if (!wadah) {
      wadah = document.createElement('div');
      wadah.className = 'wadah-toast';
      document.body.appendChild(wadah);
    }
    const ikon = { sukses: 'check-circle-2', gagal: 'alert-circle', info: 'info' }[jenis] || 'info';
    const el = document.createElement('div');
    el.className = `toast toast-${jenis}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="toast-ikon"><i data-lucide="${ikon}"></i></span><span>${this.escapeHtml(pesan)}</span>`;
    wadah.appendChild(el);
    this.refreshIcons();
    setTimeout(() => el.remove(), 4200);
  },

  // ---------- Badge ----------
  kelasStatus(status) {
    return String(status || '').toLowerCase().replace(/\s+/g, '-');
  },
  statusBadge(status) {
    return `<span class="badge badge-status-${this.kelasStatus(status)}">${this.escapeHtml(status)}</span>`;
  },
  prioritasBadge(p) {
    if (!p) return '<span class="teks-abu kecil">belum ditetapkan</span>';
    const kelas = { Urgent: 'pill-urgent', High: 'pill-high', Normal: 'pill-normal' }[p] || '';
    return `<span class="pill-prioritas ${kelas}">${this.escapeHtml(p)}</span>`;
  },
  kanalBadge(k) {
    const ikon = {
      'Portal Online': 'globe', 'Tatap Muka': 'handshake', WhatsApp: 'message-circle',
      Email: 'mail', Surat: 'mail-open',
    }[k || 'Portal Online'] || 'inbox';
    return `<span class="chip-kanal"><i data-lucide="${ikon}"></i>${this.escapeHtml(k || 'Portal Online')}</span>`;
  },
  // Badge SLA bertahap sesuai SOP: verifikasi maks 3 hari, tindak lanjut
  // maks 5 hari. Contoh tampilan: "verifikasi 1/3 hr", "lewat SLA".
  badgeSla(sla) {
    if (!sla) return '';
    const tahap = (sla.tahap || 'Verifikasi').toLowerCase();
    return sla.terlambat
      ? `<span class="badge-terlambat"><i data-lucide="alarm-clock" style="width:12px;height:12px"></i>${tahap} lewat ${sla.target_hari} hr</span>`
      : `<span class="badge-menunggu">${tahap} ${sla.menunggu_hari}/${sla.target_hari} hr</span>`;
  },

  // ---------- Format ----------
  formatTanggal(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  },
  formatTanggalWaktu(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleString('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  },
  formatUkuran(byte) {
    if (byte == null) return '-';
    if (byte < 1024) return `${byte} B`;
    if (byte < 1024 * 1024) return `${(byte / 1024).toFixed(1)} KB`;
    return `${(byte / (1024 * 1024)).toFixed(2)} MB`;
  },
  inisial(nama) {
    return String(nama || '?').trim().split(/\s+/).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
  },

  // ---------- Keadaan ----------
  kosong(judul, pesan, ikon = 'inbox') {
    return `<div class="keadaan-kosong"><i data-lucide="${ikon}"></i>
      <div class="judul-kosong">${this.escapeHtml(judul)}</div>
      <div>${this.escapeHtml(pesan || '')}</div></div>`;
  },
  memuat(teks = 'Memuat data...') {
    return `<div class="pemuat"><span class="spinner"></span>${this.escapeHtml(teks)}</div>`;
  },
  tombolMemuat(tombol, memuat) {
    if (!tombol) return;
    tombol.disabled = memuat;
    if (memuat) { tombol.dataset.labelAwal = tombol.innerHTML; tombol.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Memproses...'; }
    else if (tombol.dataset.labelAwal) { tombol.innerHTML = tombol.dataset.labelAwal; }
  },

  // ---------- Error form ----------
  tampilkanErrorForm(form, err) {
    form.querySelectorAll('.pesan-error').forEach((el) => { el.classList.remove('tampil'); el.textContent = ''; });
    form.querySelectorAll('.input').forEach((el) => el.classList.remove('input-error'));
    if (err && err.data && typeof err.data === 'object') {
      Object.entries(err.data).forEach(([field, pesan]) => {
        const input = form.querySelector(`[name="${field}"]`);
        const kotak = form.querySelector(`#error-${field}`);
        if (input) input.classList.add('input-error');
        if (kotak) { kotak.textContent = pesan; kotak.classList.add('tampil'); }
      });
    }
    if (err && (!err.data || Object.keys(err.data).length === 0)) {
      this.toast(err.message || 'Terjadi kesalahan.', 'gagal');
    }
  },

  // ---------- Lampiran tanggapan (dokumentasi tindak lanjut) ----------
  // Render dokumentasi petugas: gambar pratinjau inline, video player,
  // selainnya chip unduh. Berkas dimuat lewat apiBerkasUrl (object URL
  // dengan token) saat aplikasi berjalan lewat server.
  lampiranTanggapan(list) {
    if (!list || !list.length) return '';
    const item = (l) => {
      const nama = this.escapeHtml(l.nama_berkas);
      const attrSumber = `data-pratinjau="/lampiran/${l.id_lampiran}"`;
      if (String(l.jenis || '').startsWith('image/')) {
        return `<figure class="lamp-tanggapan lamp-gambar"><img loading="lazy" alt="${nama}" ${attrSumber}>
          <figcaption class="kecil teks-abu">${nama} &middot; ${this.formatUkuran(l.ukuran)}</figcaption></figure>`;
      }
      if (String(l.jenis || '').startsWith('video/')) {
        return `<figure class="lamp-tanggapan lamp-video"><video controls preload="metadata" ${attrSumber}></video>
          <figcaption class="kecil teks-abu">${nama} &middot; ${this.formatUkuran(l.ukuran)}</figcaption></figure>`;
      }
      return `<div class="baris-berkas">
        <i data-lucide="file-text" style="color:var(--primer)"></i>
        <span class="nama-berkas">${nama}</span>
        <span class="kecil teks-abu">${this.formatUkuran(l.ukuran)}</span>
        <button type="button" class="tombol tombol-sekunder tombol-kecil" data-unduh="${l.id_lampiran}" data-nama="${nama}">
          <i data-lucide="download"></i> Unduh</button>
      </div>`;
    };
    return `<div class="daftar-lamp-tanggapan">${list.map(item).join('')}</div>`;
  },

  // Sambungkan pratinjau berkas: ganti data-pratinjau menjadi object URL
  // hasil fetch bertoken. Aman dipanggil berulang.
  muatPratinjau(wadah) {
    if (!wadah) return;
    wadah.querySelectorAll('[data-pratinjau]').forEach(async (el) => {
      const jalur = el.getAttribute('data-pratinjau');
      el.removeAttribute('data-pratinjau');
      try {
        const url = await apiBerkasUrl(jalur);
        if (url) el.src = url;
      } catch (e) { /* pratinjau gagal: biarkan ikon/teks */ }
    });
  },

  // ---------- Modal ----------
  bukaModal(html) {
    let latar = document.querySelector('.latar-modal');
    if (!latar) {
      latar = document.createElement('div');
      latar.className = 'latar-modal';
      latar.innerHTML = '<div class="kotak-modal" role="dialog" aria-modal="true"></div>';
      latar.addEventListener('click', (e) => { if (e.target === latar) this.tutupModal(); });
      document.body.appendChild(latar);
    }
    latar.querySelector('.kotak-modal').innerHTML = html;
    latar.classList.add('tampil');
    this.refreshIcons();
  },
  tutupModal() {
    const latar = document.querySelector('.latar-modal');
    if (latar) latar.classList.remove('tampil');
  },
  konfirmasi(judul, pesan, teksYa = 'Ya, lanjutkan') {
    return new Promise((selesai) => {
      this.bukaModal(`
        <h3>${this.escapeHtml(judul)}</h3>
        <p class="teks-abu" style="margin-top:8px">${this.escapeHtml(pesan)}</p>
        <div class="modal-aksi">
          <button class="tombol tombol-sekunder" id="m-batal">Batal</button>
          <button class="tombol tombol-bahaya" id="m-ya">${this.escapeHtml(teksYa)}</button>
        </div>`);
      document.getElementById('m-batal').onclick = () => { this.tutupModal(); selesai(false); };
      document.getElementById('m-ya').onclick = () => { this.tutupModal(); selesai(true); };
    });
  },

  // ---------- Paginasi ----------
  renderPaginasi(el, data, keHalaman) {
    if (!el) return;
    // Backend mengirim total_halaman; terima juga totalHalaman (camelCase).
    const { page, total } = data;
    const totalHalaman = data.totalHalaman || data.total_halaman || 1;
    if (!totalHalaman || totalHalaman <= 1) {
      el.innerHTML = total ? `<span class="kecil teks-abu">Total ${total} data</span>` : '';
      return;
    }
    let tombol = '';
    for (let i = 1; i <= totalHalaman; i += 1) {
      if (totalHalaman > 7 && i > 2 && i < totalHalaman - 1 && Math.abs(i - page) > 1) {
        if (i === 3) tombol += '<button disabled>...</button>';
        continue;
      }
      tombol += `<button class="${i === page ? 'aktif' : ''}" data-hal="${i}">${i}</button>`;
    }
    el.innerHTML = `
      <span class="kecil teks-abu">Total ${total} data</span>
      <div class="halaman-btn">
        <button ${page <= 1 ? 'disabled' : ''} data-hal="${page - 1}" aria-label="Sebelumnya">&laquo;</button>
        ${tombol}
        <button ${page >= totalHalaman ? 'disabled' : ''} data-hal="${page + 1}" aria-label="Berikutnya">&raquo;</button>
      </div>`;
    el.querySelectorAll('button[data-hal]').forEach((b) => {
      b.onclick = () => keHalaman(Number(b.dataset.hal));
    });
  },

  // ---------- Sidebar petugas/admin ----------
  renderSidebar(halamanAktif) {
    const u = Auth.user();
    const wadah = document.getElementById('sidebar');
    if (!wadah || !u) return;
    const isAdmin = u.peran === 'admin';
    const menu = [
      { id: 'pengaduan', href: ROOT_BASE + 'pengaduan.html', ikon: 'ticket', teks: 'Daftar Pengaduan', tampil: true },
      { id: 'pengaduan-baru', href: ROOT_BASE + 'pengaduan-baru.html', ikon: 'ticket-plus', teks: 'Tambah Pengaduan', tampil: true },
      { id: 'dashboard', href: ROOT_BASE + 'dashboard.html', ikon: 'layout-dashboard', teks: 'Dashboard', tampil: isAdmin },
      { id: 'laporan', href: ROOT_BASE + 'laporan.html', ikon: 'file-bar-chart', teks: 'Laporan Tindak Lanjut', tampil: isAdmin },
      { id: 'master', href: ROOT_BASE + 'master.html', ikon: 'database', teks: 'Kelola Data Master', tampil: isAdmin },
      { id: 'panduan', href: ROOT_BASE + 'panduan.html', ikon: 'book-open', teks: 'Panduan', tampil: true },
    ].filter((m) => m.tampil);
    const labelPeran = { admin: 'Administrator', petugas: `Petugas${u.nama_unit ? ` - ${u.nama_unit}` : ''}` }[u.peran] || u.peran;
    const rumah = isAdmin ? ROOT_BASE + 'dashboard.html' : ROOT_BASE + 'pengaduan.html';
    wadah.innerHTML = `
      <a href="${rumah}" class="merek"><img src="${ROOT_BASE}assets/logo.svg" alt="Logo SIPENA BPS" class="logo">SIPENA BPS<span class="label-internal">Internal</span></a>
      <nav class="menu-sisi" aria-label="Menu staf">
        <div class="grup-menu">Pengaduan</div>
        ${menu.map((m) => `<a href="${m.href}" class="${halamanAktif === m.id ? 'aktif' : ''}"><i data-lucide="${m.ikon}"></i>${m.teks}</a>`).join('')}
      </nav>
      <div class="kaki-sisi">
        <button type="button" class="lonceng-sisi" id="lonceng-notif" aria-label="Notifikasi" title="Notifikasi">
          <i data-lucide="bell"></i><span>Notifikasi</span>
          <span class="lonceng-jumlah" id="lonceng-jumlah" hidden></span>
        </button>
        <div class="baris-pengguna">
          <span class="avatar">${this.escapeHtml(this.inisial(u.nama))}</span>
          <span>
            <div class="nama-pengguna">${this.escapeHtml(u.nama)}</div>
            <div class="peran-pengguna">${this.escapeHtml(labelPeran)}</div>
          </span>
        </div>
        <button class="tombol tombol-sekunder tombol-blok tombol-kecil" id="tombol-keluar-staf" style="background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.15);color:#E5EAF0">
          <i data-lucide="log-out" style="width:16px;height:16px"></i> Keluar
        </button>
      </div>`;
    document.getElementById('tombol-keluar-staf').onclick = () => Auth.keluar(true);
    // Tombol buka-tutup sidebar di layar sempit
    const tombolMenu = document.getElementById('tombol-menu-sisi');
    if (tombolMenu) tombolMenu.onclick = () => wadah.classList.toggle('tampil');
    this.pasangNotifikasi({
      endpoint: '/notifikasi',
      tujuan: (id) => `${ROOT_BASE}detail.html?id=${id}`,
      kelas: 'internal',
    });
    this.refreshIcons();
  },

  // ---------- Lonceng notifikasi (polling 15 detik) ----------
  // Badge = jumlah peristiwa baru sejak terakhir dibuka (localStorage).
  // Toast hanya untuk peristiwa yang muncul setelah pemindaian pertama.
  pasangNotifikasi({ endpoint, tujuan, kelas }) {
    const u = Auth.user();
    if (!u || !Auth.token()) return;
    const n = this._notif || (this._notif = { timer: null, data: [], terlihat: null });
    n.endpoint = endpoint;
    n.tujuan = tujuan;
    n.kunciBaca = `sipena:notif:dibaca:${kelas}:${u.id_pengguna}`;
    const lonceng = document.getElementById('lonceng-notif');
    if (lonceng) {
      lonceng.onclick = () => {
        localStorage.setItem(n.kunciBaca, new Date().toISOString());
        this.perbaruiLonceng();
        this.renderDaftarNotifikasi();
      };
    }
    if (n.timer) { this.perbaruiLonceng(); return; }
    this._notif = n;
    this.periksaNotifikasi();
    n.timer = setInterval(() => {
      if (!document.hidden) this.periksaNotifikasi();
    }, 15000);
  },

  async periksaNotifikasi() {
    const n = this._notif;
    if (!n || !n.endpoint) return;
    let acara;
    try { acara = await api(n.endpoint); } catch (e) { return; }
    if (!Array.isArray(acara)) return;
    const baru = n.terlihat ? acara.filter((a) => !n.terlihat.has(a.kunci)) : [];
    n.terlihat = new Set(acara.map((a) => a.kunci));
    n.data = acara;
    baru.slice(0, 2).forEach((a) => this.toast(a.teks, 'info'));
    this.perbaruiLonceng();
    if (document.getElementById('daftar-notif-wadah')) this.renderDaftarNotifikasi();
  },

  perbaruiLonceng() {
    const n = this._notif;
    if (!n || !n.kunciBaca) return;
    const badge = document.getElementById('lonceng-jumlah');
    if (!badge) return;
    let dibaca = localStorage.getItem(n.kunciBaca);
    if (!dibaca) {
      // Kunjungan pertama: peristiwa lama dianggap sudah dibaca.
      const terbaru = n.data.reduce((m, a) => (!m || new Date(a.waktu) > new Date(m) ? a.waktu : m), null);
      dibaca = terbaru || new Date().toISOString();
      localStorage.setItem(n.kunciBaca, dibaca);
    }
    const batas = new Date(dibaca).getTime();
    const jumlah = n.data.filter((a) => new Date(a.waktu).getTime() > batas).length;
    badge.hidden = jumlah === 0;
    badge.textContent = jumlah > 9 ? '9+' : String(jumlah);
  },

  renderDaftarNotifikasi() {
    const n = this._notif;
    if (!n) return;
    const ikon = {
      baru: 'inbox', titipan: 'undo-2', balasan: 'message-circle',
      tindak_lanjut: 'clipboard-list', disposisi: 'clipboard-check',
    };
    this.bukaModal(`
      <h3>Notifikasi</h3>
      <p class="kecil teks-abu" style="margin:4px 0 12px">Diperbarui otomatis setiap 15 detik.</p>
      <div class="notif-list" id="daftar-notif-wadah">
        ${n.data.length ? n.data.map((a) => `
          <button type="button" class="notif-baris" data-id="${a.id_pengaduan}">
            <i data-lucide="${ikon[a.tipe] || 'bell'}"></i>
            <span style="flex:1;min-width:0;font-size:13px">${this.escapeHtml(a.teks)}<br><b class="teks-abu">${this.formatTanggalWaktu(a.waktu)}</b></span>
            <i data-lucide="chevron-right"></i>
          </button>`).join('')
        : '<div class="keadaan-kosong" style="padding:16px"><i data-lucide="bell-off"></i><div>Tidak ada notifikasi.</div></div>'}
      </div>
      <div class="modal-aksi"><button class="tombol tombol-sekunder" id="m-batal">Tutup</button></div>`);
    document.getElementById('m-batal').onclick = () => this.tutupModal();
    document.querySelectorAll('#daftar-notif-wadah [data-id]').forEach((b) => {
      b.onclick = () => { window.location.href = n.tujuan(b.dataset.id); };
    });
    this.refreshIcons();
  },
};

// ---------- Tombol lihat/sembunyikan kata sandi ----------
// Otomatis dipasang pada setiap input[type=password], termasuk yang dibuat
// dinamis (modal). Hanya mengubah tampilan di browser; tidak menyentuh API.
(function () {
  function pasang(akar) {
    (akar.querySelectorAll ? akar.querySelectorAll('input[type="password"]') : []).forEach((inp) => {
      if (inp.dataset.mata) return;
      inp.dataset.mata = '1';
      const bungkus = document.createElement('div');
      bungkus.className = 'input-sandi';
      inp.parentNode.insertBefore(bungkus, inp);
      bungkus.appendChild(inp);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tombol-mata';
      btn.setAttribute('aria-label', 'Tampilkan kata sandi');
      btn.innerHTML = '<i data-lucide="eye"></i>';
      btn.onclick = () => {
        const tampil = inp.type === 'password';
        inp.type = tampil ? 'text' : 'password';
        btn.setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
        btn.innerHTML = '<i data-lucide="' + (tampil ? 'eye-off' : 'eye') + '"></i>';
        UI.refreshIcons();
      };
      bungkus.appendChild(btn);
    });
    UI.refreshIcons();
  }
  document.addEventListener('DOMContentLoaded', () => {
    pasang(document);
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType === 1 && (n.matches('input[type="password"]') || n.querySelector('input[type="password"]'))) pasang(n.parentNode || n);
    }))).observe(document.body, { childList: true, subtree: true });
  });
})();
