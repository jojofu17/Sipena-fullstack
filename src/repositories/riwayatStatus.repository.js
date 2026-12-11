// Akses data riwayat status (jejak audit perubahan status tiket).
// Aktor ditulis sebagai pasangan id_pelapor/id_staf (tepat satu terisi,
// dijaga CHECK pada skema); pembacaan menggabungkan keduanya menjadi
// bentuk lama { id_pengguna, nama_pengguna, peran } untuk frontend.
const { query } = require('../config/db');

async function tambah({ id_pengaduan, id_pelapor, id_staf, status_baru, waktu = null }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const kolomWaktu = waktu ? ', waktu' : '';
  const r = await eksekusi(
    `INSERT INTO riwayat_status (id_pengaduan, id_pelapor, id_staf, status_baru${kolomWaktu})
     VALUES ($1, $2, $3, $4${waktu ? ', $5' : ''})
     RETURNING id_riwayat`,
    waktu
      ? [id_pengaduan, id_pelapor || null, id_staf || null, status_baru, waktu]
      : [id_pengaduan, id_pelapor || null, id_staf || null, status_baru],
  );
  return r.rows[0];
}

async function byPengaduan(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT r.id_riwayat, r.status_baru, r.waktu,
            COALESCE(p.id_pelapor, s.id_staf) AS id_pengguna,
            COALESCE(p.nama, s.nama) AS nama_pengguna,
            COALESCE(s.peran, 'pelapor') AS peran
     FROM riwayat_status r
     LEFT JOIN pelapor p ON p.id_pelapor = r.id_pelapor
     LEFT JOIN staf s ON s.id_staf = r.id_staf
     WHERE r.id_pengaduan = $1
     ORDER BY r.waktu ASC, r.id_riwayat ASC`,
    [id],
  );
  return r.rows;
}

// Waktu tiket diteruskan ke unit (riwayat 'Diverifikasi' TERAKHIR) — untuk SLA tahap tindak lanjut
async function waktuDiverifikasi(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT waktu FROM riwayat_status
     WHERE id_pengaduan = $1 AND status_baru = 'Diverifikasi'
     ORDER BY waktu DESC LIMIT 1`,
    [id],
  );
  return r.rows[0] ? r.rows[0].waktu : null;
}

module.exports = { tambah, byPengaduan, waktuDiverifikasi };
