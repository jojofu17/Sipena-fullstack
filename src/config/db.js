// ============================================================
// Koneksi basis data — PostgreSQL asli (utama) atau in-memory (demo cepat).
//   npm start / npm run setup : PostgreSQL lewat DATABASE_URL (.env)
//   npm run demo              : PostgreSQL in-memory pg-mem (tanpa instalasi)
// Kedua mode memakai ANTARMUKA SAMA: query(), denganTransaksi(), tutup().
// Saat server mulai, skema dipastikan tersedia; data demo hanya diisi bila
// basis data kosong TOTAL (pelapor + staf) dan tidak di mode produksi.
// ============================================================
const fs = require('fs');
const path = require('path');
const env = require('./env');

const MODE = String(process.env.SIPENA_DEMO || '').toLowerCase() === 'inmem'
  ? 'inmem' : 'pg';

let pool = null;          // pg.Pool (mode pg) — null pada mode inmem
let janjiSiap = null;     // inisialisasi sekali

function jalurSkema() {
  return path.join(__dirname, '..', '..', 'db', 'schema.sql');
}

// ---------- Mode PostgreSQL asli ----------
async function inisialisasiPg() {
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30000,
  });
  pool.on('error', (err) => console.error('[DB] Kesalahan pool:', err.message));

  await pool.query('SELECT 1'); // gagal cepat bila koneksi salah
  await pastikanSkemaPg();
  console.log(`[DB] PostgreSQL terhubung: ${env.DATABASE_URL.replace(/:[^:@/]+@/, ':****@')}`);
}

// Terapkan skema bila tabel belum ada; data demo HANYA bila basis data
// benar-benar kosong (pelapor + staf = 0) dan TIDAK di mode produksi.
async function pastikanSkemaPg() {
  const adaPelapor = await pool.query(
    "SELECT to_regclass('public.pelapor') AS tabel",
  ).then((r) => r.rows[0].tabel).catch(() => null);
  const adaPenggunaLama = await pool.query(
    "SELECT to_regclass('public.pengguna') AS tabel",
  ).then((r) => r.rows[0].tabel).catch(() => null);

  if (adaPenggunaLama && !adaPelapor) {
    throw new Error(
      '[DB] Struktur lama terdeteksi (tabel pengguna) tanpa tabel v8 (pelapor/staf). '
      + 'Jalankan migrasi data: psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql lalu mulai ulang server.',
    );
  }

  if (!adaPelapor) {
    // Skema hanya diterapkan pada database yang benar-benar kosong, dan
    // TANPA baris DROP TABLE. Database yang sudah berisi tabel lain tidak
    // pernah disentuh otomatis — mencegah data lama terhapus karena salah
    // DATABASE_URL atau struktur parsial.
    const isi = await pool.query(
      "SELECT COUNT(*)::int AS jumlah FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
    ).then((r) => r.rows[0].jumlah).catch(() => 0);
    if (isi > 0) {
      throw new Error(
        '[DB] Tabel inti SIPENA (pelapor/staf) tidak ditemukan, tetapi database sudah berisi tabel lain. '
        + 'Skema TIDAK diterapkan otomatis agar data tidak hilang. Periksa DATABASE_URL, '
        + 'atau jalankan "npm run setup" pada database SIPENA yang benar.',
      );
    }
    const skema = fs.readFileSync(jalurSkema(), 'utf8').replace(/\r\n/g, '\n')
      .split('\n').filter((baris) => !/^DROP TABLE/i.test(baris.trim())).join('\n');
    await pool.query(skema);
    console.log('[DB] Skema awal diterapkan (db/schema.sql, tanpa DROP).');
  }

  // Migrasi ringan idempotent untuk instalasi v8 yang sudah berjalan:
  // kolom penanda perubahan kata sandi (mencabut token JWT lama).
  await pool.query('ALTER TABLE pelapor ADD COLUMN IF NOT EXISTS sandi_diubah_pada TIMESTAMPTZ');
  await pool.query('ALTER TABLE staf ADD COLUMN IF NOT EXISTS sandi_diubah_pada TIMESTAMPTZ');

  // BUG PRODUKSI (v8) — dulu hanya menghitung `pelapor`. Karena
  // `npm run seed:produksi` hanya membuat 1 baris `staf` (admin) dan 0
  // `pelapor`, server produksi yang baru di-seed memuat 22 tiket demo
  // saat start pertama. Kini dihitung KEDUANYA: demo hanya bila
  // pelapor + staf = 0, dan di NODE_ENV=production demo tidak dimuat
  // sama sekali.
  const { rows } = await pool.query(
    'SELECT (SELECT COUNT(*)::int FROM pelapor) AS pelapor, (SELECT COUNT(*)::int FROM staf) AS staf',
  );
  const kosongTotal = rows[0].pelapor === 0 && rows[0].staf === 0;
  if (kosongTotal && env.NODE_ENV === 'production') {
    console.log('[DB] Basis data kosong — mode produksi: data demo TIDAK dimuat. Jalankan "npm run seed:produksi" bila belum.');
  } else if (kosongTotal) {
    const { isi } = require('../../db/demo-data');
    await isi({ query: (sql, params) => pool.query(sql, params) });
    console.log('[DB] Basis data kosong — data demo dimuat (22 tiket contoh).');
  }
}

// ---------- Mode in-memory (npm run demo) ----------
async function inisialisasiInmem() {
  const { buatPoolDemo } = require('./db-demo');
  const adapter = await buatPoolDemo();
  pool = adapter.pool;
  console.log('[DB] PostgreSQL in-memory (pg-mem) siap — data demo dimuat (reset saat restart).');
}

async function pastikanSiap() {
  if (!janjiSiap) {
    janjiSiap = (MODE === 'inmem' ? inisialisasiInmem() : inisialisasiPg())
      .catch((err) => {
        janjiSiap = null;
        throw err;
      });
  }
  return janjiSiap;
}

// ---------- Antarmuka sinkron (menunggu inisialisasi) ----------
async function query(sql, params = []) {
  await pastikanSiap();
  return pool.query(sql, params);
}

// Transaksi atomik: BEGIN ... COMMIT / ROLLBACK pada satu koneksi.
async function denganTransaksi(fn) {
  await pastikanSiap();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hasil = await fn(client);
    await client.query('COMMIT');
    return hasil;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (e) { /* koneksi sudah putus */ }
    throw err;
  } finally {
    client.release();
  }
}

async function tutup() {
  if (pool) {
    await pool.end().catch(() => {});
    pool = null;
  }
}

module.exports = { query, denganTransaksi, tutup, pastikanSiap, MODE };
