// ============================================================
// Logika bisnis autentikasi + biodata pelapor.
// Registrasi pelapor langsung aktif (tanpa verifikasi email).
// v8: portal publik memakai tabel pelapor; portal internal tabel staf.
// Perilaku (status kode, pesan, bentuk respons) identik dengan paket
// demo UI sehingga frontend yang sama bekerja pada keduanya.
// ============================================================
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { denganTransaksi } = require('../config/db');
const pelaporRepo = require('../repositories/pelapor.repository');
const stafRepo = require('../repositories/staf.repository');
const tokenRepo = require('../repositories/token.repository');
const { ApiError } = require('../utils/errors');
const { bersihkan, wajibString, isEmail, isSandiKuat } = require('../utils/validator');
const { hashSandi, cocokSandi, HASH_PALSU } = require('../utils/sandi');

const JENIS_RESET = 'reset_sandi';
const UMUR_TOKEN_RESET = 60 * 60 * 1000; // 1 jam

const PENDIDIKAN = ['Tidak/Belum Sekolah', 'SD/Sederajat', 'SMP/Sederajat', 'SMA/SMK/Sederajat',
  'Diploma', 'Sarjana (S1)', 'Magister (S2)', 'Doktor (S3)'];

const PESAN_KREDENSIAL = 'Email atau kata sandi salah.';

// ---------- Kunci akun staf sementara (5 gagal -> 15 menit) ----------
const MAKS_GAGAL_STAF = 5;
const DURASI_KUNCI_STAF = 15 * 60 * 1000;
const kunciAkunStaf = new Map();
setInterval(() => {
  const kini = Date.now();
  for (const [email, r] of kunciAkunStaf) {
    if ((r.kunciSampai && r.kunciSampai <= kini) || (!r.kunciSampai && kini - (r.terakhirGagal || 0) > DURASI_KUNCI_STAF)) {
      kunciAkunStaf.delete(email);
    }
  }
}, 5 * 60 * 1000).unref();

// ---------- Bentuk profil yang dikirim ke klien ----------
function profilPengguna(u) {
  const biodataLengkap = u.peran === 'pelapor' ? !!(u.biodata && u.biodata.lengkap) : true;
  return {
    id_pengguna: u.id_pengguna,
    nama: u.nama,
    email: u.email,
    peran: u.peran,
    id_unit: u.id_unit,
    nama_unit: u.nama_unit || null,
    // Biodata hanya milik pelapor; staf tidak memiliki biodata. TIDAK ikut di
    // daftar manapun selain endpoint admin GET /pengguna/pelapor.
    biodata: u.peran === 'pelapor' ? (u.biodata || null) : null,
    biodata_lengkap: biodataLengkap,
  };
}

function sesi(u, portal) {
  return { token: buatTokenJwt(u, portal), pengguna: profilPengguna(u) };
}

function buatTokenJwt(u, portal) {
  const k = portal === 'publik'
    ? { rahasia: env.JWT_SECRET_PUBLIK, audience: 'publik', expires: env.JWT_EXPIRES_PUBLIK }
    : { rahasia: env.JWT_SECRET_INTERNAL, audience: 'internal', expires: env.JWT_EXPIRES_INTERNAL };
  // tv = waktu perubahan kata sandi (ms). Middleware menolak token dengan tv
  // berbeda agar sesi lama otomatis berakhir setelah sandi diganti.
  const tv = u.sandi_diubah_pada ? new Date(u.sandi_diubah_pada).getTime() : 0;
  return jwt.sign({ id: u.id_pengguna, peran: u.peran, tv }, k.rahasia,
    { expiresIn: k.expires, audience: k.audience });
}

// ---------- Validasi isian registrasi ----------
function validasiRegistrasi({ nama, email, kata_sandi }) {
  const kesalahan = {};
  const n = bersihkan(nama);
  const e = bersihkan(email);
  if (n.length < 3 || n.length > 100) kesalahan.nama = 'Nama lengkap minimal 3 karakter.';
  if (!isEmail(e)) kesalahan.email = 'Format email tidak valid.';
  if (!isSandiKuat(kata_sandi)) kesalahan.kata_sandi = 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.';
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  return { nama: n, email: e.toLowerCase(), kata_sandi: String(kata_sandi) };
}

