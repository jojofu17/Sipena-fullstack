// ============================================================
// Logika bisnis pengaduan (v11):
//   - Buat tiket pelapor: bukti wajib HANYA untuk kategori ber-wajib_bukti
//     (Pengaduan). Kategori kanal WBS (is_wbs) menampilkan tautan + konfirmasi
//     "sudah membuka"; tiketnya otomatis Diverifikasi (auto-acc) tanpa
//     disposisi dan tercatat di Daftar Pengaduan.
//   - Pencatatan manual staf (4 kanal resmi: Tatap Muka/WhatsApp/Email/Surat)
//   - Daftar per peran + filter (status/prioritas/kanal/kategori/q/sort)
//   - SLA hari kerja (Senin–Jumat): verifikasi 3, tindak lanjut 5
//   - Verifikasi admin (disposisi atau tolak); admin juga dapat mengubah
//     urgensi dan menyelesaikan tiket (termasuk titipan petugas)
//   - Petugas: Diverifikasi -> Diproses -> Selesai, atau kembalikan ke admin
//   - Penutupan otomatis: 3 hari kerja setelah catatan tindak lanjut,
//     5 hari kerja setelah balasan staf; balasan pelapor membatalkan timer
// Operasi multi-tabel berjalan dalam SATU transaksi database; perubahan
// status memakai SELECT ... FOR UPDATE agar bebas race condition.
// ============================================================
const { denganTransaksi, query } = require('../config/db');
const pengaduanRepo = require('../repositories/pengaduan.repository');
const kategoriRepo = require('../repositories/kategori.repository');
const lampiranRepo = require('../repositories/lampiran.repository');
const tanggapanRepo = require('../repositories/tanggapan.repository');
const riwayatRepo = require('../repositories/riwayatStatus.repository');
const pelaporRepo = require('../repositories/pelapor.repository');
const stafRepo = require('../repositories/staf.repository');
const wbsRepo = require('../repositories/wbs.repository');
const { TAUTAN_WBS } = require('./wbs.service');
const { buatNoTiket } = require('../utils/tiket');
const { ApiError } = require('../utils/errors');
const { bersihkan, escapeLike } = require('../utils/validator');
const { hapusBerkasAman } = require('../middleware/upload.middleware');
const { hitungHariKerja, batasHariKerja, tanggalWib } = require('../utils/hariKerja');

const STATUS = ['Baru', 'Diverifikasi', 'Diproses', 'Selesai', 'Ditolak'];
const PRIORITAS = ['Urgent', 'High', 'Normal'];
const KANAL = ['Portal Online', 'Tatap Muka', 'WhatsApp', 'Email', 'Surat'];
const TRANSISI_STATUS = { Diproses: 'Diverifikasi', Selesai: 'Diproses' };

// SLA menurut SOP Pengaduan BPS — dihitung dalam HARI KERJA (Senin–Jumat)
const SLA_VERIFIKASI_HARI = 3;   // tahap 1: verifikasi maks 3 hari kerja
const SLA_TINDAK_HARI = 5;       // tahap 2: tindak lanjut maks 5 hari kerja
// Penutupan otomatis bila tidak ada balasan pelapor
const AUTO_SELESAI_TINDAK_HARI = 3;   // setelah catatan tindak lanjut staf
const AUTO_SELESAI_BALASAN_HARI = 5;  // setelah balasan staf

// ---------- SLA per tahap (hari kerja) ----------
function infoSla(p, waktuDiverifikasi) {
  if (p.is_wbs) return null; // laporan WBS tidak ditangani di SIPENA (tanpa SLA)
  if (['Selesai', 'Ditolak'].includes(p.status)) return null;
  const tahap = p.status === 'Baru' ? 'Verifikasi' : 'Tindak lanjut';
  const target = p.status === 'Baru' ? SLA_VERIFIKASI_HARI : SLA_TINDAK_HARI;
  const mulai = p.status === 'Baru'
    ? new Date(p.waktu_dibuat)
    : new Date(waktuDiverifikasi || p.waktu_dibuat);
  const menunggu = hitungHariKerja(mulai, new Date());
  return {
    tahap,
    target_hari: target,
    menunggu_hari: menunggu,
    hari_kerja: true,
    terlambat: menunggu > target,
  };
}

// Waktu 'Diverifikasi' terakhir untuk sekumpulan tiket (satu query batch)
async function ambilWaktuDiverifikasi(ids) {
  if (!ids.length) return new Map();
  const holder = ids.map((_, i) => `$${i + 1}`).join(',');
  const { rows } = await query(
    `SELECT id_pengaduan, MAX(waktu) AS waktu
     FROM riwayat_status
     WHERE id_pengaduan IN (${holder}) AND status_baru = 'Diverifikasi'
     GROUP BY id_pengaduan`,
    ids,
  );
  return new Map(rows.map((r) => [r.id_pengaduan, r.waktu]));
}

function pastikanAda(p) {
  if (!p) throw new ApiError(404, 'Pengaduan tidak ditemukan.');
  return p;
}

// Hak akses tiket: admin semua, pelapor pemilik, petugas unitnya/ke dirinya
function bolehAkses(p, user) {
  if (user.peran === 'admin') return true;
  if (user.peran === 'pelapor') return p.id_pelapor === user.id_pengguna;
  return p.id_unit === user.id_unit || p.id_petugas === user.id_pengguna;
}

