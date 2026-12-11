// Penanganan error terpusat — format respons { success, data, message }
// konsisten dengan yang dibaca frontend (ApiError 401/403/404/409/422).
const { ApiError } = require('../utils/errors');

function notFound(req, res, next) {
  if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/internal-api')) {
    return res.status(404).json({ success: false, data: null, message: 'Endpoint tidak ditemukan.' });
  }
  return res.status(404).sendFile('404.html', { root: require('path').join(__dirname, '..', '..', 'frontend-publik') },
    (err) => {
      if (err) res.status(404).send('Halaman tidak ditemukan.');
    });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ success: false, data: err.data, message: err.message });
  }
  // Body JSON rusak / terlalu besar (express.json)
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, data: null, message: 'Format JSON pada permintaan tidak valid.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, data: null, message: 'Ukuran permintaan terlalu besar.' });
  }
  // Error dari middleware lain yang membawa status (mis. fileFilter multer)
  if (err && err.status && err.expose !== false) {
    return res.status(err.status).json({ success: false, data: null, message: err.message });
  }
  // Duplikat kunci unik (email/no_tiket/nama kategori) -> 409 ramah
  if (err && err.code === '23505') {
    return res.status(409).json({ success: false, data: null, message: 'Data sudah dipakai (duplikat).' });
  }
  console.error('[ERROR]', err.status || '', err.message, err.stack ? err.stack.split('\n')[1] : '');
  return res.status(500).json({ success: false, data: null, message: 'Terjadi kesalahan pada server.' });
}

module.exports = { notFound, errorHandler };