// ---------- Registrasi pelapor (langsung aktif) ----------
async function register(input) {
  const v = validasiRegistrasi(input || {});
  const sudahAda = await pelaporRepo.cariByEmail(v.email)
    || await stafRepo.cariByEmail(v.email); // email unik lintas pelapor & staf
  if (sudahAda) throw new ApiError(409, 'Email sudah terdaftar.', { email: 'Email sudah terdaftar.' });
  await pelaporRepo.buat({
    nama: v.nama,
    email: v.email,
    hash: hashSandi(v.kata_sandi),
  });
  return {
    pesan: 'Registrasi berhasil. Akun Anda langsung aktif — silakan masuk dan lengkapi biodata.',
    email: v.email,
  };
}

// ---------- Login (portal publik: pelapor; portal internal: staf) ----------
async function login(emailRaw, sandi, peranDiizinkan, portal) {
  wajibString(emailRaw, 'email');
  wajibString(sandi, 'kata_sandi');
  const email = bersihkan(emailRaw).toLowerCase();
  if (!email || !sandi) throw new ApiError(422, 'Email dan kata sandi wajib diisi.');
  // Tabel dibaca sesuai portal: pelapor untuk portal publik, staf untuk internal
  const repo = peranDiizinkan.includes('pelapor') ? pelaporRepo : stafRepo;
  const pengguna = await repo.cariByEmail(email, true);
  // Hash palsu dijalankan juga bila email tidak ada — latensi seragam
  const cocok = cocokSandi(sandi, pengguna ? pengguna.kata_sandi : HASH_PALSU);
  if (!pengguna || !cocok) throw new ApiError(401, PESAN_KREDENSIAL);
  if (!pengguna.aktif) throw new ApiError(403, 'Akun Anda dinonaktifkan. Hubungi admin.');
  if (!peranDiizinkan.includes(pengguna.peran)) throw new ApiError(401, PESAN_KREDENSIAL);
  return sesi(pengguna, portal);
}

const loginPelapor = (email, sandi) => login(email, sandi, ['pelapor'], 'publik');

async function loginStaf(emailRaw, sandi, ip = '') {
  const email = bersihkan(emailRaw).toLowerCase();
  // Kunci per email+IP: pihak luar tidak dapat mengunci akun admin untuk semua orang
  const kunci = `${email}|${ip}`;
  const rekaman = kunciAkunStaf.get(kunci);
  if (rekaman && rekaman.kunciSampai > Date.now()) {
    const menit = Math.ceil((rekaman.kunciSampai - Date.now()) / 60000);
    throw new ApiError(429, `Terlalu banyak percobaan gagal. Akun dikunci sementara; coba lagi dalam ${menit} menit.`);
  }
  try {
    const hasil = await login(email, sandi, ['petugas', 'admin'], 'internal');
    kunciAkunStaf.delete(kunci);
    return hasil;
  } catch (err) {
    if (err.status === 401) {
      const catatan = kunciAkunStaf.get(kunci) || { gagal: 0, terakhirGagal: 0, kunciSampai: null };
      catatan.gagal += 1;
      catatan.terakhirGagal = Date.now();
      if (catatan.gagal >= MAKS_GAGAL_STAF) {
        catatan.kunciSampai = Date.now() + DURASI_KUNCI_STAF;
        catatan.gagal = 0;
        console.warn(`[KEAMANAN] Akun staf ${email} dikunci 15 menit setelah ${MAKS_GAGAL_STAF} gagal login.`);
      }
      kunciAkunStaf.set(kunci, catatan);
    }
    throw err;
  }
}

async function me(user) {
  const repo = user.peran === 'pelapor' ? pelaporRepo : stafRepo;
  const p = await repo.cariById(user.id_pengguna);
  if (!p) throw new ApiError(404, 'Pengguna tidak ditemukan.');
  return profilPengguna(p);
}