async function ambilTiketTerotorisasi(id, user) {
  const idAngka = Number(id);
  if (!Number.isInteger(idAngka) || idAngka <= 0) {
    throw new ApiError(404, 'Pengaduan tidak ditemukan.');
  }
  const p = pastikanAda(await pengaduanRepo.cariById(idAngka));
  if (!bolehAkses(p, user)) throw new ApiError(403, 'Anda tidak berhak mengakses pengaduan ini.');
  return p;
}

// Aktor tanggapan/riwayat: pasangan id_pelapor/id_staf (tepat satu terisi).
// req.user memakai alias id_pengguna; tabel tujuan ditentukan perannya.
function aktorDari(user) {
  return user.peran === 'pelapor'
    ? { id_pelapor: user.id_pengguna }
    : { id_staf: user.id_pengguna };
}

// ---------- Buat tiket baru (pelapor, portal publik) ----------
// Lampiran bukti maksimal 3 berkas; WAJIB hanya bila kategori.wajib_bukti.
async function buatPengaduan(user, body, files = []) {
  let tiket;
  let isWbs = false;
  try {
    // Gerbang biodata: pelapor wajib melengkapi biodata sebelum melapor
    if (!user.biodata || !user.biodata.lengkap) {
      throw new ApiError(403, 'Lengkapi biodata Anda terlebih dahulu sebelum membuat pengaduan.', { biodata_wajib: true });
    }

    const idKat = Number(body.id_kategori);
    if (body.id_kategori === null || typeof body.id_kategori === 'boolean'
      || typeof body.id_kategori === 'object' || !Number.isInteger(idKat) || idKat <= 0) {
      throw new ApiError(422, 'Periksa kembali isian Anda.', { id_kategori: 'Pilih kategori yang valid.' });
    }
    const kat = await kategoriRepo.cariById(idKat);
    if (!kat || !kat.tampil_pelapor) {
      throw new ApiError(422, 'Periksa kembali isian Anda.', { id_kategori: 'Pilih kategori yang valid.' });
    }

    // Kategori kanal WBS: wajib centang konfirmasi sudah membuka WBS pusat,
    // tanpa kronologi/urgensi/lampiran. Tiketnya menjadi rekap internal.
    isWbs = !!kat.is_wbs;
    const teksMasukan = bersihkan(body.kronologi);
    let teks = teksMasukan;
    let prioritas = body.prioritas;

    if (isWbs) {
      const sudahBuka = body.wbs_dibuka === true || body.wbs_dibuka === 'true'
        || body.wbs_dibuka === '1' || body.wbs_dibuka === 'on';
      if (!sudahBuka) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', {
          wbs_dibuka: 'Centang konfirmasi bahwa Anda sudah membuka WBS pusat dan mengirim laporan di sana.',
        });
      }
      if (files.length) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', {
          files: 'Kategori WBS tidak menggunakan lampiran — laporan dikirim melalui WBS pusat.',
        });
      }
      const dasar = `Pelapor mengonfirmasi telah membuka dan mengirim laporan melalui Whistleblowing System (WBS) pusat BPS: ${TAUTAN_WBS}.`;
      teks = teksMasukan ? `${dasar}\n\nCatatan pelapor: ${teksMasukan}` : dasar;
      if (teks.length > 5000) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { kronologi: 'Catatan maksimal 5000 karakter.' });
      }
      prioritas = 'Normal';
    } else {
      if (!PRIORITAS.includes(prioritas)) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { prioritas: 'Pilih tingkat urgensi: Urgent, High, atau Normal.' });
      }
      if (teks.length < 20) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { kronologi: 'Ceritakan kronologi minimal 20 karakter.' });
      }
      if (teks.length > 5000) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { kronologi: 'Kronologi maksimal 5000 karakter.' });
      }
      // Bukti wajib hanya untuk kategori ber-flag wajib_bukti (Pengaduan);
      // Aspirasi / Permintaan Informasi boleh tanpa lampiran.
      if (kat.wajib_bukti && !files.length) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { files: 'Kategori Pengaduan wajib menyertakan lampiran bukti (minimal 1 berkas: JPG, PNG, atau PDF).' });
      }
    }
    if (files.length > 3) {
      throw new ApiError(422, 'Periksa kembali isian Anda.', { files: 'Maksimal 3 berkas.' });
    }

    tiket = await denganTransaksi(async (c) => {
      let noTiket = null;
      for (let i = 0; i < 5; i += 1) {
        const kandidat = buatNoTiket();
        // eslint-disable-next-line no-await-in-loop
        if (!(await pengaduanRepo.noTiketAda(kandidat, c))) { noTiket = kandidat; break; }
      }
      if (!noTiket) throw new ApiError(500, 'Gagal membuat nomor tiket, silakan coba lagi.');

      const baris = await pengaduanRepo.buatPortal({
        no_tiket: noTiket,
        id_pelapor: user.id_pengguna,
        id_kategori: kat.id_kategori,
        kronologi: teks,
        prioritas,
      }, c);
      await riwayatRepo.tambah({
        id_pengaduan: baris.id_pengaduan,
        ...aktorDari(user),
        status_baru: 'Baru',
      }, c);
      if (isWbs) {
        await wbsRepo.tandai(user.id_pengguna, c);
        // Laporan WBS diterima otomatis: langsung Diverifikasi tanpa disposisi,
        // penanganan berlangsung di WBS pusat.
        await pengaduanRepo.perbaruiVerifikasi(baris.id_pengaduan, { id_staf: null }, c);
        const adminPertama = await stafRepo.adminAktifPertama(c);
        await riwayatRepo.tambah({
          id_pengaduan: baris.id_pengaduan,
          id_staf: adminPertama ? adminPertama.id_pengguna : null,
          id_pelapor: adminPertama ? null : user.id_pengguna,
          status_baru: 'Diverifikasi',
        }, c);
      }
      for (const f of files) {
        // eslint-disable-next-line no-await-in-loop
        await lampiranRepo.tambah({
          id_pengaduan: baris.id_pengaduan,
          nama_berkas: f.originalname,
          lokasi_berkas: f.filename,
          jenis: f.mimetype,
          ukuran: f.size,
        }, c);
      }
      return baris;
    });
  } catch (err) {
    // Berkas sudah tertulis ke disk sebelum commit; bersihkan pada kegagalan apa pun.
    await hapusBerkasAman(files);
    throw err;
  }

  const lengkap = await pengaduanRepo.cariById(tiket.id_pengaduan);
  return { id_pengaduan: lengkap.id_pengaduan, no_tiket: lengkap.no_tiket };
}

