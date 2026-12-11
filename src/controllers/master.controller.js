// Controller data master (kategori / unit kerja / pengguna)
const svc = require('../services/master.service');

async function daftarKategori(req, res, next) {
  try { return res.json({ success: true, data: await svc.daftarKategori(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function daftarKategoriPublik(req, res, next) {
  try { return res.json({ success: true, data: await svc.daftarKategoriPublik(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function buatKategori(req, res, next) {
  try { return res.status(201).json({ success: true, data: await svc.buatKategori(req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function ubahKategori(req, res, next) {
  try { return res.json({ success: true, data: await svc.ubahKategori(req.params.id, req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function hapusKategori(req, res, next) {
  try { return res.json({ success: true, data: await svc.hapusKategori(req.params.id), message: 'OK' }); }
  catch (err) { return next(err); }
}

async function daftarUnit(req, res, next) {
  try { return res.json({ success: true, data: await svc.daftarUnit(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function buatUnit(req, res, next) {
  try { return res.status(201).json({ success: true, data: await svc.buatUnit(req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function ubahUnit(req, res, next) {
  try { return res.json({ success: true, data: await svc.ubahUnit(req.params.id, req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function hapusUnit(req, res, next) {
  try { return res.json({ success: true, data: await svc.hapusUnit(req.params.id), message: 'OK' }); }
  catch (err) { return next(err); }
}

async function daftarPengguna(req, res, next) {
  try { return res.json({ success: true, data: await svc.daftarPenggunaStaf(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function daftarPelapor(req, res, next) {
  try { return res.json({ success: true, data: await svc.daftarPelapor(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function buatPengguna(req, res, next) {
  try { return res.status(201).json({ success: true, data: await svc.buatPengguna(req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function ubahPengguna(req, res, next) {
  try { return res.json({ success: true, data: await svc.ubahPengguna(req.params.id, req.body, req.user), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function ambilPengaturan(req, res, next) {
  try { return res.json({ success: true, data: await svc.ambilPengaturan(), message: 'OK' }); }
  catch (err) { return next(err); }
}
async function simpanPengaturan(req, res, next) {
  try { return res.json({ success: true, data: await svc.simpanPengaturan(req.body), message: 'OK' }); }
  catch (err) { return next(err); }
}

module.exports = {
  daftarKategori, daftarKategoriPublik, buatKategori, ubahKategori, hapusKategori,
  daftarUnit, buatUnit, ubahUnit, hapusUnit,
  daftarPengguna, daftarPelapor, buatPengguna, ubahPengguna,
  ambilPengaturan, simpanPengaturan,
};
