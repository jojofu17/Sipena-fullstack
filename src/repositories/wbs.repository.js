// Akses data WBS: waktu konfirmasi "sudah membuka WBS pusat" per pelapor
// (tabel wbs_konfirmasi) + rekap tiket kategori WBS untuk portal internal.
// pg-mem (mode demo) belum tentu mendukung ON CONFLICT — pakai SELECT lalu
// UPDATE/INSERT agar identik di PostgreSQL asli maupun in-memory.
const { query } = require('../config/db');

async function tandai(idPelapor, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const ada = await eksekusi('SELECT waktu FROM wbs_konfirmasi WHERE id_pelapor = $1', [idPelapor]);
  if (ada.rows[0]) {
    const r = await eksekusi(
      'UPDATE wbs_konfirmasi SET waktu = now() WHERE id_pelapor = $1 RETURNING waktu',
      [idPelapor],
    );
    return r.rows[0];
  }
  const r = await eksekusi(
    'INSERT INTO wbs_konfirmasi (id_pelapor) VALUES ($1) RETURNING waktu',
    [idPelapor],
  );
  return r.rows[0];
}

async function konfirmasiPelapor(idPelapor) {
  const r = await query('SELECT waktu FROM wbs_konfirmasi WHERE id_pelapor = $1', [idPelapor]);
  return r.rows[0] || null;
}

// Rekap internal: tiket yang dikirim lewat kategori kanal WBS beserta waktu
// konfirmasi pelapor. Pengurutan dilakukan di JS agar tidak bergantung pada
// dukungan NULLS LAST / ORDER BY kompleks di pg-mem.
async function rekap() {
  const r = await query(`
    SELECT p.id_pengaduan, p.no_tiket, p.status, p.waktu_dibuat,
           pl.nama, pl.email, w.waktu AS waktu_konfirmasi
    FROM pengaduan p
    JOIN kategori k ON k.id_kategori = p.id_kategori AND k.is_wbs = TRUE
    JOIN pelapor pl ON pl.id_pelapor = p.id_pelapor
    LEFT JOIN wbs_konfirmasi w ON w.id_pelapor = p.id_pelapor`);
  return r.rows;
}

module.exports = { tandai, konfirmasiPelapor, rekap };
