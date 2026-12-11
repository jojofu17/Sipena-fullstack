// Halaman lupa kata sandi
(function () {
  const form = document.getElementById('form-lupa');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    UI.tampilkanErrorForm(form, null);
    const tombol = document.getElementById('tombol-kirim');
    UI.tombolMemuat(tombol, true);
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email: form.email.value.trim() } });
      UI.toast('Permintaan reset dicatat. Hubungi petugas BPS PST untuk menyelesaikan reset kata sandi.', 'info');
      form.reset();
    } catch (err) {
      UI.tampilkanErrorForm(form, err);
    } finally {
      UI.tombolMemuat(tombol, false);
    }
  });
})();
