// ============================================================
// Dashboard & laporan (Administrator):
//   - Dashboard: total, per status/prioritas/kanal/kategori, rata hari
//     selesai, tiket lewat SLA verifikasi, konstanta SLA SOP.
//   - Laporan periode: daftar tiket + rekap, dan ekspor CSV (BOM + ';').
// ============================================================
const { query } = require('../config/db');
const { ApiError } = require('../utils/errors');
const pengaturanRepo = require('../repositories/pengaturan.repository');
const tanggapanRepo = require('../repositories/tanggapan.repository');
const { hitungHariKerja } = require('../utils/hariKerja');

const KANAL = ['Portal Online', 'Tatap Muka', 'WhatsApp', 'Email', 'Surat'];
const SLA_VERIFIKASI_HARI = 3;
const SLA_TINDAK_HARI = 5;
// Penutupan otomatis (hari kerja) setelah tanggapan staf terakhir
const AUTO_SELESAI_TINDAK_HARI = 3;
const AUTO_SELESAI_BALASAN_HARI = 5;

const HARI_MS = 86400000;

// Tanggal kalender zona Asia/Jakarta (bukan UTC) — dipakai periode laporan & CSV
const FORMAT_TANGGAL = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});
const tanggalJakarta = (d) => FORMAT_TANGGAL.format(d || new Date());

