// Upload lampiran dengan BATAS PER JALUR (dua profil):
//  1) uploadBuktiPelapor  — bukti tiket pelapor (POST /api/pengaduan):
//     HANYA JPG/PNG/PDF, maks 5 MB/berkas, maks 3 berkas. Video DITOLAK oleh
//     fileFilter multer SEBELUM berkas ditulis ke disk (bukan setelahnya).
//  2) uploadDokumentasi   — dokumentasi tindak lanjut petugas/admin
//     (POST /internal-api/pengaduan/:id/tanggapan): JPG/PNG/PDF/MP4/WebM;
//     gambar/PDF maks 5 MB, video maks 25 MB.
// Balasan pelapor (POST /api/pengaduan/:id/tanggapan, portal publik) TIDAK
// menerima lampiran sama sekali — gunakan middleware tolakMultipart.
//
// Nama berkas pada disk dibuat acak (crypto); folder uploads berada di luar
// folder publik frontend sehingga hanya bisa diunduh lewat endpoint API.
// Setelah multer menulis berkas, middleware cekMagic* memverifikasi TANDA
// TANGAN (magic bytes) isi berkas — MIME/ekstensi bisa dipalsukan, isi berkas
// tidak. Pada SEMUA penolakan, berkas yang sudah tertulis DIHAPUS
// (hapusBerkasAman) sehingga tidak ada berkas yatim.
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs/promises');
const env = require('../config/env');
const { ApiError } = require('../utils/errors');

const MB = 1024 * 1024;
const MAKS_UKURAN = 5 * MB;  // gambar/PDF (kedua jalur)
const MAKS_VIDEO = 25 * MB;  // video dokumentasi tindak lanjut saja
const MAKS_BERKAS = 3;

// ---------- Profil per jalur ----------
const PROFIL = {
  bukti: {
    mime: { 'image/jpeg': true, 'image/png': true, 'application/pdf': true },
    ekstensi: ['.jpg', '.jpeg', '.png', '.pdf'],
    // batas ukuran per jenis NYATA (dipakai cekMagic setelah verifikasi magic bytes)
    batas: { 'image/jpeg': MAKS_UKURAN, 'image/png': MAKS_UKURAN, 'application/pdf': MAKS_UKURAN },
    batasMulter: MAKS_UKURAN,
    jumlah: MAKS_BERKAS,
    pesanJenis: 'Bukti pengaduan hanya boleh JPG, PNG, atau PDF (maks 5 MB per berkas, maks 3 berkas). Video tidak diterima pada jalur ini.',
    pesanUkuran: 'Ukuran berkas bukti melebihi 5 MB.',
    pesanJumlah: `Maksimal ${MAKS_BERKAS} berkas bukti.`,
    labelUkuran: '5 MB (gambar/PDF)',
  },
  dokumentasi: {
    mime: {
      'image/jpeg': true, 'image/png': true, 'application/pdf': true,
      'video/mp4': true, 'video/webm': true,
    },
    ekstensi: ['.jpg', '.jpeg', '.png', '.pdf', '.mp4', '.webm'],
    batas: {
      'image/jpeg': MAKS_UKURAN, 'image/png': MAKS_UKURAN, 'application/pdf': MAKS_UKURAN,
      'video/mp4': MAKS_VIDEO, 'video/webm': MAKS_VIDEO,
    },
    batasMulter: MAKS_VIDEO,
    jumlah: MAKS_BERKAS,
    pesanJenis: 'Dokumentasi hanya boleh JPG, PNG, PDF, MP4, atau WebM.',
    pesanUkuran: 'Ukuran berkas melebihi batas (gambar/PDF 5 MB, video 25 MB).',
    pesanJumlah: `Maksimal ${MAKS_BERKAS} berkas dokumentasi.`,
    labelUkuran: '5 MB (gambar/PDF) atau 25 MB (video)',
  },
};

fs.mkdir(env.UPLOAD_DIR, { recursive: true }).catch(() => {});

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.UPLOAD_DIR),
  // Nama acak agar nama asli pengguna tidak pernah tersimpan di disk.
  // Setiap berkas yang MULAI tertulis dicatat di req._berkasUnggah sehingga
  // pembungkus middleware dapat menghapusnya bila permintaan gagal di tengah
  // jalan (fileFilter menolak berkas berikutnya, dsb.).
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const nama = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    if (!Array.isArray(req._berkasUnggah)) req._berkasUnggah = [];
    req._berkasUnggah.push(path.join(env.UPLOAD_DIR, nama));
    cb(null, nama);
  },
});

