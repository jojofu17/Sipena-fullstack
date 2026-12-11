// Halaman Buat Pengaduan (pelapor): form + unggah drag-and-drop.
// Kategori kanal WBS (is_wbs) mengubah form: tautan WBS pusat + konfirmasi
// "sudah membuka", tanpa urgensi/kronologi/lampiran. Bukti wajib hanya
// untuk kategori ber-flag wajib_bukti (Pengaduan).
(async function () {
  const user = await Auth.guard(['pelapor']);
  if (!user) return;
  UI.renderNavbar('buat');

  const form = document.getElementById('form-pengaduan');
  const selectKategori = document.getElementById('id_kategori');
  const kronologi = document.getElementById('kronologi');
  const dropzone = document.getElementById('dropzone');
  const inputBerkas = document.getElementById('input-berkas');
  const daftarEl = document.getElementById('daftar-berkas');
  const grupPrioritas = document.getElementById('grup-prioritas');
  const grupKronologi = document.getElementById('grup-kronologi');
  const kartuLampiran = document.getElementById('kartu-lampiran');
  const panelWbs = document.getElementById('panel-wbs');
  const centangWbs = document.getElementById('wbs_dibuka');
  const catatanWbs = document.getElementById('catatan_wbs');
  const tombolKirim = document.getElementById('tombol-kirim');

  // ---- Muat kategori dari API (nama + aturan; tanpa unit) ----
  const infoKategori = new Map(); // id -> { wajib_bukti, is_wbs }
  const kategoriAktif = () => infoKategori.get(selectKategori.value) || {};

  try {
    const kategori = await api('/kategori');
    kategori.forEach((k) => infoKategori.set(String(k.id_kategori), k));
    selectKategori.innerHTML = '<option value="">-- Pilih kategori --</option>'
      + kategori.map((k) => {
        const ket = k.is_wbs ? ' (tautan WBS)' : (k.wajib_bukti ? ' (wajib bukti)' : ' (bukti opsional)');
        return `<option value="${k.id_kategori}">${UI.escapeHtml(k.nama_kategori)}${ket}</option>`;
      }).join('');
  } catch (err) {
    selectKategori.innerHTML = '<option value="">Gagal memuat kategori</option>';
    UI.toast(err.message, 'gagal');
  }

  // ---- Mode kanal WBS: sembunyikan urgensi/kronologi/lampiran ----
  function terapkanModeKategori() {
    const wbs = !!kategoriAktif().is_wbs;
    grupPrioritas.style.display = wbs ? 'none' : '';
    grupKronologi.style.display = wbs ? 'none' : '';
    kartuLampiran.style.display = wbs ? 'none' : '';
    panelWbs.style.display = wbs ? '' : 'none';
    tombolKirim.innerHTML = wbs
      ? '<i data-lucide="send"></i> Kirim Konfirmasi WBS'
      : '<i data-lucide="send"></i> Kirim Pengaduan';
    UI.refreshIcons();
  }
  selectKategori.addEventListener('change', terapkanModeKategori);
  terapkanModeKategori();

  // ---- Penghitung karakter kronologi ----
  kronologi.addEventListener('input', () => {
    document.getElementById('hitung-kronologi').textContent = kronologi.value.length;
  });

  // ---- Unggah berkas: validasi klien (jenis, ukuran, jumlah) ----
  const JENIS_OK = ['image/jpeg', 'image/png', 'application/pdf'];
  const EKSTENSI_OK = ['.jpg', '.jpeg', '.png', '.pdf'];
  const MAKS_UKURAN = 5 * 1024 * 1024;
  const MAKS_JUMLAH = 3;
  let berkasDipilih = [];

  function validasi(file) {
    const ext = `.${file.name.split('.').pop().toLowerCase()}`;
    if (!JENIS_OK.includes(file.type) || !EKSTENSI_OK.includes(ext)) return 'Jenis berkas harus JPG, PNG, atau PDF.';
    if (file.size > MAKS_UKURAN) return 'Ukuran berkas melebihi 5 MB.';
    return null;
  }

  function renderDaftar() {
    daftarEl.innerHTML = berkasDipilih.map((f, i) => `
      <div class="baris-berkas">
        <i data-lucide="file-text" style="color:var(--primer)"></i>
        <span class="nama-berkas">${UI.escapeHtml(f.name)}</span>
        <span class="kecil teks-abu">${UI.formatUkuran(f.size)}</span>
        <button type="button" class="hapus-berkas" data-idx="${i}" aria-label="Hapus berkas"><i data-lucide="trash-2"></i></button>
      </div>`).join('');
    const hitung = document.getElementById('hitung-berkas');
    if (hitung) hitung.textContent = String(berkasDipilih.length);
    if (berkasDipilih.length) {
      const kotak = document.getElementById('error-files');
      if (kotak) { kotak.classList.remove('tampil'); kotak.textContent = ''; }
      dropzone.classList.remove('dropzone-kurang');
    }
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

  // ---- Kirim pengaduan / konfirmasi WBS (multipart) ----
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    const wbs = !!kategoriAktif().is_wbs;

    if (!selectKategori.value) {
      UI.tampilkanErrorForm(form, { data: { id_kategori: 'Pilih kategori terlebih dahulu.' } });
      selectKategori.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (wbs) {
      if (!centangWbs.checked) {
        UI.tampilkanErrorForm(form, { data: { wbs_dibuka: 'Centang konfirmasi bahwa Anda sudah membuka WBS pusat dan mengirim laporan di sana.' } });
        panelWbs.scrollIntoView({ behavior: 'smooth', block: 'center' });
        UI.toast('Konfirmasi membuka WBS pusat wajib dicentang.', 'gagal');
        return;
      }
    } else if (kategoriAktif().wajib_bukti && !berkasDipilih.length) {
      UI.tampilkanErrorForm(form, { data: { files: 'Kategori Pengaduan wajib menyertakan lampiran bukti (minimal 1 berkas: JPG, PNG, atau PDF).' } });
      dropzone.classList.add('dropzone-kurang');
      dropzone.scrollIntoView({ behavior: 'smooth', block: 'center' });
      UI.toast('Kategori Pengaduan wajib menyertakan lampiran bukti.', 'gagal');
      return;
    }

    UI.tombolMemuat(tombolKirim, true);

    const fd = new FormData();
    fd.append('id_kategori', selectKategori.value);
    if (wbs) {
      fd.append('wbs_dibuka', 'true');
      fd.append('prioritas', 'Normal');
      const catatan = catatanWbs.value.trim();
      if (catatan) fd.append('kronologi', catatan);
    } else {
      fd.append('prioritas', document.getElementById('prioritas').value);
      fd.append('kronologi', kronologi.value.trim());
      berkasDipilih.forEach((f) => fd.append('files', f));
    }

    try {
      const tiket = await api('/pengaduan', { method: 'POST', formData: fd });
      UI.toast(wbs
        ? 'Konfirmasi WBS terkirim dan tercatat untuk rekap internal.'
        : 'Pengaduan dibuat. Pantau tanggapan lewat lonceng notifikasi portal Anda.', 'sukses');
      window.location.href = `${ROOT_BASE}sukses.html?no_tiket=${encodeURIComponent(tiket.no_tiket)}`;
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombolKirim, false);
    }
  });
})();
