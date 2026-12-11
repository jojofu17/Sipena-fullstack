// Autentikasi JWT per portal: rahasia + audience TERPISAH (publik/internal).
// Token portal publik ditolak di API internal dan sebaliknya.
// v8: portal publik memuat profil dari tabel pelapor; portal internal dari
// tabel staf (petugas/admin). Kedua repo memetakan id-nya ke alias
// id_pengguna sehingga bentuk req.user tidak berubah bagi layanan.
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ApiError } = require('../utils/errors');

const KONFIG_PORTAL = {
  publik: { rahasia: env.JWT_SECRET_PUBLIK, audience: 'publik', expires: env.JWT_EXPIRES_PUBLIK },
  internal: { rahasia: env.JWT_SECRET_INTERNAL, audience: 'internal', expires: env.JWT_EXPIRES_INTERNAL },
};

function buatTokenJwt(pengguna, portal) {
  const k = KONFIG_PORTAL[portal];
  const tv = pengguna.sandi_diubah_pada ? new Date(pengguna.sandi_diubah_pada).getTime() : 0;
  return jwt.sign({ id: pengguna.id_pengguna, peran: pengguna.peran, tv }, k.rahasia,
    { expiresIn: k.expires, audience: k.audience });
}

// Middleware verifikasi token + muat profil pengguna (dari DB agar aktif/peran selalu segar)
function buatAuth(portal) {
  const k = KONFIG_PORTAL[portal];
  const pelaporRepo = require('../repositories/pelapor.repository');
  const stafRepo = require('../repositories/staf.repository');
  return async function auth(req, res, next) {
    try {
      const kepala = String(req.headers.authorization || '');
      if (!kepala.startsWith('Bearer ')) {
        throw new ApiError(401, 'Sesi tidak ditemukan. Silakan masuk kembali.');
      }
      let payload;
      try {
        payload = jwt.verify(kepala.slice(7), k.rahasia, { audience: k.audience });
      } catch (e) {
        throw new ApiError(401, 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.');
      }
      let user;
      if (portal === 'publik') {
        user = await pelaporRepo.cariById(Number(payload.id));
      } else {
        user = await stafRepo.cariById(Number(payload.id));
      }
      if (!user || !user.aktif) {
        throw new ApiError(401, 'Sesi tidak valid. Silakan masuk kembali.');
      }
      // Token yang terbit sebelum kata sandi diubah otomatis dicabut
      const tvSekarang = user.sandi_diubah_pada ? new Date(user.sandi_diubah_pada).getTime() : 0;
      const tvToken = Number(payload.tv) || 0;
      if (tvToken !== tvSekarang) {
        throw new ApiError(401, 'Sesi Anda berakhir karena kata sandi telah diubah. Silakan masuk kembali.');
      }
      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

const authPublik = buatAuth('publik');
const authInternal = buatAuth('internal');

// Pembatasan peran (RBAC)
function requireRole(...peran) {
  return (req, res, next) => {
    if (!req.user || !peran.includes(req.user.peran)) {
      return next(new ApiError(403, 'Anda tidak berhak mengakses fitur ini.'));
    }
    return next();
  };
}

module.exports = { buatTokenJwt, authPublik, authInternal, requireRole };
