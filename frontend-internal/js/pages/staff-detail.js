// Detail pengaduan (staff): verifikasi admin, aksi status petugas,
// balasan & catatan tindak lanjut, lampiran, timeline, percakapan.
(async function () {
  const user = await Auth.guard(['petugas', 'admin']);
  if (!user) return;
  UI.renderSidebar('pengaduan');
  const isAdmin = user.peran === 'admin';

  const id = new URLSearchParams(window.location.search).get('id');
  const isi = document.getElementById('isi-detail');
  if (!id) { isi.innerHTML = `<div class="kartu">${UI.kosong('Tiket tidak ditemukan', 'Parameter id tidak ada.', 'search-x')}</div>`; UI.refreshIcons(); return; }

  let data = null;
  let petugasUnit = []; // daftar petugas pada unit tiket (untuk disposisi admin)

  function renderInfo() {
    const p = data.pengaduan;
    const kontak = [p.no_hp_pelapor, p.email_pelapor].filter(Boolean).join(' • ');
    return `
      <div class="kartu">
        <div class="kartu-judul">
          <div>
            <h1 style="font-size:20px">${UI.escapeHtml(p.no_tiket)}</h1>
            <p class="kecil teks-abu" style="margin-top:2px">Dibuat ${UI.formatTanggalWaktu(p.waktu_dibuat)} oleh <b>${UI.escapeHtml(p.nama_pelapor)}</b>${kontak ? ` (${UI.escapeHtml(kontak)})` : ''}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${UI.kanalBadge(p.kanal)}${UI.prioritasBadge(p.prioritas)}${UI.statusBadge(p.status)}${UI.badgeSla(p.sla)}
          </div>
        </div>
        <dl class="grid-info">
          <div><dt>Kategori</dt><dd>${UI.escapeHtml(p.nama_kategori)}</dd></div>
          <div><dt>Unit Tujuan</dt><dd>${UI.escapeHtml(p.nama_unit)}</dd></div>
          <div><dt>Kanal Masuk</dt><dd>${UI.escapeHtml(p.kanal || 'Portal Online')}${p.instansi_pelapor ? ` <span class="kecil teks-abu">&middot; ${UI.escapeHtml(p.instansi_pelapor)}</span>` : ''}</dd></div>
          <div><dt>Kontak Pelapor</dt><dd>${kontak ? UI.escapeHtml(kontak) : '<span class="teks-abu">-</span>'}</dd></div>
          <div><dt>Petugas Penanggung Jawab</dt><dd>${p.nama_petugas ? UI.escapeHtml(p.nama_petugas) : '<span class="teks-abu">belum ditetapkan (level unit)</span>'}</dd></div>
          <div><dt>Waktu Selesai</dt><dd>${p.waktu_selesai ? UI.formatTanggalWaktu(p.waktu_selesai) : '<span class="teks-abu">-</span>'}</dd></div>
        </dl>
        ${p.status === 'Ditolak' && p.alasan_penolakan ? `
          <div class="catatan-tl" style="margin-top:14px;background:#FEF2F2;border-color:#FECACA">
            <i data-lucide="circle-x" style="color:var(--bahaya)"></i>
            <span><b>Ditolak:</b> ${UI.escapeHtml(p.alasan_penolakan)}</span>
          </div>` : ''}
        ${p.sla ? `
          <div class="catatan-tl" style="margin-top:14px">
            <i data-lucide="timer"></i>
            <span><b>SLA ${UI.escapeHtml(p.sla.tahap)}:</b> sudah berjalan ${p.sla.menunggu_hari} hari kerja dari target maksimal ${p.sla.target_hari} hari kerja (SOP).
            ${p.sla.terlambat ? '<b style="color:var(--bahaya)">Melewati batas SOP.</b>' : 'Masih dalam batas SOP.'}</span>
          </div>` : ''}
        ${data.masa_tanggapan ? `
          <div class="catatan-tl" style="margin-top:10px">
            <i data-lucide="reply"></i>
            <span>${data.masa_tanggapan.lewat
              ? '<b>Batas balasan pelapor sudah terlewati</b> — tiket ditutup otomatis oleh sistem.'
              : `<b>Batas balasan pelapor:</b> sisa ${data.masa_tanggapan.sisa_hari} hari kerja (batas ${UI.formatTanggalWaktu(data.masa_tanggapan.batas)}). Bila pelapor tidak membalas hingga batas, tiket ditutup otomatis.`}</span>
          </div>` : ''}
        ${data.wbs ? `
          <div class="catatan-tl" style="margin-top:14px">
            <i data-lucide="shield-check"></i>
            <span><b>Konfirmasi WBS:</b> ${data.wbs.sudah_konfirmasi
              ? `pelapor sudah membuka dan mengirim laporan di WBS pusat (${UI.formatTanggalWaktu(data.wbs.waktu_konfirmasi)}).`
              : 'belum tercatat.'}
            Laporan diterima otomatis tanpa disposisi.
            Tautan: <a href="${data.wbs.tautan}" target="_blank" rel="noopener">${UI.escapeHtml(data.wbs.tautan)}</a></span>
          </div>` : ''}
        <div style="margin-top:16px">
          <h3 style="margin-bottom:8px">${p.is_wbs ? 'Catatan Pelapor (WBS)' : 'Kronologi Pelapor'}</h3>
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
              <span class="kecil teks-abu">${UI.formatUkuran(l.ukuran)}</span>
              <button class="tombol tombol-sekunder tombol-kecil" data-unduh="${l.id_lampiran}" data-nama="${UI.escapeHtml(l.nama_berkas)}">
                <i data-lucide="download"></i> Unduh
              </button>
            </div>`).join('')}
        </div>
      </div>`;
  }

  // ---- Panel verifikasi (khusus admin, tiket Baru) ----
  function renderPanelVerifikasi() {
    if (!isAdmin || data.pengaduan.status !== 'Baru') return '';
    const p = data.pengaduan;
    // Laporan WBS: tanpa disposisi (penanganan di WBS pusat), cukup verifikasi/tolak.
    if (p.is_wbs) {
      return `
        <div class="kartu panel-aksi" style="border-left:4px solid var(--aksen)">
          <h3><i data-lucide="shield-check" style="vertical-align:-4px"></i> Verifikasi Laporan WBS</h3>
          <p class="kecil teks-abu" style="margin-bottom:14px">Laporan WBS tidak didisposisikan — penanganan berlangsung di WBS pusat BPS. Verifikasi menutup antrean SIPENA; identitas dan konfirmasi pelapor tetap tercatat.</p>
          <form id="form-verifikasi" novalidate>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="submit" class="tombol tombol-sukses"><i data-lucide="check"></i> Verifikasi</button>
              <button type="button" class="tombol tombol-bahaya" id="tombol-tolak"><i data-lucide="x"></i> Tolak</button>
            </div>
          </form>
        </div>`;
    }
    return `
      <div class="kartu panel-aksi" style="border-left:4px solid var(--aksen)">
        <h3><i data-lucide="clipboard-check" style="vertical-align:-4px"></i> Verifikasi &amp; Disposisi</h3>
        <p class="kecil teks-abu" style="margin-bottom:14px">Periksa kelengkapan kronologi, identitas, dan bukti, lalu disposisikan ke petugas unit ${UI.escapeHtml(p.nama_unit)} (opsional; bila dikosongkan tiket ditujukan ke seluruh petugas unit).</p>
        <form id="form-verifikasi" novalidate>
          <div class="form-grup">
            <label for="prioritas">Tingkat Urgensi</label>
            <select id="prioritas" name="prioritas" class="input" style="max-width:280px">
              ${['Urgent', 'High', 'Normal'].map((x) => `<option value="${x}" ${p.prioritas === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select>
            <div class="bantuan-form">Urgensi pilihan pelapor: <b>${UI.escapeHtml(p.prioritas || 'Normal')}</b>. Admin boleh menyesuaikan bila perlu — urgensi hanya menentukan urutan antrean.</div>
            <div class="pesan-error" id="error-prioritas"></div>
          </div>
          <div class="form-grup">
            <label for="id_petugas">Disposisi ke Petugas (opsional)</label>
            <select id="id_petugas" name="id_petugas" class="input">
              <option value="">Seluruh petugas unit</option>
              ${petugasUnit.map((pt) => `<option value="${pt.id_pengguna}">${UI.escapeHtml(pt.nama)}</option>`).join('')}
            </select>
            <div class="pesan-error" id="error-id_petugas"></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="submit" class="tombol tombol-sukses"><i data-lucide="check"></i> Verifikasi &amp; Disposisikan</button>
            <button type="button" class="tombol tombol-bahaya" id="tombol-tolak"><i data-lucide="x"></i> Tolak</button>
          </div>
        </form>
      </div>`;
  }

  // ---- Panel aksi status (petugas: proses/selesai/kembalikan; admin: proses/selesaikan) ----
  function renderPanelStatus() {
    const s = data.pengaduan.status;
    if (!['Diverifikasi', 'Diproses'].includes(s)) return '';

    // Laporan WBS: diterima otomatis, tanpa disposisi — hanya admin yang menutup.
    if (data.pengaduan.is_wbs) {
      if (!isAdmin) return '';
      return `<div class="kartu panel-aksi" style="border-left:4px solid var(--primer)">
        <h3>Aksi Admin</h3>
        <p class="kecil teks-abu" style="margin-bottom:12px">Laporan WBS diterima otomatis dan tidak didisposisikan. Penanganan berlangsung di WBS pusat; tandai selesai bila pencatatan sudah tuntas.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="tombol tombol-sukses" id="tombol-selesai"><i data-lucide="check-check"></i> Selesaikan Laporan WBS</button>
        </div></div>`;
    }

    const tombolKembalikan = `
      <button class="tombol tombol-sekunder" id="tombol-kembalikan"><i data-lucide="undo-2"></i> Kembalikan ke Admin</button>`;

    if (isAdmin) {
      return `<div class="kartu panel-aksi" style="border-left:4px solid var(--primer)">
        <h3>Aksi Admin</h3>
        <p class="kecil teks-abu" style="margin-bottom:12px">Admin dapat memproses atau menyelesaikan tiket — termasuk tiket yang dikembalikan petugas.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${s === 'Diverifikasi' ? '<button class="tombol tombol-primer" id="tombol-proses"><i data-lucide="play"></i> Ubah ke Diproses</button>' : ''}
          <button class="tombol tombol-sukses" id="tombol-selesai"><i data-lucide="check-check"></i> Selesaikan Tiket</button>
        </div></div>`;
    }

    if (s === 'Diverifikasi') {
      return `<div class="kartu panel-aksi" style="border-left:4px solid var(--primer)">
        <h3>Aksi Petugas</h3><p class="kecil teks-abu" style="margin-bottom:12px">Tiket sudah terverifikasi. Mulai tangani lalu ubah status.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="tombol tombol-primer" id="tombol-proses"><i data-lucide="play"></i> Ubah ke Diproses</button>
          ${tombolKembalikan}
        </div></div>`;
    }
    // Diproses
    const MIME_FOTO_VIDEO = ['image/jpeg', 'image/png', 'video/mp4', 'video/webm'];
    const adaDokumentasi = data.tanggapan.some((t) => t.jenis === 'tindak_lanjut'
      && (t.lampiran || []).some((l) => MIME_FOTO_VIDEO.includes(l.jenis)));
    if (!adaDokumentasi) {
      return `<div class="kartu panel-aksi" style="border-left:4px solid var(--kuning)">
        <h3>Aksi Petugas</h3><p class="kecil teks-abu" style="margin-bottom:12px">Setelah penanganan tuntas, tandai tiket sebagai selesai.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="tombol tombol-sukses" id="tombol-selesai" disabled title="Dokumentasi tindak lanjut wajib terlebih dahulu"><i data-lucide="check-check"></i> Ubah ke Selesai</button>
          ${tombolKembalikan}
        </div>
        <div class="catatan-tl" style="margin-top:12px">
          <i data-lucide="camera-off"></i>
          <span><b>Selesai belum dapat dipilih.</b> Tiket wajib memiliki minimal satu <b>catatan tindak lanjut berdokumentasi</b> (foto/video hasil penanganan). Kirim catatan tindak lanjut dengan lampiran pada bagian Percakapan &amp; Tindak Lanjut di bawah, lalu tombol ini akan aktif otomatis. Bila tidak dapat menjawab, gunakan <b>Kembalikan ke Admin</b>.</span>
        </div></div>`;
    }
    return `<div class="kartu panel-aksi" style="border-left:4px solid var(--kuning)">
      <h3>Aksi Petugas</h3><p class="kecil teks-abu" style="margin-bottom:12px">Dokumentasi tindak lanjut sudah ada. Setelah penanganan tuntas, tandai tiket sebagai selesai.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="tombol tombol-sukses" id="tombol-selesai"><i data-lucide="check-check"></i> Ubah ke Selesai</button>
        ${tombolKembalikan}
      </div></div>`;
  }

  function renderTimeline() {
    return `
      <div class="kartu">
        <h3 style="margin-bottom:16px">Timeline Status</h3>
        <ul class="timeline">
          ${data.riwayat.map((r) => `
            <li>
              <span class="titik ${r.status_baru === data.pengaduan.status ? 'aktif' : ''}"></span>
              <b>${UI.escapeHtml(r.status_baru)}</b>
              <div class="waktu-tl">${UI.formatTanggalWaktu(r.waktu)}</div>
              <div class="oleh">oleh ${UI.escapeHtml(r.nama_pengguna)} (${UI.escapeHtml(r.peran)})</div>
            </li>`).join('')}
        </ul>
      </div>`;
  }

  function renderPercakapan() {
    const peranTeks = { pelapor: 'Pelapor', petugas: 'Petugas', admin: 'Admin' };
    const bubble = data.tanggapan.length ? data.tanggapan.map((t) => {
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
      const milikStaf = t.peran !== 'pelapor';
      return `<div class="chat-baris ${milikStaf ? 'saya' : ''}">
        <span class="chat-avatar ${UI.escapeHtml(t.peran)}" title="${UI.escapeHtml(t.nama_pengguna)}">${UI.inisial(t.nama_pengguna)}</span>
        <div class="bubble ${milikStaf ? 'bubble-saya' : 'bubble-mereka'}">
          <div class="bubble-kepala">
            <span class="nama">${UI.escapeHtml(t.nama_pengguna)}${milikStaf ? ' (staf)' : ''}</span>
            <span class="chat-peran ${UI.escapeHtml(t.peran)}">${UI.escapeHtml(peranTeks[t.peran] || t.peran)}</span>
            <span class="waktu">${UI.formatTanggalWaktu(t.waktu)}</span>
          </div>
          <div>${UI.escapeHtml(t.isi)}</div>
          ${UI.lampiranTanggapan(t.lampiran)}
        </div>
      </div>`;
    }).join('') : `<div class="keadaan-kosong" style="padding:24px"><i data-lucide="message-circle"></i><div>Belum ada percakapan pada tiket ini.</div></div>`;

    const bolehTulis = data.pengaduan.status !== 'Ditolak';
    const formulir = bolehTulis ? `
      <form id="form-staf-tanggapan" novalidate style="margin-top:16px">
        <div class="form-grup">
          <label for="jenis">Jenis Kiriman</label>
          <select id="jenis" name="jenis" class="input" style="max-width:280px">
            <option value="balasan">Balasan untuk pelapor</option>
            <option value="tindak_lanjut">Catatan tindak lanjut (internal)</option>
          </select>
          <div class="bantuan-form">Balasan tampil di portal pelapor dan lonceng notifikasinya. Catatan tindak lanjut bersifat internal dan tidak terlihat pelapor.</div>
        </div>
        <div class="form-grup">
          <label for="isi" class="wajib">Isi</label>
          <textarea id="isi" name="isi" class="input" rows="3" maxlength="2000" placeholder="Tulis balasan / catatan tindak lanjut..."></textarea>
          <div class="pesan-error" id="error-isi"></div>
        </div>
        <div class="form-grup">
          <label for="dokumentasi" class="wajib">Dokumentasi Tindak Lanjut <span class="kecil teks-abu">(wajib untuk catatan tindak lanjut)</span></label>
          <input type="file" id="dokumentasi" name="files" class="input" multiple
            accept=".jpg,.jpeg,.png,.mp4,.webm">
          <div class="bantuan-form">Foto/video hasil proses penanganan — WAJIB minimal 1 berkas saat mengirim <b>catatan tindak lanjut</b>. JPG/PNG maks 5 MB; MP4/WebM maks 25 MB; maksimal 3 berkas. Berkas PDF tidak dihitung sebagai dokumentasi. Tersaji sebagai dokumentasi publik tindak lanjut.</div>
          <div class="pesan-error" id="error-files"></div>
        </div>
        <button type="submit" class="tombol tombol-primer"><i data-lucide="send"></i> Kirim</button>
      </form>` : `<div class="catatan-tl" style="margin-top:16px"><i data-lucide="lock"></i><span>Tiket ditolak; percakapan ditutup.</span></div>`;

    return `
      <div class="kartu">
        <h3 style="margin-bottom:10px">Percakapan &amp; Tindak Lanjut</h3>
        <div class="chat-legenda" style="margin-bottom:10px">
          <span><span class="titik-legenda" style="background:var(--primer)"></span>Kiriman staf (kanan)</span>
          <span><span class="titik-legenda" style="background:#B45309"></span>Balasan pelapor (kiri)</span>
          <span><span class="titik-legenda" style="background:#FEF3C7;border:1px dashed #D9A53F"></span>Catatan tindak lanjut</span>
        </div>
        <div class="percakapan">${bubble}</div>
        ${formulir}
      </div>`;
  }

  function pasangAksi() {
    // Unduh lampiran
    isi.querySelectorAll('[data-unduh]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await apiUnduh(`/lampiran/${btn.dataset.unduh}`, btn.dataset.nama);
          UI.toast('Lampiran terunduh.', 'sukses');
        } catch (err) { UI.toast(err.message, 'gagal'); }
      };
    });

    // Verifikasi (admin)
    const formVerif = document.getElementById('form-verifikasi');
    if (formVerif) {
      formVerif.addEventListener('submit', async (e) => {
        e.preventDefault();
        UI.tampilkanErrorForm(formVerif, null);
        try {
          await api(`/pengaduan/${id}/verifikasi`, {
            method: 'PATCH',
            body: {
              aksi: 'verifikasi',
              id_petugas: formVerif.id_petugas ? (formVerif.id_petugas.value || null) : null,
              prioritas: document.getElementById('prioritas')
                ? document.getElementById('prioritas').value
                : undefined,
            },
          });
          UI.toast('Tiket diverifikasi.', 'sukses');
          await muat();
        } catch (err) { UI.tampilkanErrorForm(formVerif, err); }
      });

      document.getElementById('tombol-tolak').onclick = () => {
        UI.bukaModal(`
          <h3>Tolak Pengaduan</h3>
          <p class="kecil teks-abu" style="margin:6px 0 12px">Penolakan hanya dapat dilakukan pada tiket berstatus Baru dan wajib menyertakan alasan.</p>
          <div class="form-grup">
            <label for="alasan" class="wajib">Alasan Penolakan (min. 10 karakter)</label>
            <textarea id="alasan" class="input" rows="3" maxlength="1000" placeholder="Jelaskan alasan penolakan bagi pelapor..."></textarea>
            <div class="pesan-error" id="error-alasan_penolakan"></div>
          </div>
          <div class="modal-aksi">
            <button class="tombol tombol-sekunder" id="m-batal">Batal</button>
            <button class="tombol tombol-bahaya" id="m-tolak"><i data-lucide="x"></i> Tolak Tiket</button>
          </div>`);
        document.getElementById('m-batal').onclick = () => UI.tutupModal();
        document.getElementById('m-tolak').onclick = async () => {
          const alasan = document.getElementById('alasan').value;
          try {
            await api(`/pengaduan/${id}/verifikasi`, { method: 'PATCH', body: { aksi: 'tolak', alasan_penolakan: alasan } });
            UI.tutupModal();
            UI.toast('Tiket ditolak.', 'info');
            await muat();
          } catch (err) {
            const kotak = document.getElementById('error-alasan_penolakan');
            kotak.textContent = (err.data && err.data.alasan_penolakan) || err.message;
            kotak.classList.add('tampil');
          }
        };
      };
    }

    // Ubah status (petugas/admin)
    const tombolProses = document.getElementById('tombol-proses');
    if (tombolProses) tombolProses.onclick = () => ubahStatus('Diproses');
    const tombolSelesai = document.getElementById('tombol-selesai');
    if (tombolSelesai) tombolSelesai.onclick = () => ubahStatus('Selesai');

    // Kembalikan tiket ke admin (petugas)
    const tombolKembalikan = document.getElementById('tombol-kembalikan');
    if (tombolKembalikan) {
      tombolKembalikan.onclick = () => {
        UI.bukaModal(`
          <h3>Kembalikan ke Admin</h3>
          <p class="kecil teks-abu" style="margin:6px 0 12px">Gunakan bila Anda tidak dapat menjawab/menindaklanjuti. Tiket kembali ke tahap verifikasi admin tanpa penanggung jawab.</p>
          <div class="form-grup">
            <label for="catatan-kembali" class="wajib">Alasan Pengembalian (min. 10 karakter)</label>
            <textarea id="catatan-kembali" class="input" rows="3" maxlength="2000" placeholder="Misal: pertanyaan di luar kewenangan unit, perlu keputusan pimpinan..."></textarea>
            <div class="pesan-error" id="error-catatan"></div>
          </div>
          <div class="modal-aksi">
            <button class="tombol tombol-sekunder" id="m-batal">Batal</button>
            <button class="tombol tombol-primer" id="m-kembalikan"><i data-lucide="undo-2"></i> Kembalikan</button>
          </div>`);
        document.getElementById('m-batal').onclick = () => UI.tutupModal();
        document.getElementById('m-kembalikan').onclick = async () => {
          const catatan = document.getElementById('catatan-kembali').value;
          try {
            await api(`/pengaduan/${id}/kembalikan`, { method: 'POST', body: { catatan } });
            UI.tutupModal();
            UI.toast('Tiket dikembalikan ke admin.', 'info');
            await muat();
          } catch (err) {
            const kotak = document.getElementById('error-catatan');
            kotak.textContent = (err.data && err.data.catatan) || err.message;
            kotak.classList.add('tampil');
          }
        };
      };
    }

    // Tanggapan staf (multipart: bisa menyertakan dokumentasi tindak lanjut)
    const formTanggapan = document.getElementById('form-staf-tanggapan');
    if (formTanggapan) {
      formTanggapan.addEventListener('submit', async (e) => {
        e.preventDefault();
        UI.tampilkanErrorForm(formTanggapan, null);
        const fd = new FormData();
        fd.append('jenis', formTanggapan.jenis.value);
        fd.append('isi', formTanggapan.isi.value);
        const dok = document.getElementById('dokumentasi');
        const berkasDok = Array.from(dok && dok.files ? dok.files : []);
        // Validasi sisi klien (v8): dokumentasi WAJIB untuk catatan tindak lanjut
        if (formTanggapan.jenis.value === 'tindak_lanjut' && !berkasDok.length) {
          const kotak = document.getElementById('error-files');
          if (kotak) {
            kotak.textContent = 'Dokumentasi tindak lanjut wajib: pilih minimal 1 berkas foto/video (JPG, PNG, MP4, atau WebM).';
            kotak.classList.add('tampil');
          }
          if (dok) dok.focus();
          return;
        }
        berkasDok.forEach((f) => fd.append('files', f));
        try {
          await api(`/pengaduan/${id}/tanggapan`, { method: 'POST', formData: fd });
          UI.toast(formTanggapan.jenis.value === 'balasan'
            ? 'Balasan tersimpan dan dikirim ke pelapor.'
            : 'Catatan tindak lanjut tersimpan (internal).', 'sukses');
          await muat();
        } catch (err) { UI.tampilkanErrorForm(formTanggapan, err); }
      });
    }
  }

  async function ubahStatus(status) {
    const yakin = await UI.konfirmasi(
      `Ubah status ke ${status}?`,
      status === 'Selesai'
        ? 'Tiket akan ditandai selesai dan waktu penyelesaian dicatat. Pelapor tidak bisa lagi membalas tiket.'
        : 'Tiket akan berpindah ke tahap berikutnya dan pelapor mendapat notifikasi di lonceng portalnya.',
      `Ya, ubah ke ${status}`,
    );
    if (!yakin) return;
    try {
      await api(`/pengaduan/${id}/status`, { method: 'PATCH', body: { status } });
      UI.toast(`Status diubah menjadi ${status}.`, 'sukses');
      await muat();
    } catch (err) { UI.toast(err.message, 'gagal'); }
  }

  function render() {
    isi.innerHTML = renderInfo() + `<div style="display:grid;gap:16px;margin-top:16px">`
      + renderPanelVerifikasi() + renderPanelStatus() + renderLampiran() + renderPercakapan() + renderTimeline() + `</div>`;
    pasangAksi();
    UI.muatPratinjau(isi); // pratinjau gambar/video dokumentasi (mode server)
    UI.refreshIcons();
  }

  async function muat() {
    isi.innerHTML = UI.memuat();
    try {
      data = await api(`/pengaduan/${id}`);
      // Admin: muat daftar petugas lalu saring milik unit tiket untuk disposisi
      if (isAdmin) {
        try {
          const staf = await api('/pengguna');
          petugasUnit = staf.filter((s) => s.peran === 'petugas' && s.aktif && s.id_unit === data.pengaduan.id_unit);
        } catch (e) { petugasUnit = []; }
      }
      render();
    } catch (err) {
      isi.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat pengaduan', err.message, 'alert-triangle')}</div>`;
    }
  }

  await muat();
})();
