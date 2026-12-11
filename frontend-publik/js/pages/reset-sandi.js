// Halaman reset kata sandi (dibuka dari tautan token: ?token=...)
(function () {
  const token = new URLSearchParams(window.location.search).get('token');
  const form = document.getElementById('form-reset');

  if (!token) {
    UI.toast('Tautan tidak lengkap. Token reset tidak ditemukan.', 'gagal');
    form.querySelector('button').disabled = true;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);

    if (form.kata_sandi.value !== form.konfirmasi.value) {
      const kotak = document.getElementById('error-konfirmasi');
      kotak.textContent = 'Ulangi kata sandi tidak sama.';
      kotak.classList.add('tampil');
      form.konfirmasi.classList.add('input-error');
      return;
    }

    const tombol = document.getElementById('tombol-reset');
    UI.tombolMemuat(tombol, true);
    try {
      const hasil = await api('/auth/reset-password', {
        method: 'POST',
        body: { token, kata_sandi: form.kata_sandi.value },
      });
      UI.toast(hasil.pesan, 'sukses');
      setTimeout(() => { window.location.href = ROOT_BASE + 'login.html'; }, 1200);
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
      UI.tombolMemuat(tombol, false);
    }
  });
})();
