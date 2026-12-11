// ============================================================
// Titik masuk SIPENA FULLSTACK — satu server, dua portal.
//   http://localhost:<PORT>/            -> Portal Publik (pelapor)
//   http://localhost:<PORT>/internal/   -> Portal Internal (petugas/admin)
//   /api + /internal-api                -> REST API
// Mode:
//   npm start          : PostgreSQL (DATABASE_URL di .env)
//   npm run demo       : PostgreSQL in-memory (pg-mem), tanpa instalasi
// Saat start: skema diterapkan bila belum ada, data demo diisi bila kosong.
// ============================================================
// Flag CLI diproses SEBELUM modul konfigurasi dimuat (urutan wajib):
//   node src/server.js --inmem   -> basis data in-memory (sama dengan npm run demo)
//   node src/server.js --port 4000 -> ganti port
if (process.argv.includes('--inmem')) process.env.SIPENA_DEMO = 'inmem';
const idxPort = process.argv.indexOf('--port');
if (idxPort > 0 && process.argv[idxPort + 1]) process.env.PORT = process.argv[idxPort + 1];

const buatApp = require('./app');
const env = require('./config/env');
const db = require('./config/db');
const matiAnggun = require('./utils/matiAnggun');
const pengaduanSvc = require('./services/pengaduan.service');

// Pengaman: mode in-memory berisi akun/data demo dan hilang saat restart —
// jangan pernah dipakai di produksi walau flag terlewat diberikan.
if (db.MODE === 'inmem' && env.NODE_ENV === 'production') {
  console.error('[KONFIGURASI] Mode in-memory (--inmem/npm run demo) tidak diizinkan di produksi.');
  process.exit(1);
}

async function mulai() {
  const app = buatApp();
  // APP_URL eksplisit (produksi) diutamakan; tanpa itu tampilkan port aktual
  // agar banner tetap benar saat "npm start -- --port 4000".
  const urlDasar = (process.env.APP_URL || `http://localhost:${env.PORT}`).replace(/\/+$/, '');
  // BIND_HOST (opsional, .env): 127.0.0.1 = hanya reverse proxy lokal yang
  // dapat mengakses port aplikasi; kosong = semua antarmuka (perilaku lama).
  const server = app.listen(env.PORT, env.BIND_HOST || undefined, () => {
    console.log('==========================================================');
    console.log('  SIPENA BPS — versi Fullstack (Node.js + PostgreSQL)');
    console.log(`  Portal Publik    : ${urlDasar}/`);
    console.log(`  Portal Internal  : ${urlDasar}/internal/login.html`);
    console.log(`  API Publik       : ${urlDasar}/api`);
    console.log(`  API Internal     : ${urlDasar}/internal-api`);
    console.log(`  Mode: ${env.NODE_ENV}${db.MODE === 'inmem' ? ' (DEMO IN-MEMORY)' : ''}`);
    console.log(`  Basis data: ${db.MODE === 'inmem' ? 'PostgreSQL in-memory (pg-mem)' : env.DATABASE_URL.replace(/:[^:@/]+@/, ':****@')}`);
    console.log('==========================================================');
  });

  // Sambungkan basis data (terapkan skema + data demo bila perlu).
  // Gagal koneksi -> pesan ramah + keluar (jangan biarkan server "mati rasa").
  await db.pastikanSiap().catch((err) => {
    console.error('\n[SIPENA] Tidak dapat menyiapkan basis data:', err.message);
    console.error('[SIPENA] Periksa PostgreSQL berjalan dan DATABASE_URL pada .env benar.');
    console.error('[SIPENA] Jalankan "npm run setup" atau baca MULAI-FULLSTACK.md.');
    console.error('[SIPENA] Tanpa PostgreSQL: "npm run demo" (in-memory).');
    process.exit(1);
  });

  // Penutupan otomatis tiket tanpa balasan pelapor (3/5 hari kerja).
  // Diperiksa saat start lalu tiap 30 menit; timer tidak menahan proses.
  const sapu = () => pengaduanSvc.jalankanAutoSelesai()
    .then((n) => { if (n) console.log(`[AUTO-SELESAI] ${n} tiket ditutup otomatis.`); })
    .catch((err) => console.warn('[AUTO-SELESAI]', err.message));
  sapu();
  setInterval(sapu, 30 * 60 * 1000).unref();

  matiAnggun(server, 'FULLSTACK');
}

mulai();