// ---------- Lupa / reset kata sandi (pelapor, portal publik) ----------
async function lupaSandi(emailRaw) {
  wajibString(emailRaw, 'email');
  const email = bersihkan(emailRaw).toLowerCase();
  if (!isEmail(email)) throw new ApiError(422, 'Format email tidak valid.');
  const pengguna = await pelaporRepo.cariByEmail(email);
  // Respons selalu sama agar tidak membocorkan keberadaan akun
  if (pengguna && pengguna.aktif) {
    const token = crypto.randomBytes(32).toString('hex');
    await tokenRepo.hanguskan(pengguna.id_pengguna, JENIS_RESET);
    await tokenRepo.buat({
      id_pelapor: pengguna.id_pengguna,
      jenis: JENIS_RESET,
      token,
      kedaluwarsa: new Date(Date.now() + UMUR_TOKEN_RESET),
    });
    // Tanpa layanan email: tautan dicatat ke konsol server agar petugas
    // dapat membantu pelapor menyelesaikan reset (token berlaku 1 jam).
    console.log(`[RESET SANDI] ${pengguna.email} -> ${env.APP_URL}/reset-sandi.html?token=${token}`);
  }
  return { pesan: 'Jika email terdaftar, permintaan reset dicatat. Hubungi petugas BPS untuk menyelesaikan pengaturan ulang kata sandi.' };
}

async function resetSandi(token, sandiBaru) {
  wajibString(token, 'token');
  wajibString(sandiBaru, 'kata_sandi');
  if (!isSandiKuat(sandiBaru)) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', {
      kata_sandi: 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.',
    });
  }
  const hash = hashSandi(sandiBaru); // di luar transaksi: scrypt relatif lambat
  await denganTransaksi(async (client) => {
    const data = await tokenRepo.cariValid(String(token), JENIS_RESET, client);
    if (!data) throw new ApiError(422, 'Token reset tidak valid atau sudah kedaluwarsa.');
    await pelaporRepo.ubahSandi(data.id_pengguna, hash, client);
    await tokenRepo.tandaiDipakai(data.id_token, client);
  });
  return { pesan: 'Kata sandi berhasil diubah. Silakan masuk dengan kata sandi baru.' };
}

// ---------- Biodata pelapor (wajib, hanya pelapor) ----------
function validasiBiodata(body) {
  const kesalahan = {};
  const jk = bersihkan(body && body.jenis_kelamin);
  const lahir = bersihkan(body && body.tanggal_lahir);
  const pendidikan = bersihkan(body && body.pendidikan);
  const pekerjaan = bersihkan(body && body.pekerjaan);
  const noHp = bersihkan(body && body.no_hp);
  const provinsi = bersihkan(body && body.provinsi);
  const kabKota = bersihkan(body && body.kabupaten_kota);
  const alamat = bersihkan(body && body.alamat);
  if (!['Laki-laki', 'Perempuan'].includes(jk)) kesalahan.jenis_kelamin = 'Pilih jenis kelamin.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lahir)) kesalahan.tanggal_lahir = 'Tanggal lahir wajib diisi.';
  else if (new Date(`${lahir}T00:00:00`) > new Date()) kesalahan.tanggal_lahir = 'Tanggal lahir tidak boleh di masa depan.';
  if (!PENDIDIKAN.includes(pendidikan)) kesalahan.pendidikan = 'Pilih pendidikan terakhir.';
  if (pekerjaan.length < 3 || pekerjaan.length > 100) kesalahan.pekerjaan = 'Pekerjaan minimal 3 karakter.';
  if (!/^[+]?[0-9][0-9\-\s()]{6,19}$/.test(noHp)) kesalahan.no_hp = 'Nomor HP/WA tidak valid (contoh: 081234567890).';
  if (provinsi.length < 3) kesalahan.provinsi = 'Pilih provinsi domisili.';
  // Kota/kabupaten diisi MANUAL (bukan dropdown) — cukup 3..100 karakter
  if (kabKota.length < 3 || kabKota.length > 100) kesalahan.kabupaten_kota = 'Isi kabupaten/kota domisili (minimal 3 karakter).';
  if (alamat.length < 10 || alamat.length > 200) kesalahan.alamat = 'Alamat lengkap minimal 10 karakter.';
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  return { jenis_kelamin: jk, tanggal_lahir: lahir, pendidikan, pekerjaan, no_hp: noHp,
    provinsi, kabupaten_kota: kabKota, alamat };
}

async function simpanBiodata(user, body) {
  const b = validasiBiodata(body);
  const lengkap = { ...b, lengkap: true, diperbarui_pada: new Date().toISOString() };
  await pelaporRepo.simpanBiodata(user.id_pengguna, lengkap);
  return { pesan: 'Biodata berhasil disimpan.', biodata: lengkap, biodata_lengkap: true };
}

module.exports = {
  register,
  loginPelapor,
  loginStaf,
  me,
  lupaSandi,
  resetSandi,
  simpanBiodata,
  profilPengguna,
};