// ---------- Pencatatan manual (admin/petugas, portal internal) ----------
// Kanal luar resmi: Tatap Muka, WhatsApp, Email, Surat (tanpa SMS/telepon/dll).
async function buatTiketManual(user, body, files = []) {
  let tiket;
  try {
    const kanal = bersihkan(body.kanal);
    const nama = bersihkan(body.nama_pelapor);
    const noHp = bersihkan(body.no_hp_pelapor);
    const email = bersihkan(body.email_pelapor).toLowerCase();
    const instansi = bersihkan(body.instansi_pelapor);
    const tanggal = bersihkan(body.tanggal_masuk);
    const idKat = Number(body.id_kategori);
    const prioritas = bersihkan(body.prioritas);
    const kronologi = bersihkan(body.kronologi);

    const kesalahan = {};
    if (!KANAL.includes(kanal)) kesalahan.kanal = 'Pilih kanal masuk yang valid.';
    if (nama.length < 3 || nama.length > 100) kesalahan.nama_pelapor = 'Nama pelapor minimal 3 karakter.';
    if (noHp && !/^[+]?[0-9][0-9\-\s()]{6,19}$/.test(noHp)) {
      kesalahan.no_hp_pelapor = 'Nomor telepon/WA tidak valid (contoh: 081234567890).';
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) kesalahan.email_pelapor = 'Format email tidak valid.';
    if (instansi.length > 100) kesalahan.instansi_pelapor = 'Nama instansi maksimal 100 karakter.';
    if (body.id_kategori === null || typeof body.id_kategori === 'boolean'
      || typeof body.id_kategori === 'object' || !Number.isInteger(idKat) || idKat <= 0) {
      kesalahan.id_kategori = 'Pilih kategori yang valid.';
    }
    if (!PRIORITAS.includes(prioritas)) kesalahan.prioritas = 'Pilih tingkat urgensi: Urgent, High, atau Normal.';
    if (kronologi.length < 20) kesalahan.kronologi = 'Ceritakan kronologi minimal 20 karakter.';
    if (kronologi.length > 5000) kesalahan.kronologi = 'Kronologi maksimal 5000 karakter.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      kesalahan.tanggal_masuk = 'Tanggal masuk wajib diisi.';
    } else {
      // Bandingkan tanggal kalender agar isian bawaan "hari ini" tidak dianggap masa depan
      const pad = (n) => String(n).padStart(2, '0');
      const kini = new Date();
      const hariIni = `${kini.getFullYear()}-${pad(kini.getMonth() + 1)}-${pad(kini.getDate())}`;
      if (tanggal > hariIni) kesalahan.tanggal_masuk = 'Tanggal masuk tidak boleh di masa depan.';
    }
    if (files.length > 3) kesalahan.files = 'Maksimal 3 berkas.';
    if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);

    const kat = await kategoriRepo.cariById(idKat);
    if (!kat) kesalahan.id_kategori = 'Pilih kategori yang valid.';
    if (Object.keys(kesalahan).length) throw new ApiError(422, 'Periksa kembali isian Anda.', kesalahan);

    // Pelapor kanal luar belum tentu punya akun: cocokkan (email) atau
    // buat akun pelapor tanpa kata sandi (tidak dapat dipakai login).
    // Pencocokan HANYA lewat email: nama saja tidak unik, mencocokkannya akan
    // menyambungkan tiket ke akun orang lain yang kebetulan senama.
    tiket = await denganTransaksi(async (c) => {
      let pelapor = null;
      if (email) {
        // eslint-disable-next-line no-await-in-loop
        const cocokEmail = await pelaporRepo.cariByEmail(email);
        if (cocokEmail) pelapor = cocokEmail;
      }
      if (!pelapor) {
        // eslint-disable-next-line no-await-in-loop
        pelapor = await pelaporRepo.buatTanpaSandi({
          nama,
          email: email || null,
        }, c);
      }

      // Tanggal masuk = hari pelapor menghubungi (boleh mundur). Bila hari ini,
      // pakai waktu nyata; tanggal mundur dipatok pukul 00:00 agar SLA harian benar.
      const pad = (n) => String(n).padStart(2, '0');
      const kini = new Date();
      const hariIni = `${kini.getFullYear()}-${pad(kini.getMonth() + 1)}-${pad(kini.getDate())}`;
      const waktuDibuat = tanggal === hariIni ? new Date() : new Date(`${tanggal}T00:00:00`);

      let noTiket = null;
      for (let i = 0; i < 5; i += 1) {
        const kandidat = buatNoTiket();
        // eslint-disable-next-line no-await-in-loop
        if (!(await pengaduanRepo.noTiketAda(kandidat, c))) { noTiket = kandidat; break; }
      }
      if (!noTiket) throw new ApiError(500, 'Gagal membuat nomor tiket, silakan coba lagi.');

      const baris = await pengaduanRepo.buatManual({
        no_tiket: noTiket,
        id_pelapor: pelapor.id_pengguna,
        id_kategori: kat.id_kategori,
        kronologi,
        prioritas,
        kanal,
        no_hp_pelapor: noHp,
        instansi_pelapor: instansi,
        waktu_dibuat: waktuDibuat,
      }, c);
      await riwayatRepo.tambah({
        id_pengaduan: baris.id_pengaduan,
        ...aktorDari(user),
        status_baru: 'Baru',
        waktu: waktuDibuat,
      }, c);
      for (const f of files) {
        // eslint-disable-next-line no-await-in-loop
        await lampiranRepo.tambah({
          id_pengaduan: baris.id_pengaduan,
          nama_berkas: f.originalname,
          lokasi_berkas: f.filename,
          jenis: f.mimetype,
          ukuran: f.size,
        }, c);
      }
      return { id_pengaduan: baris.id_pengaduan, no_tiket: baris.no_tiket, id_pelapor: pelapor.id_pengguna };
    });
  } catch (err) {
    // Berkas sudah tertulis ke disk sebelum commit; bersihkan pada kegagalan apa pun.
    await hapusBerkasAman(files);
    throw err;
  }

  return tiket;
}

