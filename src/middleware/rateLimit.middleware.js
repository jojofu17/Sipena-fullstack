// Pembatas laju (rate limit) endpoint sensitif — proteksi brute force & spam.
const rateLimit = require('express-rate-limit');

const bawaan = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, data: null, message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
};

const loginLimiterPublik = rateLimit({
  ...bawaan,
  windowMs: 15 * 60 * 1000,
  max: 10, // 10 percobaan login / 15 menit per IP
});

const loginLimiterInternal = rateLimit({
  ...bawaan,
  windowMs: 15 * 60 * 1000,
  max: 15,
});

const registerLimiter = rateLimit({
  ...bawaan,
  windowMs: 60 * 60 * 1000,
  max: 10, // maks 10 registrasi / jam per IP
});

const lupaSandiLimiter = rateLimit({
  ...bawaan,
  windowMs: 60 * 60 * 1000,
  max: 10,
});

const resetSandiLimiter = rateLimit({
  ...bawaan,
  windowMs: 60 * 60 * 1000,
  max: 10,
});

const verifikasiLimiter = rateLimit({
  ...bawaan,
  windowMs: 15 * 60 * 1000,
  max: 30,
});

const pengaduanLimiter = rateLimit({
  ...bawaan,
  windowMs: 60 * 60 * 1000,
  max: 20, // maks 20 tiket / jam per IP
});

// Tanggapan publik hanya menerima teks (tanpa unggahan berkas)
const tanggapanLimiter = rateLimit({
  ...bawaan,
  windowMs: 60 * 60 * 1000,
  max: 30,
});

// Operasi tulis portal internal (autentik): batas longgar agar tidak
// mengganggu kerja kantor, tetapi tetap mencegah skrip penyalahgunaan.
const tulisInternalLimiter = rateLimit({
  ...bawaan,
  windowMs: 15 * 60 * 1000,
  max: 120,
});

module.exports = {
  loginLimiterPublik,
  loginLimiterInternal,
  registerLimiter,
  lupaSandiLimiter,
  resetSandiLimiter,
  verifikasiLimiter,
  pengaduanLimiter,
  tanggapanLimiter,
  tulisInternalLimiter,
};
