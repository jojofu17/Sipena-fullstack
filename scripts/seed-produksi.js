#!/usr/bin/env node
// ============================================================
// seed-produksi.js — Inisialisasi data AWAL PRODUKSI SIPENA:
//   unit kerja + kategori resmi (SOP) + SATU akun Administrator.
//   TANPA tiket, TANPA akun pelapor/petugas demo (beda dengan
//   "npm run setup" yang memuat 22 tiket contoh untuk demo).
// Jalankan:
//   npm run seed:produksi -- --email admin@bpsbandarlampung.id --sandi SandiRahasia123
//   npm run seed:produksi                    (di terminal: ditanya interaktif,
//                                             kata sandi disamarkan saat diketik)
// Koneksi  : DATABASE_URL (.env). Database & skema dibuat bila belum ada;
//            database yang sudah ada TIDAK disentuh strukturnya.
// Aturan isian identik dengan validasi aplikasi (src/utils/validator) sehingga
// akun admin yang dibuat langsung dapat dipakai login di Portal Internal.
// ============================================================
const fs = require('fs');
const path = require('path');
const readline = require('readline');
require('dotenv').config();

const { bersihkan, isEmail, isSandiKuat } = require('../src/utils/validator');
const { hashSandi } = require('../src/utils/sandi');

// ---------- Data awal produksi (menurut SOP BPS Kota Bandar Lampung) ----------
const UNIT = ['Sekretariat (PST)', 'Bidang Statistik Produksi', 'Bidang IPDS'];
const KATEGORI_RESMI = [
  'Pengaduan', // seluruh kategori resmi → disposisi unit pertama
  'Aspirasi',
  'Permintaan Informasi',
  'Whistleblowing System (WBS)', // kategori kanal tautan WBS pusat + rekap
];
// Bukti wajib hanya kategori Pengaduan; WBS tanpa kronologi/urgensi/bukti
// (form pelapor menampilkan tautan + konfirmasi, tiketnya direkap internal).
const KATEGORI_OPSI = {
  Pengaduan: { wajib_bukti: true },
  'Whistleblowing System (WBS)': { is_wbs: true },
};
const NAMA_ADMIN_BAWAAN = 'Administrator SIPENA';

const CARA_PAKAI = `
Inisialisasi produksi SIPENA: unit kerja + kategori resmi + satu Administrator.
TANPA tiket dan TANPA akun demo.

Cara pakai:
  npm run seed:produksi -- --email admin@bpsbandarlampung.id --sandi SandiRahasia123
  npm run seed:produksi -- --email admin@bpsbandarlampung.id --sandi SandiRahasia123 --nama "Rina Wijaya"
  npm run seed:produksi                 (di terminal: ditanya interaktif)

Koneksi : variabel DATABASE_URL pada berkas .env (database & skema dibuat bila belum ada).
`.trim();

// ---------- Validasi (diekspor: dipakai CLI & uji otomatis) ----------
function validasiProduksi({ email, sandi, nama }) {
  const e = bersihkan(email).toLowerCase();
  const n = bersihkan(nama) || NAMA_ADMIN_BAWAAN;
  const kesalahan = {};
  if (n.length < 3) kesalahan.nama = 'Nama minimal 3 karakter.';
  if (!isEmail(e)) kesalahan.email = 'Format email tidak valid.';
  if (!isSandiKuat(sandi)) kesalahan.kata_sandi = 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.';
  if (Object.keys(kesalahan).length) {
    const err = new Error('Periksa kembali isian Anda.');
    err.kode = 422;
    err.rincian = kesalahan;
    throw err;
  }
  return { email: e, sandi: String(sandi), nama: n };
}

