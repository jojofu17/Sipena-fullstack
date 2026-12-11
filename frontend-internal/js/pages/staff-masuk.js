// Halaman masuk petugas/admin (portal terpisah)
(function () {
  if (Auth.token() && Auth.user() && Auth.user().peran !== 'pelapor') {
    window.location.href = Auth.berandaMenurutPeran(Auth.user().peran);
    return;
  }

  const form = document.getElementById('form-staf');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    const tombol = document.getElementById('tombol-staf');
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
      UI.toast('Login berhasil. Selamat bekerja!', 'sukses');
      window.location.href = Auth.berandaMenurutPeran(sesi.pengguna.peran);
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombol, false);
    }
  });
})();
