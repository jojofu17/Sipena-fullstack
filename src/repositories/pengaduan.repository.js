// Akses data tabel pengaduan (tiket)
// Semua fungsi menerima klien opsional (parameter terakhir) — bila diberikan,
// query berjalan di dalam transaksi pemanggil (lihat db.denganTransaksi).
const { query } = require('../config/db');

// Bentuk baris identik dengan yang dibaca frontend (barisPengaduan di demo).
// Alias id_petugas/nama_petugas dipertahankan untuk kontrak API/frontend;
// pada skema v8 kolomnya bernama id_staf (tabel staf).
const SELECT_PENGADUAN = `
  SELECT p.id_pengaduan, p.no_tiket, p.kronologi, p.prioritas, p.status,
         p.alasan_penolakan, p.kanal, p.no_hp_pelapor, p.instansi_pelapor,
         p.waktu_dibuat, p.waktu_selesai, p.auto_selesai_pada,
         k.id_kategori, k.nama_kategori, k.is_wbs, u.id_unit, u.nama_unit,
         pl.id_pelapor, pl.nama AS nama_pelapor, pl.email AS email_pelapor,
         st.id_staf AS id_petugas, st.nama AS nama_petugas
  FROM pengaduan p
  JOIN kategori k ON k.id_kategori = p.id_kategori
  JOIN unit_kerja u ON u.id_unit = k.id_unit
  JOIN pelapor pl ON pl.id_pelapor = p.id_pelapor
  LEFT JOIN staf st ON st.id_staf = p.id_staf`;

const SELECT_HITUNG = `
  SELECT COUNT(*)::int AS total
  FROM pengaduan p
  JOIN kategori k ON k.id_kategori = p.id_kategori`;

// Kanal diteruskan apa adanya ('Portal Online' batal untuk tiket portal)
async function buatPortal({ no_tiket, id_pelapor, id_kategori, kronologi, prioritas }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, kronologi, prioritas, kanal)
     VALUES ($1, $2, $3, $4, $5, 'Portal Online')
     RETURNING id_pengaduan, no_tiket`,
    [no_tiket, id_pelapor, id_kategori, kronologi, prioritas],
  );
  return r.rows[0];
}

// Pencatatan manual staf (kanal luar resmi: Tatap Muka / WhatsApp / Email / Surat)
async function buatManual({ no_tiket, id_pelapor, id_kategori, kronologi, prioritas,
  kanal, no_hp_pelapor, instansi_pelapor, waktu_dibuat }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, kronologi, prioritas,
        kanal, no_hp_pelapor, instansi_pelapor, waktu_dibuat)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id_pengaduan, no_tiket`,
    [no_tiket, id_pelapor, id_kategori, kronologi, prioritas,
      kanal, no_hp_pelapor || null, instansi_pelapor || null, waktu_dibuat || new Date()],
  );
  return r.rows[0];
}

async function noTiketAda(no, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT 1 FROM pengaduan WHERE no_tiket = $1', [no]);
  return r.rowCount > 0;
}

// Kunci baris tiket (SELECT ... FOR UPDATE) dalam transaksi — anti race condition
async function kunciStatus(id, client) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'SELECT id_pengaduan, status, prioritas, id_staf AS id_petugas FROM pengaduan WHERE id_pengaduan = $1 FOR UPDATE',
    [id],
  );
  return r.rows[0] || null;
}

async function cariById(id) {
  const r = await query(`${SELECT_PENGADUAN} WHERE p.id_pengaduan = $1`, [id]);
  return r.rows[0] || null;
}

async function cariByNoTiket(no) {
  const r = await query(`${SELECT_PENGADUAN} WHERE p.no_tiket = $1`, [no]);
  return r.rows[0] || null;
}

// Daftar dengan WHERE dinamis (parameterized) + urutan dari whitelist + paginasi
async function daftar({ where, params, urutan, limit, offset }) {
  const p2 = [...params, limit, offset];
  const sql = `${SELECT_PENGADUAN}
    WHERE ${where}
    ORDER BY ${urutan}
    LIMIT $${p2.length - 1} OFFSET $${p2.length}`;
  const items = (await query(sql, p2)).rows;
  const total = (await query(`${SELECT_HITUNG} WHERE ${where}`, params)).rows[0].total;
  return { items, total };
}

// Verifikasi admin: status Diverifikasi + disposisi staf. Kolom prioritas tidak
// diubah di sini; penyesuaian urgensi oleh admin dilakukan lewat setPrioritas
// terpisah (saat verifikasi atau PATCH /:id/prioritas).
async function perbaruiVerifikasi(id, { id_staf }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE pengaduan
     SET status = 'Diverifikasi', id_staf = $2
     WHERE id_pengaduan = $1 AND status = 'Baru'
     RETURNING id_pengaduan, no_tiket`,
    [id, id_staf],
  );
  return r.rows[0];
}

// Tolak (hanya dari status Baru) dengan alasan wajib
async function tolak(id, alasan, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE pengaduan
     SET status = 'Ditolak', alasan_penolakan = $2
     WHERE id_pengaduan = $1 AND status = 'Baru'
     RETURNING id_pengaduan, no_tiket`,
    [id, alasan],
  );
  return r.rows[0];
}

async function ubahStatus(id, status, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    'UPDATE pengaduan SET status = $2 WHERE id_pengaduan = $1 RETURNING id_pengaduan, no_tiket',
    [id, status],
  );
  return r.rows[0];
}

// Selesai: mencatat waktu_selesai + membersihkan batas penutupan otomatis
async function selesaikan(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE pengaduan SET status = 'Selesai', waktu_selesai = now(), auto_selesai_pada = NULL
     WHERE id_pengaduan = $1 RETURNING id_pengaduan, no_tiket`,
    [id],
  );
  return r.rows[0];
}

// Admin menyesuaikan tingkat urgensi (di luar tiket Selesai/Ditolak)
async function setPrioritas(id, prioritas, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `UPDATE pengaduan SET prioritas = $2
     WHERE id_pengaduan = $1 AND status NOT IN ('Selesai','Ditolak')
     RETURNING id_pengaduan, prioritas`,
    [id, prioritas],
  );
  return r.rows[0] || null;
}

// Batas penutupan otomatis (NULL = matikan timer)
async function setAutoSelesai(id, waktu, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi('UPDATE pengaduan SET auto_selesai_pada = $2 WHERE id_pengaduan = $1', [id, waktu]);
}

// Tiket aktif yang batas penutupan otomatisnya sudah lewat
async function daftarAutoSelesaiLewat(client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `SELECT id_pengaduan, id_staf, no_tiket
     FROM pengaduan
     WHERE auto_selesai_pada IS NOT NULL AND auto_selesai_pada <= now()
       AND status IN ('Diverifikasi','Diproses')`,
  );
  return r.rows;
}

// Tetapkan petugas penanggung jawab (kolom id_staf)
async function setStaf(id, idStaf, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi('UPDATE pengaduan SET id_staf = $2 WHERE id_pengaduan = $1', [id, idStaf]);
}

module.exports = {
  buatPortal,
  buatManual,
  noTiketAda,
  kunciStatus,
  cariById,
  cariByNoTiket,
  daftar,
  perbaruiVerifikasi,
  tolak,
  ubahStatus,
  selesaikan,
  setStaf,
  setPrioritas,
  setAutoSelesai,
  daftarAutoSelesaiLewat,
};
