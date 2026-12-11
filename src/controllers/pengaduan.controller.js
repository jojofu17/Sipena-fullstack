// Controller pengaduan (tipis — logika ada di service)
const svc = require('../services/pengaduan.service');

async function daftar(req, res, next) {
  try {
    const hasil = await svc.daftarPengaduan(req.user, req.query);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function buat(req, res, next) {
  try {
    const hasil = await svc.buatPengaduan(req.user, req.body || {}, req.files || []);
    return res.status(201).json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function buatManual(req, res, next) {
  try {
    const hasil = await svc.buatTiketManual(req.user, req.body || {}, req.files || []);
    return res.status(201).json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function cariByNo(req, res, next) {
  try {
    const hasil = await svc.cariByNoTiket(req.params.no_tiket, req.user);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function detail(req, res, next) {
  try {
    const hasil = await svc.detailPengaduan(req.params.id, req.user);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function tanggapan(req, res, next) {
  try {
    const hasil = await svc.tambahTanggapan(req.user, req.params.id, req.body || {}, req.files || []);
    return res.status(201).json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function verifikasi(req, res, next) {
  try {
    const hasil = await svc.verifikasi(req.user, req.params.id, req.body || {});
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function ubahStatus(req, res, next) {
  try {
    const hasil = await svc.ubahStatus(req.user, req.params.id, req.body && req.body.status);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function ubahPrioritas(req, res, next) {
  try {
    const hasil = await svc.ubahPrioritas(req.user, req.params.id, req.body && req.body.prioritas);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function kembalikan(req, res, next) {
  try {
    const hasil = await svc.kembalikanKeAdmin(req.user, req.params.id, req.body || {});
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function notifikasi(req, res, next) {
  try {
    const hasil = await svc.notifikasiPelapor(req.user);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

module.exports = { daftar, buat, buatManual, cariByNo, detail, tanggapan, verifikasi, ubahStatus, ubahPrioritas, kembalikan, notifikasi };
