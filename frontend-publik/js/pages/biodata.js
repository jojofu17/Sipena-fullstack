// ============================================================
// Halaman Biodata Pelapor (wajib).
// • Dipanggil langsung setelah login bila biodata belum lengkap
//   (gerbang dari masuk.js), atau dialihkan dari guard() halaman lain.
// • Juga dapat dibuka dari menu "Biodata" di navbar untuk melihat/
//   memperbarui biodata yang sudah pernah diisi.
// • Biodata hanya dapat dilihat oleh Administrator (portal internal);
//   petugas tidak memiliki akses.
// ============================================================
(async function () {
  const user = await Auth.guard(['pelapor']);
  if (!user) return;
  UI.renderNavbar('biodata');

  const form = document.getElementById('form-biodata');
  const tombolSimpan = document.getElementById('tombol-simpan');
  const pemberitahuan = document.getElementById('pemberitahuan');
  const dariGerbang = new URLSearchParams(window.location.search).get('lengkapi') === '1';

  // Informasi konteks: alasan pengisian + status saat ini
  if (user.biodata_lengkap === false || dariGerbang) {
    pemberitahuan.innerHTML = `
      <div class="strip-biodata">
        <i data-lucide="alert-triangle"></i>
        <div><b>Lengkapi biodata Anda terlebih dahulu.</b>
        Pengisian biodata dilakukan satu kali; setelah tersimpan Anda dapat
        langsung membuat pengaduan.</div>
      </div>`;
  } else {
    pemberitahuan.innerHTML = `
      <div class="strip-bukti">
        <i data-lucide="badge-check" style="color:var(--sukses)"></i>
        <span>Biodata Anda sudah lengkap. Anda dapat memperbaruinya bila ada perubahan data.</span>
      </div>`;
  }

  // Prefill: isi form dari biodata yang tersimpan (mode "lihat/ubah")
  const b = user.biodata;
  if (b) {
    form.jenis_kelamin.value = b.jenis_kelamin || '';
    form.tanggal_lahir.value = b.tanggal_lahir || '';
    form.pendidikan.value = b.pendidikan || '';
    form.pekerjaan.value = b.pekerjaan || '';
    form.no_hp.value = b.no_hp || '';
    form.provinsi.value = b.provinsi || '';
    form.kabupaten_kota.value = b.kabupaten_kota || '';
    form.alamat.value = b.alamat || '';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    UI.tombolMemuat(tombolSimpan, true);
    try {
      const hasil = await api('/auth/biodata', {
        method: 'PUT',
        body: {
          jenis_kelamin: form.jenis_kelamin.value,
          tanggal_lahir: form.tanggal_lahir.value,
          pendidikan: form.pendidikan.value,
          pekerjaan: form.pekerjaan.value.trim(),
          no_hp: form.no_hp.value.trim(),
          provinsi: form.provinsi.value,
          kabupaten_kota: form.kabupaten_kota.value.trim(),
          alamat: form.alamat.value.trim(),
        },
      });
      UI.toast(hasil.pesan || 'Biodata berhasil disimpan.', 'sukses');
      // Segarkan profil sesi agar gerbang biodata tidak memicu lagi
      const profil = await api('/auth/me');
      localStorage.setItem(Auth.KUNCI_USER, JSON.stringify(profil));
      setTimeout(() => { window.location.href = ROOT_BASE + 'tiket-saya.html'; }, 900);
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombolSimpan, false);
    }
  });

  UI.refreshIcons();
})();
