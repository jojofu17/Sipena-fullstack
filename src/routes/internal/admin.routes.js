// Rute admin portal internal: dashboard, laporan, data master, pengguna
const router = require('express').Router();
const a = require('../../controllers/admin.controller');
const m = require('../../controllers/master.controller');
const wc = require('../../controllers/wbs.controller');
const lc = require('../../controllers/lampiran.controller');
const { authInternal, requireRole } = require('../../middleware/auth.middleware');

router.use(authInternal);

// Lampiran internal (dokumentasi tindak lanjut, bukti tiket)
router.get('/lampiran/:id', lc.unduh);

// Data tiket kategori kanal WBS (tampil juga di Daftar Pengaduan) — admin
router.get('/wbs', requireRole('admin'), wc.rekap);

// Dashboard & laporan — hanya administrator
router.get('/dashboard', requireRole('admin'), a.dashboard);
// Notifikasi lonceng: admin (tiket baru/titipan/balasan) + petugas (disposisi/balasan unit)
router.get('/notifikasi', requireRole('admin', 'petugas'), a.notifikasi);
router.get('/laporan', requireRole('admin'), a.laporan);
router.get('/laporan/export.csv', requireRole('admin'), a.exportCsv);

// Data master
router.get('/kategori', m.daftarKategori);
router.post('/kategori', requireRole('admin'), m.buatKategori);
router.put('/kategori/:id', requireRole('admin'), m.ubahKategori);
router.delete('/kategori/:id', requireRole('admin'), m.hapusKategori);

router.get('/unit-kerja', m.daftarUnit);
router.post('/unit-kerja', requireRole('admin'), m.buatUnit);
router.put('/unit-kerja/:id', requireRole('admin'), m.ubahUnit);
router.delete('/unit-kerja/:id', requireRole('admin'), m.hapusUnit);

// Pengaturan aplikasi (identitas Kepala BPS pada laporan cetak)
router.get('/pengaturan', requireRole('admin'), m.ambilPengaturan);
router.put('/pengaturan', requireRole('admin'), m.simpanPengaturan);

// Pengguna staf (petugas/admin) — hanya administrator
router.get('/pengguna', requireRole('admin'), m.daftarPengguna);
// Biodata pelapor — HANYA administrator (petugas: 403 "tidak berhak")
router.get('/pengguna/pelapor', requireRole('admin'), m.daftarPelapor);
router.post('/pengguna', requireRole('admin'), m.buatPengguna);
router.put('/pengguna/:id', requireRole('admin'), m.ubahPengguna);

module.exports = router;
