// Rute unduhan lampiran portal publik (milik pelapor)
const router = require('express').Router();
const lc = require('../../controllers/lampiran.controller');
const { authPublik } = require('../../middleware/auth.middleware');

// GET /:id — bytes berkas (dengan pemeriksaan hak akses)
router.get('/:id', authPublik, lc.unduh);

module.exports = router;
