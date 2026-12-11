// Akses data tabel staf (petugas/admin portal internal).
// Kolom id_staf dipetakan ke alias id_pengguna agar bentuk objek pengguna
// di seluruh layanan/API tetap identik dengan versi sebelum pemecahan
// tabel (kontrak frontend tidak berubah).
const { query } = require('../config/db');

const KOLOM = `s.id_staf AS id_pengguna, s.nama, s.email, s.kata_sandi, s.peran,
  s.id_unit, u.nama_unit, s.aktif, s.sandi_diubah_pada, s.dibuat_pada`;

async function cariByEmail(email, denganSandi = true) {
  const kolom = denganSandi ? KOLOM : KOLOM.replace(', s.kata_sandi', '');
  const r = await query(
    `SELECT ${kolom} FROM staf s LEFT JOIN unit_kerja u ON u.id_unit = s.id_unit
     WHERE s.email = $1`,
    [email],
  );
  return r.rows[0] || null;
}

async function cariById(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT ${KOLOM} FROM staf s LEFT JOIN unit_kerja u ON u.id_unit = s.id_unit
     WHERE s.id_staf = $1`,
    [id],
  );
  return r.rows[0] || null;
}

// Akun staf dibuat oleh administrator (langsung aktif)
async function buat({ nama, email, hash, peran, id_unit }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO staf (nama, email, kata_sandi, peran, id_unit)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_staf AS id_pengguna, nama, email, peran, id_unit, aktif, dibuat_pada`,
    [nama, email, hash, peran, id_unit],
  );
  return r.rows[0];
}

// Daftar staf (petugas/admin) — kelola pengguna (admin)
async function daftarStaf(client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT s.id_staf AS id_pengguna, s.nama, s.email, s.peran, s.id_unit, u.nama_unit,
            s.aktif, s.dibuat_pada
     FROM staf s LEFT JOIN unit_kerja u ON u.id_unit = s.id_unit
     ORDER BY s.peran ASC, s.nama ASC`,
  );
  return r.rows;
}

// Ubah akun staf (nama/email/peran/unit/aktif/sandi) — hanya admin
async function ubahStaf(id, { nama, email, peran, id_unit, aktif, hash }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE staf
     SET nama = $2, email = $3, peran = $4, id_unit = $5, aktif = $6${hash ? ', kata_sandi = $7, sandi_diubah_pada = now()' : ''}
     WHERE id_staf = $1
     RETURNING id_staf AS id_pengguna, nama, email, peran, id_unit, aktif`,
    hash
      ? [id, nama, email, peran, id_unit, aktif, hash]
      : [id, nama, email, peran, id_unit, aktif],
  );
  return r.rows[0];
}

// Jaga agar sistem tidak kehilangan admin terakhir yang masih aktif
async function hitungAdminAktifLain(idStaf, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    "SELECT COUNT(*)::int AS jumlah FROM staf WHERE peran = 'admin' AND aktif = TRUE AND id_staf <> $1",
    [idStaf],
  );
  return r.rows[0].jumlah;
}

// Admin aktif pertama — aktor riwayat untuk penutupan otomatis sistem
async function adminAktifPertama(client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    "SELECT id_staf AS id_pengguna FROM staf WHERE peran = 'admin' AND aktif = TRUE ORDER BY id_staf ASC LIMIT 1",
  );
  return r.rows[0] || null;
}

module.exports = {
  cariByEmail, cariById, buat, daftarStaf, ubahStaf,
  hitungAdminAktifLain, adminAktifPertama,
};
