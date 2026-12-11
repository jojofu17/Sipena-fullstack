// Controller WBS: rekap tiket kategori kanal WBS (khusus administrator).
const svc = require('../services/wbs.service');

async function rekap(req, res, next) {
  try { return res.json({ success: true, data: await svc.rekap(), message: 'OK' }); }
  catch (err) { return next(err); }
}

module.exports = { rekap };
