// Akses data pengaturan aplikasi (key-value), mis. identitas Kepala BPS
// untuk blok tanda tangan pada laporan cetak.
const { query } = require('../config/db');

// pg-mem belum tentu mendukung ON CONFLICT — pakai SELECT + UPDATE/INSERT.
async function set(kunci, nilai, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const ada = await eksekusi('SELECT kunci FROM pengaturan WHERE kunci = $1', [kunci]);
  if (ada.rowCount) {
    const r = await eksekusi(
      'UPDATE pengaturan SET nilai = $2, diperbarui_pada = now() WHERE kunci = $1 RETURNING kunci, nilai',
      [kunci, nilai],
    );
    return r.rows[0];
  }
  const r = await eksekusi(
    'INSERT INTO pengaturan (kunci, nilai) VALUES ($1, $2) RETURNING kunci, nilai',
    [kunci, nilai],
  );
  return r.rows[0];
}

async function ambil(kunci, client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT nilai FROM pengaturan WHERE kunci = $1', [kunci]);
  return r.rows[0] ? r.rows[0].nilai : null;
}

async function semua(client = null) {
  const eksekusi = client ? (sql, p) => client.query(sql, p) : query;
  const r = await eksekusi('SELECT kunci, nilai FROM pengaturan ORDER BY kunci');
  return Object.fromEntries(r.rows.map((x) => [x.kunci, x.nilai]));
}

module.exports = { ambil, semua, set };
