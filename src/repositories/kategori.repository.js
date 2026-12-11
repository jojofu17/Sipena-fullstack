// Akses data kategori laporan
const { query } = require('../config/db');

const SELECT_KATEGORI = `
  SELECT k.id_kategori, k.nama_kategori, k.id_unit, u.nama_unit,
         k.wajib_bukti, k.tampil_pelapor, k.is_wbs
  FROM kategori k JOIN unit_kerja u ON u.id_unit = k.id_unit`;

async function daftar() {
  const r = await query(`${SELECT_KATEGORI} ORDER BY k.nama_kategori ASC`);
  return r.rows;
}

// Kategori yang boleh dipilih pelapor (flag tampil_pelapor = TRUE)
async function daftarPublik() {
  const r = await query(
    `${SELECT_KATEGORI} WHERE k.tampil_pelapor = TRUE ORDER BY k.nama_kategori ASC`,
  );
  return r.rows;
}

async function cariById(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(`${SELECT_KATEGORI} WHERE k.id_kategori = $1`, [id]);
  return r.rows[0] || null;
}

async function namaDipakai(nama, kecualiId = null, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'SELECT 1 FROM kategori WHERE LOWER(nama_kategori) = LOWER($1) AND ($2::int IS NULL OR id_kategori <> $2::int)',
    [nama, kecualiId],
  );
  return r.rowCount > 0;
}

async function buat({ nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO kategori (nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_kategori, nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs`,
    [nama_kategori, id_unit, !!wajib_bukti, tampil_pelapor !== false, !!is_wbs],
  );
  return r.rows[0];
}

async function ubah(id, { nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE kategori SET nama_kategori = $2, id_unit = $3, wajib_bukti = $4,
        tampil_pelapor = $5, is_wbs = $6
     WHERE id_kategori = $1
     RETURNING id_kategori, nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs`,
    [id, nama_kategori, id_unit, !!wajib_bukti, tampil_pelapor !== false, !!is_wbs],
  );
  return r.rows[0] || null;
}

// Hanya boleh ada satu kategori kanal WBS
async function adaWbs(kecualiId = null, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'SELECT 1 FROM kategori WHERE is_wbs = TRUE AND ($1::int IS NULL OR id_kategori <> $1::int)',
    [kecualiId],
  );
  return r.rowCount > 0;
}

async function jumlahDipakai(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT COUNT(*)::int AS jumlah FROM pengaduan WHERE id_kategori = $1', [id]);
  return r.rows[0].jumlah;
}

async function hapus(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('DELETE FROM kategori WHERE id_kategori = $1 RETURNING nama_kategori', [id]);
  return r.rows[0] || null;
}

module.exports = {
  daftar, daftarPublik, cariById, namaDipakai, buat, ubah, adaWbs, jumlahDipakai, hapus,
};
