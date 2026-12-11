// Akses data tanggapan (balasan + catatan tindak lanjut).
// Aktor ditulis sebagai pasangan id_pelapor/id_staf (tepat satu terisi,
// dijaga CHECK pada skema); pembacaan menggabungkan keduanya menjadi
// bentuk lama { id_pengguna, nama_pengguna, peran } untuk frontend.
const { query } = require('../config/db');

async function tambah({ id_pengaduan, id_pelapor, id_staf, jenis, isi }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO tanggapan (id_pengaduan, id_pelapor, id_staf, jenis, isi)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_tanggapan, id_pengaduan, jenis, isi, waktu`,
    [id_pengaduan, id_pelapor || null, id_staf || null, jenis, isi],
  );
  return r.rows[0];
}

// Termasuk nama & peran penulis — identik bentuk dengan detail tiket demo.
// peran pelapor = 'pelapor'; peran staf = kolom peran tabel staf.
async function byPengaduan(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT t.id_tanggapan, t.id_pengaduan, t.jenis, t.isi, t.waktu,
            COALESCE(p.id_pelapor, s.id_staf) AS id_pengguna,
            COALESCE(p.nama, s.nama) AS nama_pengguna,
            COALESCE(s.peran, 'pelapor') AS peran
     FROM tanggapan t
     LEFT JOIN pelapor p ON p.id_pelapor = t.id_pelapor
     LEFT JOIN staf s ON s.id_staf = t.id_staf
     WHERE t.id_pengaduan = $1
     ORDER BY t.waktu ASC, t.id_tanggapan ASC`,
    [id],
  );
  return r.rows;
}

// Notifikasi pelapor: tanggapan staf (balasan/tindak lanjut) pada tiket miliknya.
async function notifikasiPelapor(idPelapor, limit = 15) {
  const r = await query(
    `SELECT t.id_tanggapan, t.id_pengaduan, t.jenis, t.isi, t.waktu, p.no_tiket
     FROM tanggapan t
     JOIN pengaduan p ON p.id_pengaduan = t.id_pengaduan
     WHERE p.id_pelapor = $1 AND t.id_staf IS NOT NULL
     ORDER BY t.waktu DESC LIMIT ${Number(limit) || 15}`,
    [idPelapor],
  );
  return r.rows;
}

// Notifikasi petugas unit: balasan pelapor pada tiket unitnya (bukan WBS).
async function notifikasiUnit(idUnit, limit = 10) {
  const r = await query(
    `SELECT t.id_tanggapan, t.id_pengaduan, t.waktu, p.no_tiket, pl.nama AS nama_pelapor
     FROM tanggapan t
     JOIN pengaduan p ON p.id_pengaduan = t.id_pengaduan
     JOIN kategori k ON k.id_kategori = p.id_kategori
     JOIN pelapor pl ON pl.id_pelapor = t.id_pelapor
     WHERE t.id_pelapor IS NOT NULL AND k.id_unit = $1 AND k.is_wbs = FALSE
       AND p.status NOT IN ('Selesai','Ditolak')
     ORDER BY t.waktu DESC LIMIT ${Number(limit) || 10}`,
    [idUnit],
  );
  return r.rows;
}

// Notifikasi petugas unit: tiket yang sudah diverifikasi ke unitnya.
async function disposisiUnit(idUnit, limit = 10) {
  const r = await query(
    `SELECT p.id_pengaduan, p.no_tiket, k.nama_kategori, MAX(r.waktu) AS waktu
     FROM riwayat_status r
     JOIN pengaduan p ON p.id_pengaduan = r.id_pengaduan
     JOIN kategori k ON k.id_kategori = p.id_kategori
     WHERE r.status_baru = 'Diverifikasi' AND r.id_staf IS NOT NULL
       AND k.id_unit = $1 AND k.is_wbs = FALSE
       AND p.status IN ('Diverifikasi','Diproses')
     GROUP BY p.id_pengaduan, p.no_tiket, k.nama_kategori
     ORDER BY MAX(r.waktu) DESC LIMIT ${Number(limit) || 10}`,
    [idUnit],
  );
  return r.rows;
}

module.exports = { tambah, byPengaduan, notifikasiPelapor, notifikasiUnit, disposisiUnit };
