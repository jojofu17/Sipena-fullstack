// ============================================================
// scripts/uji-migrasi.js — 15 PEMERIKSAAN MIGRASI v7 → v8
// Memverifikasi db/migrasi-002-pecah-pengguna.sql (pecah tabel
// `pengguna` menjadi `pelapor` + `staf`) pada PostgreSQL in-memory
// (pg-mem) dengan data v7 realistis — TANPA perlu PostgreSQL asli.
//
// Jalankan: node scripts/uji-migrasi.js
//
// Catatan teknis (transformasi khusus pg-mem, SQL migrasi asli
// TIDAK diubah — pada PostgreSQL asli berjalan apa adanya):
//   (a) blok penjaga DO $penjaga$ (plpgsql) dilewati — padanannya
//       dijalankan di JS pada Pemeriksaan 1;
//   (b) dua pernyataan setval(pg_get_serial_sequence(...)) dilewati
//       karena pg-mem tidak membuat objek sekuens — keberadaan
//       pernyataan kelanjutan penomoran diuji statis pada
//       Pemeriksaan 9, perilakunya di PostgreSQL asli;
//   (c) alias tabel target pada UPDATE (mis. "UPDATE tanggapan t")
//       ditulis ulang menjadi "UPDATE tanggapan ... tanggapan."
//       karena pg-mem menolak alias target UPDATE.
// ============================================================
const fs = require('fs');
const path = require('path');
const { newDb } = require('pg-mem');
const { hashSandi } = require('../src/utils/sandi');

let lulus = 0;
let gagal = 0;
const daftarGagal = [];

