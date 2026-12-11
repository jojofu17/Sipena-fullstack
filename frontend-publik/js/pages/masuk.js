// Halaman masuk pelapor
(function () {
  // Sudah masuk? Langsung ke halaman sesuai peran
  if (Auth.token() && Auth.user()) {
    window.location.href = Auth.berandaMenurutPeran(Auth.user().peran);
    return;
  }

  const form = document.getElementById('form-masuk');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    const tombol = document.getElementById('tombol-masuk');
    UI.tombolMemuat(tombol, true);
    try {
      const sesi = await api('/auth/login', {
        method: 'POST',
        body: {
          email: form.email.value.trim(),
          kata_sandi: form.kata_sandi.value,
        },
      });
      Auth.simpan(sesi);
      // Biodata belum lengkap: alihkan ke halaman pengisian biodata dulu
      // (biodata wajib sebelum dapat membuat/melihat pengaduan).
      if (sesi.pengguna && sesi.pengguna.biodata_lengkap === false) {
        UI.toast('Akun aktif. Silakan lengkapi biodata Anda terlebih dahulu.', 'info');
        window.location.href = ROOT_BASE + 'biodata.html?lengkapi=1';
        return;
      }
      UI.toast('Login berhasil. Selamat datang kembali!', 'sukses');
      window.location.href = Auth.berandaMenurutPeran(sesi.pengguna.peran);
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombol, false);
    }
  });
})();
