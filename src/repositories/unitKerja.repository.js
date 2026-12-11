// Akses data unit kerja
const { query } = require('../config/db');

// Daftar unit + jumlah kategori. JOIN + GROUP BY (BUKAN subquery berkorelasi
// di SELECT): pg-mem (mode demo) tidak mendukung subquery yang merujuk tabel
// luar, sementara bentuk JOIN ini benar di PostgreSQL asli maupun pg-mem.
// LEFT JOIN menjaga unit tanpa kategori tetap tampil (jumlah 0).
async function daftar() {
  const r = await query(
    `SELECT u.id_unit, u.nama_unit, COUNT(k.id_kategori)::int AS jumlah_kategori
     FROM unit_kerja u
     LEFT JOIN kategori k ON k.id_unit = u.id_unit
     GROUP BY u.id_unit, u.nama_unit
     ORDER BY u.nama_unit ASC`,
  );
  return r.rows;
}

async function cariById(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT id_unit, nama_unit FROM unit_kerja WHERE id_unit = $1', [id]);
  return r.rows[0] || null;
}

async function namaDipakai(nama, kecualiId = null, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'SELECT 1 FROM unit_kerja WHERE LOWER(nama_unit) = LOWER($1) AND ($2::int IS NULL OR id_unit <> $2::int)',
    [nama, kecualiId],
  );
  return r.rowCount > 0;
}

async function buat(nama, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'INSERT INTO unit_kerja (nama_unit) VALUES ($1) RETURNING id_unit, nama_unit',
    [nama],
  );
  return r.rows[0];
}

async function ubah(id, nama, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'UPDATE unit_kerja SET nama_unit = $2 WHERE id_unit = $1 RETURNING id_unit, nama_unit',
    [id, nama],
  );
  return r.rows[0] || null;
}

async function jumlahKategori(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT COUNT(*)::int AS jumlah FROM kategori WHERE id_unit = $1', [id]);
  return r.rows[0].jumlah;
}

async function jumlahStaf(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT COUNT(*)::int AS jumlah FROM staf WHERE id_unit = $1', [id]);
  return r.rows[0].jumlah;
}

async function hapus(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('DELETE FROM unit_kerja WHERE id_unit = $1 RETURNING nama_unit', [id]);
  return r.rows[0] || null;
}

module.exports = { daftar, cariById, namaDipakai, buat, ubah, jumlahKategori, jumlahStaf, hapus };
