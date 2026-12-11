// Rute pengaduan portal internal (petugas/admin)
const router = require('express').Router();
const c = require('../../controllers/pengaduan.controller');
const { authInternal, requireRole } = require('../../middleware/auth.middleware');
const { tulisInternalLimiter } = require('../../middleware/rateLimit.middleware');
const { uploadDokumentasi, cekMagicDokumentasi } = require('../../middleware/upload.middleware');

router.use(authInternal);

router.get('/', c.daftar);
// POST / — pencatatan manual kanal luar (Tatap Muka / WhatsApp / Email / Surat)
router.post('/', requireRole('petugas', 'admin'), tulisInternalLimiter, uploadDokumentasi, cekMagicDokumentasi, c.buatManual);
router.get('/cari/:no_tiket', c.cariByNo);
router.get('/:id', c.detail);
// POST /:id/tanggapan — balasan / catatan tindak lanjut + dokumentasi (multipart)
router.post('/:id/tanggapan', requireRole('petugas', 'admin'), tulisInternalLimiter, uploadDokumentasi, cekMagicDokumentasi, c.tanggapan);
// PATCH /:id/verifikasi — admin: disposisi (petugas), tolak dengan alasan,
//                         dan/atau sesuaikan urgensi
router.patch('/:id/verifikasi', requireRole('admin'), tulisInternalLimiter, c.verifikasi);
// PATCH /:id/status — petugas: Diproses/Selesai; admin: proses/selesaikan titipan
router.patch('/:id/status', requireRole('petugas', 'admin'), tulisInternalLimiter, c.ubahStatus);
// PATCH /:id/prioritas — admin: ubah tingkat urgensi tiket aktif
router.patch('/:id/prioritas', requireRole('admin'), tulisInternalLimiter, c.ubahPrioritas);
// POST /:id/kembalikan — petugas: titipkan tiket kembali ke admin
router.post('/:id/kembalikan', requireRole('petugas'), tulisInternalLimiter, c.kembalikan);

module.exports = router;
