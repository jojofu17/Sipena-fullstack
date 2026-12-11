// Memuat dan memvalidasi konfigurasi lingkungan dari .env
require('dotenv').config();

const path = require('path');

const baca = (kunci, bawaan) => process.env[kunci] ?? bawaan;
const bool = (nilai) => String(nilai).toLowerCase() === 'true';
const daftar = (nilai) => String(nilai || '')
  .split(',').map((s) => s.trim()).filter(Boolean);

const env = {
  NODE_ENV: baca('NODE_ENV', 'development'),

  // Server tunggal: dua portal + dua prefix API pada satu port
  PORT: parseInt(baca('PORT', '3000'), 10),
  // Alamat yang diikat server (opsional). Kosong = semua antarmuka (0.0.0.0,
  // perilaku lama). Set 127.0.0.1 bila di belakang reverse proxy di host
  // yang sama, agar port aplikasi tidak dapat diakses langsung dari luar.
  BIND_HOST: baca('BIND_HOST', ''),
  APP_URL: baca('APP_URL', 'http://localhost:3000'),

  DATABASE_URL: baca('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/sipena'),

  // Rahasia JWT TERPISAH per portal + audience berbeda ('publik'/'internal'):
  // token publik tidak berlaku di API internal dan sebaliknya.
  JWT_SECRET_PUBLIK: baca('JWT_SECRET_PUBLIK', ''),
  JWT_SECRET_INTERNAL: baca('JWT_SECRET_INTERNAL', ''),
  JWT_EXPIRES_PUBLIK: baca('JWT_EXPIRES_PUBLIK', '8h'),
  JWT_EXPIRES_INTERNAL: baca('JWT_EXPIRES_INTERNAL', '4h'),

  // CORS tambahan; origin "null" (file://) diizinkan pada mode non-produksi
  CORS_ORIGINS_TAMBAHAN: daftar(baca('CORS_ORIGINS_TAMBAHAN', '')),

  // Reverse proxy dipercaya di depan server (Nginx/IIS dll). TRUST_PROXY=2
  // berarti dua lapis proxy — req.ip diambil dari X-Forwarded-For. 0/kosong
  // = tanpa proxy: XFF diabaikan (anti bypass rate limit).
  TRUST_PROXY: (() => {
    const n = parseInt(baca('TRUST_PROXY', '0'), 10);
    return Number.isInteger(n) && n > 0 ? n : false;
  })(),

  // Direktif CSP upgrade-insecure-requests (bawaan AKTIF — cocok untuk
  // penempatan HTTPS). Set CSP_UPGRADE_HTTP=false bila dipasang di intranet
  // murni HTTP tanpa TLS agar browser tidak memaksa naik ke https://.
  CSP_UPGRADE_HTTP: bool(baca('CSP_UPGRADE_HTTP', 'true')),

  // Folder upload: berkas bukti & dokumentasi tindak lanjut
  UPLOAD_DIR: path.resolve(__dirname, '..', '..', baca('UPLOAD_DIR', 'uploads')),
};

if (!process.env.NODE_ENV && !process.env.SIPENA_DEMO && !process.argv.includes('--inmem')) {
  console.warn('[KONFIGURASI] PERINGATAN: NODE_ENV tidak diset -> mode DEVELOPMENT (secret JWT dev, akun demo pada DB kosong, CORS null). Set NODE_ENV=production di server sungguhan.');
}

// Rahasia JWT wajib di produksi; mode dev diberi nilai sementara + peringatan
if (env.NODE_ENV === 'production') {
  const masalah = [];
  if (!env.JWT_SECRET_PUBLIK || !env.JWT_SECRET_INTERNAL) {
    masalah.push('JWT_SECRET_PUBLIK dan JWT_SECRET_INTERNAL wajib diisi');
  } else {
    if (env.JWT_SECRET_PUBLIK.length < 32) masalah.push('JWT_SECRET_PUBLIK minimal 32 karakter');
    if (env.JWT_SECRET_INTERNAL.length < 32) masalah.push('JWT_SECRET_INTERNAL minimal 32 karakter');
    if (env.JWT_SECRET_PUBLIK === env.JWT_SECRET_INTERNAL) {
      masalah.push('JWT_SECRET_PUBLIK dan JWT_SECRET_INTERNAL harus BERBEDA (pemisahan portal)');
    }
  }
  if (masalah.length) {
    console.error(`[KONFIGURASI] Menolak start di produksi: ${masalah.join('; ')}.`);
    process.exit(1);
  }
}
if (!env.JWT_SECRET_PUBLIK || !env.JWT_SECRET_INTERNAL) {
  console.warn('[KONFIGURASI] Rahasia JWT belum lengkap — memakai rahasia dev sementara (jangan dipakai di produksi).');
  env.JWT_SECRET_PUBLIK = env.JWT_SECRET_PUBLIK || 'sipena-dev-rahasia-publik-jangan-dipakai-di-produksi';
  env.JWT_SECRET_INTERNAL = env.JWT_SECRET_INTERNAL || 'sipena-dev-rahasia-internal-jangan-dipakai-di-produksi';
}

module.exports = env;
