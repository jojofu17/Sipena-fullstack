// Halaman beranda (landing): sesuaikan CTA bila pengguna sudah masuk.
(function () {
  UI.renderNavbar('');
  const u = Auth.user();
  if (u && Auth.token()) {
    const buat = document.getElementById('cta-buat');
    const masuk = document.getElementById('cta-masuk');
    if (buat) { buat.href = ROOT_BASE + 'buat-pengaduan.html'; }
    if (masuk) {
      masuk.href = ROOT_BASE + 'tiket-saya.html';
      masuk.innerHTML = '<i data-lucide="ticket"></i> Tiket Saya';
    }
  }
  UI.refreshIcons();
})();
