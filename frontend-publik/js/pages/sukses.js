// Halaman sukses setelah membuat pengaduan: tampilkan nomor tiket
(function () {
  UI.renderNavbar('');
  const noTiket = new URLSearchParams(window.location.search).get('no_tiket') || 'BPS-......';
  const el = document.getElementById('no-tiket');
  el.textContent = noTiket;

  document.getElementById('tombol-salin').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(noTiket);
      UI.toast('Nomor tiket disalin ke papan klip.', 'sukses');
    } catch (e) {
      UI.toast('Tidak dapat menyalin. Catat nomor tiket secara manual.', 'info');
    }
  });
  UI.refreshIcons();
})();
