// Akses data token autentikasi (reset kata sandi).
// Aktor pasangan id_pelapor/id_staf (tepat satu terisi); saat ini token
// reset diterbitkan untuk pelapor pada portal publik.
const { query } = require('../config/db');

async function buat({ id_pelapor, jenis, token, kedaluwarsa }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi(
    `INSERT INTO token_autentikasi (id_pelapor, jenis, token, kedaluwarsa)
     VALUES ($1, $2, $3, $4)`,
    [id_pelapor, jenis, token, kedaluwarsa],
  );
}

// Hanguskan token lama sebelum menerbitkan token baru
async function hanguskan(id_pelapor, jenis, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi(
    'UPDATE token_autentikasi SET dipakai = TRUE WHERE id_pelapor = $1 AND jenis = $2 AND dipakai = FALSE',
    [id_pelapor, jenis],
  );
}

async function cariValid(token, jenis, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  // Dalam transaksi, baris token dikunci agar satu token tidak terpakai dua kali
  const r = await eksekusi(
    `SELECT t.id_token, t.id_pelapor AS id_pengguna, p.email
     FROM token_autentikasi t JOIN pelapor p ON p.id_pelapor = t.id_pelapor
     WHERE t.token = $1 AND t.jenis = $2 AND t.dipakai = FALSE AND t.kedaluwarsa > now()
     ${client ? 'FOR UPDATE' : ''}`,
    [token, jenis],
  );
  return r.rows[0] || null;
}

async function tandaiDipakai(idToken, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi('UPDATE token_autentikasi SET dipakai = TRUE WHERE id_token = $1', [idToken]);
}

module.exports = { buat, hanguskan, cariValid, tandaiDipakai };
