// Halaman Tambah Pengaduan (admin/petugas): pencatatan laporan dari empat
// kanal luar resmi — tatap muka, WhatsApp, email, surat — agar output
// laporan menjadi rekapitulasi menyeluruh atas semua kanal masukan.
(async function () {
  const user = await Auth.guard(['petugas', 'admin']);
  if (!user) return;
  UI.renderSidebar('pengaduan-baru');

  const form = document.getElementById('form-pengaduan-manual');
  const selectKategori = document.getElementById('id_kategori');
  const kronologi = document.getElementById('kronologi');
  const dropzone = document.getElementById('dropzone');
  const inputBerkas = document.getElementById('input-berkas');
  const daftarEl = document.getElementById('daftar-berkas');
  const tanggalEl = document.getElementById('tanggal_masuk');

  // ---- Tanggal masuk: bawaan & maksimal hari ini ----
  const kini = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const hariIni = `${kini.getFullYear()}-${pad(kini.getMonth() + 1)}-${pad(kini.getDate())}`;
  tanggalEl.value = hariIni;
  tanggalEl.max = hariIni;

  // ---- Muat kategori dari API ----
  try {
    const kategori = await api('/kategori');
    selectKategori.innerHTML = '<option value="">-- Pilih kategori --</option>'
      + kategori.map((k) => `<option value="${k.id_kategori}">${UI.escapeHtml(k.nama_kategori)} — ${UI.escapeHtml(k.nama_unit)}</option>`).join('');
  } catch (err) {
    selectKategori.innerHTML = '<option value="">Gagal memuat kategori</option>';
    UI.toast(err.message, 'gagal');
  }

  // ---- Penghitung karakter kronologi ----
  kronologi.addEventListener('input', () => {
    document.getElementById('hitung-kronologi').textContent = kronologi.value.length;
  });

  // ---- Unggah berkas: validasi klien (jenis, ukuran, jumlah) ----
  // Samakan dengan profil "dokumentasi" di upload.middleware.js:
  // gambar/PDF 5 MB, video 25 MB, maksimal 3 berkas.
  const JENIS_OK = ['image/jpeg', 'image/png', 'application/pdf', 'video/mp4', 'video/webm'];
  const EKSTENSI_OK = ['.jpg', '.jpeg', '.png', '.pdf', '.mp4', '.webm'];
  const MAKS_UKURAN = 5 * 1024 * 1024;
  const MAKS_VIDEO = 25 * 1024 * 1024;
  const MAKS_JUMLAH = 3;
  let berkasDipilih = [];

  function validasi(file) {
    const ext = `.${file.name.split('.').pop().toLowerCase()}`;
    if (!JENIS_OK.includes(file.type) || !EKSTENSI_OK.includes(ext)) return 'Jenis berkas harus JPG, PNG, PDF, MP4, atau WebM.';
    const batas = file.type.startsWith('video/') ? MAKS_VIDEO : MAKS_UKURAN;
    if (file.size > batas) return `Ukuran berkas melebihi ${file.type.startsWith('video/') ? '25 MB' : '5 MB'}.`;
    return null;
  }

  function renderDaftar() {
    daftarEl.innerHTML = berkasDipilih.map((f, i) => `
      <div class="baris-berkas">
        <i data-lucide="${f.type.startsWith('video/') ? 'file-video' : 'file-text'}" style="color:var(--primer)"></i>
        <span class="nama-berkas">${UI.escapeHtml(f.name)}</span>
        <span class="kecil teks-abu">${UI.formatUkuran(f.size)}</span>
        <button type="button" class="hapus-berkas" data-idx="${i}" aria-label="Hapus berkas"><i data-lucide="trash-2"></i></button>
      </div>`).join('');
    UI.refreshIcons();
    daftarEl.querySelectorAll('.hapus-berkas').forEach((btn) => {
      btn.onclick = () => { berkasDipilih.splice(Number(btn.dataset.idx), 1); renderDaftar(); };
    });
  }

  function tambahBerkas(daftar) {
    for (const file of daftar) {
      if (berkasDipilih.length >= MAKS_JUMLAH) { UI.toast(`Maksimal ${MAKS_JUMLAH} berkas.`, 'gagal'); break; }
      const salah = validasi(file);
      if (salah) { UI.toast(`${file.name}: ${salah}`, 'gagal'); continue; }
      berkasDipilih.push(file);
    }
    renderDaftar();
  }

  dropzone.addEventListener('click', () => inputBerkas.click());
  dropzone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') inputBerkas.click(); });
  inputBerkas.addEventListener('change', () => { tambahBerkas(inputBerkas.files); inputBerkas.value = ''; });
  ['dragover', 'dragenter'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); }));
  dropzone.addEventListener('drop', (e) => tambahBerkas(e.dataTransfer.files));

  // ---- Simpan pengaduan (multipart) ----
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    const tombol = document.getElementById('tombol-kirim');
    UI.tombolMemuat(tombol, true);

    const fd = new FormData();
    fd.append('kanal', document.getElementById('kanal').value);
    fd.append('tanggal_masuk', tanggalEl.value);
    fd.append('nama_pelapor', document.getElementById('nama_pelapor').value.trim());
    fd.append('no_hp_pelapor', document.getElementById('no_hp_pelapor').value.trim());
    fd.append('email_pelapor', document.getElementById('email_pelapor').value.trim());
    fd.append('instansi_pelapor', document.getElementById('instansi_pelapor').value.trim());
    fd.append('id_kategori', selectKategori.value);
    fd.append('prioritas', document.getElementById('prioritas').value);
    fd.append('kronologi', kronologi.value.trim());
    berkasDipilih.forEach((f) => fd.append('files', f));

    try {
      const tiket = await api('/pengaduan', { method: 'POST', formData: fd });
      UI.toast(`Pengaduan ${tiket.no_tiket} berhasil dicatat.`, 'sukses');
      window.location.href = `${ROOT_BASE}detail.html?id=${tiket.id_pengaduan}`;
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombol, false);
    }
  });
})();
