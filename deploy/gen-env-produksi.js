#!/usr/bin/env node
// ============================================================
// gen-env-produksi.js — Membuat berkas .env PRODUKSI SIPENA dengan rahasia
// acak. Lintas platform (Windows/Linux/macOS). Rahasia dibuat dengan
// crypto.randomBytes dan TIDAK pernah dicetak ke layar/log.
//
// Pemakaian (contoh):
//   node deploy/gen-env-produksi.js --dburl "postgres://sipena_app:SANDI@127.0.0.1:5432/sipena" \
//        --appurl http://10.0.5.12:3000 --outdir "C:\path\ke\proyek"
// Opsi:
//   --dburl   (wajib) URL koneksi PostgreSQL produksi
//   --appurl  URL publik aplikasi (bawaan: http://localhost:3000). Nanti
//             diganti https://domain setelah domain & TLS siap.
//   --outdir  folder tujuan .env (bawaan: folder proyek / satu tingkat di
//             atas deploy/)
//   --bindhost alamat ikat server (bawaan: kosong). 127.0.0.1 bila di
//             belakang reverse proxy di host yang sama.
//   --csp-http "true|false" (bawaan false utk HTTP murni; set true bila
//             sudah HTTPS) — CSP upgrade-insecure-requests.
// Hasil: .env dengan NODE_ENV=production, dua JWT_SECRET berbeda (>=32
// karakter, randomBytes 48 -> 96 heksa), TRUST_PROXY=1.
// Notifikasi SIPENA sepenuhnya in-app (lonceng), tanpa layanan email.
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ambil = (kunci, bawaan) => {
  const i = process.argv.indexOf(kunci);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : bawaan;
};

const dburl = ambil('--dburl', '');
if (!dburl || !/^postgres(ql)?:\/\//.test(dburl)) {
  console.error('[GEN-ENV] --dburl wajib, format postgres://pengguna:sandi@host:port/database');
  process.exitCode = 1;
  process.exit();
}
const appurl = ambil('--appurl', 'http://localhost:3000');
const outdir = path.resolve(ambil('--outdir', path.join(__dirname, '..')));
const bindhost = ambil('--bindhost', '');
const cspHttp = ambil('--csp-http', 'false') === 'true';

// Rahasia: 48 byte acak -> 96 karakter heksa (jauh di atas syarat 32)
const rahasia1 = crypto.randomBytes(48).toString('hex');
const rahasia2 = crypto.randomBytes(48).toString('hex');
if (rahasia1 === rahasia2) throw new Error('Kecelakaan astronomis: dua rahasia sama'); // hampir mustahil
const sandiDb = (() => { const m = /:\/\/([^:]+):([^@]*)@/.exec(dburl); return m ? m[2] : ''; })();

const isi = `# ============================================================
# SIPENA — konfigurasi PRODUKSI (dibuat otomatis gen-env-produksi.js)
# RAHASIA: jangan disalin ke chat/log/commit. Izin berkas: 600 (Linux).
# ============================================================

# --- Mode aplikasi ---------------------------------------
NODE_ENV=production

# --- Port & URL aplikasi ---------------------------------
PORT=3000
BIND_HOST=${bindhost}
APP_URL=${appurl}

# --- Basis data PostgreSQL (user khusus, bukan postgres) --
DATABASE_URL=${dburl}

# --- Rahasia JWT (dua nilai BERBEDA, masing-masing >= 32) --
JWT_SECRET_PUBLIK=${rahasia1}
JWT_SECRET_INTERNAL=${rahasia2}
JWT_EXPIRES_PUBLIK=8h
JWT_EXPIRES_INTERNAL=4h

# --- Reverse proxy (1 = Nginx/IIS satu lapis di depan) ----
TRUST_PROXY=1

# --- CSP: false utk HTTP murni (belum TLS); true setelah HTTPS aktif
CSP_UPGRADE_HTTP=${cspHttp ? 'true' : 'false'}

# --- Folder unggahan -------------------------------------
UPLOAD_DIR=uploads
`;

const tujuan = path.join(outdir, '.env');
fs.writeFileSync(tujuan, isi);
try { fs.chmodSync(tujuan, 0o600); } catch (e) { /* Windows: abaikan */ }
console.log('[GEN-ENV] .env produksi dibuat:', tujuan);
console.log('[GEN-ENV] NODE_ENV=production | JWT secrets: 2 x 96 heksa (acak, berbeda, tidak ditampilkan)');
console.log(`[GEN-ENV] APP_URL=${appurl} | TRUST_PROXY=1 | BIND_HOST=${bindhost || '(semua antarmuka)'} | CSP_UPGRADE_HTTP=${cspHttp ? 'true' : 'false'}`);
console.log(`[GEN-ENV] DATABASE_URL: ${dburl.replace(/:[^:@/]+@/, ':****@')} | sandi terdeteksi: ${sandiDb ? 'ya (disamarkan)' : 'tidak'}`);
console.log('[GEN-ENV] Notifikasi in-app aktif (lonceng internal & pelapor); tanpa layanan email.');
