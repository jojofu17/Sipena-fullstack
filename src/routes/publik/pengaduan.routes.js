// Rute pengaduan portal publik (pelapor)
const router = require('express').Router();
const c = require('../../controllers/pengaduan.controller');
const { authPublik, requireRole } = require('../../middleware/auth.middleware');
const { pengaduanLimiter, tanggapanLimiter } = require('../../middleware/rateLimit.middleware');
const {
  uploadBuktiPelapor, cekMagicBukti, tolakMultipart,
} = require('../../middleware/upload.middleware');

router.use(authPublik, requireRole('pelapor'));

// POST / — buat tiket (multipart: id_kategori, prioritas, kronologi, files wajib)
router.post('/', pengaduanLimiter, uploadBuktiPelapor, cekMagicBukti, c.buat);
router.get('/', c.daftar);
// GET /notifikasi — lonceng pelapor: tanggapan staf terbaru (polling 15 dtk).
// Wajib dideklarasikan SEBELUM /:id agar tidak tertangkap sebagai id.
router.get('/notifikasi', c.notifikasi);
router.get('/cari/:no_tiket', c.cariByNo);
router.get('/:id', c.detail);
// POST /:id/tanggapan — balasan pelapor (JSON, tanpa lampiran)
router.post('/:id/tanggapan', tanggapanLimiter, tolakMultipart, c.tanggapan);

module.exports = router;
