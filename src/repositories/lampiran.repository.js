// Akses data lampiran (metadata; berkas fisik di folder uploads)
const { query } = require('../config/db');

async function tambah({ id_pengaduan, id_tanggapan = null, nama_berkas, lokasi_berkas, jenis, ukuran }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO lampiran (id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id_lampiran, id_pengaduan, id_tanggapan, nama_berkas, jenis, ukuran`,
    [id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran],
  );
  return r.rows[0];
}

async function byPengaduan(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT id_lampiran, id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran
     FROM lampiran WHERE id_pengaduan = $1 ORDER BY id_lampiran ASC`,
    [id],
  );
  return r.rows;
}

async function cariById(id) {
  const r = await query(
    `SELECT id_lampiran, id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran
     FROM lampiran WHERE id_lampiran = $1`,
    [id],
  );
  return r.rows[0] || null;
}

module.exports = { tambah, byPengaduan, cariById };
