// Rute API portal internal (petugas/admin)
const router = require('express').Router();
const c = require('../../controllers/auth.controller');
const { authInternal } = require('../../middleware/auth.middleware');
const { loginLimiterInternal } = require('../../middleware/rateLimit.middleware');

router.post('/login', loginLimiterInternal, c.loginStaf);
router.get('/me', authInternal, c.me);

module.exports = router;
