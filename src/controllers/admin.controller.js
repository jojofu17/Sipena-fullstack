// Controller dashboard & laporan (admin)
const svc = require('../services/admin.service');

async function dashboard(req, res, next) {
  try { return res.json({ success: true, data: await svc.dashboard(), message: 'OK' }); }
  catch (err) { return next(err); }
}

async function laporan(req, res, next) {
  try {
    const hasil = await svc.laporan(req.query.dari, req.query.sampai);
    return res.json({ success: true, data: hasil, message: 'OK' });
  } catch (err) { return next(err); }
}

async function exportCsv(req, res, next) {
  try {
    const { csv, dari, sampai } = await svc.exportCsv(req.query.dari, req.query.sampai);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan-sipena-${dari}_${sampai}.csv"`);
    return res.send(csv);
  } catch (err) { return next(err); }
}

async function notifikasi(req, res, next) {
  try { return res.json({ success: true, data: await svc.notifikasi(req.user), message: 'OK' }); }
  catch (err) { return next(err); }
}

module.exports = { dashboard, laporan, exportCsv, notifikasi };