// ---------- Daftar pengaduan (filter peran + query) ----------
async function daftarPengaduan(user, q) {
  const params = [];
  const where = [];

  if (user.peran === 'pelapor') {
    params.push(user.id_pengguna);
    where.push(`p.id_pelapor = $${params.length}`);
  } else if (user.peran === 'petugas') {
    params.push(user.id_pengguna);
    const i = params.length;
    params.push(user.id_unit);
    where.push(`(p.id_staf = $${i} OR k.id_unit = $${params.length})`);
  } // admin: tanpa filter peran

  if (q.status) {
    if (!STATUS.includes(q.status)) throw new ApiError(422, `Status harus salah satu dari: ${STATUS.join(', ')}.`);
    params.push(q.status);
    where.push(`p.status = $${params.length}`);
  }
  if (q.prioritas) {
    if (!PRIORITAS.includes(q.prioritas)) throw new ApiError(422, `Prioritas harus salah satu dari: ${PRIORITAS.join(', ')}.`);
    params.push(q.prioritas);
    where.push(`p.prioritas = $${params.length}`);
  }
  if (q.kanal) {
    if (!KANAL.includes(q.kanal)) throw new ApiError(422, `Kanal harus salah satu dari: ${KANAL.join(', ')}.`);
    params.push(q.kanal);
    where.push(`(p.kanal = $${params.length} OR (p.kanal IS NULL AND $${params.length} = 'Portal Online'))`);
  }
  if (q.kategori) {
    const id = Number(q.kategori);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError(422, 'Parameter kategori tidak valid.');
    params.push(id);
    where.push(`p.id_kategori = $${params.length}`);
  }
  if (q.q) {
    const kata = `%${escapeLike(bersihkan(q.q))}%`;
    params.push(kata);
    const i = params.length;
    params.push(kata);
    where.push(`(p.no_tiket ILIKE $${i} OR p.kronologi ILIKE $${params.length})`);
  }

  const urutan = q.sort === 'prioritas'
    ? `CASE p.prioritas WHEN 'Urgent' THEN 1 WHEN 'High' THEN 2 WHEN 'Normal' THEN 3 ELSE 4 END,
       p.waktu_dibuat DESC`
    : 'p.waktu_dibuat DESC';

  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const { items, total } = await pengaduanRepo.daftar({
    where: where.join(' AND ') || 'TRUE',
    params,
    urutan,
    limit,
    offset,
  });

  // SLA batch untuk halaman ini
  const petaWaktuDiverifikasi = await ambilWaktuDiverifikasi(
    items.filter((p) => ['Diverifikasi', 'Diproses'].includes(p.status)).map((p) => p.id_pengaduan),
  );

  return {
    items: items.map((p) => ({
      ...p,
      kanal: p.kanal || 'Portal Online',
      sla: infoSla(p, petaWaktuDiverifikasi.get(p.id_pengaduan)),
    })),
    total,
    page,
    limit,
    total_halaman: Math.max(1, Math.ceil(total / limit)),
  };
}