async function dashboard() {
  const [
    statusRows, prioritasRows, kanalRows, kategoriRows,
    totalRows, selesaiRows, terlambatRows,
  ] = await Promise.all([
    query('SELECT p.status, COUNT(*)::int AS jumlah FROM pengaduan p GROUP BY p.status'),
    query('SELECT p.prioritas, COUNT(*)::int AS jumlah FROM pengaduan p GROUP BY p.prioritas'),
    query('SELECT p.kanal::text AS kanal, COUNT(*)::int AS jumlah FROM pengaduan p GROUP BY p.kanal::text'),
    query(`SELECT k.nama_kategori, u.nama_unit, COUNT(*)::int AS jumlah
           FROM pengaduan p
           JOIN kategori k ON k.id_kategori = p.id_kategori
           JOIN unit_kerja u ON u.id_unit = k.id_unit
           GROUP BY k.nama_kategori, u.nama_unit`),
    query('SELECT COUNT(*)::int AS jumlah FROM pengaduan'),
    query("SELECT p.waktu_dibuat, p.waktu_selesai FROM pengaduan p WHERE p.status = 'Selesai' AND p.waktu_selesai IS NOT NULL"),
    // Kandidat lewat SLA verifikasi dihitung dalam hari kerja (Senin–Jumat)
    query("SELECT p.waktu_dibuat FROM pengaduan p WHERE p.status = 'Baru'"),
  ]);

  const perStatus = statusRows.rows
    .map((r) => ({ status: r.status, jumlah: r.jumlah }))
    .filter((x) => x.jumlah > 0)
    .sort((a, b) => a.status.localeCompare(b.status));

  const petaPrioritas = new Map();
  prioritasRows.rows.forEach((r) => {
    const kunci = r.prioritas || 'Belum diverifikasi';
    petaPrioritas.set(kunci, (petaPrioritas.get(kunci) || 0) + r.jumlah);
  });
  const perPrioritas = Array.from(petaPrioritas.entries())
    .map(([prioritas, jumlah]) => ({ prioritas, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah);

  const petaKanal = new Map();
  kanalRows.rows.forEach((r) => {
    const kunci = r.kanal || 'Portal Online';
    petaKanal.set(kunci, (petaKanal.get(kunci) || 0) + r.jumlah);
  });
  const perKanal = KANAL
    .map((kanal) => ({ kanal, jumlah: petaKanal.get(kanal) || 0 }))
    .filter((x) => x.jumlah > 0)
    .sort((a, b) => b.jumlah - a.jumlah);

  const perKategori = kategoriRows.rows
    .map((r) => ({ nama_kategori: r.nama_kategori, nama_unit: r.nama_unit, jumlah: r.jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah || a.nama_kategori.localeCompare(b.nama_kategori));

  const selesai = selesaiRows.rows;
  const rata = selesai.length
    ? Math.round((selesai.reduce((a, p) => a + (new Date(p.waktu_selesai) - new Date(p.waktu_dibuat)) / HARI_MS, 0)
      / selesai.length) * 10) / 10
    : 0;

  return {
    total: totalRows.rows[0].jumlah,
    per_status: perStatus,
    per_prioritas: perPrioritas,
    per_kanal: perKanal,
    per_kategori: perKategori,
    rata_hari_selesai: rata,
    terlambat_verifikasi: terlambatRows.rows
      .filter((r) => hitungHariKerja(r.waktu_dibuat, new Date()) > SLA_VERIFIKASI_HARI).length,
    sla_sop: {
      verifikasi_hari: SLA_VERIFIKASI_HARI,
      tindak_lanjut_hari: SLA_TINDAK_HARI,
      auto_selesai_tindak_hari: AUTO_SELESAI_TINDAK_HARI,
      auto_selesai_balasan_hari: AUTO_SELESAI_BALASAN_HARI,
    },
  };
}

// ---------- Laporan periode ----------
function validasiPeriode(dari, sampai) {
  const d = dari && /^\d{4}-\d{2}-\d{2}$/.test(dari)
    ? dari
    : tanggalJakarta(new Date(Date.now() - 30 * HARI_MS));
  const s = sampai && /^\d{4}-\d{2}-\d{2}$/.test(sampai) ? sampai : tanggalJakarta(new Date());
  if (d > s) throw new ApiError(422, 'Tanggal "dari" tidak boleh lebih besar dari "sampai".');
  return { dari: d, sampai: s };
}

async function laporanItems(dari, sampai) {
  const { rows } = await query(`
    SELECT p.id_pengaduan, p.no_tiket, p.status, p.prioritas, p.kanal,
           p.no_hp_pelapor, p.waktu_dibuat, p.waktu_selesai,
           k.nama_kategori, u.nama_unit,
           pl.nama AS nama_pelapor,
           pt.nama AS nama_petugas
    FROM pengaduan p
    JOIN kategori k ON k.id_kategori = p.id_kategori
    JOIN unit_kerja u ON u.id_unit = k.id_unit
    JOIN pelapor pl ON pl.id_pelapor = p.id_pelapor
    LEFT JOIN staf pt ON pt.id_staf = p.id_staf
    WHERE p.waktu_dibuat >= $1 AND p.waktu_dibuat < $2
    ORDER BY p.waktu_dibuat DESC
  `, [
    new Date(`${dari}T00:00:00+07:00`),
    new Date(new Date(`${sampai}T00:00:00+07:00`).getTime() + HARI_MS),
  ]);

  return rows.map((p) => {
    let lamaHari = null;
    if (p.waktu_selesai) {
      lamaHari = Math.round(((new Date(p.waktu_selesai) - new Date(p.waktu_dibuat)) / HARI_MS) * 10) / 10;
    }
    return {
      id_pengaduan: p.id_pengaduan, no_tiket: p.no_tiket, status: p.status,
      prioritas: p.prioritas, kanal: p.kanal || 'Portal Online', no_hp_pelapor: p.no_hp_pelapor,
      waktu_dibuat: p.waktu_dibuat, waktu_selesai: p.waktu_selesai, lama_hari: lamaHari,
      nama_kategori: p.nama_kategori, nama_unit: p.nama_unit,
      nama_pelapor: p.nama_pelapor, nama_petugas: p.nama_petugas,
    };
  });
}

async function laporan(dariRaw, sampaiRaw) {
  const { dari, sampai } = validasiPeriode(dariRaw, sampaiRaw);
  const [items, pengaturan] = await Promise.all([
    laporanItems(dari, sampai),
    pengaturanRepo.semua(),
  ]);
  return {
    periode: { dari, sampai },
    total: items.length,
    selesai: items.filter((i) => i.status === 'Selesai').length,
    kepala: { nama: pengaturan.kepala_nama || '', nip: pengaturan.kepala_nip || '' },
    items,
  };
}

// ---------- Ekspor CSV (BOM + pemisah ';' agar Excel langsung benar) ----------
function buatCsv(items) {
  const escape = (v) => {
    let s = String(v ?? '');
    // Netralkan formula spreadsheet (CSV injection): awali dengan apostrof
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const kepala = ['No Tiket', 'Tanggal', 'Kanal', 'Pelapor', 'Kategori', 'Unit', 'Prioritas', 'Status', 'Petugas', 'Waktu Selesai', 'Lama (hari)'];
  const baris = items.map((i) => [
    i.no_tiket,
    tanggalJakarta(new Date(i.waktu_dibuat)),
    i.kanal || 'Portal Online',
    i.nama_pelapor, i.nama_kategori, i.nama_unit,
    i.prioritas || '-', i.status, i.nama_petugas || '-',
    i.waktu_selesai ? tanggalJakarta(new Date(i.waktu_selesai)) : '-',
    i.lama_hari ?? '-',
  ]);
  return `\uFEFF${[kepala, ...baris].map((r) => r.map(escape).join(';')).join('\r\n')}`;
}

async function exportCsv(dariRaw, sampaiRaw) {
  const { dari, sampai } = validasiPeriode(dariRaw, sampaiRaw);
  const csv = buatCsv(await laporanItems(dari, sampai));
  return { csv, dari, sampai };
}

// ---------- Notifikasi dashboard (running text + lonceng) ----------
// Administrator: tiket baru menunggu verifikasi, titipan petugas yang
// dikembalikan, dan balasan pelapor.
// Petugas: tiket yang didisposisikan ke unitnya + balasan pelapor pada
// tiket unitnya. Dipanggil berkala (polling 15 detik) oleh kedua peran.
async function notifikasi(user) {
  if (user && user.peran === 'petugas') return notifikasiPetugas(user);
  const [baru, titipan, balasan] = await Promise.all([
    query(`SELECT p.id_pengaduan, p.no_tiket, p.waktu_dibuat AS waktu,
                  k.nama_kategori, pl.nama AS nama_pelapor
           FROM pengaduan p
           JOIN kategori k ON k.id_kategori = p.id_kategori
           JOIN pelapor pl ON pl.id_pelapor = p.id_pelapor
           WHERE p.status = 'Baru'
           ORDER BY p.waktu_dibuat DESC LIMIT 10`),
    query(`SELECT t.id_tanggapan, t.id_pengaduan, t.isi, t.waktu, p.no_tiket,
                  s.nama AS nama_petugas
           FROM tanggapan t
           JOIN pengaduan p ON p.id_pengaduan = t.id_pengaduan
           JOIN staf s ON s.id_staf = t.id_staf
           WHERE t.jenis = 'tindak_lanjut' AND t.isi LIKE 'Dikembalikan ke admin%'
           ORDER BY t.waktu DESC LIMIT 10`),
    query(`SELECT t.id_tanggapan, t.id_pengaduan, t.waktu, p.no_tiket, pl.nama AS nama_pelapor
           FROM tanggapan t
           JOIN pengaduan p ON p.id_pengaduan = t.id_pengaduan
           JOIN pelapor pl ON pl.id_pelapor = t.id_pelapor
           ORDER BY t.waktu DESC LIMIT 10`),
  ]);

  const acara = [
    ...baru.rows.map((r) => ({
      kunci: `baru-${r.id_pengaduan}`,
      tipe: 'baru',
      teks: `Laporan baru ${r.no_tiket} (${r.nama_kategori}) dari ${r.nama_pelapor} menunggu verifikasi.`,
      waktu: r.waktu,
      id_pengaduan: r.id_pengaduan,
    })),
    ...titipan.rows.map((r) => ({
      kunci: `titipan-${r.id_tanggapan}`,
      tipe: 'titipan',
      teks: `${r.nama_petugas} mengembalikan ${r.no_tiket} ke admin: ${r.isi.replace(/^Dikembalikan ke admin untuk ditindaklanjuti:\s*/, '')}`,
      waktu: r.waktu,
      id_pengaduan: r.id_pengaduan,
    })),
    ...balasan.rows.map((r) => ({
      kunci: `balasan-${r.id_tanggapan}`,
      tipe: 'balasan',
      teks: `Balasan baru dari pelapor ${r.nama_pelapor} pada ${r.no_tiket}.`,
      waktu: r.waktu,
      id_pengaduan: r.id_pengaduan,
    })),
  ].sort((a, b) => new Date(b.waktu) - new Date(a.waktu));

  return acara.slice(0, 15);
}

// Notifikasi untuk petugas: dua sumber, digabung dan diurutkan terbaru.
async function notifikasiPetugas(user) {
  if (!user.id_unit) return [];
  const [balasan, disposisi] = await Promise.all([
    tanggapanRepo.notifikasiUnit(user.id_unit),
    tanggapanRepo.disposisiUnit(user.id_unit),
  ]);
  const acara = [
    ...balasan.map((r) => ({
      kunci: `balasan-${r.id_tanggapan}`,
      tipe: 'balasan',
      teks: `Balasan baru dari pelapor ${r.nama_pelapor} pada ${r.no_tiket}.`,
      waktu: r.waktu,
      id_pengaduan: r.id_pengaduan,
    })),
    ...disposisi.map((r) => ({
      kunci: `disposisi-${r.id_pengaduan}`,
      tipe: 'disposisi',
      teks: `Tiket ${r.no_tiket} (${r.nama_kategori}) didisposisikan ke unit Anda.`,
      waktu: r.waktu,
      id_pengaduan: r.id_pengaduan,
    })),
  ].sort((a, b) => new Date(b.waktu) - new Date(a.waktu));
  return acara.slice(0, 15);
}

module.exports = { dashboard, laporan, exportCsv, buatCsv, notifikasi };
