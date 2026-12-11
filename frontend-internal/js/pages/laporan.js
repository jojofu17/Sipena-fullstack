// ============================================================
// Laporan tindak lanjut (admin) — v2
// • Pemilih periode lebih jelas: pratinjau cepat (Hari Ini, 7 Hari,
//   Bulan Ini, Bulan Lalu, Tahun Ini, Semua) + rentang kustom.
// • Dokumen cetak terstruktur ala kertas kerja resmi: kop surat BPS,
//   identitas dokumen, ringkasan periode, rekap per kanal/prioritas/
//   kategori, daftar pengaduan, dan blok tanda tangan — dengan
//   pratinjau A4 sebelum dicetak.
// ============================================================
(async function () {
  const user = await Auth.guard(['admin']);
  if (!user) return;
  UI.renderSidebar('laporan');

  const fDari = document.getElementById('f-dari');
  const fSampai = document.getElementById('f-sampai');
  const chipsEl = document.getElementById('chips-periode');
  const teksPeriodeAktif = document.getElementById('teks-periode-aktif');
  const panggul = document.getElementById('panggul-cetak');
  const areaCetak = document.getElementById('area-cetak');

  // Kop surat (identitas resmi: BPS Kota Bandar Lampung)
  const KOP = {
    nama: 'BADAN PUSAT STATISTIK',
    unit: 'KOTA BANDAR LAMPUNG',
    alamat1: 'Jalan Sutan Syahrir No. 30, Pahoman, Bandar Lampung 35215 — Telp. (0721) 255980',
    alamat2: 'Pos-el: bps1871@bps.go.id — Laman: bandarlampungkota.bps.go.id',
    kota: 'Bandar Lampung',
  };
  const URUT_STATUS = ['Baru', 'Diverifikasi', 'Diproses', 'Selesai', 'Ditolak'];
  const URUT_PRIORITAS = ['Urgent', 'High', 'Normal', 'Belum diverifikasi'];
  const URUT_KANAL = ['Portal Online', 'Tatap Muka', 'WhatsApp', 'Email', 'Surat'];
  const TGL_SEMUA = '2000-01-01';

  let dataTerakhir = null; // { items, periode } untuk dokumen cetak

  // ---------- Util tanggal ----------
  const pad = (n) => String(n).padStart(2, '0');
  const isoLokal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const tglPanjang = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const desimal = (x) => String(x).replace('.', ',');
  const persen = (bagian, total) => (total ? `${desimal(((bagian / total) * 100).toFixed(1))}%` : '0%');

  function waktuCetakWib() {
    const kini = new Date();
    const teks = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long',
      year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(kini);
    const bag = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(kini).reduce((a, x) => ((a[x.type] = x.value), a), {});
    const jam = bag.hour === '24' ? '00' : bag.hour;
    return {
      teks: `${teks} WIB`,
      kode: `LP-SIPENA/${bag.year}${bag.month}${bag.day}/${jam}${bag.minute}`,
      tanggal: `${bag.year}-${bag.month}-${bag.day}`,
    };
  }

  // ---------- Pratinjau cepat periode ----------
  const PRESET = [
    { id: 'hari-ini', label: 'Hari Ini', ikon: 'sun' },
    { id: '7-hari', label: '7 Hari Terakhir', ikon: 'calendar-days' },
    { id: '30-hari', label: '30 Hari Terakhir', ikon: 'calendar-range' },
    { id: 'bulan-ini', label: 'Bulan Ini', ikon: 'calendar-check' },
    { id: 'bulan-lalu', label: 'Bulan Lalu', ikon: 'calendar-minus' },
    { id: 'tahun-ini', label: 'Tahun Ini', ikon: 'calendar-clock' },
    { id: 'semua', label: 'Semua Periode', ikon: 'infinity' },
  ];

  function rentangPreset(id) {
    const hari = new Date(); hari.setHours(0, 0, 0, 0);
    const dari = new Date(hari); const sampai = new Date(hari);
    switch (id) {
      case 'hari-ini': break;
      case '7-hari': dari.setDate(dari.getDate() - 6); break;
      case '30-hari': dari.setDate(dari.getDate() - 29); break;
      case 'bulan-ini': dari.setDate(1); break;
      case 'bulan-lalu':
        dari.setDate(1); dari.setMonth(dari.getMonth() - 1);
        sampai.setDate(0); // hari terakhir bulan sebelumnya
        break;
      case 'tahun-ini': dari.setMonth(0); dari.setDate(1); break;
      case 'semua': dari.setFullYear(2000, 0, 1); break;
      default: return null;
    }
    return { dari: isoLokal(dari), sampai: isoLokal(sampai) };
  }

  function renderChips(aktifId) {
    chipsEl.innerHTML = PRESET.map((p) => `
      <button type="button" class="chip-periode ${p.id === aktifId ? 'aktif' : ''}" data-preset="${p.id}" title="${p.label}">
        <i data-lucide="${p.ikon}"></i>${p.label}
      </button>`).join('');
    chipsEl.querySelectorAll('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = rentangPreset(b.dataset.preset);
        if (!r) return;
        fDari.value = r.dari; fSampai.value = r.sampai;
        tandaiChipAktif();
        tampilkan();
      });
    });
    UI.refreshIcons();
  }

  function tandaiChipAktif() {
    const cocok = PRESET.find((p) => {
      const r = rentangPreset(p.id);
      return r && r.dari === fDari.value && r.sampai === fSampai.value;
    });
    chipsEl.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('aktif', b.dataset.preset === (cocok && cocok.id)));
    return cocok ? cocok.id : null;
  }

  function teksPeriode(dari, sampai) {
    if (dari === TGL_SEMUA) return `Semua periode — s.d. ${tglPanjang(sampai)}`;
    const n = Math.round((new Date(`${sampai}T00:00:00`) - new Date(`${dari}T00:00:00`)) / 86400000) + 1;
    return `${tglPanjang(dari)} s.d. ${tglPanjang(sampai)} (${n} hari)`;
  }

  // ---------- Ringkasan layar ----------
  function kartuStatistik(ikon, angka, label) {
    return `<div class="kartu-statistik">
      <span class="ikon-stat"><i data-lucide="${ikon}"></i></span>
      <span><div class="angka-stat">${angka}</div><div class="label-stat">${UI.escapeHtml(label)}</div></span>
    </div>`;
  }

  function renderRingkasan(d) {
    const selesai = d.items.filter((i) => i.lama_hari != null);
    const rataHari = selesai.length
      ? desimal((selesai.reduce((a, b) => a + b.lama_hari, 0) / selesai.length).toFixed(1))
      : '0,0';
    document.getElementById('ringkasan').innerHTML = [
      kartuStatistik('inbox', d.total, 'Total Pengaduan Periode'),
      kartuStatistik('check-circle-2', d.selesai, 'Selesai Ditindaklanjuti'),
      kartuStatistik('timer', `${rataHari} hari`, 'Rata-rata Lama Penyelesaian'),
    ].join('');
    document.getElementById('label-periode').textContent = teksPeriode(fDari.value, fSampai.value);
    teksPeriodeAktif.textContent = teksPeriode(fDari.value, fSampai.value);
  }

  function renderRekapKanal(items) {
    const peta = new Map();
    items.forEach((i) => { const k = i.kanal || 'Portal Online'; peta.set(k, (peta.get(k) || 0) + 1); });
    const rekap = URUT_KANAL.filter((k) => peta.has(k)).map((k) => [k, peta.get(k)]);
    const el = document.getElementById('isi-kanal');
    if (!rekap.length) {
      el.innerHTML = UI.kosong('Belum ada data', 'Rekapitulasi kanal akan tampil di sini setelah ada pengaduan.', 'inbox');
      return;
    }
    const total = items.length;
    const maks = Math.max(...rekap.map((r) => r[1]));
    el.innerHTML = `
      <div class="wadah-tabel"><table class="tabel">
        <thead><tr><th>Kanal Masuk</th><th>Jumlah</th><th style="width:34%">Porsi</th><th>Persentase</th></tr></thead>
        <tbody>
          ${rekap.map(([kanal, jumlah]) => `
            <tr>
              <td><b>${UI.escapeHtml(kanal)}</b></td>
              <td>${jumlah}</td>
              <td><div style="background:var(--primer);opacity:.85;height:8px;border-radius:4px;width:${Math.max(4, Math.round((jumlah / maks) * 100))}%"></div></td>
              <td>${persen(jumlah, total)}</td>
            </tr>`).join('')}
          <tr><td><b>Total</b></td><td><b>${total}</b></td><td></td><td><b>100%</b></td></tr>
        </tbody>
      </table></div>`;
  }

  async function tampilkan() {
    const isiTabel = document.getElementById('isi-tabel');
    if (!fDari.value || !fSampai.value) { UI.toast('Lengkapi kedua tanggal terlebih dahulu.', 'gagal'); return; }
    isiTabel.innerHTML = UI.memuat();
    try {
      const d = await api(`/laporan?dari=${fDari.value}&sampai=${fSampai.value}`);
      dataTerakhir = d;
      bangunDokumen(d); // dokumen cetak selalu siap (Ctrl+P kapan pun)
      renderRingkasan(d);
      renderRekapKanal(d.items);
      if (!d.items.length) {
        isiTabel.innerHTML = UI.kosong('Tidak ada pengaduan pada periode ini', 'Coba ubah rentang tanggal.', 'calendar-x');
      } else {
        isiTabel.innerHTML = `
          <div class="wadah-tabel"><table class="tabel">
            <thead><tr>
              <th>No. Tiket</th><th>Tanggal</th><th>Pelapor</th><th>Kanal</th><th>Kategori / Unit</th>
              <th>Prioritas</th><th>Status</th><th>Petugas</th><th>Selesai</th><th>Lama</th>
            </tr></thead>
            <tbody>
              ${d.items.map((t) => `
                <tr>
                  <td><b>${UI.escapeHtml(t.no_tiket)}</b></td>
                  <td>${UI.formatTanggal(t.waktu_dibuat)}</td>
                  <td>${UI.escapeHtml(t.nama_pelapor || '(tidak tercatat)')}</td>
                  <td>${UI.escapeHtml(t.kanal || 'Portal Online')}</td>
                  <td>${UI.escapeHtml(t.nama_kategori)}<div class="kecil teks-abu">${UI.escapeHtml(t.nama_unit)}</div></td>
                  <td>${UI.prioritasBadge(t.prioritas)}</td>
                  <td>${UI.statusBadge(t.status)}</td>
                  <td>${t.nama_petugas ? UI.escapeHtml(t.nama_petugas) : '<span class="kecil teks-abu">-</span>'}</td>
                  <td>${t.waktu_selesai ? UI.formatTanggal(t.waktu_selesai) : '-'}</td>
                  <td>${t.lama_hari != null ? `${desimal(t.lama_hari)} hr` : '-'}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>`;
      }
      UI.refreshIcons();
    } catch (err) {
      isiTabel.innerHTML = UI.kosong('Gagal memuat laporan', err.message, 'alert-triangle');
      UI.refreshIcons();
    }
  }

  // ============================================================
  // Dokumen cetak — tata letak kertas resmi (A4)
  // ============================================================
  function barisRekap(daftar, total) {
    return daftar.map(([nama, jumlah], idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>${UI.escapeHtml(nama)}</td>
        <td class="num">${jumlah}</td>
        <td class="num">${persen(jumlah, total)}</td>
      </tr>`).join('');
  }

  function bangunDokumen(d) {
    const items = d.items;
    const kepala = d.kepala || {};
    const periode = { dari: fDari.value, sampai: fSampai.value }; // ikuti pilihan pengguna (tanggal lokal)
    const wc = waktuCetakWib();
    const total = items.length;

    const hitungStatus = URUT_STATUS.map((s) => [s, items.filter((i) => i.status === s).length]);
    const hitungKanal = (() => {
      const peta = new Map();
      items.forEach((i) => { const k = i.kanal || 'Portal Online'; peta.set(k, (peta.get(k) || 0) + 1); });
      return URUT_KANAL.filter((k) => peta.has(k)).map((k) => [k, peta.get(k)]);
    })();
    const hitungPrioritas = (() => {
      const peta = new Map();
      items.forEach((i) => { const k = i.prioritas || 'Belum diverifikasi'; peta.set(k, (peta.get(k) || 0) + 1); });
      return URUT_PRIORITAS.filter((k) => peta.has(k)).map((k) => [k, peta.get(k)]);
    })();
    const hitungKategori = (() => {
      const peta = new Map();
      items.forEach((i) => {
        const k = `${i.nama_kategori || '(tanpa kategori)'}|${i.nama_unit || '(tanpa unit)'}`;
        peta.set(k, (peta.get(k) || 0) + 1);
      });
      return Array.from(peta.entries()).map(([k, n]) => [...k.split('|'), n])
        .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
    })();

    const selesai = items.filter((i) => i.lama_hari != null);
    const rataHari = selesai.length ? (selesai.reduce((a, b) => a + b.lama_hari, 0) / selesai.length).toFixed(1) : '0,0';
    const jumlahSelesai = hitungStatus.find((x) => x[0] === 'Selesai')[1];

    const metaBaris = (label, nilai) => `<tr><td>${label}</td><td>: ${nilai}</td></tr>`;

    areaCetak.innerHTML = `
      <div class="kop-cetak">
        <img src="assets/logo.svg" alt="Logo BPS" class="logo-kop">
        <div class="kop-teks">
          <div class="kop-nama">${KOP.nama}</div>
          <div class="kop-unit">${KOP.unit}</div>
          <div class="kop-alamat">${KOP.alamat1}<br>${KOP.alamat2}</div>
        </div>
      </div>
      <div class="garis-kop"></div>

      <div class="judul-doc">
        <h2>Laporan Rekapitulasi Pengaduan</h2>
        <div class="periode-doc">Periode: ${periode.dari === TGL_SEMUA ? `Semua Periode — s.d. ${tglPanjang(periode.sampai)}` : `${tglPanjang(periode.dari)} s.d. ${tglPanjang(periode.sampai)}`}</div>
      </div>

      <table class="meta-doc">
        ${metaBaris('Kode Dokumen', wc.kode)}
        ${metaBaris('Dicetak pada', wc.teks)}
        ${metaBaris('Dicetak oleh', `${UI.escapeHtml(user.nama)} (Administrator)`)}
        ${metaBaris('Sumber data', 'SIPENA BPS — portal daring + pencatatan manual kanal luar (tatap muka, WhatsApp, email, dan surat)')}
        ${metaBaris('Jumlah baris', `${total} pengaduan`)}
      </table>

      <div class="bagian">A. Ringkasan Periode</div>
      <table class="tabel-doc ringkasan-doc">
        <tr class="baris-label"><td>Total Pengaduan</td><td>Selesai</td><td>Diproses</td><td>Diverifikasi</td></tr>
        <tr class="baris-angka">
          <td>${total}</td><td>${hitungStatus[3][1]}</td><td>${hitungStatus[2][1]}</td><td>${hitungStatus[1][1]}</td>
        </tr>
        <tr class="baris-label"><td>Baru (Menunggu Verifikasi)</td><td>Ditolak</td><td>Rata-rata Penyelesaian</td><td>Tingkat Penyelesaian</td></tr>
        <tr class="baris-angka">
          <td>${hitungStatus[0][1]}</td><td>${hitungStatus[4][1]}</td>
          <td>${desimal(rataHari)} hari</td>
          <td>${persen(jumlahSelesai, total)}</td>
        </tr>
      </table>

      <div class="bagian">B. Rekapitulasi per Kanal Masuk</div>
      <table class="tabel-doc">
        <thead><tr><th class="num" style="width:34px">No</th><th>Kanal Masuk</th><th class="num" style="width:70px">Jumlah</th><th class="num" style="width:90px">Persentase</th></tr></thead>
        <tbody>${barisRekap(hitungKanal, total)}</tbody>
        ${hitungKanal.length ? `<tfoot><tr><td colspan="2">Total</td><td class="num">${total}</td><td class="num">100%</td></tr></tfoot>` : ''}
      </table>

      <div class="bagian">C. Rekapitulasi per Prioritas</div>
      <table class="tabel-doc">
        <thead><tr><th class="num" style="width:34px">No</th><th>Prioritas</th><th class="num" style="width:70px">Jumlah</th><th class="num" style="width:90px">Persentase</th></tr></thead>
        <tbody>${barisRekap(hitungPrioritas, total)}</tbody>
        ${hitungPrioritas.length ? `<tfoot><tr><td colspan="2">Total</td><td class="num">${total}</td><td class="num">100%</td></tr></tfoot>` : ''}
      </table>

      <div class="bagian">D. Rekapitulasi per Kategori dan Unit Kerja</div>
      <table class="tabel-doc">
        <thead><tr><th class="num" style="width:34px">No</th><th>Kategori Pengaduan</th><th>Unit Kerja</th><th class="num" style="width:70px">Jumlah</th><th class="num" style="width:90px">Persentase</th></tr></thead>
        <tbody>
          ${hitungKategori.map(([kat, unit, n], idx) => `
            <tr><td class="num">${idx + 1}</td><td>${UI.escapeHtml(kat)}</td><td>${UI.escapeHtml(unit)}</td><td class="num">${n}</td><td class="num">${persen(n, total)}</td></tr>`).join('')}
        </tbody>
        ${hitungKategori.length ? `<tfoot><tr><td colspan="3">Total</td><td class="num">${total}</td><td class="num">100%</td></tr></tfoot>` : ''}
      </table>

      <div class="bagian">E. Daftar Pengaduan Periode</div>
      <table class="tabel-doc tabel-detail">
        <thead><tr>
          <th class="num" style="width:26px">No</th><th style="width:88px">No. Tiket</th><th style="width:58px">Tgl. Masuk</th>
          <th>Pelapor (No. HP)</th><th style="width:70px">Kanal</th><th>Kategori — Unit</th>
          <th style="width:46px">Prior.</th><th style="width:62px">Status</th><th>Petugas</th>
          <th style="width:58px">Tgl. Selesai</th><th class="num" style="width:38px">Lama</th>
        </tr></thead>
        <tbody>
          ${items.length ? items.map((t, idx) => `
            <tr>
              <td class="num">${idx + 1}</td>
              <td>${UI.escapeHtml(t.no_tiket)}</td>
              <td>${UI.formatTanggal(t.waktu_dibuat)}</td>
              <td>${UI.escapeHtml(t.nama_pelapor || '(tidak tercatat)')}${t.no_hp_pelapor ? `<span class="sub-baris">HP: ${UI.escapeHtml(t.no_hp_pelapor)}</span>` : ''}</td>
              <td>${UI.escapeHtml(t.kanal || 'Portal Online')}</td>
              <td>${UI.escapeHtml(t.nama_kategori || '-')}<span class="sub-baris">${UI.escapeHtml(t.nama_unit || '-')}</span></td>
              <td>${UI.escapeHtml(t.prioritas || '-')}</td>
              <td>${UI.escapeHtml(t.status)}</td>
              <td>${UI.escapeHtml(t.nama_petugas || '-')}</td>
              <td>${t.waktu_selesai ? UI.formatTanggal(t.waktu_selesai) : '-'}</td>
              <td class="num">${t.lama_hari != null ? desimal(t.lama_hari) : '-'}</td>
            </tr>`).join('')
          : '<tr><td colspan="11" style="text-align:center;padding:14px">Tidak ada pengaduan pada periode ini.</td></tr>'}
        </tbody>
      </table>

      <div class="catatan-doc">
        <b>Catatan:</b> Dokumen dihasilkan otomatis oleh Sistem Informasi Pengaduan Statistik (SIPENA) BPS.
        Data mencakup pengaduan yang masuk melalui portal daring maupun laporan kanal luar yang dicatat petugas
        (tatap muka, WhatsApp, email, dan surat) sehingga merupakan rekapitulasi menyeluruh atas seluruh kanal masukan.
        Lama penyelesaian dihitung dari tanggal masuk hingga tanggal selesai dalam satuan hari.
      </div>

      <div class="ttd-cetak">
        <div class="kolom">
          <div class="ttd-atas">${KOP.kota}, ${tglPanjang(wc.tanggal)}</div>
          <div>Dicetak oleh,</div>
          <div class="ttd-jabatan">Administrator SIPENA</div>
          <div class="ttd-ruang"></div>
          <div class="ttd-nama"><b>${UI.escapeHtml(user.nama)}</b></div>
          <div class="ttd-nip">NIP. ....................................</div>
        </div>
        <div class="kolom">
          <div class="ttd-atas">&nbsp;</div>
          <div>Mengetahui,</div>
          <div class="ttd-jabatan">Kepala Badan Pusat Statistik<br>Kota Bandar Lampung</div>
          <div class="ttd-ruang"></div>
          <div class="ttd-nama"><b>${kepala.nama ? UI.escapeHtml(kepala.nama) : '( .................................................. )'}</b></div>
          <div class="ttd-nip">NIP. ${kepala.nip ? UI.escapeHtml(kepala.nip) : '....................................'}</div>
        </div>
      </div>`;
  }

  function pastikanDokumen() {
    if (!dataTerakhir) { UI.toast('Data laporan belum termuat.', 'gagal'); return false; }
    bangunDokumen(dataTerakhir);
    return true;
  }

  function bukaPratinjau() {
    if (!pastikanDokumen()) return;
    panggul.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function tutupPratinjau() {
    panggul.hidden = true;
    document.body.style.overflow = '';
  }

  // ---------- Sambungkan tombol ----------
  document.getElementById('tombol-tampil').addEventListener('click', tampilkan);
  [fDari, fSampai].forEach((el) => el.addEventListener('change', () => { tandaiChipAktif(); }));
  [fDari, fSampai].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') tampilkan(); }));
  document.getElementById('tombol-pratinjau').addEventListener('click', bukaPratinjau);
  document.getElementById('tutup-pratinjau').addEventListener('click', tutupPratinjau);
  document.getElementById('cetak-dari-pratinjau').addEventListener('click', () => { if (pastikanDokumen()) window.print(); });
  document.getElementById('tombol-cetak').addEventListener('click', () => { if (pastikanDokumen()) window.print(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panggul.hidden) tutupPratinjau(); });
  document.getElementById('tombol-csv').addEventListener('click', async () => {
    try {
      const nama = `laporan_sipena_${fDari.value}_sd_${fSampai.value}.csv`;
      await apiUnduh(`/laporan/export.csv?dari=${fDari.value}&sampai=${fSampai.value}`, nama);
      UI.toast('Berkas CSV terunduh.', 'sukses');
    } catch (err) { UI.toast(err.message, 'gagal'); }
  });

  // ---------- Inisialisasi: 30 hari terakhir ----------
  fSampai.value = isoLokal(new Date());
  fDari.value = isoLokal(new Date(Date.now() - 29 * 86400000));
  renderChips('30-hari');
  await tampilkan();
})();
