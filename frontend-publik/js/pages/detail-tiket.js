// Halaman Detail Tiket (pelapor): info, timeline, percakapan, tanggapan
(async function () {
  const user = await Auth.guard(['pelapor']);
  if (!user) return;
  UI.renderNavbar('tiket');

  const id = new URLSearchParams(window.location.search).get('id');
  const isi = document.getElementById('isi-detail');
  if (!id) { isi.innerHTML = `<div class="kartu">${UI.kosong('Tiket tidak ditemukan', 'Parameter id tidak ada.', 'search-x')}</div>`; UI.refreshIcons(); return; }

  let data = null;

  function renderInfo() {
    const p = data.pengaduan;
    const sla = p.sla
      ? `<div class="strip-bukti" style="margin-top:14px">
           <i data-lucide="timer" style="color:var(--primer)"></i>
           <span class="kecil">Tahap <b>${UI.escapeHtml(p.sla.tahap)}</b>: menunggu <b>${p.sla.menunggu_hari} hari kerja</b> &mdash; target maksimal <b>${p.sla.target_hari} hari kerja</b> sesuai SOP.
           ${p.sla.terlambat ? '<b style="color:var(--bahaya)">Melewati batas waktu.</b>' : ''}</span>
         </div>`
      : '';
    const mt = data.masa_tanggapan;
    const stripTanggapan = mt
      ? `<div class="strip-bukti" style="margin-top:10px">
           <i data-lucide="reply" style="color:var(--primer)"></i>
           <span class="kecil">${mt.lewat
             ? 'Batas balasan Anda telah terlewati; tiket ditutup otomatis oleh sistem.'
             : `Batas balasan Anda atas tanggapan petugas: <b>${mt.sisa_hari} hari kerja lagi</b> (sampai ${UI.formatTanggalWaktu(mt.batas)}). Bila terlewati, tiket ditutup otomatis.`}</span>
         </div>`
      : '';
    return `
      <div class="kartu">
        <div class="kartu-judul">
          <div>
            <h1 style="font-size:20px">${UI.escapeHtml(p.no_tiket)}</h1>
            <p class="kecil teks-abu" style="margin-top:2px">Dibuat ${UI.formatTanggalWaktu(p.waktu_dibuat)} oleh ${UI.escapeHtml(p.nama_pelapor)}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${UI.prioritasBadge(p.prioritas)}
            ${UI.statusBadge(p.status)}
          </div>
        </div>
        <dl class="grid-info">
          <div><dt>Kategori</dt><dd>${UI.escapeHtml(p.nama_kategori)}</dd></div>
          <div><dt>Unit Tujuan</dt><dd>${UI.escapeHtml(p.nama_unit)}</dd></div>
          <div><dt>Petugas Penanggung Jawab</dt><dd>${p.nama_petugas ? UI.escapeHtml(p.nama_petugas) : '<span class="teks-abu">belum ditetapkan</span>'}</dd></div>
          <div><dt>Waktu Selesai</dt><dd>${p.waktu_selesai ? UI.formatTanggalWaktu(p.waktu_selesai) : '<span class="teks-abu">-</span>'}</dd></div>
        </dl>
        ${p.status === 'Ditolak' && p.alasan_penolakan ? `
          <div class="catatan-tl" style="margin-top:14px;background:#FEF2F2;border-color:#FECACA">
            <i data-lucide="circle-x" style="color:var(--bahaya)"></i>
            <span><b>Ditolak admin:</b> ${UI.escapeHtml(p.alasan_penolakan)}</span>
          </div>` : ''}
        ${sla}
        ${stripTanggapan}
        <div style="margin-top:16px">
          <h3 style="margin-bottom:8px">Kronologi</h3>
          <p style="white-space:pre-wrap">${UI.escapeHtml(p.kronologi)}</p>
        </div>
      </div>`;
  }

  function renderLampiran() {
    if (!data.lampiran.length) return '';
    return `
      <div class="kartu">
        <h3 style="margin-bottom:12px">Lampiran (${data.lampiran.length})</h3>
        <div style="display:grid;gap:8px">
          ${data.lampiran.map((l) => `
            <div class="baris-berkas">
              <i data-lucide="paperclip" style="color:var(--primer)"></i>
              <span class="nama-berkas">${UI.escapeHtml(l.nama_berkas)}</span>
              <span class="kecil teks-abu">${UI.escapeHtml(l.jenis)} &middot; ${UI.formatUkuran(l.ukuran)}</span>
              <button class="tombol tombol-sekunder tombol-kecil" data-unduh="${l.id_lampiran}" data-nama="${UI.escapeHtml(l.nama_berkas)}">
                <i data-lucide="download"></i> Unduh
              </button>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderTimeline() {
    const urutan = ['Baru', 'Diverifikasi', 'Diproses', 'Selesai'];
    const p = data.pengaduan;
    const langkah = p.status === 'Ditolak'
      ? [{ status_baru: 'Baru', waktu: p.waktu_dibuat, nama_pengguna: p.nama_pelapor }, ...data.riwayat.filter((r) => r.status_baru === 'Ditolak')]
      : data.riwayat;
    return `
      <div class="kartu">
        <h3 style="margin-bottom:16px">Timeline Status</h3>
        <ul class="timeline">
          ${langkah.map((r) => `
            <li>
              <span class="titik ${r.status_baru === p.status ? 'aktif' : ''}"></span>
              <b>${UI.escapeHtml(r.status_baru)}</b>
              <div class="waktu-tl">${UI.formatTanggalWaktu(r.waktu)}</div>
              <div class="oleh">oleh ${UI.escapeHtml(r.nama_pengguna)} (${UI.escapeHtml(r.peran)})</div>
            </li>`).join('')}
        </ul>
        ${p.status !== 'Selesai' && p.status !== 'Ditolak' ? `<p class="kecil teks-abu">Alur: ${urutan.join(' &rarr; ')}</p>` : ''}
      </div>`;
  }

  function renderPercakapan() {
    const balasan = data.tanggapan;
    const peranTeks = { pelapor: 'Pelapor', petugas: 'Petugas', admin: 'Admin' };
    const bubble = balasan.length ? balasan.map((t) => {
      if (t.jenis === 'tindak_lanjut') {
        return `<div class="catatan-tl">
          <i data-lucide="clipboard-list"></i>
          <span style="flex:1;min-width:0">
            <span class="kepala-tl">
              <span class="label-tl">Tindak Lanjut</span>
              <b>${UI.escapeHtml(t.nama_pengguna)}</b>
              <span class="waktu">${UI.formatTanggalWaktu(t.waktu)}</span>
            </span>
            ${UI.escapeHtml(t.isi)}
            ${UI.lampiranTanggapan(t.lampiran)}
          </span>
        </div>`;
      }
      const milikSaya = t.id_pengguna === user.id_pengguna;
      return `<div class="chat-baris ${milikSaya ? 'saya' : ''}">
        <span class="chat-avatar ${UI.escapeHtml(t.peran)}" title="${UI.escapeHtml(t.nama_pengguna)}">${UI.inisial(t.nama_pengguna)}</span>
        <div class="bubble ${milikSaya ? 'bubble-saya' : 'bubble-mereka'}">
          <div class="bubble-kepala">
            <span class="nama">${UI.escapeHtml(t.nama_pengguna)}${milikSaya ? ' (Anda)' : ''}</span>
            <span class="chat-peran ${UI.escapeHtml(t.peran)}">${UI.escapeHtml(peranTeks[t.peran] || t.peran)}</span>
            <span class="waktu">${UI.formatTanggalWaktu(t.waktu)}</span>
          </div>
          <div>${UI.escapeHtml(t.isi)}</div>
          ${UI.lampiranTanggapan(t.lampiran)}
        </div>
      </div>`;
    }).join('') : `<div class="keadaan-kosong" style="padding:24px"><i data-lucide="message-circle"></i>
      <div>Belum ada percakapan. Petugas akan merespons lewat tiket ini.</div></div>`;

    const bolehBalas = !['Selesai', 'Ditolak'].includes(data.pengaduan.status);
    const formulir = bolehBalas ? `
      <form id="form-tanggapan" novalidate style="margin-top:16px">
        <div class="form-grup">
          <label for="isi" class="wajib">Tambah Balasan</label>
          <textarea id="isi" name="isi" class="input" rows="3" maxlength="2000" placeholder="Tulis balasan atau informasi tambahan..."></textarea>
          <div class="pesan-error" id="error-isi"></div>
        </div>
        <button type="submit" class="tombol tombol-primer"><i data-lucide="send"></i> Kirim Balasan</button>
      </form>` : `
      <div class="catatan-tl" style="margin-top:16px">
        <i data-lucide="lock"></i>
        <span>Tiket berstatus <b>${UI.escapeHtml(data.pengaduan.status)}</b> sehingga tidak dapat dibalas lagi.</span>
      </div>`;

    return `
      <div class="kartu">
        <h3 style="margin-bottom:10px">Percakapan</h3>
        <div class="chat-legenda" style="margin-bottom:10px">
          <span><span class="titik-legenda" style="background:var(--primer)"></span>Balasan Anda (kanan)</span>
          <span><span class="titik-legenda" style="background:#B45309"></span>Respon petugas BPS (kiri)</span>
          <span><span class="titik-legenda" style="background:#FEF3C7;border:1px dashed #D9A53F"></span>Catatan tindak lanjut</span>
        </div>
        <div class="percakapan" id="percakapan">${bubble}</div>
        ${formulir}
      </div>`;
  }

  function render() {
    isi.innerHTML = renderInfo() + renderLampiran() + `<div style="display:grid;grid-template-columns:1fr;gap:16px;margin-top:16px">` + renderTimeline() + renderPercakapan() + `</div>`;
    UI.muatPratinjau(isi); // pratinjau gambar/video dokumentasi (mode server)
    UI.refreshIcons();

    // Unduh lampiran lewat API (dengan token, cek hak akses server)
    isi.querySelectorAll('[data-unduh]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await apiUnduh(`/lampiran/${btn.dataset.unduh}`, btn.dataset.nama);
          UI.toast('Lampiran terunduh.', 'sukses');
        } catch (err) { UI.toast(err.message, 'gagal'); }
      };
    });

    // Kirim tanggapan
    const form = document.getElementById('form-tanggapan');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        UI.tampilkanErrorForm(form, null);
        try {
          await api(`/pengaduan/${id}/tanggapan`, {
            method: 'POST',
            body: { jenis: 'balasan', isi: form.isi.value },
          });
          UI.toast('Balasan terkirim. Petugas unit terkait akan diberi tahu.', 'sukses');
          await muat();
        } catch (err) {
          UI.tampilkanErrorForm(form, err);
        }
      });
    }
  }

  async function muat() {
    isi.innerHTML = UI.memuat();
    try {
      data = await api(`/pengaduan/${id}`);
      render();
    } catch (err) {
      isi.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat tiket', err.message, 'alert-triangle')}</div>`;
    }
    UI.refreshIcons();
  }

  await muat();
})();