// ---------- Cari tiket berdasarkan nomor (dengan cek hak akses) ----------
async function cariByNoTiket(noRaw, user) {
  const no = bersihkan(noRaw).toUpperCase();
  if (!/^BPS-(\d{8}-[A-Z0-9]{4}|[A-Z0-9]{6})$/.test(no)) {
    throw new ApiError(422, 'Format nomor tiket tidak dikenal (contoh: BPS-20261120-A7K4; nomor lama BPS-XXXXXX tetap diterima).');
  }
  const p = await pengaduanRepo.cariByNoTiket(no);
  if (!p || !bolehAkses(p, user)) {
    throw new ApiError(404, 'Tiket tidak ditemukan. Periksa kembali nomor tiket Anda.');
  }
  return { ...p, kanal: p.kanal || 'Portal Online' };
}

// ---------- Detail tiket: info + lampiran + tanggapan + riwayat ----------
async function detailPengaduan(id, user) {
  const p = await ambilTiketTerotorisasi(id, user);
  const [lampiran, tanggapan, riwayat] = await Promise.all([
    lampiranRepo.byPengaduan(p.id_pengaduan),
    tanggapanRepo.byPengaduan(p.id_pengaduan),
    riwayatRepo.byPengaduan(p.id_pengaduan),
  ]);

  const lampiranTiket = [];
  const perTanggapan = new Map(tanggapan.map((t) => [t.id_tanggapan, []]));
  for (const l of lampiran) {
    const baris = {
      id_lampiran: l.id_lampiran, id_pengaduan: l.id_pengaduan, id_tanggapan: l.id_tanggapan,
      nama_berkas: l.nama_berkas, jenis: l.jenis, ukuran: l.ukuran,
    };
    if (l.id_tanggapan && perTanggapan.has(l.id_tanggapan)) perTanggapan.get(l.id_tanggapan).push(baris);
    else lampiranTiket.push(baris);
  }

  // Masa tanggapan pelapor: batas penutupan otomatis (3/5 hari kerja sejak
  // tanggapan staf terakhir). Diisi saat staf menanggapi, dibatalkan saat
  // pelapor membalas.
  let masaTanggapan = null;
  if (p.auto_selesai_pada && !['Selesai', 'Ditolak'].includes(p.status)) {
    const batas = new Date(p.auto_selesai_pada);
    const lewat = batas.getTime() < Date.now();
    masaTanggapan = {
      batas: batas.toISOString(),
      sisa_hari: lewat ? 0 : hitungHariKerja(new Date(), batas),
      hari_kerja: true,
      lewat,
    };
  }

  const petaWaktuDiverifikasi = await ambilWaktuDiverifikasi(
    ['Diverifikasi', 'Diproses'].includes(p.status) ? [p.id_pengaduan] : [],
  );

  // Konfirmasi "sudah membuka WBS pusat" untuk kategori kanal WBS
  let wbs = null;
  if (p.is_wbs) {
    const konfirmasi = await wbsRepo.konfirmasiPelapor(p.id_pelapor);
    wbs = {
      tautan: TAUTAN_WBS,
      sudah_konfirmasi: !!konfirmasi,
      waktu_konfirmasi: konfirmasi ? konfirmasi.waktu : null,
    };
  }

  return {
    pengaduan: {
      ...p,
      kanal: p.kanal || 'Portal Online',
      sla: infoSla(p, petaWaktuDiverifikasi.get(p.id_pengaduan)),
    },
    wbs,
    lampiran: lampiranTiket,
    tanggapan: tanggapan.map((t) => ({
      id_tanggapan: t.id_tanggapan, jenis: t.jenis, isi: t.isi, waktu: t.waktu,
      id_pengguna: t.id_pengguna, nama_pengguna: t.nama_pengguna, peran: t.peran,
      lampiran: perTanggapan.get(t.id_tanggapan) || [],
    })),
    riwayat,
    masa_tanggapan: masaTanggapan,
  };
}

// ---------- Tanggapan ----------
// Dokumentasi tindak lanjut WAJIB berupa foto/video (v8):
// JPG/PNG (gambar) dan MP4/WebM (video) — PDF tidak dihitung sebagai
// dokumentasi proses. Batas ukuran/jumlah tetap dari upload.middleware.js
// (profil dokumentasi: gambar/PDF 5 MB, video 25 MB, maks 3 berkas).
const MIME_FOTO_VIDEO = ['image/jpeg', 'image/png', 'video/mp4', 'video/webm'];

