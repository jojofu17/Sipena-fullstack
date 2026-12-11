// ============================================================
// Kelola data master (admin): kategori, unit kerja, akun staf,
// plus daftar pelapor + biodata (hanya Administrator).
// v8: akun staf disimpan pada tabel `staf`; email tetap unik lintas
// tabel pelapor dan staf.
// ============================================================
const kategoriRepo = require('../repositories/kategori.repository');
const unitRepo = require('../repositories/unitKerja.repository');
const pelaporRepo = require('../repositories/pelapor.repository');
const stafRepo = require('../repositories/staf.repository');
const pengaturanRepo = require('../repositories/pengaturan.repository');
const { ApiError } = require('../utils/errors');
const { bersihkan, isEmail, isSandiKuat } = require('../utils/validator');
const { hashSandi } = require('../utils/sandi');

// ---------- Kategori ----------
async function daftarKategori() {
  return kategoriRepo.daftar();
}

// Untuk form pelapor: kategori yang tampil saja
async function daftarKategoriPublik() {
  return kategoriRepo.daftarPublik();
}

async function buatKategori(body) {
  const nama = bersihkan(body && body.nama_kategori);
  const idUnit = Number(body && body.id_unit);
  const kesalahan = {};
  if (nama.length < 3) kesalahan.nama_kategori = 'Nama kategori minimal 3 karakter.';
  if (body.id_unit === null || typeof body.id_unit === 'boolean'
    || typeof body.id_unit === 'object' || !Number.isInteger(idUnit) || idUnit <= 0
    || !(await unitRepo.cariById(idUnit))) {
    kesalahan.id_unit = 'Unit kerja tujuan wajib dipilih.';
  }
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  if (await kategoriRepo.namaDipakai(nama)) {
    throw new ApiError(409, 'Nama kategori sudah dipakai.', { nama_kategori: 'Nama sudah dipakai.' });
  }
  const isWbs = body.is_wbs === true;
  if (isWbs && await kategoriRepo.adaWbs()) {
    throw new ApiError(409, 'Kategori kanal WBS sudah ada. Hanya satu kategori WBS yang diperbolehkan.');
  }
  const k = await kategoriRepo.buat({
    nama_kategori: nama,
    id_unit: idUnit,
    wajib_bukti: isWbs ? false : body.wajib_bukti === true,
    tampil_pelapor: isWbs ? true : body.tampil_pelapor !== false,
    is_wbs: isWbs,
  });
  const unit = await unitRepo.cariById(k.id_unit);
  return { ...k, nama_unit: unit ? unit.nama_unit : null };
}

async function ubahKategori(id, body) {
  const lama = await kategoriRepo.cariById(id);
  if (!lama) throw new ApiError(404, 'Kategori tidak ditemukan.');
  const nama = bersihkan(body && body.nama_kategori);
  const idUnit = Number(body && body.id_unit);
  const kesalahan = {};
  if (nama.length < 3) kesalahan.nama_kategori = 'Nama kategori minimal 3 karakter.';
  if (body.id_unit === null || typeof body.id_unit === 'boolean'
    || typeof body.id_unit === 'object' || !Number.isInteger(idUnit) || idUnit <= 0
    || !(await unitRepo.cariById(idUnit))) {
    kesalahan.id_unit = 'Unit kerja tidak ditemukan.';
  }
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  if (await kategoriRepo.namaDipakai(nama, id)) {
    throw new ApiError(409, 'Nama kategori sudah dipakai.', { nama_kategori: 'Nama sudah dipakai.' });
  }
  const isWbs = body.is_wbs === undefined ? !!lama.is_wbs : body.is_wbs === true;
  if (isWbs && await kategoriRepo.adaWbs(id)) {
    throw new ApiError(409, 'Kategori kanal WBS sudah ada. Hanya satu kategori WBS yang diperbolehkan.');
  }
  const k = await kategoriRepo.ubah(id, {
    nama_kategori: nama,
    id_unit: idUnit,
    wajib_bukti: isWbs ? false : body.wajib_bukti === true,
    tampil_pelapor: isWbs ? true : body.tampil_pelapor !== false,
    is_wbs: isWbs,
  });
  const unit = await unitRepo.cariById(k.id_unit);
  return { ...k, nama_unit: unit ? unit.nama_unit : null };
}

