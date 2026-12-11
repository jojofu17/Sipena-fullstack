// Nomor tiket format BPS-YYYYMMDD-XXXX:
//   YYYYMMDD = tanggal tiket dibuat — nomor mudah diurutkan & diarsipkan per hari/periode.
//   XXXX     = 4 karakter acak crypto (alfabet 32 karakter tanpa I, O, 0, 1 agar mudah
//              dibaca dan didiktekan lewat telepon).
// Kapasitas 32^4 = 1.048.576 kombinasi per hari (± 383 juta per tahun) — aman untuk
// pemakaian jangka panjang. Nomor lama format BPS-XXXXXX tetap dikenali saat pencarian.
const crypto = require('crypto');
const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 karakter bebas-ambigu

function buatNoTiket(waktu = new Date()) {
  const tanggal = String(waktu.getFullYear())
    + String(waktu.getMonth() + 1).padStart(2, '0')
    + String(waktu.getDate()).padStart(2, '0');
  const bytes = crypto.randomBytes(4);
  let kode = '';
  for (let i = 0; i < 4; i += 1) kode += HURUF[bytes[i] % HURUF.length]; // 256 % 32 = 0 → tanpa bias
  return `BPS-${tanggal}-${kode}`;
}

module.exports = { buatNoTiket };