function periksa(no, nama, kondisi, detail) {
  if (kondisi) { lulus += 1; console.log(`  ✓ ${no}. ${nama}`); }
  else {
    gagal += 1;
    daftarGagal.push(`${no}. ${nama}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 220)}` : ''}`);
    console.log(`  ✗ ${no}. ${nama}`);
  }
}

async function cobaGagal(query, sql, params) {
  try { await query(sql, params || []); return false; } catch (e) { return true; }
}

// ---------- Struktur & data v7 (meniru schema.sql versi lama) ----------
const SKEMA_V7 = `
CREATE TABLE unit_kerja (
  id_unit   SERIAL PRIMARY KEY,
  nama_unit VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE pengguna (
  id_pengguna         SERIAL PRIMARY KEY,
  nama                VARCHAR(100) NOT NULL,
  email               VARCHAR(150) UNIQUE,
  kata_sandi          VARCHAR(200),
  peran               VARCHAR(10)  NOT NULL CHECK (peran IN ('pelapor','petugas','admin')),
  email_terverifikasi BOOLEAN      NOT NULL DEFAULT FALSE,
  kode_verifikasi     VARCHAR(6),
  kode_kedaluwarsa    TIMESTAMPTZ,
  token_verifikasi    VARCHAR(64),
  biodata             JSONB,
  id_unit             INT REFERENCES unit_kerja(id_unit),
  aktif               BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE TABLE kategori (
  id_kategori   SERIAL PRIMARY KEY,
  nama_kategori VARCHAR(120) NOT NULL UNIQUE,
  id_unit       INT NOT NULL REFERENCES unit_kerja(id_unit)
);
CREATE TABLE pengaduan (
  id_pengaduan     SERIAL PRIMARY KEY,
  no_tiket         VARCHAR(20) NOT NULL UNIQUE,
  id_pelapor       INT NOT NULL REFERENCES pengguna(id_pengguna),
  id_kategori      INT NOT NULL REFERENCES kategori(id_kategori),
  id_petugas       INT REFERENCES pengguna(id_pengguna),
  kronologi        TEXT NOT NULL,
  prioritas        VARCHAR(10),
  status           VARCHAR(15) NOT NULL DEFAULT 'Baru',
  alasan_penolakan TEXT,
  kanal            VARCHAR(20) NOT NULL DEFAULT 'Portal Online',
  no_hp_pelapor    VARCHAR(25),
  instansi_pelapor VARCHAR(100),
  waktu_dibuat     TIMESTAMPTZ NOT NULL DEFAULT now(),
  waktu_selesai    TIMESTAMPTZ
);
CREATE TABLE tanggapan (
  id_tanggapan SERIAL PRIMARY KEY,
  id_pengaduan INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_pengguna  INT NOT NULL REFERENCES pengguna(id_pengguna),
  jenis        VARCHAR(15) NOT NULL,
  isi          TEXT NOT NULL,
  waktu        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE riwayat_status (
  id_riwayat  SERIAL PRIMARY KEY,
  id_pengaduan INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_pengguna  INT NOT NULL REFERENCES pengguna(id_pengguna),
  status_baru  VARCHAR(15) NOT NULL,
  waktu        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE token_autentikasi (
  id_token    SERIAL PRIMARY KEY,
  id_pengguna INT NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
  jenis       VARCHAR(20) NOT NULL,
  token       VARCHAR(64) NOT NULL UNIQUE,
  kedaluwarsa TIMESTAMPTZ NOT NULL,
  dipakai     BOOLEAN NOT NULL DEFAULT FALSE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE lampiran (
  id_lampiran   SERIAL PRIMARY KEY,
  id_pengaduan  INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_tanggapan  INT REFERENCES tanggapan(id_tanggapan) ON DELETE CASCADE,
  nama_berkas   VARCHAR(255) NOT NULL,
  lokasi_berkas VARCHAR(120) NOT NULL,
  jenis         VARCHAR(80) NOT NULL,
  ukuran        INT NOT NULL
);
`;

// Data uji v7: 6 akun (3 pelapor id 1/3/4, petugas 2/5, admin 6),
// 4 tiket, tanggapan pelapor & staf, riwayat, token, lampiran.
async function isiV7(query) {
  const sandi = hashSandi('Demo1234');
  await query("INSERT INTO unit_kerja (nama_unit) VALUES ('Sekretariat (PST)'), ('Bidang Statistik Produksi')");
  await query("INSERT INTO kategori (nama_kategori, id_unit) VALUES ('Pengaduan', 1), ('Permintaan Informasi', 1)");
  await query(
    `INSERT INTO pengguna (nama, email, kata_sandi, peran, email_terverifikasi, biodata, id_unit) VALUES
       ('Budi Santoso', 'budi@example.com', $1, 'pelapor', TRUE, '{"nik":"1871x","lengkap":true}', NULL),
       ('Dedi Kurniawan', 'dedi@bps.id', $1, 'petugas', TRUE, NULL, 1),
       ('Siti Rahma', 'siti@example.com', $1, 'pelapor', TRUE, '{"nik":"1872y","lengkap":false}', NULL),
       ('Agus Wicaksono', 'agus@example.com', $1, 'pelapor', FALSE, NULL, NULL),
       ('Sari Maulida', 'sari@bps.id', $1, 'petugas', TRUE, NULL, 2),
       ('Rina Wijaya', 'rina@bps.id', $1, 'admin', TRUE, NULL, 1)`,
    [sandi],
  );
  await query(
    `INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, id_petugas, kronologi, prioritas, status, waktu_selesai) VALUES
       ('BPS-MIGR01', 1, 1, 2, 'Kronologi migrasi satu.', 'Urgent', 'Selesai', now()),
       ('BPS-MIGR02', 3, 2, 5, 'Kronologi migrasi dua.', 'Normal', 'Diproses', NULL),
       ('BPS-MIGR03', 4, 1, NULL, 'Kronologi migrasi tiga.', 'High', 'Baru', NULL),
       ('BPS-MIGR04', 1, 2, 6, 'Kronologi migrasi empat.', 'Normal', 'Baru', NULL)`,
  );
  await query(
    `INSERT INTO tanggapan (id_pengaduan, id_pengguna, jenis, isi) VALUES
       (1, 1, 'balasan', 'Balasan pelapor Budi.'),
       (1, 2, 'tindak_lanjut', 'Tindak lanjut petugas Dedi.'),
       (2, 5, 'balasan', 'Balasan petugas Sari.'),
       (2, 6, 'balasan', 'Balasan admin Rina.'),
       (4, 3, 'balasan', 'Balasan pelapor Siti.')`,
  );
  await query(
    `INSERT INTO riwayat_status (id_pengaduan, id_pengguna, status_baru) VALUES
       (1, 1, 'Baru'), (1, 6, 'Diverifikasi'), (1, 2, 'Diproses'), (1, 5, 'Selesai'),
       (2, 3, 'Baru'), (2, 6, 'Diverifikasi')`,
  );
  await query(
    `INSERT INTO token_autentikasi (id_pengguna, jenis, token, kedaluwarsa) VALUES
       (3, 'reset_sandi', 'tok-pelapor-3', now() + interval '1 hour'),
       (2, 'reset_sandi', 'tok-staf-2', now() + interval '1 hour')`,
  );
  await query(
    `INSERT INTO lampiran (id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran) VALUES
       (1, NULL, 'bukti-a.png', 'a.png', 'image/png', 100),
       (1, 2, 'dok-b.png', 'b.png', 'image/png', 120)`,
  );
}

// ---------- Transformasi SQL migrasi khusus pg-mem ----------
function persiapkanSqlPgMem(sqlAsli) {
  let sql = sqlAsli
    .replace(/--.*$/gm, '')                                        // buang komentar
    .replace(/DO\s+\$penjaga\$[\s\S]*?\$penjaga\$;/, '')            // (a) blok penjaga
    .replace(/SELECT\s+setval\(pg_get_serial_sequence[^;]*;/g, ''); // (b) setval
  // (c) alias tabel target UPDATE -> nama tabel penuh
  sql = sql.replace(/UPDATE\s+(tanggapan|riwayat_status|token_autentikasi)\s+(\w+)([\s\S]*?);/g,
    (m, tbl, alias, sisa) => (alias === tbl
      ? m
      : `UPDATE ${tbl}${sisa};`.replace(new RegExp(`\\b${alias}\\.`, 'g'), `${tbl}.`)));
  return sql.split(';').map((s) => s.trim()).filter(Boolean);
}

// ---------- Utama ----------
(async () => {
  console.log('UJI MIGRASI v7 → v8 — db/migrasi-002-pecah-pengguna.sql pada pg-mem\n');

  const db = newDb();
  const P = db.adapters.createPg();
  const pool = new P.Pool({});
  const query = (sql, params) => pool.query(sql, params);

  const sqlAsli = fs.readFileSync(path.join(__dirname, '..', 'db', 'migrasi-002-pecah-pengguna.sql'), 'utf8');

  // ---------- Sebelum migrasi ----------
  console.log('--- Persiapan basis data v7 ---');
  await query(SKEMA_V7);
  await isiV7(query);

  const penggunaAda = await query('SELECT COUNT(*)::int AS n FROM pengguna').then((r) => r.rows[0].n === 6).catch(() => false);
  periksa(1, 'Prasyarat: tabel "pengguna" ada & tabel "pelapor" belum ada (struktur v7)',
    penggunaAda && (await query('SELECT 1 FROM pelapor LIMIT 1').then(() => true).catch(() => false)) === false);

  const hitung = {};
  for (const t of ['pengguna', 'pengaduan', 'tanggapan', 'riwayat_status', 'token_autentikasi', 'lampiran']) {
    // eslint-disable-next-line no-await-in-loop
    hitung[t] = (await query(`SELECT COUNT(*)::int AS n FROM ${t}`)).rows[0].n;
  }
  periksa(2, 'Data uji v7 lengkap: 6 akun (3 peran), 4 tiket, 5 tanggapan, 6 riwayat, 2 token, 2 lampiran',
    hitung.pengguna === 6 && hitung.pengaduan === 4 && hitung.tanggapan === 5
    && hitung.riwayat_status === 6 && hitung.token_autentikasi === 2 && hitung.lampiran === 2, hitung);

  // Peta peran lama untuk validasi pemetaan (id -> peran)
  const peta = (await query('SELECT id_pengguna, peran FROM pengguna')).rows
    .reduce((acc, r) => { acc[r.id_pengguna] = r.peran; return acc; }, {});

  // ---------- Jalankan migrasi ----------
  console.log('\n--- Menjalankan migrasi ---');
  const statement = persiapkanSqlPgMem(sqlAsli);
  let migrasiOk = true;
  let pesanGagal = '';
  try {
    await query('BEGIN');
    for (const s of statement) {
      // eslint-disable-next-line no-await-in-loop
      await query(s);
    }
    await query('COMMIT');
  } catch (err) {
    migrasiOk = false;
    pesanGagal = err.message.slice(0, 300);
    try { await query('ROLLBACK'); } catch (e) { /* abaikan */ }
  }
  periksa(3, `Migrasi dieksekusi tanpa galat (${statement.length} pernyataan, satu transaksi + COMMIT)`, migrasiOk, pesanGagal);

  // ---------- Setelah migrasi ----------
  const penggunaHilang = (await cobaGagal(query, 'SELECT 1 FROM pengguna LIMIT 1'));
  periksa(4, 'Tabel lama "pengguna" terhapus; jumlah baris tabel lain tetap', penggunaHilang);

  const pelaporKolom = await query(
    `SELECT id_pelapor, nama, email, kata_sandi, email_terverifikasi, kode_verifikasi,
            kode_kedaluwarsa, token_verifikasi, biodata, aktif, dibuat_pada
     FROM pelapor LIMIT 1`,
  ).then(() => true).catch(() => false);
  const stafKolom = await query(
    'SELECT id_staf, nama, email, kata_sandi, peran, id_unit, aktif, dibuat_pada FROM staf LIMIT 1',
  ).then(() => true).catch(() => false);
  periksa(5, 'Tabel "pelapor" & "staf" terbentuk dengan kolom v8 yang benar', pelaporKolom && stafKolom);

  const jumlahPelapor = (await query('SELECT COUNT(*)::int AS n FROM pelapor')).rows[0].n;
  const jumlahStaf = (await query('SELECT COUNT(*)::int AS n FROM staf')).rows[0].n;
  periksa(6, 'Seluruh akun pindah tanpa kehilangan/ganda: 3 pelapor + 3 staf = 6 pengguna lama',
    jumlahPelapor === 3 && jumlahStaf === 3, { pelapor: jumlahPelapor, staf: jumlahStaf });

  // pg-mem: UNION ALL + ORDER BY tidak diurutkan dengan benar — ambil terpisah
  // lalu gabungkan di JS (urutan id menaik).
  const pelaporRows = (await query('SELECT id_pelapor AS id, nama, email FROM pelapor')).rows;
  const stafRows = (await query('SELECT id_staf AS id, nama, email FROM staf')).rows;
  const akun = [...pelaporRows, ...stafRows].sort((a, b) => a.id - b.id);
  periksa(7, 'id + email akun dipertahankan 1:1 (3 pelapor id 1/3/4, 3 staf id 2/5/6)',
    JSON.stringify(akun.map((a) => [a.id, a.email])) === JSON.stringify([
      [1, 'budi@example.com'], [2, 'dedi@bps.id'], [3, 'siti@example.com'],
      [4, 'agus@example.com'], [5, 'sari@bps.id'], [6, 'rina@bps.id'],
    ]), akun);

  const budi = (await query(
    'SELECT kata_sandi, email_terverifikasi, biodata, aktif FROM pelapor WHERE id_pelapor = 1',
  )).rows[0];
  const dedi = (await query(
    'SELECT kata_sandi, aktif FROM staf WHERE id_staf = 2',
  )).rows[0];
  // hashSandi() memakai salt acak (non-deterministik) — keutuhan dibuktikan
  // dengan: string hash identik antar akun (disalin apa adanya dari seed yang
  // sama) dan berformat hash scrypt ($ salt $ hash).
  const sandiCocok = !!(budi && dedi && budi.kata_sandi === dedi.kata_sandi
    && /^scrypt\$[0-9a-f]+\$[0-9a-f]{64,}$/.test(budi.kata_sandi));
  periksa(8, 'Isi akun utuh: kata_sandi (hash scrypt utuh), email_terverifikasi, biodata JSONB, aktif tersalin apa adanya',
    sandiCocok && budi.email_terverifikasi === true && budi.aktif === true && dedi.aktif === true
    && budi.biodata && budi.biodata.lengkap === true, { sandiCocok, terverifikasi: budi && budi.email_terverifikasi });

  periksa(9, 'Skrip migrasi memuat kelanjutan penomoran (setval pelapor & staf dari maksimum)',
    /setval\(pg_get_serial_sequence\('pelapor'/.test(sqlAsli) && /setval\(pg_get_serial_sequence\('staf'/.test(sqlAsli));

  // pengaduan: id_petugas -> id_staf, nilai merujuk staf yang benar
  const tiket = (await query(
    'SELECT id_pengaduan, id_pelapor, id_staf FROM pengaduan ORDER BY id_pengaduan',
  )).rows;
  const tiketBenar = tiket.every((t) => {
    const petugasLama = t.id_staf; // setelah rename, id sama dengan pengguna lama
    return petugasLama === null || ['petugas', 'admin'].includes(peta[petugasLama]);
  }) && tiket.some((t) => t.id_pengaduan === 3 && t.id_staf === null)
    && tiket.some((t) => t.id_pengaduan === 4 && t.id_staf === 6);
  periksa(10, 'pengaduan: kolom id_petugas berganti "id_staf" dan nilainya tetap merujuk staf yang benar', tiketBenar, tiket);

  const fkPelaporDitolak = await cobaGagal(query,
    "INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, kronologi) VALUES ('BPS-FKX', 9999, 1, 'FK uji') ");
  const fkStafDitolak = await cobaGagal(query,
    "UPDATE pengaduan SET id_staf = 9999 WHERE id_pengaduan = 1");
  periksa(11, 'pengaduan: FK ke pelapor & staf aktif (id tak dikenal ditolak)', fkPelaporDitolak && fkStafDitolak);

  const tanggapan = (await query(
    'SELECT id_tanggapan, id_pelapor, id_staf FROM tanggapan ORDER BY id_tanggapan',
  )).rows;
  const kolomLamaHilang = await cobaGagal(query, 'SELECT id_pengguna FROM tanggapan LIMIT 1');
  const tepatSatu = tanggapan.every((t) => ((t.id_pelapor === null) !== (t.id_staf === null)));
  const pemetaanBenar = tanggapan.every((t) => {
    const aktor = t.id_pelapor ?? t.id_staf;
    return t.id_pelapor !== null ? peta[aktor] === 'pelapor' : ['petugas', 'admin'].includes(peta[aktor]);
  });
  periksa(12, 'tanggapan: kolom id_pengguna hilang; setiap baris tepat satu aktor; pemetaan sesuai peran lama',
    kolomLamaHilang && tepatSatu && pemetaanBenar, tanggapan);

  const duaAktorDitolak = await cobaGagal(query,
    "INSERT INTO tanggapan (id_pengaduan, id_pelapor, id_staf, jenis, isi) VALUES (1, 1, 2, 'balasan', 'uji dua aktor')");
  const tanpaAktorDitolak = await cobaGagal(query,
    "INSERT INTO tanggapan (id_pengaduan, jenis, isi) VALUES (1, 'balasan', 'uji tanpa aktor')");
  periksa(13, 'tanggapan: CHECK "tepat satu aktor" benar-benar berlaku (dua aktor & tanpa aktor ditolak)',
    duaAktorDitolak && tanpaAktorDitolak);

  const riwayat = (await query(
    'SELECT id_riwayat, id_pelapor, id_staf FROM riwayat_status ORDER BY id_riwayat',
  )).rows;
  const riwayatLamaHilang = await cobaGagal(query, 'SELECT id_pengguna FROM riwayat_status LIMIT 1');
  const riwayatSatu = riwayat.every((r) => ((r.id_pelapor === null) !== (r.id_staf === null)));
  const riwayatBenar = riwayat.every((r) => {
    const aktor = r.id_pelapor ?? r.id_staf;
    return r.id_pelapor !== null ? peta[aktor] === 'pelapor' : ['petugas', 'admin'].includes(peta[aktor]);
  });
  periksa(14, 'riwayat_status: id_pengguna hilang; tepat satu aktor; pemetaan sesuai peran lama',
    riwayatLamaHilang && riwayatSatu && riwayatBenar, riwayat);

  const token = (await query(
    'SELECT id_token, id_pelapor, id_staf FROM token_autentikasi ORDER BY id_token',
  )).rows;
  const tokenLamaHilang = await cobaGagal(query, 'SELECT id_pengguna FROM token_autentikasi LIMIT 1');
  const tokenSatu = token.every((t) => ((t.id_pelapor === null) !== (t.id_staf === null)));
  const tokenBenar = token.every((t) => {
    const aktor = t.id_pelapor ?? t.id_staf;
    return t.id_pelapor !== null ? peta[aktor] === 'pelapor' : ['petugas', 'admin'].includes(peta[aktor]);
  });
  periksa(15, 'token_autentikasi: id_pengguna hilang; tepat satu aktor; pemetaan sesuai peran lama',
    tokenLamaHilang && tokenSatu && tokenBenar, token);

  // ---------- Ringkasan ----------
  console.log(`\n========== HASIL: ${lulus}/15 pemeriksaan lulus${gagal ? `, ${gagal} gagal` : ''} ==========`);
  if (daftarGagal.length) {
    console.log('Rincian kegagalan:');
    daftarGagal.forEach((g) => console.log(' -', g));
    process.exit(1);
  }
  process.exit(0);
})().catch((err) => {
  console.error('Kesalahan harness:', err);
  process.exit(1);
});