async function tambahTanggapan(user, id, body, files = []) {
  let p;
  let jenis;
  let teks;
  let t;
  try {
    p = await ambilTiketTerotorisasi(id, user);
    jenis = body.jenis;
    if (!['balasan', 'tindak_lanjut'].includes(jenis)) {
      throw new ApiError(422, 'Jenis tanggapan harus "balasan" atau "tindak_lanjut".');
    }
    teks = bersihkan(body.isi);
    if (teks.length < 3) throw new ApiError(422, 'Periksa kembali isian Anda.', { isi: 'Tulis isi tanggapan (minimal 3 karakter).' });
    if (teks.length > 2000) throw new ApiError(422, 'Periksa kembali isian Anda.', { isi: 'Isi tanggapan maksimal 2000 karakter.' });

    if (user.peran === 'pelapor') {
      if (jenis !== 'balasan') throw new ApiError(403, 'Pelapor hanya dapat mengirim balasan.');
      if (['Selesai', 'Ditolak'].includes(p.status)) {
        throw new ApiError(409, `Tiket berstatus ${p.status} sudah tidak dapat dibalas.`);
      }
    } else if (p.status === 'Ditolak') {
      throw new ApiError(409, 'Tiket yang ditolak tidak dapat ditanggapi.');
    }
    if (files.length && user.peran === 'pelapor') {
      throw new ApiError(403, 'Lampiran tanggapan hanya untuk tindak lanjut oleh petugas/admin.');
    }
    // v8: tindak lanjut wajib dokumentasi foto/video (tanpa berkas -> 422)
    if (jenis === 'tindak_lanjut' && user.peran !== 'pelapor') {
      if (!files.length) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', {
          files: 'Dokumentasi tindak lanjut WAJIB: sertakan minimal 1 berkas foto/video (JPG, PNG, MP4, atau WebM).',
        });
      }
      if (!files.some((f) => MIME_FOTO_VIDEO.includes(f.mimetype))) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', {
          files: 'Dokumentasi tindak lanjut harus berupa foto/video (JPG, PNG, MP4, atau WebM). Berkas PDF tidak dihitung sebagai dokumentasi.',
        });
      }
    }

    t = await denganTransaksi(async (c) => {
      // Petugas yang menangani tiket disposisi unit otomatis jadi penanggung jawab
      if (user.peran === 'petugas' && !p.id_petugas) {
        await pengaduanRepo.setStaf(p.id_pengaduan, user.id_pengguna, c);
      }
      const g = await tanggapanRepo.tambah({
        id_pengaduan: p.id_pengaduan,
        ...aktorDari(user),
        jenis,
        isi: teks,
      }, c);
      for (const f of files) {
        // eslint-disable-next-line no-await-in-loop
        await lampiranRepo.tambah({
          id_pengaduan: p.id_pengaduan,
          id_tanggapan: g.id_tanggapan,
          nama_berkas: f.originalname,
          lokasi_berkas: f.filename,
          jenis: f.mimetype,
          ukuran: f.size,
        }, c);
      }
      // Timer penutupan otomatis: balasan pelapor membatalkan timer;
      // tanggapan staf memasang timer 3 (tindak lanjut) / 5 (balasan) hari kerja.
      if (user.peran === 'pelapor') {
        await pengaduanRepo.setAutoSelesai(p.id_pengaduan, null, c);
      } else {
        const hari = jenis === 'tindak_lanjut' ? AUTO_SELESAI_TINDAK_HARI : AUTO_SELESAI_BALASAN_HARI;
        await pengaduanRepo.setAutoSelesai(p.id_pengaduan, batasHariKerja(new Date(), hari), c);
      }
      return g;
    });
  } catch (err) {
    // Berkas sudah tertulis ke disk sebelum commit; bersihkan pada kegagalan apa pun.
    await hapusBerkasAman(files);
    throw err;
  }

  // Notifikasi ke pelapor/petugas dibaca langsung dari tabel tanggapan
  // (lonceng in-app, polling 15 detik) — tidak ada pengiriman email.
  return { ...t, nama_pengguna: user.nama, peran: user.peran, lampiran: [] };
}

// ---------- Verifikasi admin (prioritas + disposisi / tolak) ----------
async function verifikasi(admin, id, body) {
  const p = await ambilTiketTerotorisasi(id, admin);
  // Laporan WBS hanya direkap: tidak ada disposisi ke petugas/unit.
  if (p.is_wbs && body.aksi !== 'tolak' && body.id_petugas) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', {
      id_petugas: 'Laporan WBS tidak didisposisikan — penanganan berlangsung di WBS pusat.',
    });
  }

  const hasil = await denganTransaksi(async (c) => {
    const terkunci = await pengaduanRepo.kunciStatus(p.id_pengaduan, c);
    if (!terkunci || terkunci.status !== 'Baru') {
      throw new ApiError(409, `Verifikasi hanya untuk tiket berstatus Baru (status saat ini: ${terkunci ? terkunci.status : p.status}).`);
    }

    // Tolak: alasan wajib minimal 10 karakter
    if (body.aksi === 'tolak') {
      const alasan = bersihkan(body.alasan_penolakan);
      if (alasan.length < 10) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { alasan_penolakan: 'Alasan penolakan wajib diisi minimal 10 karakter.' });
      }
      await pengaduanRepo.tolak(p.id_pengaduan, alasan, c);
      await riwayatRepo.tambah({
        id_pengaduan: p.id_pengaduan,
        ...aktorDari(admin),
        status_baru: 'Ditolak',
      }, c);
      return { status: 'Ditolak', catatan: alasan };
    }

    // Verifikasi: disposisi petugas opsional (harus aktif dari unit tujuan).
    // Admin boleh menyesuaikan urgensi saat verifikasi (default: urgensi pelapor).
    // Laporan WBS: urgensi tetap Normal dan tanpa disposisi.
    let prioritas = terkunci.prioritas;
    if (!p.is_wbs && body.prioritas !== undefined) {
      if (!PRIORITAS.includes(body.prioritas)) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { prioritas: 'Pilih tingkat urgensi: Urgent, High, atau Normal.' });
      }
      prioritas = body.prioritas;
    }
    let petugasId = null;
    if (body.id_petugas) {
      petugasId = Number(body.id_petugas);
      if (!Number.isInteger(petugasId) || petugasId <= 0) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { id_petugas: 'Petugas tidak ditemukan atau tidak aktif.' });
      }
      const pt = await stafRepo.cariById(petugasId, c);
      if (!pt || pt.peran !== 'petugas' || !pt.aktif) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { id_petugas: 'Petugas tidak ditemukan atau tidak aktif.' });
      }
      if (pt.id_unit !== p.id_unit) {
        throw new ApiError(422, 'Periksa kembali isian Anda.', { id_petugas: `Petugas harus dari unit tujuan (${p.nama_unit}).` });
      }
    }

    await pengaduanRepo.perbaruiVerifikasi(p.id_pengaduan, { id_staf: petugasId }, c);
    if (prioritas !== terkunci.prioritas) {
      await pengaduanRepo.setPrioritas(p.id_pengaduan, prioritas, c);
    }
    await riwayatRepo.tambah({
      id_pengaduan: p.id_pengaduan,
      ...aktorDari(admin),
      status_baru: 'Diverifikasi',
    }, c);
    return { status: 'Diverifikasi', prioritas };
  });
  const terkini = await pengaduanRepo.cariById(p.id_pengaduan);
  return { ...terkini, kanal: terkini.kanal || 'Portal Online' };
}

