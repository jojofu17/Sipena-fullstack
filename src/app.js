// ============================================================
// Konfigurasi aplikasi Express — SATU server, dua portal:
//   /              -> frontend-publik  + API /api
//   /internal/     -> frontend-internal + API /internal-api
// Keamanan: helmet CSP, CORS per portal, RBAC per rute, rate limit,
// transaksi DB, verifikasi magic bytes, hash token JWT per portal.
// ============================================================
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/error.middleware');

function buatApp() {
  const PRODUKSI = env.NODE_ENV === 'production';
  const app = express();
  // TRUST_PROXY=angka hop → req.ip dari X-Forwarded-For (dipakai rate limit);
  // false (bawaan) = tanpa proxy: XFF dibuang supaya tidak bisa dipalsukan.
  app.set('trust proxy', env.TRUST_PROXY);

  // Header keamanan (helmet). Chart.js & Lucide disajikan LOKAL (vendor/).
  // script-src TANPA 'unsafe-inline': seluruh skrip berupa berkas eksternal.
  // CSP_UPGRADE_HTTP=false melepas direktif upgrade-insecure-requests bawaan
  // helmet (untuk penempatan intranet murni HTTP tanpa TLS).
  const arahanCsp = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
    fontSrc: ["'self'", 'fonts.gstatic.com', 'data:'],
    imgSrc: ["'self'", 'data:', 'blob:'],
    mediaSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
  };
  if (!env.CSP_UPGRADE_HTTP) arahanCsp.upgradeInsecureRequests = null;
  app.use(helmet({
    contentSecurityPolicy: {
      directives: arahanCsp,
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: PRODUKSI ? { maxAge: 15552000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
    frameguard: false,
  }));
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // Portal internal tidak boleh diindeks mesin pencari
    if (req.path.startsWith('/internal')) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return next();
  });

  // CORS: same-origin selalu boleh; origin "null" (file://) & daftar tambahan
  // diizinkan pada mode non-produksi (kegunaan demo).
  const originsOk = (origin) => {
    if (!origin) return true;
    if (env.CORS_ORIGINS_TAMBAHAN.includes(origin)) return true;
    if (!PRODUKSI && origin === 'null') return true;
    return origin === env.APP_URL
      || origin === `http://localhost:${env.PORT}`
      || origin === `http://127.0.0.1:${env.PORT}`;
  };
  app.use(cors({ origin: (origin, cb) => cb(null, originsOk(origin)) }));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Kompresi gzip (modul opsional — bila tidak terpasang, lewati)
  try {
    // eslint-disable-next-line global-require
    app.use(require('compression')({ threshold: 1024 }));
  } catch (e) { /* tanpa kompresi */ }

  // Health check (memeriksa koneksi basis data, tanpa detail internal)
  app.get('/healthz', async (req, res) => {
    try {
      // eslint-disable-next-line global-require
      const db = require('./config/db');
      await db.query('SELECT 1');
      return res.status(200).json({ success: true, data: { status: 'ok' } });
    } catch (err) {
      return res.status(503).json({ success: false, data: { status: 'error' } });
    }
  });

  // ---------- API kedua portal ----------
  app.use('/api/auth', require('./routes/publik/auth.routes'));
  app.use('/api/pengaduan', require('./routes/publik/pengaduan.routes'));
  app.use('/api/lampiran', require('./routes/publik/lampiran.routes'));
  app.use('/api', require('./routes/publik/master.routes'));

  app.use('/internal-api/auth', require('./routes/internal/auth.routes'));
  app.use('/internal-api/pengaduan', require('./routes/internal/pengaduan.routes'));
  app.use('/internal-api', require('./routes/internal/admin.routes'));

  // ---------- Portal internal (frontend + redirect /internal) ----------
  app.get('/internal', (req, res) => res.redirect('/internal/login.html'));
  app.use('/internal', express.static(path.join(__dirname, '..', 'frontend-internal'), {
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) { res.setHeader('Cache-Control', 'no-store'); return; }
      const vendor = filePath.includes(`${path.sep}vendor${path.sep}`);
      const font = /\.(woff2?|ttf)$/i.test(filePath);
      if (vendor || font) res.setHeader('Cache-Control', 'public, max-age=604800');
      else if (/\.(css|js|svg|png|jpe?g|webp|ico)$/i.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=3600');
    },
  }));

  // ---------- Portal publik ----------
  app.use(express.static(path.join(__dirname, '..', 'frontend-publik'), {
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) { res.setHeader('Cache-Control', 'no-store'); return; }
      const vendor = filePath.includes(`${path.sep}vendor${path.sep}`);
      const font = /\.(woff2?|ttf)$/i.test(filePath);
      if (vendor || font) res.setHeader('Cache-Control', 'public, max-age=604800');
      else if (/\.(css|js|svg|png|jpe?g|webp|ico)$/i.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=3600');
    },
  }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = buatApp;
