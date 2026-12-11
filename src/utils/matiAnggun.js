// Mati anggun: tutup server + pool koneksi saat SIGINT/SIGTERM (Ctrl+C).
module.exports = function matiAnggun(server, nama) {
  const tutup = (sinyal) => {
    console.log(`\n[SIPENA ${nama}] Menerima ${sinyal} — menutup server...`);
    server.close(async () => {
      try {
        // eslint-disable-next-line global-require
        const db = require('../config/db');
        await db.tutup();
      } catch (e) { /* pool sudah tertutup */ }
      process.exit(0);
    });
    // Bila koneksi menggantung, paksa keluar setelah 5 detik
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => tutup('SIGINT'));
  process.on('SIGTERM', () => tutup('SIGTERM'));
};
