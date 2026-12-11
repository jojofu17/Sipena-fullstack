// Halaman registrasi pelapor
(function () {
  const form = document.getElementById('form-daftar');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);

    // Validasi klien: konfirmasi sandi harus sama
    if (form.kata_sandi.value !== form.konfirmasi.value) {
      const kotak = document.getElementById('error-konfirmasi');
      kotak.textContent = 'Ulangi kata sandi tidak sama.';
      kotak.classList.add('tampil');
      form.konfirmasi.classList.add('input-error');
      return;
    }

    const tombol = document.getElementById('tombol-daftar');
    UI.tombolMemuat(tombol, true);
    try {
      const hasil = await api('/auth/register', {
        method: 'POST',
        body: {
          nama: form.nama.value.trim(),
          email: form.email.value.trim(),
          kata_sandi: form.kata_sandi.value,
        },
      });
      UI.toast(hasil.pesan, 'sukses');
      // Akun langsung aktif — tanpa verifikasi email, pelapor diarahkan ke login.
      setTimeout(() => { window.location.href = ROOT_BASE + 'login.html'; }, 1200);
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombol, false);
    }
  });
})();
