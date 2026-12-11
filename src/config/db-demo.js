// ============================================================
// MODE DEMO CEPAT — PostgreSQL in-memory (pg-mem), tanpa instalasi.
// Dipakai "npm run demo". Antarmuka sama dengan pg.Pool asli sehingga
// seluruh aplikasi berjalan tanpa perubahan; data hilang saat restart.
// ============================================================
const fs = require('fs');
const path = require('path');

async function buatPoolDemo() {
  const { newDb } = require('pg-mem');
  const db = newDb();

  // Fungsi ROUND(numeric,int)/ROUND(float,int) belum tersedia bawaan pg-mem
  const pembulat = (x, n) => Math.round(Number(x) * (10 ** n)) / (10 ** n);
  try {
    db.public.registerFunction({ name: 'round', args: ['float', 'integer'], returns: 'float', implementation: pembulat });
    db.public.registerFunction({ name: 'round', args: ['decimal', 'integer'], returns: 'decimal', implementation: pembulat });
  } catch (e) { /* sudah terdaftar */ }

  const PoolAdapter = db.adapters.createPg();
  const pool = new PoolAdapter.Pool({});

  // Skema identik db/schema.sql (baris DROP diabaikan — basis data selalu baru)
  const skema = fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((baris) => !/^DROP TABLE/i.test(baris.trim()))
    .join('\n');
  await pool.query(skema);

  // Data demo lengkap (10 akun, 22 tiket, tanggapan, riwayat, lampiran)
  const { isi } = require('../../db/demo-data');
  await isi({ query: (sql, params) => pool.query(sql, params) });

  return { pool };
}

module.exports = { buatPoolDemo };