// ---------- Pabrik middleware per profil ----------
function buatMiddlewareUpload(namaProfil) {
  const profil = PROFIL[namaProfil];

  // Cek ganda pertama: MIME type DAN ekstensi — ditolak SEBELUM ditulis ke disk.
  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!profil.mime[file.mimetype] || !profil.ekstensi.includes(ext)) {
      const err = new Error(profil.pesanJenis);
      err.status = 422; // ditandai agar penerus meneruskannya apa adanya
      return cb(err);
    }
    return cb(null, true);
  };

  const multerMw = multer({
    storage,
    fileFilter,
    limits: { fileSize: profil.batasMulter, files: profil.jumlah },
  }).array('files', profil.jumlah);

  return (req, res, next) => {
    multerMw(req, res, (err) => {
      // Berapa pun berkas yang sempat tertulis sebelum gagal -> dihapus semua.
      if (err) {
        const tertulis = Array.isArray(req._berkasUnggah) ? req._berkasUnggah : [];
        // asinkron "api" — respons tetap dikirim setelah permintaan ini
        // (penghapusan berjalan sendiri; kegagalan hapus diabaikan).
        Promise.all(tertulis.map((p) => fs.unlink(p).catch(() => {})));
        if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(422, profil.pesanUkuran));
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(new ApiError(422, profil.pesanJumlah));
        }
        return next(err); // termasuk error bertanda 422 dari fileFilter
      }
      return next();
    });
  };
}

const uploadBuktiPelapor = buatMiddlewareUpload('bukti');
const uploadDokumentasi = buatMiddlewareUpload('dokumentasi');

// ---------- Verifikasi magic bytes ----------
// Kembalikan jenis nyata berkas dari tanda tangan byte, atau null bila tak dikenali.
async function jenisNyata(lokasi) {
  const handle = await fs.open(lokasi, 'r');
  try {
    const { buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    const hex = buffer.subarray(0, 8).toString('hex');
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';          // JPEG
    if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';                                       // PNG
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';                // PDF
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';                       // MP4
    if (hex.startsWith('1a45dfa3')) return 'video/webm';                                              // WebM
    return null;
  } finally {
    await handle.close();
  }
}

// Hapus berkas-berkas unggahan (pencegahan berkas yatim saat validasi gagal)
async function hapusBerkasAman(files = []) {
  await Promise.all(files.map((f) => fs.unlink(f.path).catch(() => {})));
}

// Middleware pemeriksaan isi per profil: jenis nyata (magic bytes) harus
// termasuk profil, ukuran ≤ batas jenis pada profil. Bila ada satu saja
// berkas bermasalah, SEMUA berkas unggahan dihapus.
function buatCekMagic(namaProfil) {
  const profil = PROFIL[namaProfil];
  return async function cekMagicBerkas(req, res, next) {
    const files = req.files || [];
    if (!files.length) return next();
    try {
      // eslint-disable-next-line no-restricted-syntax
      for (const f of files) {
        // eslint-disable-next-line no-await-in-loop
        const nyata = await jenisNyata(f.path);
        if (!nyata || !profil.mime[nyata] || nyata !== f.mimetype) {
          await hapusBerkasAman(files);
          return next(new ApiError(422, `Isi berkas "${f.originalname}" tidak cocok dengan format yang diizinkan pada jalur ini. Unggahan ditolak.`));
        }
        const batas = profil.batas[nyata];
        if (f.size > batas) {
          await hapusBerkasAman(files);
          return next(new ApiError(422, `Ukuran "${f.originalname}" melebihi ${profil.labelUkuran}.`));
        }
      }
      return next();
    } catch (err) {
      await hapusBerkasAman(files);
      return next(new ApiError(500, 'Gagal memeriksa berkas unggahan.'));
    }
  };
}

const cekMagicBukti = buatCekMagic('bukti');
const cekMagicDokumentasi = buatCekMagic('dokumentasi');

// Tolak permintaan multipart SEBELUM apapun diproses — dipakai pada jalur
// balasan pelapor yang TIDAK menerima lampiran sama sekali.
function tolakMultipart(req, res, next) {
  const tipe = String(req.headers['content-type'] || '').toLowerCase();
  if (tipe.startsWith('multipart/form-data')) {
    return next(new ApiError(422, 'Balasan tidak menerima lampiran. Kirim balasan tanpa berkas.'));
  }
  return next();
}

module.exports = {
  uploadBuktiPelapor,
  cekMagicBukti,
  uploadDokumentasi,
  cekMagicDokumentasi,
  tolakMultipart,
  hapusBerkasAman,
  jenisNyata,
  MAKS_UKURAN,
  MAKS_VIDEO,
  MAKS_BERKAS,
};
