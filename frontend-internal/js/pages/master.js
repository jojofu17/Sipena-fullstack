// Kelola Data Master (admin): tab kategori, unit kerja, pengguna internal
(async function () {
  const user = await Auth.guard(['admin']);
  if (!user) return;
  UI.renderSidebar('master');

  const panel = document.getElementById('panel-tab');
  let tabAktif = 'kategori';

  // ---------- Util ----------
  const tombolTambah = (teks) => `<div style="display:flex;justify-content:flex-end;margin-bottom:14px">
    <button class="tombol tombol-primer" id="tombol-tambah"><i data-lucide="plus"></i> ${teks}</button></div>`;

  // ID entitas berbeda tiap tabel: id_kategori / id_unit / id_pengguna
  const idItem = (jenis, item) => (jenis === 'kategori' ? item.id_kategori
    : jenis === 'unit' ? item.id_unit : item.id_pengguna);

  const tombolAksi = (jenis, item) => `
    <button class="tombol tombol-sekunder tombol-kecil" data-edit="${idItem(jenis, item)}" data-jenis="${jenis}"><i data-lucide="pencil"></i> Ubah</button>
    ${jenis === 'pengguna'
      ? `<button class="tombol ${item.aktif ? 'tombol-bahaya' : 'tombol-sukses'} tombol-kecil" data-toggle="${item.id_pengguna}"><i data-lucide="${item.aktif ? 'user-x' : 'user-check'}"></i> ${item.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>`
      : `<button class="tombol tombol-bahaya tombol-kecil" data-hapus="${idItem(jenis, item)}" data-jenis="${jenis}"><i data-lucide="trash-2"></i> Hapus</button>`}`;

  function modalForm(judul, isiForm, idForm, idTombol, teksSimpan) {
    UI.bukaModal(`
      <h3>${judul}</h3>
      <form id="${idForm}" novalidate style="margin-top:14px">
        ${isiForm}
        <div class="modal-aksi">
          <button type="button" class="tombol tombol-sekunder" id="m-batal">Batal</button>
          <button type="submit" class="tombol tombol-primer" id="${idTombol}">${teksSimpan}</button>
        </div>
      </form>`);
    document.getElementById('m-batal').onclick = () => UI.tutupModal();
  }

  function tampilkanErrorModal(err) {
    const kotak = document.querySelector('.kotak-modal .pesan-error.umum');
    if (kotak) {
      kotak.textContent = err.message;
      kotak.classList.add('tampil');
    } else {
      UI.toast(err.message, 'gagal');
    }
  }

  // ---------- TAB KATEGORI ----------
  async function renderKategori() {
    panel.innerHTML = UI.memuat();
    try {
      const [kategori, unit] = await Promise.all([api('/kategori'), api('/unit-kerja')]);
      panel.innerHTML = `
        ${tombolTambah('Tambah Kategori')}
        <div class="wadah-tabel"><table class="tabel">
          <thead><tr><th>Kategori</th><th>Unit Tujuan Disposisi</th><th>Aturan Form Pelapor</th><th class="aksi-sel">Aksi</th></tr></thead>
          <tbody>
            ${kategori.map((k) => `<tr>
              <td><b>${UI.escapeHtml(k.nama_kategori)}</b></td>
              <td>${UI.escapeHtml(k.nama_unit)}</td>
              <td>
                ${k.is_wbs
                  ? '<span class="badge badge-status-diproses">tautan WBS</span>'
                  : (k.wajib_bukti ? '<span class="badge badge-status-diproses">wajib bukti</span>' : '<span class="badge badge-status-baru">bukti opsional</span>')}
                ${k.tampil_pelapor === false ? '<span class="badge badge-status-ditolak">khusus internal</span>' : ''}
              </td>
              <td class="aksi-sel">${tombolAksi('kategori', k)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>`;

      const pilihanUnit = unit.map((u) => `<option value="${u.id_unit}">${UI.escapeHtml(u.nama_unit)}</option>`).join('');
      const opsiAturan = (k) => `
        <div class="form-grup">
          <label style="display:flex;gap:8px;align-items:center">
            <input type="checkbox" id="m-wajib" ${k && k.wajib_bukti ? 'checked' : ''}>
            <span>Wajib lampiran bukti (kategori Pengaduan)</span>
          </label>
        </div>
        <div class="form-grup">
          <label style="display:flex;gap:8px;align-items:center">
            <input type="checkbox" id="m-tampil" ${!k || k.tampil_pelapor !== false ? 'checked' : ''}>
            <span>Tampilkan di form pelapor (matikan untuk kategori khusus internal)</span>
          </label>
        </div>
        <div class="form-grup">
          <label style="display:flex;gap:8px;align-items:center">
            <input type="checkbox" id="m-wbs" ${k && k.is_wbs ? 'checked' : ''}>
            <span>Kanal WBS (form menampilkan tautan + konfirmasi, tanpa kronologi/bukti)</span>
          </label>
        </div>`;
      const aturanBody = () => ({
        wajib_bukti: document.getElementById('m-wajib').checked,
        tampil_pelapor: document.getElementById('m-tampil').checked,
        is_wbs: document.getElementById('m-wbs').checked,
      });

      panel.querySelector('#tombol-tambah').onclick = () => {
        modalForm('Tambah Kategori', `
          <div class="form-grup">
            <label class="wajib" for="m-nama">Nama Kategori</label>
            <input class="input" id="m-nama" maxlength="120" placeholder="Contoh: Pengaduan Layanan PST">
          </div>
          <div class="form-grup">
            <label class="wajib" for="m-unit">Unit Tujuan</label>
            <select class="input" id="m-unit">${pilihanUnit}</select>
          </div>
          ${opsiAturan(null)}
          <div class="pesan-error umum"></div>`, 'form-tambah-kategori', 'm-simpan', 'Simpan');
        document.getElementById('form-tambah-kategori').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api('/kategori', { method: 'POST', body: { nama_kategori: document.getElementById('m-nama').value, id_unit: document.getElementById('m-unit').value, ...aturanBody() } });
            UI.tutupModal(); UI.toast('Kategori ditambahkan.', 'sukses'); renderKategori();
          } catch (err) { tampilkanErrorModal(err); }
        };
      };

      panel.querySelectorAll('[data-edit]').forEach((btn) => {
        btn.onclick = () => {
          const k = kategori.find((x) => String(x.id_kategori) === btn.dataset.edit);
          modalForm('Ubah Kategori', `
            <div class="form-grup">
              <label class="wajib" for="m-nama">Nama Kategori</label>
              <input class="input" id="m-nama" maxlength="120" value="${UI.escapeHtml(k.nama_kategori)}">
            </div>
            <div class="form-grup">
              <label class="wajib" for="m-unit">Unit Tujuan</label>
              <select class="input" id="m-unit">${unit.map((u) => `<option value="${u.id_unit}" ${u.id_unit === k.id_unit ? 'selected' : ''}>${UI.escapeHtml(u.nama_unit)}</option>`).join('')}</select>
            </div>
            ${opsiAturan(k)}
            <div class="pesan-error umum"></div>`, 'form-ubah-kategori', 'm-simpan', 'Simpan Perubahan');
          document.getElementById('form-ubah-kategori').onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/kategori/${k.id_kategori}`, { method: 'PUT', body: { nama_kategori: document.getElementById('m-nama').value, id_unit: document.getElementById('m-unit').value, ...aturanBody() } });
              UI.tutupModal(); UI.toast('Kategori diperbarui.', 'sukses'); renderKategori();
            } catch (err) { tampilkanErrorModal(err); }
          };
        };
      });

      panel.querySelectorAll('[data-hapus]').forEach((btn) => {
        btn.onclick = async () => {
          const k = kategori.find((x) => String(x.id_kategori) === btn.dataset.hapus);
          const yakin = await UI.konfirmasi('Hapus kategori?', `"${k.nama_kategori}" hanya bisa dihapus bila belum dipakai pengaduan mana pun.`, 'Hapus');
          if (!yakin) return;
          try {
            const hasil = await api(`/kategori/${k.id_kategori}`, { method: 'DELETE' });
            UI.toast(hasil.pesan || 'Kategori dihapus.', 'sukses'); renderKategori();
          } catch (err) { UI.toast(err.message, 'gagal'); }
        };
      });

      UI.refreshIcons();
    } catch (err) { panel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat', err.message, 'alert-triangle')}</div>`; UI.refreshIcons(); }
  }

  // ---------- TAB UNIT KERJA ----------
  async function renderUnit() {
    panel.innerHTML = UI.memuat();
    try {
      const unit = await api('/unit-kerja');
      panel.innerHTML = `
        ${tombolTambah('Tambah Unit Kerja')}
        <div class="wadah-tabel"><table class="tabel">
          <thead><tr><th>Nama Unit</th><th>Jumlah Kategori</th><th class="aksi-sel">Aksi</th></tr></thead>
          <tbody>
            ${unit.map((u) => `<tr>
              <td><b>${UI.escapeHtml(u.nama_unit)}</b></td>
              <td>${u.jumlah_kategori}</td>
              <td class="aksi-sel">${tombolAksi('unit', u)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>`;

      panel.querySelector('#tombol-tambah').onclick = () => {
        modalForm('Tambah Unit Kerja', `
          <div class="form-grup">
            <label class="wajib" for="m-nama">Nama Unit</label>
            <input class="input" id="m-nama" maxlength="100" placeholder="Contoh: Bidang Statistik Distribusi">
          </div>
          <div class="pesan-error umum"></div>`, 'form-tambah-unit', 'm-simpan', 'Simpan');
        document.getElementById('form-tambah-unit').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api('/unit-kerja', { method: 'POST', body: { nama_unit: document.getElementById('m-nama').value } });
            UI.tutupModal(); UI.toast('Unit kerja ditambahkan.', 'sukses'); renderUnit();
          } catch (err) { tampilkanErrorModal(err); }
        };
      };

      panel.querySelectorAll('[data-edit]').forEach((btn) => {
        btn.onclick = () => {
          const u = unit.find((x) => String(x.id_unit) === btn.dataset.edit);
          modalForm('Ubah Unit Kerja', `
            <div class="form-grup">
              <label class="wajib" for="m-nama">Nama Unit</label>
              <input class="input" id="m-nama" maxlength="100" value="${UI.escapeHtml(u.nama_unit)}">
            </div>
            <div class="pesan-error umum"></div>`, 'form-ubah-unit', 'm-simpan', 'Simpan Perubahan');
          document.getElementById('form-ubah-unit').onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/unit-kerja/${u.id_unit}`, { method: 'PUT', body: { nama_unit: document.getElementById('m-nama').value } });
              UI.tutupModal(); UI.toast('Unit diperbarui.', 'sukses'); renderUnit();
            } catch (err) { tampilkanErrorModal(err); }
          };
        };
      });

      panel.querySelectorAll('[data-hapus]').forEach((btn) => {
        btn.onclick = async () => {
          const u = unit.find((x) => String(x.id_unit) === btn.dataset.hapus);
          const yakin = await UI.konfirmasi('Hapus unit kerja?', `"${u.nama_unit}" hanya bisa dihapus bila belum dipakai kategori/pengguna.`, 'Hapus');
          if (!yakin) return;
          try {
            const hasil = await api(`/unit-kerja/${u.id_unit}`, { method: 'DELETE' });
            UI.toast(hasil.pesan || 'Unit dihapus.', 'sukses'); renderUnit();
          } catch (err) { UI.toast(err.message, 'gagal'); }
        };
      });

      UI.refreshIcons();
    } catch (err) { panel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat', err.message, 'alert-triangle')}</div>`; UI.refreshIcons(); }
  }

  // ---------- TAB PENGGUNA ----------
  async function renderPengguna() {
    panel.innerHTML = UI.memuat();
    try {
      const [staf, unit] = await Promise.all([api('/pengguna'), api('/unit-kerja')]);
      panel.innerHTML = `
        ${tombolTambah('Tambah Petugas/Admin')}
        <p class="kecil teks-abu" style="margin-bottom:10px">Akun yang sudah dipakai pada tiket <b>dinonaktifkan</b>, bukan dihapus, agar riwayat tetap utuh.</p>
        <div class="wadah-tabel"><table class="tabel">
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Unit</th><th>Status</th><th class="aksi-sel">Aksi</th></tr></thead>
          <tbody>
            ${staf.map((s) => `<tr>
              <td><b>${UI.escapeHtml(s.nama)}</b></td>
              <td>${UI.escapeHtml(s.email)}</td>
              <td>${UI.escapeHtml(s.peran)}</td>
              <td>${s.nama_unit ? UI.escapeHtml(s.nama_unit) : '<span class="kecil teks-abu">-</span>'}</td>
              <td>${s.aktif ? '<span class="badge badge-status-selesai">aktif</span>' : '<span class="badge badge-status-ditolak">nonaktif</span>'}</td>
              <td class="aksi-sel">${tombolAksi('pengguna', s)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>`;

      const pilihanUnit = unit.map((u) => `<option value="${u.id_unit}">${UI.escapeHtml(u.nama_unit)}</option>`).join('');

      const formStaf = (s) => `
        <div class="form-grup"><label class="wajib" for="m-nama">Nama</label>
          <input class="input" id="m-nama" maxlength="100" value="${s ? UI.escapeHtml(s.nama) : ''}"></div>
        <div class="form-grup"><label class="wajib" for="m-email">Email</label>
          <input class="input" id="m-email" type="email" maxlength="150" value="${s ? UI.escapeHtml(s.email) : ''}"></div>
        <div class="form-grup"><label class="wajib" for="m-peran">Peran</label>
          <select class="input" id="m-peran">
            <option value="petugas" ${s && s.peran === 'petugas' ? 'selected' : ''}>Petugas</option>
            <option value="admin" ${s && s.peran === 'admin' ? 'selected' : ''}>Admin</option>
          </select></div>
        <div class="form-grup"><label for="m-unit-unit">Unit Kerja (wajib untuk petugas)</label>
          <select class="input" id="m-unit-unit"><option value="">-- Tanpa unit (khusus admin) --</option>${pilihanUnit}</select></div>
        <div class="form-grup"><label for="m-sandi">Kata Sandi ${s ? '<span class="teks-abu kecil">(kosongkan bila tidak diubah)</span>' : '<span class="wajib"></span>'}</label>
          <input class="input" id="m-sandi" type="password" placeholder="Minimal 8 karakter, huruf + angka"></div>
        <div class="pesan-error umum"></div>`;

      const kumpulkanBody = () => ({
        nama: document.getElementById('m-nama').value,
        email: document.getElementById('m-email').value,
        peran: document.getElementById('m-peran').value,
        id_unit: document.getElementById('m-unit-unit').value || null,
        kata_sandi: document.getElementById('m-sandi').value || undefined,
      });

      panel.querySelector('#tombol-tambah').onclick = () => {
        modalForm('Tambah Petugas/Admin', formStaf(null), 'form-tambah-staf', 'm-simpan', 'Buat Akun');
        document.getElementById('form-tambah-staf').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api('/pengguna', { method: 'POST', body: kumpulkanBody() });
            UI.tutupModal(); UI.toast('Akun petugas/admin dibuat.', 'sukses'); renderPengguna();
          } catch (err) { tampilkanErrorModal(err); }
        };
      };

      panel.querySelectorAll('[data-edit]').forEach((btn) => {
        btn.onclick = () => {
          const s = staf.find((x) => String(x.id_pengguna) === btn.dataset.edit);
          modalForm('Ubah Pengguna', formStaf(s), 'form-ubah-staf', 'm-simpan', 'Simpan Perubahan');
          const selectUnit = document.getElementById('m-unit-unit');
          if (s.id_unit) selectUnit.value = s.id_unit;
          document.getElementById('form-ubah-staf').onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/pengguna/${s.id_pengguna}`, { method: 'PUT', body: kumpulkanBody() });
              UI.tutupModal(); UI.toast('Data pengguna diperbarui.', 'sukses'); renderPengguna();
            } catch (err) { tampilkanErrorModal(err); }
          };
        };
      });

      panel.querySelectorAll('[data-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          const s = staf.find((x) => String(x.id_pengguna) === btn.dataset.toggle);
          const yakin = await UI.konfirmasi(
            s.aktif ? 'Nonaktifkan akun?' : 'Aktifkan kembali akun?',
            s.aktif
              ? `${s.nama} tidak akan bisa masuk ke sistem. Riwayat tiketnya tetap tersimpan.`
              : `${s.nama} akan bisa masuk kembali ke sistem.`,
            s.aktif ? 'Nonaktifkan' : 'Aktifkan',
          );
          if (!yakin) return;
          try {
            await api(`/pengguna/${s.id_pengguna}`, {
              method: 'PUT',
              body: { nama: s.nama, email: s.email, peran: s.peran, id_unit: s.id_unit, aktif: !s.aktif },
            });
            UI.toast(`Akun ${s.aktif ? 'dinonaktifkan' : 'diaktifkan'}.`, 'sukses');
            renderPengguna();
          } catch (err) { UI.toast(err.message, 'gagal'); }
        };
      });

      UI.refreshIcons();
    } catch (err) { panel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat', err.message, 'alert-triangle')}</div>`; UI.refreshIcons(); }
  }

  // ---------- TAB PELAPOR & BIODATA (hanya admin) ----------
  // Biodata pelapor bersifat terbatas: halaman master itu sendiri dijaga
  // Auth.guard(['admin']) dan endpoint /pengguna/pelapor dijaga admin-only
  // di server — petugas yang memanggilnya mendapat 403.
  async function renderPelapor() {
    panel.innerHTML = UI.memuat();
    try {
      const daftar = await api('/pengguna/pelapor');
      panel.innerHTML = `
        <div class="kartu" style="margin-bottom:14px;display:flex;gap:10px;align-items:flex-start">
          <i data-lucide="shield-alert" style="width:18px;height:18px;color:#EA580C;flex-shrink:0;margin-top:2px"></i>
          <div class="kecil" style="line-height:1.55">
            <b>Akses terbatas:</b> biodata pelapor hanya dapat dilihat oleh <b>Administrator</b>.
            Petugas unit kerja tidak memiliki akses ke tab ini maupun endpoint datanya.
            Biodata dipakai untuk identitas resmi pelapor pada laporan dan klarifikasi tiket.
          </div>
        </div>
        <div class="wadah-tabel"><table class="tabel">
          <thead><tr><th>Nama Pelapor</th><th>Email</th><th>Jumlah Tiket</th><th>Biodata</th><th class="aksi-sel">Aksi</th></tr></thead>
          <tbody>
            ${daftar.map((p) => `<tr>
              <td><b>${UI.escapeHtml(p.nama)}</b>${p.punya_akun ? '' : '<div class="kecil teks-abu">akun non-portal (pencatatan manual)</div>'}</td>
              <td>${p.email ? UI.escapeHtml(p.email) : '<span class="kecil teks-abu">(tanpa email)</span>'}</td>
              <td>${p.jumlah_tiket}</td>
              <td>${p.biodata_lengkap ? '<span class="badge badge-status-selesai">lengkap</span>' : '<span class="badge badge-status-diproses">belum diisi</span>'}</td>
              <td class="aksi-sel">
                <button class="tombol tombol-sekunder tombol-kecil" data-biodata="${p.id_pengguna}"><i data-lucide="id-card"></i> Lihat Biodata</button>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>`;

      panel.querySelectorAll('[data-biodata]').forEach((btn) => {
        btn.onclick = () => {
          const p = daftar.find((x) => String(x.id_pengguna) === btn.dataset.biodata);
          tampilkanBiodata(p);
        };
      });

      UI.refreshIcons();
    } catch (err) { panel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat daftar pelapor', err.message, 'alert-triangle')}</div>`; UI.refreshIcons(); }
  }

  function tampilkanBiodata(p) {
    const b = p.biodata;
    const baris = (label, nilai) => `
      <div style="display:flex;gap:14px;padding:8px 0;border-top:1px solid var(--border)">
        <span style="width:150px;flex-shrink:0;color:var(--teks-2);font-size:13px">${label}</span>
        <span style="font-size:14px;font-weight:600">${UI.escapeHtml(nilai)}</span>
      </div>`;
    const isi = b ? [
      baris('Jenis Kelamin', b.jenis_kelamin),
      baris('Tanggal Lahir', UI.formatTanggal(b.tanggal_lahir)),
      baris('Pendidikan Terakhir', b.pendidikan),
      baris('Pekerjaan', b.pekerjaan),
      baris('No. HP/WA', b.no_hp),
      baris('Provinsi Domisili', b.provinsi || '-'),
      baris('Kabupaten/Kota Domisili', b.kabupaten_kota || '-'),
      baris('Alamat Jalan', b.alamat),
    ].join('') : '';
    UI.bukaModal(`
      <h3>Biodata Pelapor</h3>
      <p class="kecil teks-abu" style="margin:4px 0 12px">${UI.escapeHtml(p.nama)}${p.email ? ` — ${UI.escapeHtml(p.email)}` : ''}</p>
      ${b
        ? `<div style="border-top:none">${isi}</div>
           ${b.diperbarui_pada ? `<p class="kecil teks-abu" style="margin-top:10px">Diperbarui terakhir: ${UI.formatTanggalWaktu(b.diperbarui_pada)} — terbatas untuk Administrator.</p>` : ''}`
        : `<div class="keadaan-kosong" style="padding:14px 0"><i data-lucide="user-x"></i>
           <div class="judul-kosong">Biodata belum diisi</div>
           <div>Pelapor ini belum melengkapi biodata (wajib) pada portal publik.</div></div>`}
      <div class="modal-aksi">
        <button class="tombol tombol-sekunder" id="m-batal">Tutup</button>
      </div>`);
    document.getElementById('m-batal').onclick = () => UI.tutupModal();
  }

  // ---------- TAB PENGATURAN (identitas Kepala pada laporan) ----------
  async function renderPengaturan() {
    panel.innerHTML = UI.memuat();
    try {
      const p = await api('/pengaturan');
      panel.innerHTML = `
        <div class="kartu" style="max-width:640px">
          <h3 style="margin-bottom:4px">Identitas Kepala BPS</h3>
          <p class="kecil teks-abu" style="margin-bottom:14px">
            Nama dan NIP ini tampil pada blok tanda tangan “Mengetahui” di laporan cetak.
            Kosongkan bila belum ditetapkan — laporan akan mencetak garis titik-titik.
          </p>
          <div class="form-grup">
            <label for="p-kepala-nama">Nama Kepala</label>
            <input class="input" id="p-kepala-nama" maxlength="150" value="${UI.escapeHtml(p.kepala_nama || '')}" placeholder="Contoh: Drs. Bambang Sutrisno, M.Si.">
          </div>
          <div class="form-grup">
            <label for="p-kepala-nip">NIP</label>
            <input class="input" id="p-kepala-nip" maxlength="40" value="${UI.escapeHtml(p.kepala_nip || '')}" placeholder="Contoh: 19700512 199803 1 002">
          </div>
          <div class="pesan-error umum"></div>
          <div style="display:flex;justify-content:flex-end;margin-top:14px">
            <button class="tombol tombol-primer" id="p-simpan"><i data-lucide="save"></i> Simpan Pengaturan</button>
          </div>
        </div>`;
      document.getElementById('p-simpan').onclick = async () => {
        const kotak = panel.querySelector('.pesan-error');
        kotak.classList.remove('tampil');
        try {
          await api('/pengaturan', {
            method: 'PUT',
            body: {
              kepala_nama: document.getElementById('p-kepala-nama').value,
              kepala_nip: document.getElementById('p-kepala-nip').value,
            },
          });
          UI.toast('Pengaturan disimpan.', 'sukses');
        } catch (err) {
          kotak.textContent = err.message;
          kotak.classList.add('tampil');
        }
      };
      UI.refreshIcons();
    } catch (err) { panel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat pengaturan', err.message, 'alert-triangle')}</div>`; UI.refreshIcons(); }
  }

  // ---------- Tab switching ----------
  const renderers = { kategori: renderKategori, unit: renderUnit, pengguna: renderPengguna, pelapor: renderPelapor, pengaturan: renderPengaturan };
  document.querySelectorAll('.tab-bar button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-bar button').forEach((b) => b.classList.remove('aktif'));
      btn.classList.add('aktif');
      tabAktif = btn.dataset.tab;
      renderers[tabAktif]();
    });
  });

  renderKategori();
})();