// ---------- Ubah status: petugas (Diverifikasi -> Diproses -> Selesai) ----------
// Admin boleh memproses / menyelesaikan tiket (termasuk titipan petugas yang
// dikembalikan) tanpa gerbang dokumentasi — keputusan penutupan ada di admin.
async function ubahStatus(user, id, status) {
  const p = await ambilTiketTerotorisasi(id, user);
  if (!['petugas', 'admin'].includes(user.peran)) {
    throw new ApiError(403, 'Perubahan status hanya oleh petugas atau admin.');
  }
  // Laporan WBS tidak ditangani petugas (tanpa disposisi) — admin yang menutup.
  if (p.is_wbs && user.peran !== 'admin') {
    throw new ApiError(403, 'Laporan WBS tidak ditangani petugas — penanganan berlangsung di WBS pusat.');
  }
  if (!['Diproses', 'Selesai'].includes(status)) {
    throw new ApiError(422, 'Status tujuan harus "Diproses" atau "Selesai".');
  }
  const admin = user.peran === 'admin';

  await denganTransaksi(async (c) => {
    const terkunci = await pengaduanRepo.kunciStatus(p.id_pengaduan, c);
    const statusKini = terkunci ? terkunci.status : p.status;
    const sah = admin
      ? (status === 'Diproses' ? statusKini === 'Diverifikasi' : ['Diverifikasi', 'Diproses'].includes(statusKini))
      : statusKini === TRANSISI_STATUS[status];
    if (!sah) {
      throw new ApiError(
        409,
        `Tiket berstatus ${statusKini} tidak dapat diubah menjadi ${status}. Alur: Baru -> Diverifikasi -> Diproses -> Selesai.`,
      );
    }
    // Petugas: tiket hanya boleh Selesai bila sudah ada tindak lanjut
    // berdokumentasi foto/video (PDF/dokumen lain tidak dihitung).
    if (!admin && status === 'Selesai') {
      const jenisDok = MIME_FOTO_VIDEO.map((j) => `'${j}'`).join(', ');
      const adaDokumentasi = await c.query(
        `SELECT 1 FROM tanggapan t
         JOIN lampiran l ON l.id_tanggapan = t.id_tanggapan
         WHERE t.id_pengaduan = $1 AND t.jenis = 'tindak_lanjut'
           AND l.jenis IN (${jenisDok})
         LIMIT 1`,
        [p.id_pengaduan],
      );
      if (!adaDokumentasi.rowCount) {
        throw new ApiError(
          409,
          'Tiket belum dapat diselesaikan: dokumentasi tindak lanjut wajib ada. Buat catatan tindak lanjut dengan menyertakan minimal 1 berkas foto/video terlebih dahulu.',
        );
      }
    }
    if (!terkunci.id_petugas && user.peran === 'petugas') {
      await pengaduanRepo.setStaf(p.id_pengaduan, user.id_pengguna, c);
    }

    if (status === 'Selesai') await pengaduanRepo.selesaikan(p.id_pengaduan, c);
    else await pengaduanRepo.ubahStatus(p.id_pengaduan, status, c);

    await riwayatRepo.tambah({
      id_pengaduan: p.id_pengaduan,
      ...aktorDari(user),
      status_baru: status,
    }, c);
  });
  const terkini = await pengaduanRepo.cariById(p.id_pengaduan);
  return { ...terkini, kanal: terkini.kanal || 'Portal Online' };
}

// ---------- Admin menyesuaikan tingkat urgensi ----------
async function ubahPrioritas(user, id, prioritas) {
  if (user.peran !== 'admin') throw new ApiError(403, 'Perubahan urgensi hanya oleh admin.');
  if (!PRIORITAS.includes(prioritas)) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', { prioritas: 'Pilih tingkat urgensi: Urgent, High, atau Normal.' });
  }
  const p = await ambilTiketTerotorisasi(id, user);
  const baris = await pengaduanRepo.setPrioritas(p.id_pengaduan, prioritas);
  if (!baris) {
    throw new ApiError(409, `Tiket berstatus ${p.status} tidak dapat diubah urgensinya.`);
  }
  const terkini = await pengaduanRepo.cariById(p.id_pengaduan);
  return { ...terkini, kanal: terkini.kanal || 'Portal Online' };
}

