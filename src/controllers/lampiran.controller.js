// Controller unduhan lampiran — GET /lampiran/:id mengembalikan BYTES berkas.
// Hak akses diperiksa (pemilik tiket / petugas unitnya / admin), selalu
// dengan Authorization header — tautan tanpa token ditolak.
const lampiranRepo = require('../repositories/lampiran.repository');
const pengaduanRepo = require('../repositories/pengaduan.repository');
const { ApiError } = require('../utils/errors');
const fs = require('fs/promises');
const path = require('path');

function bolehAkses(p, user) {
  if (user.peran === 'admin') return true;
  if (user.peran === 'pelapor') return p.id_pelapor === user.id_pengguna;
  return p.id_unit === user.id_unit || p.id_petugas === user.id_pengguna;
}

async function unduh(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Lampiran tidak ditemukan.');
    const l = await lampiranRepo.cariById(id);
    if (!l) throw new ApiError(404, 'Lampiran tidak ditemukan.');
    const p = await pengaduanRepo.cariById(l.id_pengaduan);
    if (!p || !bolehAkses(p, req.user)) {
      throw new ApiError(403, 'Anda tidak berhak mengunduh lampiran ini.');
    }
    let bytes = null;
    try {
      bytes = await fs.readFile(path.join(require('../config/env').UPLOAD_DIR, l.lokasi_berkas));
    } catch (e) {
      bytes = null;
    }
    if (!bytes) {
      // Berkas fisik tidak ada (mis. dibersihkan): beri keterangan teks
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(`${l.nama_berkas}\n\nBerkas fisik tidak tersedia di server.\n(Ukuran asli: ${l.ukuran} byte, jenis: ${l.jenis})\n`);
    }
    res.setHeader('Content-Type', l.jenis || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(l.nama_berkas)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(bytes);
  } catch (err) { return next(err); }
}

module.exports = { unduh };
