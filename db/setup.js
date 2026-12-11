// ============================================================
// setup.js — Persiapan basis data satu perintah: npm run setup
//  1. Memastikan database (mis. "sipena") ada — dibuat bila belum ada.
//  2. Menerapkan skema (db/schema.sql) bila tabel belum ada.
//  3. Mengisi data demo bila basis data masih kosong.
// Opsi --ulang: hapus seluruh tabel lalu terapkan skema + seed dari nol.
// ============================================================
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/sipena';

function parse(url) {
  const m = /^postgres(?:ql)?:\/\/([^:]+):([^@]*)@([^:/]+)(?::(\d+))?\/([^/?]+)\/?$/.exec(url);
  if (!m) throw new Error('DATABASE_URL tidak dapat dibaca. Format: postgres://pengguna:sandi@host:port/database');
  return {
    user: m[1], password: m[2], host: m[3], port: m[4] || '5432', database: m[5],
  };
}

async function utama() {
  const { Pool } = require('pg');
  const { database } = parse(DATABASE_URL);

  const pool = new Pool({ connectionString: DATABASE_URL });
  const resekSchema = process.argv.includes('--ulang');

  try {
    // 1. Uji koneksi ke database tujuan
    try {
      await pool.query('SELECT 1');
    } catch (err) {
      if (err.code === '3D000' || /does not exist/i.test(err.message)) {
        // Database belum ada: buat lewat koneksi maintenance ("postgres")
        const info = parse(DATABASE_URL);
        const poolAdmin = new Pool({
          user: info.user, password: info.password, host: info.host,
          port: Number(info.port), database: 'postgres',
        });
        try {
          await poolAdmin.query(`CREATE DATABASE "${String(database).replace(/"/g, '""')}"`);
          console.log(`[SETUP] Database "${database}" dibuat.`);
        } finally {
          await poolAdmin.end().catch(() => {});
        }
      } else {
        throw err;
      }
    }

    // 2. Skema
    const adaPelapor = await pool.query("SELECT to_regclass('public.pelapor') AS t").then((r) => r.rows[0].t);
    const adaPenggunaLama = await pool.query("SELECT to_regclass('public.pengguna') AS t").then((r) => r.rows[0].t);
    if (adaPenggunaLama && !adaPelapor) {
      console.error('[SETUP] Terdeteksi struktur lama (tabel pengguna) tanpa tabel v8 (pelapor/staf).');
      console.error('        Jalankan migrasi data agar tidak ada data yang hilang:');
      console.error('        psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql');
      process.exit(1);
    }
    if (adaPelapor && resekSchema) {
      console.log('[SETUP] --ulang: menghapus tabel lama...');
      const skema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8').replace(/\r\n/g, '\n');
      await pool.query(skema);
      console.log('[SETUP] Skema diterapkan ulang.');
    } else if (!adaPelapor) {
      const skema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8').replace(/\r\n/g, '\n');
      await pool.query(skema);
      console.log('[SETUP] Skema diterapkan (db/schema.sql).');
    } else {
      console.log('[SETUP] Skema sudah ada — dilewati. (Gunakan "npm run reset" untuk mulai dari nol.)');
    }

    // 3. Data demo bila kosong
    const { rows } = await pool.query('SELECT COUNT(*)::int AS jumlah FROM pelapor');
    const produksi = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
    let demoDimuat = false;
    if (rows[0].jumlah === 0) {
      if (produksi) {
        // Jangan pernah menanam akun/tiket demo (sandi publik) di produksi.
        console.log('[SETUP] Mode produksi: data demo TIDAK dimuat.');
        console.log('[SETUP] Buat akun Administrator dengan:');
        console.log('        npm run seed:produksi -- --email admin@instansi.go.id --sandi SandiRahasia123');
      } else {
        const { isi } = require('./demo-data');
        const hasil = await isi({ query: (sql, params) => pool.query(sql, params) });
        demoDimuat = true;
        console.log(`[SETUP] Data demo dimuat: ${hasil.pelapor} pelapor, ${hasil.staf} staf, ${hasil.tiket} tiket (tanggal relatif, SLA selalu segar).`);
      }
    } else {
      console.log(`[SETUP] Basis data berisi ${rows[0].jumlah} pelapor — seed dilewati.`);
    }

    console.log('\n[SETUP] SELESAI. Jalankan server dengan "npm start" (atau dobel-klik mulai-fullstack.bat).');
    console.log('  Portal Publik  : http://localhost:3000/');
    console.log('  Portal Internal: http://localhost:3000/internal/login.html');
    if (demoDimuat) {
      console.log('  Akun demo      : admin@bpsbandarlampung.id / Admin123!');
      console.log('                   pst@bpsbandarlampung.id  / Petugas123!');
      console.log('                   budi.santoso@gmail.com   / Demo1234');
    }
  } finally {
    await pool.end().catch(() => {});
  }
}

utama().catch((err) => {
  console.error('\n[SETUP] Gagal:', err.message);
  console.error('[SETUP] Pastikan PostgreSQL berjalan dan DATABASE_URL (.env) benar.');
  process.exit(1);
});