async function hapusKategori(id) {
  const k = await kategoriRepo.cariById(id);
  if (!k) throw new ApiError(404, 'Kategori tidak ditemukan.');
  const dipakai = await kategoriRepo.jumlahDipakai(id);
  if (dipakai > 0) {
    throw new ApiError(409, `Kategori dipakai oleh ${dipakai} pengaduan dan tidak dapat dihapus.`);
  }
  const terhapus = await kategoriRepo.hapus(id);
  return { pesan: `Kategori "${terhapus.nama_kategori}" dihapus.` };
}

// ---------- Unit kerja ----------
async function daftarUnit() {
  return unitRepo.daftar();
}

async function buatUnit(body) {
  const nama = bersihkan(body && body.nama_unit);
  if (nama.length < 3) throw new ApiError(422, 'Periksa kembali isian Anda.', { nama_unit: 'Nama unit minimal 3 karakter.' });
  if (await unitRepo.namaDipakai(nama)) {
    throw new ApiError(409, 'Nama unit kerja sudah dipakai.', { nama_unit: 'Nama sudah dipakai.' });
  }
  const u = await unitRepo.buat(nama);
  return { ...u, jumlah_kategori: 0 };
}

async function ubahUnit(id, body) {
  const lama = await unitRepo.cariById(id);
  if (!lama) throw new ApiError(404, 'Unit kerja tidak ditemukan.');
  const nama = bersihkan(body && body.nama_unit);
  if (nama.length < 3) throw new ApiError(422, 'Periksa kembali isian Anda.', { nama_unit: 'Nama unit minimal 3 karakter.' });
  if (await unitRepo.namaDipakai(nama, id)) {
    throw new ApiError(409, 'Nama unit kerja sudah dipakai.', { nama_unit: 'Nama sudah dipakai.' });
  }
  return unitRepo.ubah(id, nama);
}

async function hapusUnit(id) {
  const u = await unitRepo.cariById(id);
  if (!u) throw new ApiError(404, 'Unit kerja tidak ditemukan.');
  const terpakaiKategori = await unitRepo.jumlahKategori(id);
  const terpakaiStaf = await unitRepo.jumlahStaf(id);
  if (terpakaiKategori > 0 || terpakaiStaf > 0) {
    throw new ApiError(409, `Unit dipakai oleh ${terpakaiKategori} kategori dan ${terpakaiStaf} staf, tidak dapat dihapus.`);
  }
  const terhapus = await unitRepo.hapus(id);
  return { pesan: `Unit kerja "${terhapus.nama_unit}" dihapus.` };
}

// ---------- Pengguna staf ----------
function validasiStaf(body, idLama = null) {
  const kesalahan = {};
  const nama = bersihkan(body && body.nama);
  const email = bersihkan(body && body.email).toLowerCase();
  const peran = bersihkan(body && body.peran);
  const idUnit = body && body.id_unit ? Number(body.id_unit) : null;
  if (nama.length < 3 || nama.length > 100) kesalahan.nama = 'Nama minimal 3 karakter.';
  if (!isEmail(email)) kesalahan.email = 'Format email tidak valid.';
  if (!['petugas', 'admin'].includes(peran)) kesalahan.peran = 'Peran harus petugas atau admin.';
  if (peran === 'petugas' && (!idUnit || !Number.isInteger(idUnit) || idUnit <= 0)) {
    kesalahan.id_unit = 'Petugas wajib memiliki unit kerja.';
  }
  const sandi = body && body.kata_sandi;
  if (sandi !== undefined && sandi !== null && sandi !== '') {
    if (!isSandiKuat(sandi)) {
      kesalahan.kata_sandi = 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.';
    }
  } else if (!idLama) {
    kesalahan.kata_sandi = 'Kata sandi wajib diisi untuk akun baru.';
  }
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  return { nama, email, peran, id_unit: peran === 'admin' ? (idUnit || null) : idUnit };
}

async function daftarPenggunaStaf() {
  return stafRepo.daftarStaf();
}

async function daftarPelapor() {
  // Endpoint ini DIJAGA admin-only pada rute — data pribadi tidak bocor ke petugas
  return pelaporRepo.daftarPelapor();
}