// ---------- Inti seed (diekspor: dipakai CLI & uji otomatis) ----------
async function isiProduksi({ query }, opsi) {
  const v = validasiProduksi(opsi);

  // Email unik lintas tabel staf & pelapor (semantik sama dengan aplikasi)
  const bentrokStaf = await query('SELECT 1 FROM staf WHERE email = $1', [v.email]);
  const bentrokPelapor = await query('SELECT 1 FROM pelapor WHERE email = $1', [v.email]);
  if (bentrokStaf.rows.length || bentrokPelapor.rows.length) {
    const err = new Error(`Email ${v.email} sudah terdaftar — gunakan email lain.`);
    err.kode = 409;
    throw err;
  }

  // 1. Unit kerja — yang sudah ada dilewati (aman dijalankan ulang)
  const idUnit = [];
  let unitBaru = 0;
  for (const nama of UNIT) {
    // eslint-disable-next-line no-await-in-loop
    const ada = await query('SELECT id_unit FROM unit_kerja WHERE nama_unit = $1', [nama]);
    if (ada.rows.length) { idUnit.push(ada.rows[0].id_unit); continue; }
    // eslint-disable-next-line no-await-in-loop
    const r = await query('INSERT INTO unit_kerja (nama_unit) VALUES ($1) RETURNING id_unit', [nama]);
    idUnit.push(r.rows[0].id_unit);
    unitBaru += 1;
  }

  // 2. Kategori resmi → disposisi ke unit pertama (Sekretariat/PST)
  let kategoriBaru = 0;
  for (const nama of KATEGORI_RESMI) {
    // eslint-disable-next-line no-await-in-loop
    const ada = await query('SELECT id_kategori FROM kategori WHERE nama_kategori = $1', [nama]);
    if (ada.rows.length) continue;
    const opsi = KATEGORI_OPSI[nama] || {};
    // eslint-disable-next-line no-await-in-loop
    await query(
      'INSERT INTO kategori (nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs) VALUES ($1, $2, $3, $4, $5)',
      [nama, idUnit[0], !!opsi.wajib_bukti, opsi.tampil_pelapor !== false, !!opsi.is_wbs],
    );
    kategoriBaru += 1;
  }

  // 2b. Pengaturan awal (identitas Kepala diisi admin melalui Data Master)
  for (const kunci of ['kepala_nama', 'kepala_nip']) {
    // eslint-disable-next-line no-await-in-loop
    const ada = await query('SELECT 1 FROM pengaturan WHERE kunci = $1', [kunci]);
    if (!ada.rows.length) {
      // eslint-disable-next-line no-await-in-loop
      await query('INSERT INTO pengaturan (kunci, nilai) VALUES ($1, $2)', [kunci, '']);
    }
  }

  // 3. Satu akun Administrator (peran admin, unit Sekretariat/PST)
  const admin = await query(
    `INSERT INTO staf (nama, email, kata_sandi, peran, id_unit, aktif)
     VALUES ($1, $2, $3, 'admin', $4, TRUE) RETURNING id_staf`,
    [v.nama, v.email, hashSandi(v.sandi), idUnit[0]],
  );

  return {
    unit_baru: unitBaru,
    total_unit: idUnit.length,
    kategori_baru: kategoriBaru,
    total_kategori: KATEGORI_RESMI.length,
    admin: { id_staf: admin.rows[0].id_staf, nama: v.nama, email: v.email },
  };
}

// ---------- Prompt interaktif ----------
// SATU sesi readline dengan ANTREAN baris: baris yang tiba lebih dulu tetap
// terbaca saat ditanya (aman untuk manusia maupun input terprogram), dan
// Ctrl+C keluar dengan bersih. Karakter sandi disamarkan '*'.
async function tanyaIsian({ email, sandi }) {
  const antre = [];
  const menunggu = [];
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl.setPrompt('');
  rl.on('line', (baris) => {
    const b = String(baris || '').trim();
    if (menunggu.length) menunggu.shift()(b);
    else antre.push(b);
  });
  rl.on('SIGINT', () => {
    process.stdout.write('\n[SEED-PRODUKSI] Dibatalkan.\n');
    rl.close();
    process.exit(1);
  });
  const tanya = async (teks) => {
    process.stdout.write(teks);
    if (antre.length) return antre.shift();
    return new Promise((selesai) => menunggu.push(selesai));
  };

  const e = email || await tanya('  Email admin                     : ');
  const tulisBiasa = rl._writeToOutput.bind(rl);
  rl._writeToOutput = (stringToWrite) => {
    // hanya baris baru yang tampil apa adanya; karakter sandi menjadi '*'
    if (/[\r\n]$/.test(stringToWrite)) tulisBiasa(stringToWrite);
    else tulisBiasa('*');
  };
  const s = sandi || await tanya('  Kata sandi (min 8, huruf+angka) : ');
  rl._writeToOutput = tulisBiasa;
  rl.close();
  return { email: e, sandi: s };
}

// ---------- Koneksi basis data ----------
function parseDatabaseUrl(url) {
  try {
    const u = new URL(url);
    if (!/^postgres(ql)?:$/.test(u.protocol)) return null;
    const database = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
    if (!database) return null;
    return {
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      host: u.hostname,
      port: u.port || '5432',
      database,
    };
  } catch (e) {
    return null;
  }
}

// Nama database disisipkan ke DDL (tidak bisa parameterized) — kutip identifier
function kutipIdent(nama) {
  return `"${String(nama).replace(/"/g, '""')}"`;
}

