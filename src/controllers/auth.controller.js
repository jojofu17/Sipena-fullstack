// Controller autentikasi portal (tipis — logika ada di service)
const svc = require('../services/auth.service');

async function login(req, res, next) {
  try {
    const hasil = await svc.loginPelapor(req.body.email, req.body.kata_sandi);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function loginStaf(req, res, next) {
  try {
    const hasil = await svc.loginStaf(req.body.email, req.body.kata_sandi, req.ip);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function register(req, res, next) {
  try {
    const hasil = await svc.register(req.body);
    return res.status(201).json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function me(req, res, next) {
  try {
    const profil = await svc.me(req.user);
    return res.json({ success: true, data: profil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function lupaSandi(req, res, next) {
  try {
    const hasil = await svc.lupaSandi(req.body.email);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function resetSandi(req, res, next) {
  try {
    const hasil = await svc.resetSandi(req.body.token, req.body.kata_sandi);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

// Info mode demo (tanpa data sensitif)
function infoDemo(req, res) {
  return res.json({
    success: true,
    data: {
      demo: require('../config/env').NODE_ENV !== 'production',
    },
    message: 'OK',
  });
}

async function simpanBiodata(req, res, next) {
  try {
    const hasil = await svc.simpanBiodata(req.user, req.body);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

module.exports = {
  login,
  loginStaf,
  register,
  me,
  lupaSandi,
  resetSandi,
  infoDemo,
  simpanBiodata,
};