// ---------- Petugas mengembalikan tiket ke admin (titipan) ----------
// Dipakai bila petugas tidak dapat menjawab/menindaklanjuti. Status kembali
// ke Diverifikasi tanpa penanggung jawab; admin yang menyelesaikan.
async function kembalikanKeAdmin(user, id, body) {
  if (user.peran !== 'petugas') throw new ApiError(403, 'Pengembalian tiket hanya oleh petugas.');
  const catatan = bersihkan(body.catatan);
  if (catatan.length < 10) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', { catatan: 'Jelaskan alasan pengembalian (minimal 10 karakter).' });
  }
  if (catatan.length > 2000) {
    throw new ApiError(422, 'Periksa kembali isian Anda.', { catatan: 'Catatan maksimal 2000 karakter.' });
  }
  const p = await ambilTiketTerotorisasi(id, user);

  await denganTransaksi(async (c) => {
    const terkunci = await pengaduanRepo.kunciStatus(p.id_pengaduan, c);
    const statusKini = terkunci ? terkunci.status : p.status;
    if (!['Diverifikasi', 'Diproses'].includes(statusKini)) {
      throw new ApiError(409, `Tiket berstatus ${statusKini} tidak dapat dikembalikan ke admin.`);
    }
    await tanggapanRepo.tambah({
      id_pengaduan: p.id_pengaduan,
      ...aktorDari(user),
      jenis: 'tindak_lanjut',
      isi: `Dikembalikan ke admin untuk ditindaklanjuti: ${catatan}`,
    }, c);
    await pengaduanRepo.setAutoSelesai(p.id_pengaduan, null, c);
    await pengaduanRepo.setStaf(p.id_pengaduan, null, c);
    await pengaduanRepo.ubahStatus(p.id_pengaduan, 'Diverifikasi', c);
    await riwayatRepo.tambah({
      id_pengaduan: p.id_pengaduan,
      ...aktorDari(user),
      status_baru: 'Diverifikasi',
    }, c);
  });

  const terkini = await pengaduanRepo.cariById(p.id_pengaduan);
  return { ...terkini, kanal: terkini.kanal || 'Portal Online' };
}

// ---------- Notifikasi lonceng portal pelapor (polling 15 detik) ----------
// Tanggapan staf terbaru (balasan maupun catatan tindak lanjut) pada tiket
// milik pelapor. Teks dipotong agar ringkas di toast/lonceng.
function ringkasTeks(teks, maks) {
  const t = String(teks || '').replace(/\s+/g, ' ').trim();
  return t.length > maks ? `${t.slice(0, maks)}…` : t;
}

async function notifikasiPelapor(user) {
  const baris = await tanggapanRepo.notifikasiPelapor(user.id_pengguna);
  return baris.map((r) => ({
    kunci: `tanggapan-${r.id_tanggapan}`,
    tipe: r.jenis,
    teks: `${r.jenis === 'balasan' ? 'Balasan' : 'Tindak lanjut'} baru pada tiket ${r.no_tiket}: "${ringkasTeks(r.isi, 120)}"`,
    waktu: r.waktu,
    id_pengaduan: r.id_pengaduan,
    no_tiket: r.no_tiket,
  }));
}

// ---------- Penutupan otomatis (dipanggil berkala oleh server) ----------
// Tiket yang timer-nya lewat ditutup Selesai dengan jejak aktor staf terakhir
// (atau admin aktif pertama) agar CHECK "tepat satu aktor" terpenuhi.
async function jalankanAutoSelesai() {
  const kandidat = await pengaduanRepo.daftarAutoSelesaiLewat();
  let ditutup = 0;
  for (const baris of kandidat) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const aktorId = baris.id_staf || ((await stafRepo.adminAktifPertama()) || {}).id_pengguna;
      if (!aktorId) continue;
      // eslint-disable-next-line no-await-in-loop
      const hasil = await denganTransaksi(async (c) => {
        const terkunci = await pengaduanRepo.kunciStatus(baris.id_pengaduan, c);
        if (!terkunci || !['Diverifikasi', 'Diproses'].includes(terkunci.status)) return false;
        await pengaduanRepo.selesaikan(baris.id_pengaduan, c);
        await riwayatRepo.tambah({
          id_pengaduan: baris.id_pengaduan,
          id_staf: aktorId,
          status_baru: 'Selesai',
        }, c);
        return true;
      });
      if (!hasil) continue;
      ditutup += 1;
    } catch (err) {
      console.warn('[AUTO-SELESAI] Gagal menutup tiket', baris.no_tiket, err.message);
    }
  }
  return ditutup;
}

module.exports = {
  buatPengaduan,
  buatTiketManual,
  daftarPengaduan,
  cariByNoTiket,
  detailPengaduan,
  tambahTanggapan,
  verifikasi,
  ubahStatus,
  ubahPrioritas,
  kembalikanKeAdmin,
  notifikasiPelapor,
  jalankanAutoSelesai,
  ambilTiketTerotorisasi,
  infoSla,
};