async function buatPengguna(body) {
  const v = validasiStaf(body || {});
  if (body.id_unit !== undefined && body.id_unit !== null && body.id_unit !== ''
    && !(await unitRepo.cariById(Number(body.id_unit)))) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', { id_unit: 'Unit kerja tidak ditemukan.' });
  }
  // Email unik lintas tabel pelapor & staf (semantik sama dengan tabel pengguna lama)
  if (await stafRepo.cariByEmail(v.email) || await pelaporRepo.cariByEmail(v.email)) {
    throw new ApiError(409, 'Email sudah dipakai.', { email: 'Email sudah terdaftar.' });
  }
  const u = await stafRepo.buat({
    nama: v.nama,
    email: v.email,
    hash: hashSandi(String(body.kata_sandi)),
    peran: v.peran,
    id_unit: v.id_unit,
  });
  return {
    id_pengguna: u.id_pengguna, nama: u.nama, email: u.email,
    peran: u.peran, id_unit: u.id_unit, aktif: u.aktif,
  };
}

async function ubahPengguna(idRaw, body, peminta) {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Pengguna internal tidak ditemukan.');
  const u = await stafRepo.cariById(id);
  if (!u) throw new ApiError(404, 'Pengguna internal tidak ditemukan.');
  const v = validasiStaf(body || {}, id);
  if (body.id_unit !== undefined && body.id_unit !== null && body.id_unit !== ''
    && !(await unitRepo.cariById(Number(body.id_unit)))) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', { id_unit: 'Unit kerja tidak ditemukan.' });
  }
  const yangPakaiEmail = await stafRepo.cariByEmail(v.email);
  if (yangPakaiEmail && yangPakaiEmail.id_pengguna !== id) {
    throw new ApiError(409, 'Email sudah dipakai akun lain.', { email: 'Email sudah terdaftar.' });
  }
  const dipakaiPelapor = await pelaporRepo.cariByEmail(v.email);
  if (dipakaiPelapor) {
    throw new ApiError(409, 'Email sudah dipakai akun lain.', { email: 'Email sudah terdaftar.' });
  }
  const aktifBaru = body.aktif === undefined ? u.aktif : (body.aktif !== false && body.aktif !== 0);
  if (u.id_pengguna === peminta.id_pengguna && (v.peran !== u.peran || aktifBaru === false)) {
    throw new ApiError(409, 'Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.');
  }
  // Jangan sampai sistem kehilangan seluruh admin aktif
  if (u.peran === 'admin' && u.aktif && (v.peran !== 'admin' || aktifBaru === false)) {
    const adminLain = await stafRepo.hitungAdminAktifLain(id);
    if (adminLain === 0) {
      throw new ApiError(409, 'Akun ini satu-satunya administrator aktif. Angkat admin lain terlebih dahulu.');
    }
  }
  const hash = body.kata_sandi ? hashSandi(String(body.kata_sandi)) : null;
  const hasil = await stafRepo.ubahStaf(id, {
    nama: v.nama, email: v.email, peran: v.peran, id_unit: v.id_unit, aktif: aktifBaru, hash,
  });
  return hasil;
}

// ---------- Pengaturan aplikasi (identitas Kepala BPS pada laporan) ----------
async function ambilPengaturan() {
  const p = await pengaturanRepo.semua();
  return {
    kepala_nama: p.kepala_nama || '',
    kepala_nip: p.kepala_nip || '',
  };
}

async function simpanPengaturan(body) {
  const nama = bersihkan(body && body.kepala_nama);
  const nip = bersihkan(body && body.kepala_nip);
  const kesalahan = {};
  if (nama.length < 3 || nama.length > 150) kesalahan.kepala_nama = 'Nama Kepala wajib diisi (3–150 karakter).';
  if (nip && nip.length > 40) kesalahan.kepala_nip = 'NIP maksimal 40 karakter.';
  if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);
  await pengaturanRepo.set('kepala_nama', nama);
  await pengaturanRepo.set('kepala_nip', nip);
  return { pesan: 'Pengaturan laporan disimpan.', kepala_nama: nama, kepala_nip: nip };
}

module.exports = {
  daftarKategori,
  daftarKategoriPublik,
  buatKategori,
  ubahKategori,
  hapusKategori,
  daftarUnit,
  buatUnit,
  ubahUnit,
  hapusUnit,
  daftarPenggunaStaf,
  daftarPelapor,
  buatPengguna,
  ubahPengguna,
  ambilPengaturan,
  simpanPengaturan,
};
