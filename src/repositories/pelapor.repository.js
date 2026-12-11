// Akses data tabel pelapor (pengguna portal publik).
// Kolom id_pelapor dipetakan ke alias id_pengguna + peran 'pelapor'
// agar bentuk objek pengguna di seluruh layanan/API tetap identik
// dengan versi sebelum pemecahan tabel (kontrak frontend tidak berubah).
// biodata JSONB dinormalisasi jadi objek (pg-mem/pg bisa mengembalikan string)
const { query } = require('../config/db');

function normalisasi(row) {
  if (!row) return row;
  if (row.biodata && typeof row.biodata === 'string') {
    try { row.biodata = JSON.parse(row.biodata); } catch (e) { row.biodata = null; }
  }
  return row;
}

const KOLOM = `p.id_pelapor AS id_pengguna, p.nama, p.email, p.kata_sandi,
  'pelapor'::varchar AS peran, p.aktif, p.biodata,
  p.sandi_diubah_pada, p.dibuat_pada`;

async function cariByEmail(email, denganSandi = true) {
  const kolom = denganSandi ? KOLOM : KOLOM.replace(', p.kata_sandi', '');
  const r = await query(`SELECT ${kolom} FROM pelapor p WHERE p.email = $1`, [email]);
  return normalisasi(r.rows[0]) || null;
}

async function cariById(id, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(`SELECT ${KOLOM} FROM pelapor p WHERE p.id_pelapor = $1`, [id]);
  return normalisasi(r.rows[0]) || null;
}

// Registrasi mandiri — akun langsung aktif (tanpa verifikasi email)
async function buat({ nama, email, hash }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO pelapor (nama, email, kata_sandi)
     VALUES ($1, $2, $3)
     RETURNING id_pelapor AS id_pengguna, nama, email, aktif, dibuat_pada`,
    [nama, email, hash],
  );
  return r.rows[0];
}

// Akun pelapor kanal luar (dibuat staf): tanpa kata sandi, tak dapat login.
async function buatTanpaSandi({ nama, email }, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi(
    `INSERT INTO pelapor (nama, email, kata_sandi)
     VALUES ($1, $2, NULL)
     RETURNING id_pelapor AS id_pengguna, nama, email, aktif, dibuat_pada`,
    [nama, email || null],
  );
  return r.rows[0];
}

async function ubahSandi(idPelapor, hash, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  // sandi_diubah_pada menjadi penanda pencabutan token JWT lama
  await eksekusi(
    'UPDATE pelapor SET kata_sandi = $2, sandi_diubah_pada = now() WHERE id_pelapor = $1',
    [idPelapor, hash],
  );
}

async function simpanBiodata(idPelapor, biodata, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  await eksekusi(
    'UPDATE pelapor SET biodata = $2 WHERE id_pelapor = $1',
    [idPelapor, JSON.stringify(biodata)],
  );
}

// Daftar pelapor + biodata — HANYA administrator (endpoint dijaga per peran).
// Jumlah tiket dihitung lewat GROUP BY terpisah (tanpa correlated subquery)
// agar kompatibel dengan PostgreSQL asli maupun pg-mem (mode demo cepat).
async function daftarPelapor(client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const [pelapor, hitungan] = await Promise.all([
    eksekusi(
      `SELECT p.id_pelapor AS id_pengguna, p.nama, p.email, p.aktif,
              p.kata_sandi IS NOT NULL AS punya_akun, p.dibuat_pada, p.biodata
       FROM pelapor p
       ORDER BY p.nama ASC`,
    ),
    eksekusi(
      'SELECT id_pelapor, COUNT(*)::int AS jumlah_tiket FROM pengaduan GROUP BY id_pelapor',
    ),
  ]);
  const peta = new Map(hitungan.rows.map((r) => [r.id_pelapor, r.jumlah_tiket]));
  return pelapor.rows.map((u) => {
    const n = normalisasi(u);
    n.jumlah_tiket = peta.get(n.id_pengguna) || 0;
    n.biodata_lengkap = !!(n.biodata && n.biodata.lengkap);
    return n;
  });
}

module.exports = {
  cariByEmail,
  cariById,
  buat,
  buatTanpaSandi,
  ubahSandi,
  simpanBiodata,
  daftarPelapor,
};
