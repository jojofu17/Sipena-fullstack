// ============================================================
// Layanan WBS: kategori ke-4 di form pelapor adalah kanal tautan.
// Saat kategori WBS dipilih, form menampilkan tautan WBS pusat + konfirmasi
// "sudah membuka" dan tombol kirim; tiket yang terkirim menjadi rekap
// internal (tanpa kronologi/urgensi/bukti dari pelapor).
// ============================================================
const wbsRepo = require('../repositories/wbs.repository');

const TAUTAN_WBS = 'https://pengaduan.web.bps.go.id/wbs/beranda';

async function rekap() {
  const baris = await wbsRepo.rekap();
  const daftar = baris
    .map((b) => ({
      id_pengaduan: b.id_pengaduan,
      no_tiket: b.no_tiket,
      status: b.status,
      nama: b.nama,
      email: b.email,
      sudah_konfirmasi: !!b.waktu_konfirmasi,
      waktu_dibuat: b.waktu_dibuat,
      waktu_konfirmasi: b.waktu_konfirmasi || null,
    }))
    .sort((a, b) => new Date(b.waktu_dibuat) - new Date(a.waktu_dibuat));
  const sudah = daftar.filter((d) => d.sudah_konfirmasi).length;
  return {
    tautan: TAUTAN_WBS,
    total_laporan: daftar.length,
    sudah_konfirmasi: sudah,
    belum_konfirmasi: daftar.length - sudah,
    daftar,
  };
}

module.exports = { TAUTAN_WBS, rekap };