async function sambungkan() {
  // Jalur UJI OTOMATIS (khusus npm test / demonstrasi tanpa PostgreSQL):
  // pg-mem dengan skema saja — TANPA data demo apa pun. Bukan jalur produksi.
  if (process.env.SIPENA_UJI_SEED === 'inmem') {
    const { newDb } = require('pg-mem');
    const dbUji = newDb();
    const Adapter = dbUji.adapters.createPg();
    const pool = new Adapter.Pool({});
    const skema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((b) => !/^DROP TABLE/i.test(b.trim()))
      .join('\n');
    await pool.query(skema);
    return { pool, catatanSkema: 'diterapkan (pg-mem uji otomatis, tanpa data demo)' };
  }

  const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/sipena';
  const info = parseDatabaseUrl(DATABASE_URL);
  if (!info) {
    throw new Error('DATABASE_URL tidak dapat dibaca. Format: postgres://pengguna:sandi@host:port/database');
  }

  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: DATABASE_URL });

  // Database bila belum ada (lewat koneksi maintenance "postgres")
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    if (err.code === '3D000' || /does not exist/i.test(err.message)) {
      const poolAdmin = new Pool({
        user: info.user, password: info.password, host: info.host,
        port: Number(info.port), database: 'postgres',
      });
      try {
        await poolAdmin.query(`CREATE DATABASE ${kutipIdent(info.database)}`);
        console.log(`[SEED-PRODUKSI] Database "${info.database}" dibuat.`);
      } finally {
        await poolAdmin.end().catch(() => {});
      }
    } else {
      throw err;
    }
  }

  // Struktur lama (v7) → arahkan migrasi; jangan ubah apa pun pada data lama
  const adaPenggunaLama = await pool.query("SELECT to_regclass('public.pengguna') AS t")
    .then((r) => r.rows[0].t).catch(() => null);
  const adaPelapor = await pool.query("SELECT to_regclass('public.pelapor') AS t")
    .then((r) => r.rows[0].t).catch(() => null);
  if (adaPenggunaLama && !adaPelapor) {
    throw new Error('Struktur lama (tabel pengguna) terdeteksi. Jalankan migrasi dahulu: psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql');
  }

  // Skema bila belum ada (database baru). Database yang SUDAH berisi skema
  // tidak disentuh sama sekali (aman dijalankan ulang).
  let catatanSkema = 'sudah ada — dilewati';
  if (!adaPelapor) {
    const skema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8')
      .replace(/\r\n/g, '\n');
    await pool.query(skema);
    catatanSkema = 'diterapkan (db/schema.sql)';
  }
  return { pool, catatanSkema };
}

// ---------- CLI ----------
async function utama() {
  const argv = process.argv.slice(2);
  if (argv.includes('--bantuan') || argv.includes('-h')) {
    console.log(CARA_PAKAI);
    return;
  }
  const ambil = (kunci) => {
    const i = argv.indexOf(kunci);
    return i > -1 && argv[i + 1] ? argv[i + 1] : null;
  };

  let email = ambil('--email');
  let sandi = ambil('--sandi');
  const nama = ambil('--nama');

  if (!email || !sandi) {
    if (!process.stdin.isTTY) {
      console.error('[SEED-PRODUKSI] --email dan --sandi wajib bila dijalankan tanpa terminal interaktif.');
      console.error(`[SEED-PRODUKSI] Contoh:\n  ${CARA_PAKAI.split('\n').join('\n  ')}`);
      process.exitCode = 1;
      return;
    }
    console.log('[SEED-PRODUKSI] Isi data Administrator (Ctrl+C untuk batal).');
    const isian = await tanyaIsian({ email, sandi });
    email = email || isian.email;
    sandi = sandi || isian.sandi;
  }

  // Validasi dini — sebelum menyentuh basis data
  try {
    validasiProduksi({ email, sandi, nama });
  } catch (err) {
    console.error('[SEED-PRODUKSI] Gagal:', err.message);
    if (err.rincian) Object.entries(err.rincian).forEach(([k, v]) => console.error(`  - ${k}: ${v}`));
    process.exitCode = 1;
    return;
  }

  const { pool, catatanSkema } = await sambungkan();
  try {
    const hasil = await isiProduksi({ query: (sql, params) => pool.query(sql, params) }, { email, sandi, nama });
    console.log('==========================================================');
    console.log('  SIPENA — Seed Produksi Selesai');
    console.log(`  Skema          : ${catatanSkema}`);
    console.log(`  Unit kerja     : ${hasil.total_unit} (baru: ${hasil.unit_baru})`);
    console.log(`  Kategori resmi : ${hasil.total_kategori} (baru: ${hasil.kategori_baru})`);
    console.log(`  Admin          : ${hasil.admin.nama} <${hasil.admin.email}>`);
    console.log('  Tanpa tiket & tanpa akun demo — basis data bersih untuk produksi.');
    console.log('  Login admin    : halaman /internal/login.html');
    console.log('  Tambah petugas : masuk sebagai admin, menu Pengguna.');
    console.log('==========================================================');
  } catch (err) {
    console.error('[SEED-PRODUKSI] Gagal:', err.message);
    if (err.rincian) Object.entries(err.rincian).forEach(([k, v]) => console.error(`  - ${k}: ${v}`));
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

if (require.main === module) {
  utama().catch((err) => {
    console.error('[SEED-PRODUKSI] Gagal:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { isiProduksi, validasiProduksi, UNIT, KATEGORI_RESMI };
