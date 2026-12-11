// Rute master portal publik: kategori untuk form buat pengaduan
const router = require('express').Router();
const m = require('../../controllers/master.controller');
const { authPublik } = require('../../middleware/auth.middleware');

// Hanya kategori yang tampil untuk pelapor
router.get('/kategori', authPublik, m.daftarKategoriPublik);

module.exports = router;
