// Rute API portal publik (pelapor)
const router = require('express').Router();
const c = require('../../controllers/auth.controller');
const { authPublik } = require('../../middleware/auth.middleware');
const {
  loginLimiterPublik, registerLimiter, lupaSandiLimiter,
  resetSandiLimiter, verifikasiLimiter,
} = require('../../middleware/rateLimit.middleware');

router.post('/login', loginLimiterPublik, c.login);
router.post('/register', registerLimiter, c.register);
router.post('/forgot-password', lupaSandiLimiter, c.lupaSandi);
router.post('/reset-password', resetSandiLimiter, c.resetSandi);
// Info mode demo (tanpa data sensitif)
router.get('/demo-flag', c.infoDemo);
router.get('/me', authPublik, c.me);
router.put('/biodata', authPublik, verifikasiLimiter, c.simpanBiodata);

module.exports = router;
