// ============================================================
// Uji integrasi SIPENA FULLSTACK — jalankan server (mode in-memory)
// dan uji seluruh alur lewat HTTP, termasuk fitur v9:
//   registrasi langsung aktif + biodata wajib, lampiran bukti per kategori,
//   pencatatan manual 4 kanal resmi, SLA hari kerja + auto-selesai,
//   admin ubah urgensi, kembalikan ke admin, notifikasi dashboard,
//   laporan/CSV + nama Kepala, master data.
// Jalankan : npm test  (server uji otomatis dinyalakan & dimatikan)
// ============================================================
process.env.SIPENA_DEMO = 'inmem';
process.env.PORT = '3300';
process.env.NODE_ENV = 'development';
process.env.JWT_SECRET_PUBLIK = 'uji-rahasia-publik-integrasi-sipena-bps-0123456789abcdef';
process.env.JWT_SECRET_INTERNAL = 'uji-rahasia-internal-integrasi-sipena-bps-fedcba9876543210';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:3300';
const API = `${BASE}/api`;
const IAPI = `${BASE}/internal-api`;

let lulus = 0;
let gagal = 0;
const daftarGagal = [];

function uji(nama, kondisi, detail) {
  if (kondisi) { lulus += 1; console.log(`  ✓ ${nama}`); }
  else {
    gagal += 1; daftarGagal.push(`${nama}${detail ? ` — ${JSON.stringify(detail).slice(0, 200)}` : ''}`);
    console.log(`  ✗ ${nama}`);
  }
}

async function req(url, { method = 'GET', token, body, formData, mentah = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) payload = formData;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(url, { method, headers, body: payload });
  if (mentah) return { status: res.status, bytes: Buffer.from(await res.arrayBuffer()), tipe: res.headers.get('content-type'), disposisi: res.headers.get('content-disposition') };
  let json = null;
  try { json = await res.json(); } catch (e) { /* bukan JSON */ }
  return { status: res.status, json };
}

// PNG buatan (magic bytes asli) untuk uji unggahan
function pngBytea(warna = [52, 101, 164]) {
  // header PNG minimal + IEND (cukup untuk magic bytes check)
  const header = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const ihdrLen = Buffer.from([0x00, 0x00, 0x00, 0x0D]);
  const ihdrType = Buffer.from('IHDR');
  const ihdr = Buffer.concat([ihdrType, Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]), Buffer.from([0, 0, 0, 0])]);
  const raw = Buffer.from([warna[0], warna[1], warna[2]]);
  const idatLen = Buffer.from([0x00, 0x00, 0x00, 0x04]);
  const idat = Buffer.from('IDAT');
  const iendLen = Buffer.from([0x00, 0x00, 0x00, 0x00]);
  const iend = Buffer.from('IEND');
  return Buffer.concat([header, ihdrLen, ihdr, idatLen, idat, raw, iendLen, iend]);
}

function formDenganFile(fields, jumlahFile = 1) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  for (let i = 0; i < jumlahFile; i += 1) {
    fd.append('files', new Blob([pngBytea([i * 40, 120, 200])], { type: 'image/png' }), `bukti-uji-${i + 1}.png`);
  }
  return fd;
}

async function tungguServer(maksMs = 30000) {
  const mulai = Date.now();
  while (Date.now() - mulai < maksMs) {
    try {
      const r = await fetch(`${BASE}/healthz`);
      if (r.ok) return true;
    } catch (e) { /* belum siap */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function loginPublik(email, sandi) {
  const r = await req(`${API}/auth/login`, { method: 'POST', body: { email, kata_sandi: sandi } });
  return r;
}
async function loginInternal(email, sandi) {
  const r = await req(`${IAPI}/auth/login`, { method: 'POST', body: { email, kata_sandi: sandi } });
  return r;
}

async function jalankanUji() {
  console.log('\n=== 1. Kesehatan & data seed ===');
  const sehat = await req(`${BASE}/healthz`);
  uji('healthz 200', sehat.status === 200);

  const dash = await req(`${IAPI}/dashboard`, { token: (await loginInternal('admin@bpsbandarlampung.id', 'Admin123!')).json.data.token });
  uji('dashboard admin 22 tiket seed', dash.status === 200 && dash.json.data.total === 22, dash.json);
  uji('dashboard per_kanal memuat 4 kanal manual',
    dash.json.data.per_kanal.every((k) => ['Portal Online', 'Tatap Muka', 'WhatsApp', 'Email', 'Surat'].includes(k.kanal)),
    dash.json.data.per_kanal);
  uji('dashboard sla_sop = 3/5 hari kerja + auto-selesai 3/5',
    dash.json.data.sla_sop.verifikasi_hari === 3 && dash.json.data.sla_sop.tindak_lanjut_hari === 5
    && dash.json.data.sla_sop.auto_selesai_tindak_hari === 3 && dash.json.data.sla_sop.auto_selesai_balasan_hari === 5);

  console.log('\n=== 2. Registrasi (akun langsung aktif) + biodata ===');
  const reg = await req(`${API}/auth/register`, { method: 'POST', body: { nama: 'Uji Otomatis', email: 'uji.otomatis@gmail.com', kata_sandi: 'Uji12345' } });
  uji('register 201 (tanpa verifikasi email)', reg.status === 201 && !reg.json.data.butuh_verifikasi, reg.json);

  const loginSesudah = await loginPublik('uji.otomatis@gmail.com', 'Uji12345');
  uji('login langsung berhasil setelah registrasi', loginSesudah.status === 200 && loginSesudah.json.data.token, loginSesudah.json);
  const tokenBaru = loginSesudah.json.data.token;

  const me1 = await req(`${API}/auth/me`, { token: tokenBaru });
  uji('profil: biodata_lengkap=false', me1.status === 200 && me1.json.data.biodata_lengkap === false, me1.json);

  // Gerbang biodata: buat pengaduan tanpa biodata -> 403 biodata_wajib
  const tiketTanpaBio = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: formDenganFile({ id_kategori: '1', prioritas: 'Normal', kronologi: 'Kronologi uji otomatis dengan panjang lebih dari dua puluh karakter.' }) });
  uji('buat tiket tanpa biodata -> 403 biodata_wajib', tiketTanpaBio.status === 403 && tiketTanpaBio.json.data && tiketTanpaBio.json.data.biodata_wajib === true, tiketTanpaBio.json);

  // Biodata: kota/kabupaten input MANUAL (tanpa dropdown) — validasi hanya panjang teks
  const bioSalah = await req(`${API}/auth/biodata`, { method: 'PUT', token: tokenBaru, body: { jenis_kelamin: '', tanggal_lahir: '', pendidikan: '', pekerjaan: 'A', no_hp: 'abc', provinsi: '', kabupaten_kota: 'ab', alamat: 'pendek' } });
  uji('biodata tidak valid -> 422 dengan 8 detail isian (tanpa NIK)', bioSalah.status === 422 && Object.keys(bioSalah.json.data).length === 8 && !bioSalah.json.data.nik, bioSalah.json);

  const bio = await req(`${API}/auth/biodata`, { method: 'PUT', token: tokenBaru, body: {
    jenis_kelamin: 'Laki-laki', tanggal_lahir: '1995-06-15',
    pendidikan: 'Sarjana (S1)', pekerjaan: 'Analis Data', no_hp: '081234567890',
    provinsi: 'Lampung', kabupaten_kota: 'Kota Baru Di Lampung', alamat: 'Jl. Jend. Sudirman No. 123, Kec. Tanjungkarang',
  } });
  uji('biodata tersimpan (kota teks bebas "Kota Baru Di Lampung")', bio.status === 200 && bio.json.data.biodata.kabupaten_kota === 'Kota Baru Di Lampung', bio.json);

  console.log('\n=== 3. Buat tiket pelapor + lampiran WAJIB ===');
  const tanpaFile = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: formDenganFile({ id_kategori: '1', prioritas: 'Normal', kronologi: 'Kronologi uji otomatis dengan panjang lebih dari dua puluh karakter.' }, 0) });
  uji('tiket tanpa lampiran -> 422 files wajib', tanpaFile.status === 422 && tanpaFile.json.data && /wajib/i.test(tanpaFile.json.data.files || ''), tanpaFile.json);

  const berkasPalsu = new FormData();
  berkasPalsu.append('id_kategori', '1');
  berkasPalsu.append('prioritas', 'Normal');
  berkasPalsu.append('kronologi', 'Kronologi uji otomatis dengan panjang cukup.');
  berkasPalsu.append('files', new Blob([Buffer.from('MZexe palsu jpg'.repeat(10))], { type: 'image/png' }), 'palsu.png');
  const palsu = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: berkasPalsu });
  uji('berkas palsu (.exe menamar .png) ditolak', palsu.status === 422, palsu.json);

  const tiket = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: formDenganFile({ id_kategori: '1', prioritas: 'Normal', kronologi: 'Kronologi uji otomatis dengan panjang lebih dari dua puluh karakter.' }, 2) });
  uji('tiket dibuat 201 + no_tiket BPS-', tiket.status === 201 && /^BPS-\d{8}-[A-Z0-9]{4}$/.test(tiket.json.data.no_tiket), tiket.json);
  const idTiket = tiket.json.data.id_pengaduan;

  const daftarSaya = await req(`${API}/pengaduan`, { token: tokenBaru });
  uji('daftar tiket milik pelapor berisi tiket baru + SLA tahap Verifikasi',
    daftarSaya.json.data.items.some((i) => i.id_pengaduan === idTiket)
    && daftarSaya.json.data.items.find((i) => i.id_pengaduan === idTiket).sla.tahap === 'Verifikasi',
    daftarSaya.json.data.items && daftarSaya.json.data.items[0] && daftarSaya.json.data.items[0].sla);

  const detail = await req(`${API}/pengaduan/${idTiket}`, { token: tokenBaru });
  uji('detail tiket: 2 lampiran bukti', detail.json.data.lampiran.length === 2, detail.json.data.lampiran);
  uji('detail tiket: kanal Portal Online', detail.json.data.pengaduan.kanal === 'Portal Online');

  // Unduh lampiran
  const unduh = await req(`${API}/lampiran/${detail.json.data.lampiran[0].id_lampiran}`, { token: tokenBaru, mentah: true });
  uji('unduh lampiran bytes PNG (magic bytes asli)', unduh.status === 200 && unduh.bytes.subarray(1, 4).toString() === 'PNG', unduh.tipe);

  // Hak akses: pelapor lain tidak boleh melihat tiket
  const loginBudi = await loginPublik('budi.santoso@gmail.com', 'Demo1234');
  uji('login pelapor seed', loginBudi.status === 200);
  const aksesLain = await req(`${API}/pengaduan/${idTiket}`, { token: loginBudi.json.data.token });
  uji('tiket milik orang lain -> 403', aksesLain.status === 403, aksesLain.json);

  console.log('\n=== 4. Verifikasi admin + alur status petugas ===');
  const tokenAdmin = (await loginInternal('admin@bpsbandarlampung.id', 'Admin123!')).json.data.token;
  const tokenPst = (await loginInternal('pst@bpsbandarlampung.id', 'Petugas123!')).json.data.token;
  const tokenIpds = (await loginInternal('ipds@bpsbandarlampung.id', 'Petugas123!')).json.data.token;

  const statusSalah = await req(`${IAPI}/pengaduan/${idTiket}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Selesai' } });
  uji('status Baru->Selesai ditolak (alur)', statusSalah.status === 409, statusSalah.json);

  const verifAdmin = await req(`${IAPI}/pengaduan/${idTiket}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi', id_petugas: 2 } });
  uji('admin verifikasi + disposisi pst (tanpa mengubah prioritas)', verifAdmin.status === 200 && verifAdmin.json.data.status === 'Diverifikasi', verifAdmin.json);

  const verifikasiUlang = await req(`${IAPI}/pengaduan/${idTiket}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi' } });
  uji('verifikasi ulang tiket non-Baru -> 409', verifikasiUlang.status === 409, verifikasiUlang.json);

  const detail2 = await req(`${API}/pengaduan/${idTiket}`, { token: tokenBaru });
  uji('SLA pelapor setelah diverifikasi: tahap Tindak lanjut target 5', detail2.json.data.pengaduan.sla && detail2.json.data.pengaduan.sla.tahap === 'Tindak lanjut' && detail2.json.data.pengaduan.sla.target_hari === 5, detail2.json.data.pengaduan.sla);
  uji('verifikasi tanpa field prioritas mempertahankan urgensi pelapor (Normal)', detail2.json.data.pengaduan.prioritas === 'Normal', detail2.json.data.pengaduan.prioritas);
  uji('masa_tanggapan belum ada (belum ada balasan staf)', detail2.json.data.masa_tanggapan === null);

  // v9: admin boleh menyesuaikan urgensi saat verifikasi maupun lewat endpoint khusus
  const tiketUrgent = await req(`${API}/pengaduan`, { method: 'POST', token: loginBudi.json.data.token, formData: formDenganFile({ id_kategori: '1', prioritas: 'Urgent', kronologi: 'Kronologi uji urgensi final pilihan pelapor lebih dari dua puluh karakter.' }, 1) });
  uji('tiket Urgent dari pelapor 201', tiketUrgent.status === 201, tiketUrgent.json);
  const idUrgent = tiketUrgent.json.data.id_pengaduan;

  const prioritasPetugas = await req(`${IAPI}/pengaduan/${idUrgent}/prioritas`, { method: 'PATCH', token: tokenPst, body: { prioritas: 'High' } });
  uji('petugas tidak boleh ubah urgensi (403)', prioritasPetugas.status === 403, prioritasPetugas.json);

  const ubahPrioritasAdmin = await req(`${IAPI}/pengaduan/${idUrgent}/prioritas`, { method: 'PATCH', token: tokenAdmin, body: { prioritas: 'High' } });
  uji('admin ubah urgensi tiket Baru -> 200 + High', ubahPrioritasAdmin.status === 200 && ubahPrioritasAdmin.json.data.prioritas === 'High', ubahPrioritasAdmin.json);

  const verifUrgent = await req(`${IAPI}/pengaduan/${idUrgent}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi', prioritas: 'Normal', id_petugas: null } });
  uji('verifikasi dengan prioritas admin 200 (urgensi diturunkan)', verifUrgent.status === 200 && verifUrgent.json.data.status === 'Diverifikasi', verifUrgent.json);
  uji('prioritas mengikuti pilihan admin (Normal)', verifUrgent.json.data.prioritas === 'Normal', verifUrgent.json.data.prioritas);

  const statusSalahAdmin = await req(`${IAPI}/pengaduan/${idTiket}/status`, { method: 'PATCH', token: tokenAdmin, body: { status: 'Baru' } });
  uji('admin status tujuan tidak sah -> 422', statusSalahAdmin.status === 422, statusSalahAdmin.json);

  const diproses = await req(`${IAPI}/pengaduan/${idTiket}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Diproses' } });
  uji('petugas ubah ke Diproses', diproses.status === 200 && diproses.json.data.status === 'Diproses', diproses.json);

  // Tanggapan staf dengan dokumentasi (multipart)
  const fdTl = new FormData();
  fdTl.append('jenis', 'tindak_lanjut');
  fdTl.append('isi', 'Tindak lanjut selesai diperiksa; hasil dilampirkan.');
  fdTl.append('files', new Blob([pngBytea([200, 80, 40])], { type: 'image/png' }), 'dok-hasil.png');
  const tl = await req(`${IAPI}/pengaduan/${idTiket}/tanggapan`, { method: 'POST', token: tokenPst, formData: fdTl });
  uji('tindak lanjut staf + dokumentasi 201', tl.status === 201 && tl.json.data.jenis === 'tindak_lanjut', tl.json);

  const detail3 = await req(`${API}/pengaduan/${idTiket}`, { token: tokenBaru });
  uji('masa_tanggapan hari kerja tampil setelah tindak lanjut staf',
    detail3.json.data.masa_tanggapan && detail3.json.data.masa_tanggapan.hari_kerja === true
    && detail3.json.data.masa_tanggapan.sisa_hari <= 3 && detail3.json.data.masa_tanggapan.lewat === false,
    detail3.json.data.masa_tanggapan);
  uji('tanggapan tampil dengan lampiran dokumentasi', detail3.json.data.tanggapan.some((t) => t.lampiran.length === 1), detail3.json.data.tanggapan);

  const notifPelapor = await req(`${API}/pengaduan/notifikasi`, { token: tokenBaru });
  uji('notifikasi pelapor memuat tindak lanjut staf',
    notifPelapor.status === 200
    && notifPelapor.json.data.some((n) => n.tipe === 'tindak_lanjut' && n.id_pengaduan === idTiket),
    notifPelapor.json);

  const balasPelapor = await req(`${API}/pengaduan/${idTiket}/tanggapan`, { method: 'POST', token: tokenBaru, body: { jenis: 'balasan', isi: 'Terima kasih, hasil sudah saya terima.' } });
  uji('balasan pelapor 201', balasPelapor.status === 201, balasPelapor.json);

  const detail4 = await req(`${API}/pengaduan/${idTiket}`, { token: tokenBaru });
  uji('balasan pelapor membatalkan auto-selesai (masa_tanggapan null)', detail4.json.data.masa_tanggapan === null, detail4.json.data.masa_tanggapan);

  const selesai = await req(`${IAPI}/pengaduan/${idTiket}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Selesai' } });
  uji('petugas ubah ke Selesai + waktu_selesai', selesai.status === 200 && selesai.json.data.waktu_selesai, selesai.json);

  const balasSetelahSelesai = await req(`${API}/pengaduan/${idTiket}/tanggapan`, { method: 'POST', token: tokenBaru, body: { jenis: 'balasan', isi: 'Coba balas tiket selesai.' } });
  uji('balas tiket Selesai -> 409', balasSetelahSelesai.status === 409, balasSetelahSelesai.json);

  console.log('\n=== 4b. Admin menyelesaikan + petugas mengembalikan ke admin ===');
  // Admin boleh menyelesaikan tiket dari status Diverifikasi (tanpa melalui petugas)
  const tiketAdmin = await req(`${API}/pengaduan`, { method: 'POST', token: loginBudi.json.data.token, formData: formDenganFile({ id_kategori: '2', prioritas: 'Normal', kronologi: 'Tiket aspirasi untuk uji penyelesaian oleh admin, panjang cukup.' }, 0) });
  uji('tiket aspirasi tanpa bukti (bukti opsional) 201', tiketAdmin.status === 201, tiketAdmin.json);
  const idTiketAdmin = tiketAdmin.json.data.id_pengaduan;
  const verifAdminTiket = await req(`${IAPI}/pengaduan/${idTiketAdmin}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi' } });
  uji('verifikasi tiket aspirasi oleh admin 200', verifAdminTiket.status === 200, verifAdminTiket.json);
  const selesaiAdmin = await req(`${IAPI}/pengaduan/${idTiketAdmin}/status`, { method: 'PATCH', token: tokenAdmin, body: { status: 'Selesai' } });
  uji('admin menyelesaikan tiket Diverifikasi -> 200 + waktu_selesai',
    selesaiAdmin.status === 200 && selesaiAdmin.json.data.waktu_selesai, selesaiAdmin.json);

  // Petugas mengembalikan tiket (idUrgent: Diverifikasi, unit PST) ke admin
  const kembali = await req(`${IAPI}/pengaduan/${idUrgent}/kembalikan`, { method: 'POST', token: tokenPst, body: { catatan: 'Perlu keputusan admin atas tiket ini sebelum ditindaklanjuti.' } });
  uji('petugas kembalikan tiket ke admin -> 200 (status Diverifikasi)', kembali.status === 200 && kembali.json.data.status === 'Diverifikasi', kembali.json);
  const detailKembali = await req(`${IAPI}/pengaduan/${idUrgent}`, { token: tokenPst });
  uji('tiket kembali: petugas dilepas + catatan titipan tercatat',
    detailKembali.json.data.pengaduan.nama_petugas === null
    && detailKembali.json.data.tanggapan.some((t) => t.jenis === 'tindak_lanjut' && t.isi.includes('Dikembalikan ke admin')),
    detailKembali.json.data.pengaduan.nama_petugas);

  const notifAdmin = await req(`${IAPI}/notifikasi`, { token: tokenAdmin });
  uji('notifikasi dashboard memuat laporan baru', notifAdmin.status === 200 && notifAdmin.json.data.some((n) => n.tipe === 'baru'), notifAdmin.json);
  uji('notifikasi dashboard memuat titipan kembalikan',
    notifAdmin.json.data.some((n) => n.tipe === 'titipan' && n.id_pengaduan === idUrgent),
    notifAdmin.json.data.filter((n) => n.tipe === 'titipan'));

  const notifPetugas = await req(`${IAPI}/notifikasi`, { token: tokenPst });
  uji('notifikasi petugas (unit) -> 200 array', notifPetugas.status === 200 && Array.isArray(notifPetugas.json.data), notifPetugas.json);

  console.log('\n=== 5. Pencatatan manual 4 kanal resmi (staf) ===');
  const kanalSalah = await req(`${IAPI}/pengaduan`, { method: 'POST', token: tokenPst, formData: (() => { const fd = new FormData(); fd.append('kanal', 'SMS'); fd.append('nama_pelapor', 'Pelapor SMS'); fd.append('tanggal_masuk', '2026-01-01'); fd.append('id_kategori', '1'); fd.append('prioritas', 'Normal'); fd.append('kronologi', 'Laporan lewat SMS harus ditolak karena bukan kanal resmi.'); return fd; })() });
  uji('kanal SMS ditolak (bukan kanal resmi)', kanalSalah.status === 422 && kanalSalah.json.data && /kanal/i.test(JSON.stringify(kanalSalah.json.data)), kanalSalah.json);

  let idManual = null; // tiket manual pertama — dipakai uji dokumentasi tindak lanjut
  for (const kanal of ['Tatap Muka', 'WhatsApp', 'Email', 'Surat']) {
    const fd = new FormData();
    fd.append('kanal', kanal);
    fd.append('nama_pelapor', `Pelapor ${kanal} Uji`);
    fd.append('no_hp_pelapor', '081299988877');
    fd.append('instansi_pelapor', 'Instansi Uji');
    fd.append('tanggal_masuk', new Date().toISOString().slice(0, 10));
    fd.append('id_kategori', '1');
    fd.append('prioritas', 'Normal');
    fd.append('kronologi', 'Pencatatan manual kanal resmi oleh petugas pada uji integrasi otomatis.');
    // eslint-disable-next-line no-await-in-loop
    const r = await req(`${IAPI}/pengaduan`, { method: 'POST', token: tokenPst, formData: fd });
    uji(`kanal ${kanal} tercatat 201`, r.status === 201 && /^BPS-\d{8}-[A-Z0-9]{4}$/.test(r.json.data.no_tiket), r.json);
    if (!idManual && r.status === 201) idManual = r.json.data.id_pengaduan;
  }

  const dash2 = await req(`${IAPI}/dashboard`, { token: tokenAdmin });
  const kanal4 = dash2.json.data.per_kanal.find((k) => k.kanal === 'WhatsApp');
  uji('dashboard per_kanal WhatsApp bertambah', kanal4 && kanal4.jumlah >= 2, dash2.json.data.per_kanal);

  console.log('\n=== 5b. Dokumentasi tindak lanjut WAJIB + gerbang Selesai (v8) ===');
  const verifManual = await req(`${IAPI}/pengaduan/${idManual}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi' } });
  uji('verifikasi tiket manual 200', verifManual.status === 200, verifManual.json);

  const diprosesManual = await req(`${IAPI}/pengaduan/${idManual}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Diproses' } });
  uji('tiket manual Diproses', diprosesManual.status === 200, diprosesManual.json);

  const selesaiTanpaDok = await req(`${IAPI}/pengaduan/${idManual}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Selesai' } });
  uji('Selesai tanpa dokumentasi -> 409 + pesan jelas',
    selesaiTanpaDok.status === 409 && /dokumentasi/i.test(selesaiTanpaDok.json.message || ''), selesaiTanpaDok.json);

  const tlTanpaBerkas = new FormData();
  tlTanpaBerkas.append('jenis', 'tindak_lanjut');
  tlTanpaBerkas.append('isi', 'Tindak lanjut tanpa dokumentasi harus ditolak sistem.');
  const tlKosong = await req(`${IAPI}/pengaduan/${idManual}/tanggapan`, { method: 'POST', token: tokenPst, formData: tlTanpaBerkas });
  uji('tindak lanjut tanpa berkas -> 422 + pesan wajib',
    tlKosong.status === 422 && tlKosong.json.data && /wajib/i.test(tlKosong.json.data.files || ''), tlKosong.json);

  const tlPdf = new FormData();
  tlPdf.append('jenis', 'tindak_lanjut');
  tlPdf.append('isi', 'Dokumentasi hanya PDF tidak dihitung sebagai foto/video.');
  tlPdf.append('files', new Blob([Buffer.from('%PDF-1.4\n% contoh dokumen pdf uji\n')], { type: 'application/pdf' }), 'dok-uji.pdf');
  const tlPdfHasil = await req(`${IAPI}/pengaduan/${idManual}/tanggapan`, { method: 'POST', token: tokenPst, formData: tlPdf });
  uji('tindak lanjut hanya PDF -> 422 (PDF bukan foto/video)',
    tlPdfHasil.status === 422 && tlPdfHasil.json.data && /foto\/video/i.test(tlPdfHasil.json.data.files || ''), tlPdfHasil.json);

  const balasanStaf = await req(`${IAPI}/pengaduan/${idManual}/tanggapan`, { method: 'POST', token: tokenPst, body: { jenis: 'balasan', isi: 'Balasan biasa tanpa dokumentasi tetap boleh.' } });
  uji('balasan staf tanpa berkas tetap 201 (aturan hanya tindak_lanjut)', balasanStaf.status === 201, balasanStaf.json);

  const tlBerkas = new FormData();
  tlBerkas.append('jenis', 'tindak_lanjut');
  tlBerkas.append('isi', 'Penanganan selesai; hasil pekerjaan difoto sebagai dokumentasi.');
  tlBerkas.append('files', new Blob([pngBytea([90, 40, 200])], { type: 'image/png' }), 'dok-uji.png');
  const tlOke = await req(`${IAPI}/pengaduan/${idManual}/tanggapan`, { method: 'POST', token: tokenPst, formData: tlBerkas });
  uji('tindak lanjut dengan foto 201', tlOke.status === 201, tlOke.json);

  const selesaiOke = await req(`${IAPI}/pengaduan/${idManual}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Selesai' } });
  uji('Selesai setelah dokumentasi -> 200 + waktu_selesai',
    selesaiOke.status === 200 && selesaiOke.json.data.waktu_selesai, selesaiOke.json);

  console.log('\n=== 6. Laporan & CSV ===');
  const hariIni = new Date().toISOString().slice(0, 10);
  const laporan = await req(`${IAPI}/laporan?dari=${hariIni}&sampai=${hariIni}`, { token: tokenAdmin });
  uji('laporan periode hari ini >= 5 tiket (1 portal + 4 manual)', laporan.status === 200 && laporan.json.data.total >= 5, laporan.json.data.total);
  uji('laporan memuat nama Kepala dari pengaturan',
    laporan.status === 200 && laporan.json.data.kepala && typeof laporan.json.data.kepala.nama === 'string',
    laporan.json && laporan.json.data.kepala);

  const aturAwal = await req(`${IAPI}/pengaturan`, { token: tokenAdmin });
  uji('pengaturan laporan dapat dibaca admin', aturAwal.status === 200 && typeof aturAwal.json.data.kepala_nama === 'string', aturAwal.json);
  const simpanAtur = await req(`${IAPI}/pengaturan`, { method: 'PUT', token: tokenAdmin, body: { kepala_nama: 'Drs. Kepala Uji, M.Si.', kepala_nip: '19800101 200501 1 001' } });
  uji('admin menyimpan nama Kepala -> 200', simpanAtur.status === 200 && simpanAtur.json.data.kepala_nama === 'Drs. Kepala Uji, M.Si.', simpanAtur.json);
  const laporanKepala = await req(`${IAPI}/laporan?dari=${hariIni}&sampai=${hariIni}`, { token: tokenAdmin });
  uji('laporan berikutnya memakai Kepala baru', laporanKepala.json.data.kepala.nama === 'Drs. Kepala Uji, M.Si.', laporanKepala.json.data.kepala);

  const csv = await req(`${IAPI}/laporan/export.csv?dari=${hariIni}&sampai=${hariIni}`, { token: tokenAdmin, mentah: true });
  uji('CSV BOM + kolom v7', csv.status === 200 && csv.bytes[0] === 0xEF && csv.bytes.toString('utf8').includes('No Tiket;Tanggal;Kanal'), csv.tipe);

  const csvPetugas = await req(`${IAPI}/laporan/export.csv?dari=${hariIni}&sampai=${hariIni}`, { token: tokenPst });
  uji('petugas tidak boleh laporan (403)', csvPetugas.status === 403, csvPetugas.json);

  console.log('\n=== 7. Data master & pengguna ===');
  const unit = await req(`${IAPI}/unit-kerja`, { method: 'POST', token: tokenAdmin, body: { nama_unit: 'Bidang Uji Coba' } });
  uji('unit baru 201', unit.status === 201 && unit.json.data.id_unit > 0, unit.json);

  const katBaru = await req(`${IAPI}/kategori`, { method: 'POST', token: tokenAdmin, body: { nama_kategori: 'Kategori Uji', id_unit: unit.json.data.id_unit } });
  uji('kategori baru 201 + nama_unit', katBaru.status === 201 && katBaru.json.data.nama_unit === 'Bidang Uji Coba', katBaru.json);

  const katDuplikat = await req(`${IAPI}/kategori`, { method: 'POST', token: tokenAdmin, body: { nama_kategori: 'Kategori Uji', id_unit: unit.json.data.id_unit } });
  uji('kategori duplikat -> 409', katDuplikat.status === 409, katDuplikat.json);

  const katDipakai = await req(`${IAPI}/kategori/${katBaru.json.data.id_kategori}`, { method: 'DELETE', token: tokenAdmin });
  uji('hapus kategori yang belum dipakai -> OK', katDipakai.status === 200, katDipakai.json);

  const katLama = await req(`${IAPI}/kategori/1`, { method: 'DELETE', token: tokenAdmin });
  uji('hapus kategori yang dipakai tiket -> 409', katLama.status === 409, katLama.json);

  const unitDipakai = await req(`${IAPI}/unit-kerja/${unit.json.data.id_unit}`, { method: 'DELETE', token: tokenAdmin });
  uji('hapus unit yang dipakai kategori -> 409 (kategori lama dihapus dulu) atau 200', [200, 409].includes(unitDipakai.status));

  const petugasBaru = await req(`${IAPI}/pengguna`, { method: 'POST', token: tokenAdmin, body: { nama: 'Petugas Uji', email: 'petugas.uji@bpsbandarlampung.id', peran: 'petugas', id_unit: 1, kata_sandi: 'Uji12345' } });
  uji('buat petugas baru 201', petugasBaru.status === 201, petugasBaru.json);

  const loginPetugasBaru = await loginInternal('petugas.uji@bpsbandarlampung.id', 'Uji12345');
  uji('petugas baru dapat login', loginPetugasBaru.status === 200, loginPetugasBaru.json);

  // Tabel terpisah v8: email harus unik lintas tabel pelapor & staf
  const stafEmailBentrok = await req(`${IAPI}/pengguna`, { method: 'POST', token: tokenAdmin, body: { nama: 'Staf Email Bentrok', email: 'budi.santoso@gmail.com', peran: 'petugas', id_unit: 1, kata_sandi: 'Uji12345' } });
  uji('buat staf dengan email milik pelapor -> 409 (unik lintas tabel)', stafEmailBentrok.status === 409, stafEmailBentrok.json);

  const pelaporEmailBentrok = await req(`${API}/auth/register`, { method: 'POST', body: { nama: 'Pelapor Email Bentrok', email: 'pst@bpsbandarlampung.id', kata_sandi: 'Uji12345' } });
  uji('registrasi pelapor dengan email staf -> 409 (unik lintas tabel)', pelaporEmailBentrok.status === 409, pelaporEmailBentrok.json);

  const pelaporList = await req(`${IAPI}/pengguna/pelapor`, { token: tokenAdmin });
  uji('admin melihat daftar pelapor + biodata', pelaporList.status === 200 && pelaporList.json.data.some((p) => p.email === 'uji.otomatis@gmail.com' && p.biodata_lengkap), pelaporList.json.data && pelaporList.json.data.length);

  const pelaporPetugas = await req(`${IAPI}/pengguna/pelapor`, { token: tokenIpds });
  uji('petugas tidak boleh lihat biodata pelapor (403)', pelaporPetugas.status === 403, pelaporPetugas.json);

  // Tabel terpisah v8: daftar staf hanya berisi petugas/admin, tanpa akun pelapor
  const daftarStaf = await req(`${IAPI}/pengguna`, { token: tokenAdmin });
  uji('daftar staf hanya petugas/admin (tanpa akun pelapor, tabel terpisah)',
    daftarStaf.status === 200 && daftarStaf.json.data.every((s) => ['petugas', 'admin'].includes(s.peran))
    && !daftarStaf.json.data.some((s) => s.email === 'budi.santoso@gmail.com'),
    daftarStaf.json.data && daftarStaf.json.data.map((s) => s.email));

  const unitHapusBaru = await req(`${IAPI}/unit-kerja/${unit.json.data.id_unit}`, { method: 'DELETE', token: tokenAdmin });
  uji('unit uji tidak ada lagi (terhapus sebelumnya / sudah tidak ada)', [200, 404].includes(unitHapusBaru.status), unitHapusBaru.json);

  console.log('\n=== 8. Cari tiket & filter ===');
  const cari = await req(`${API}/pengaduan/cari/BPS-DEMO01`, { token: loginBudi.json.data.token });
  uji('cari BPS-DEMO01 oleh pemilik', cari.status === 200 && cari.json.data.no_tiket === 'BPS-DEMO01', cari.json);

  const cariBukanMilik = await req(`${API}/pengaduan/cari/BPS-DEMO02`, { token: loginBudi.json.data.token });
  uji('cari tiket orang lain -> 404 (tidak bocor)', cariBukanMilik.status === 404, cariBukanMilik.json);

  const filterKanal = await req(`${IAPI}/pengaduan?kanal=WhatsApp`, { token: tokenAdmin });
  uji('filter kanal WhatsApp semua baris WhatsApp', filterKanal.status === 200 && filterKanal.json.data.items.every((i) => i.kanal === 'WhatsApp'), filterKanal.json.data.total);

  const petugasList = await req(`${IAPI}/pengaduan`, { token: tokenIpds });
  uji('petugas hanya melihat tiket unitnya',
    petugasList.status === 200 && petugasList.json.data.items.every((i) => i.nama_unit === 'Bidang IPDS' || i.id_petugas === 4),
    petugasList.json.data.items.slice(0, 3).map((i) => i.nama_unit));

  console.log('\n=== 9. Kepala halaman + portal terpisah ===');
  const tokenPublikDiInternal = await req(`${IAPI}/dashboard`, { token: loginBudi.json.data.token });
  uji('token publik ditolak di API internal', tokenPublikDiInternal.status === 401, tokenPublikDiInternal.json);

  const stafDiPublik = await loginPublik('admin@bpsbandarlampung.id', 'Admin123!');
  uji('login staf di portal publik ditolak generik', stafDiPublik.status === 401 && stafDiPublik.json.message === 'Email atau kata sandi salah.', stafDiPublik.json);

  const pelaporDiInternal = await loginInternal('budi.santoso@gmail.com', 'Demo1234');
  uji('login pelapor di portal internal ditolak generik (tabel terpisah)', pelaporDiInternal.status === 401 && pelaporDiInternal.json.message === 'Email atau kata sandi salah.', pelaporDiInternal.json);

  const petugasBaruDiPublik = await loginPublik('petugas.uji@bpsbandarlampung.id', 'Uji12345');
  uji('login petugas baru di portal publik ditolak (tabel terpisah)', petugasBaruDiPublik.status === 401, petugasBaruDiPublik.json);

  const halamanInternal = await fetch(`${BASE}/internal/login.html`);
  uji('frontend internal disajikan di /internal/', halamanInternal.status === 200 && (await halamanInternal.text()).includes('Portal Internal'));

  const html = await (await fetch(`${BASE}/panduan.html`)).text();
  uji('panduan publik memuat bagian SOP', html.includes('SOP Penanganan Pengaduan (Dokumen Resmi)'));
  const bioHtml = await (await fetch(`${BASE}/biodata.html`)).text();
  uji('biodata kota/kabupaten input manual (tanpa datalist)', bioHtml.includes('id="kabupaten_kota"') && !bioHtml.includes('datalist'));

  console.log('\n=== 10. GET daftar master & pengguna (regresi pg-mem 500) ===');
  const unitList = await req(`${IAPI}/unit-kerja`, { token: tokenAdmin });
  uji('admin GET daftar unit-kerja 200 + jumlah_kategori',
    unitList.status === 200 && Array.isArray(unitList.json.data)
    && unitList.json.data.every((u) => Number.isInteger(u.jumlah_kategori)), unitList.json);
  uji('daftar unit-kerja memuat unit seed + unit uji',
    unitList.status === 200 && unitList.json.data.some((u) => u.nama_unit === 'Sekretariat (PST)' && u.jumlah_kategori >= 3),
    unitList.json.data);

  const katList = await req(`${IAPI}/kategori`, { token: tokenAdmin });
  uji('admin GET daftar kategori 200', katList.status === 200 && Array.isArray(katList.json.data) && katList.json.data.length > 0, katList.json);

  const stafList2 = await req(`${IAPI}/pengguna`, { token: tokenAdmin });
  uji('admin GET daftar pengguna staf 200', stafList2.status === 200 && Array.isArray(stafList2.json.data) && stafList2.json.data.length > 0, stafList2.json);

  const pelaporList2 = await req(`${IAPI}/pengguna/pelapor`, { token: tokenAdmin });
  uji('admin GET daftar pelapor 200', pelaporList2.status === 200 && Array.isArray(pelaporList2.json.data) && pelaporList2.json.data.length > 0, pelaporList2.json);

  const unitPetugas = await req(`${IAPI}/unit-kerja`, { token: tokenPst });
  uji('petugas GET daftar unit-kerja 200 (tanpa requireRole)', unitPetugas.status === 200, unitPetugas.json);
  const katPetugas = await req(`${IAPI}/kategori`, { token: tokenPst });
  uji('petugas GET daftar kategori 200', katPetugas.status === 200, katPetugas.json);

  const katPublik = await req(`${API}/kategori`, { token: tokenBaru });
  uji('pelapor GET kategori publik 200', katPublik.status === 200 && Array.isArray(katPublik.json.data), katPublik.json);
  uji('kategori publik = 3 tiket + 1 kanal WBS',
    katPublik.json.data.length === 4
    && katPublik.json.data.filter((k) => !k.is_wbs).length === 3
    && katPublik.json.data.some((k) => k.is_wbs && /WBS/i.test(k.nama_kategori)),
    katPublik.json.data.map((k) => k.nama_kategori));
  const katPengaduan = katPublik.json.data.find((k) => k.nama_kategori === 'Pengaduan');
  const katAspirasi = katPublik.json.data.find((k) => k.nama_kategori === 'Aspirasi');
  const katWbs = katPublik.json.data.find((k) => k.is_wbs);
  uji('flag bukti: Pengaduan wajib, Aspirasi opsional',
    katPengaduan && katPengaduan.wajib_bukti === true && katAspirasi && katAspirasi.wajib_bukti === false,
    { pengaduan: katPengaduan && katPengaduan.wajib_bukti, aspirasi: katAspirasi && katAspirasi.wajib_bukti });
  uji('kategori WBS tanpa kewajiban bukti', katWbs && katWbs.wajib_bukti === false, katWbs);

  const kategoriAdmin = await req(`${IAPI}/kategori`, { token: tokenAdmin });
  uji('admin juga memiliki kategori kanal WBS',
    kategoriAdmin.status === 200 && kategoriAdmin.json.data.some((k) => k.is_wbs === true),
    kategoriAdmin.json.data.map((k) => k.nama_kategori));

  console.log('\n=== 10b. WBS: kategori kanal tautan + konfirmasi + rekap internal ===');
  const idKatWbs = String(katWbs.id_kategori);

  const wbsTanpaKonfirmasi = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: formDenganFile({ id_kategori: idKatWbs, prioritas: 'Normal' }, 0) });
  uji('WBS tanpa centang konfirmasi -> 422 wbs_dibuka',
    wbsTanpaKonfirmasi.status === 422 && wbsTanpaKonfirmasi.json.data
    && /konfirmasi|membuka/i.test(wbsTanpaKonfirmasi.json.data.wbs_dibuka || ''), wbsTanpaKonfirmasi.json);

  const wbsBerkas = new FormData();
  wbsBerkas.append('id_kategori', idKatWbs);
  wbsBerkas.append('wbs_dibuka', 'true');
  wbsBerkas.append('files', new Blob([pngBytea([10, 20, 30])], { type: 'image/png' }), 'bukti.png');
  const wbsDenganBerkas = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: wbsBerkas });
  uji('WBS menolak lampiran -> 422',
    wbsDenganBerkas.status === 422
    && /lampiran/i.test((wbsDenganBerkas.json.data && wbsDenganBerkas.json.data.files) || ''), wbsDenganBerkas.json);

  const wbsKirim = await req(`${API}/pengaduan`, { method: 'POST', token: tokenBaru, formData: formDenganFile({ id_kategori: idKatWbs, wbs_dibuka: 'true' }, 0) });
  uji('kirim konfirmasi WBS 201 + no_tiket', wbsKirim.status === 201 && /^BPS-/.test(wbsKirim.json.data.no_tiket), wbsKirim.json);
  const idTiketWbs = wbsKirim.json.data.id_pengaduan;

  const detailWbs = await req(`${API}/pengaduan/${idTiketWbs}`, { token: tokenBaru });
  const pWbs = detailWbs.status === 200 && detailWbs.json.data.pengaduan;
  uji('tiket WBS tercatat: kategori WBS, prioritas Normal, kronologi menjelaskan tautan',
    pWbs && pWbs.id_kategori === Number(idKatWbs) && pWbs.prioritas === 'Normal'
    && /WBS/.test(pWbs.kronologi || ''), pWbs);

  const wbsPetugas = await req(`${IAPI}/wbs`, { token: tokenPst });
  uji('petugas GET rekap WBS -> 403', wbsPetugas.status === 403, wbsPetugas.json);

  const wbsRekap = await req(`${IAPI}/wbs`, { token: tokenAdmin });
  const barisUjiWbs = wbsRekap.status === 200 && wbsRekap.json.data.daftar.find((p) => p.id_pengaduan === idTiketWbs);
  uji('admin GET rekap WBS 200 + total/sudah/belum konsisten',
    wbsRekap.status === 200
    && wbsRekap.json.data.tautan === 'https://pengaduan.web.bps.go.id/wbs/beranda'
    && wbsRekap.json.data.total_laporan === wbsRekap.json.data.daftar.length
    && Number.isInteger(wbsRekap.json.data.sudah_konfirmasi)
    && Number.isInteger(wbsRekap.json.data.belum_konfirmasi)
    && wbsRekap.json.data.sudah_konfirmasi + wbsRekap.json.data.belum_konfirmasi === wbsRekap.json.data.total_laporan,
    wbsRekap.status === 200 ? { total: wbsRekap.json.data.total_laporan, sudah: wbsRekap.json.data.sudah_konfirmasi } : wbsRekap.json);
  uji('rekap WBS memuat tiket baru + konfirmasi tercatat',
    barisUjiWbs && barisUjiWbs.sudah_konfirmasi === true && !!barisUjiWbs.waktu_konfirmasi
    && barisUjiWbs.no_tiket === wbsKirim.json.data.no_tiket, barisUjiWbs);

  // WBS menyatu dengan daftar pengaduan biasa: nama pelapor tetap ada,
  // hanya disposisi ke petugas yang tidak tersedia.
  const daftarWbs = await req(`${IAPI}/pengaduan?limit=50`, { token: tokenAdmin });
  const barisDaftarWbs = daftarWbs.status === 200 && daftarWbs.json.data.items.find((x) => x.id_pengaduan === idTiketWbs);
  uji('tiket WBS masuk daftar pengaduan + nama pelapor tetap ada',
    barisDaftarWbs && barisDaftarWbs.is_wbs === true && !!barisDaftarWbs.nama_pelapor
    && pWbs && barisDaftarWbs.nama_pelapor === pWbs.nama_pelapor, barisDaftarWbs);
  uji('detail WBS memuat konfirmasi sudah membuka WBS',
    detailWbs.status === 200 && detailWbs.json.data.wbs
    && detailWbs.json.data.wbs.sudah_konfirmasi === true
    && detailWbs.json.data.wbs.tautan === 'https://pengaduan.web.bps.go.id/wbs/beranda',
    detailWbs.json.data && detailWbs.json.data.wbs);

  const wbsDisposisi = await req(`${IAPI}/pengaduan/${idTiketWbs}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi', id_petugas: 2 } });
  uji('WBS menolak disposisi ke petugas -> 422',
    wbsDisposisi.status === 422
    && /disposisi/i.test((wbsDisposisi.json.data && wbsDisposisi.json.data.id_petugas) || ''), wbsDisposisi.json);

  const wbsVerif = await req(`${IAPI}/pengaduan/${idTiketWbs}/verifikasi`, { method: 'PATCH', token: tokenAdmin, body: { aksi: 'verifikasi', prioritas: 'Urgent' } });
  uji('WBS otomatis diterima: Diverifikasi tanpa disposisi, urgensi Normal, tanpa SLA',
    detailWbs.status === 200
    && detailWbs.json.data.pengaduan.status === 'Diverifikasi'
    && !detailWbs.json.data.pengaduan.id_petugas
    && detailWbs.json.data.pengaduan.prioritas === 'Normal'
    && detailWbs.json.data.pengaduan.sla === null
    && detailWbs.json.data.riwayat.some((r) => r.status_baru === 'Diverifikasi'),
    detailWbs.json.data && detailWbs.json.data.pengaduan);
  uji('verifikasi ulang tiket WBS (sudah Diverifikasi) -> 409',
    wbsVerif.status === 409, wbsVerif.json);

  const wbsPetugasStatus = await req(`${IAPI}/pengaduan/${idTiketWbs}/status`, { method: 'PATCH', token: tokenPst, body: { status: 'Diproses' } });
  uji('petugas tidak dapat menangani tiket WBS -> 403', wbsPetugasStatus.status === 403, wbsPetugasStatus.json);
}

// ---------- Uji gerbang Selesai dengan tindak lanjut berlampiran PDF saja ----------
// Tiket PDF disisipkan lewat jalur data/seed (db/demo-data.js, env
// SIPENA_UJI_SEED=pdf-gate) pada SERVER KEDUA (port 3302) agar data seed
// utama 22 tiket tidak terganggu.
async function ujiGerbangPdfSeed() {
  console.log('\n=== 11. Gerbang Selesai: tindak lanjut berlampiran PDF saja (jalur seed) ===');
  const BASE2 = 'http://localhost:3302';
  const IAPI2 = `${BASE2}/internal-api`;

  const anakPdf = spawn(process.execPath, [serverPath], {
    env: { ...process.env, SIPENA_DEMO: 'inmem', PORT: '3302', SIPENA_UJI_SEED: 'pdf-gate' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logPdf = '';
  anakPdf.stdout.on('data', (d) => { logPdf += d; });
  anakPdf.stderr.on('data', (d) => { logPdf += d; });

  try {
    let siap = false;
    const mulai = Date.now();
    while (Date.now() - mulai < 30000) {
      try {
        const r = await fetch(`${BASE2}/healthz`);
        if (r.ok) { siap = true; break; }
      } catch (e) { /* belum siap */ }
      await new Promise((r) => setTimeout(r, 400));
    }
    uji('server kedua (seed pdf-gate) siap', siap, logPdf.slice(-500));
    if (!siap) return;

    const tokenPstPdf = (await req(`${IAPI2}/auth/login`, { method: 'POST', body: { email: 'pst@bpsbandarlampung.id', kata_sandi: 'Petugas123!' } })).json.data.token;

    const cari = await req(`${IAPI2}/pengaduan/cari/BPS-UJIGAT`, { token: tokenPstPdf });
    uji('tiket seed BPS-UJIGAT ditemukan (status Diproses)',
      cari.status === 200 && cari.json.data.status === 'Diproses', cari.json);
    const idPdf = cari.json.data.id_pengaduan;

    const detail = await req(`${IAPI2}/pengaduan/${idPdf}`, { token: tokenPstPdf });
    const tl = detail.json.data.tanggapan.filter((t) => t.jenis === 'tindak_lanjut');
    const lampiranTl = tl.flatMap((t) => t.lampiran);
    uji('tindak lanjut seed berlampiran PDF saja (1 lampiran application/pdf)',
      lampiranTl.length === 1 && lampiranTl[0].jenis === 'application/pdf', lampiranTl);

    const selesaiPdf = await req(`${IAPI2}/pengaduan/${idPdf}/status`, { method: 'PATCH', token: tokenPstPdf, body: { status: 'Selesai' } });
    uji('Selesai ditolak 409 walau ada lampiran tindak lanjut (PDF bukan foto/video)',
      selesaiPdf.status === 409 && /dokumentasi/i.test(selesaiPdf.json.message || ''), selesaiPdf.json);

    const statusKini = await req(`${IAPI2}/pengaduan/${idPdf}`, { token: tokenPstPdf });
    uji('status tetap Diproses setelah penolakan',
      statusKini.status === 200 && statusKini.json.data.pengaduan.status === 'Diproses', statusKini.json.data.status);
  } finally {
    anakPdf.kill('SIGINT');
    await new Promise((r) => setTimeout(r, 300));
  }
}

// ---------- Uji TRUST_PROXY & CSP_UPGRADE_HTTP (env baru) ----------
// Dua server tambahan dengan konfigurasi berbeda:
//   C (3304): TRUST_PROXY=2 + CSP_UPGRADE_HTTP=false
//   D (3305): bawaan (tanpa TRUST_PROXY, CSP bawaan)
// Perilaku rate limit diperiksa lewat endpoint lupa-sandi (batas 10/jam per IP,
// tidak dipakai uji lain) supaya bucket 127.0.0.1 server utama tidak terganggu.
async function ujiTrustProxyCsp() {
  console.log('\n=== 12. TRUST_PROXY (XFF → rate limit) & CSP_UPGRADE_HTTP ===');

  async function serverLain(port, tambahanEnv) {
    const anakSrv = spawn(process.execPath, [serverPath], {
      env: { ...process.env, SIPENA_DEMO: 'inmem', PORT: String(port), ...tambahanEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    anakSrv.stdout.on('data', (d) => { log += d; });
    anakSrv.stderr.on('data', (d) => { log += d; });
    let siap = false;
    const mulai = Date.now();
    while (Date.now() - mulai < 30000) {
      try {
        const r = await fetch(`http://localhost:${port}/healthz`);
        if (r.ok) { siap = true; break; }
      } catch (e) { /* belum siap */ }
      await new Promise((r) => setTimeout(r, 300));
    }
    return { anakSrv, log, siap, base: `http://localhost:${port}` };
  }

  // Server C: TRUST_PROXY=2 + CSP_UPGRADE_HTTP=false
  const c = await serverLain(3304, { TRUST_PROXY: '2', CSP_UPGRADE_HTTP: 'false' });
  try {
    uji('server TRUST_PROXY=2 & CSP_UPGRADE_HTTP=false siap', c.siap, c.log.slice(-400));
    if (c.siap) {
      const csp = (await fetch(`${c.base}/panduan.html`)).headers.get('content-security-policy') || '';
      uji('CSP tanpa upgrade-insecure-requests saat CSP_UPGRADE_HTTP=false',
        csp.length > 0 && !csp.includes('upgrade-insecure-requests'), csp);
      uji('CSP tetap memuat default-src self & frame-ancestors none',
        csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'"), csp);

      // XFF dipercaya: rantai klien → proxy1 → (socket) → server. Dengan
      // TRUST_PROXY=2, dua hop dari server dipercaya (socket + proxy1),
      // sehingga req.ip = klien — tiap klien unik punya bucket sendiri →
      // 11 permintaan unik tanpa 429.
      let kena429 = 0;
      for (let i = 0; i < 11; i += 1) {
        const r = await fetch(`${c.base}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.100.${i + 1}, 10.0.0.1` },
          body: JSON.stringify({ email: `tanpa-akun-${i}@contoh.id` }),
        });
        if (r.status === 429) kena429 += 1;
      }
      uji('TRUST_PROXY=2: 11 klien XFF unik → tidak ada 429 (XFF dipercaya)', kena429 === 0, { kena429 });
    }
  } finally {
    c.anakSrv.kill('SIGINT');
    await new Promise((r) => setTimeout(r, 300));
  }

  // Server D: konfigurasi bawaan — XFF diabaikan, semua masuk satu bucket
  const d = await serverLain(3305, {});
  try {
    uji('server bawaan (tanpa TRUST_PROXY) siap', d.siap, d.log.slice(-400));
    if (d.siap) {
      const csp = (await fetch(`${d.base}/healthz`)).headers.get('content-security-policy') || '';
      uji('CSP bawaan memuat upgrade-insecure-requests', csp.includes('upgrade-insecure-requests'), csp);

      let kena429 = 0;
      let statusTerakhir = 0;
      for (let i = 0; i < 11; i += 1) {
        const r = await fetch(`${d.base}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.101.${i + 1}` },
          body: JSON.stringify({ email: `tanpa-akun-${i}@contoh.id` }),
        });
        statusTerakhir = r.status;
        if (r.status === 429) kena429 += 1;
      }
      uji('tanpa TRUST_PROXY: XFF diabaikan → permintaan ke-11 kena 429',
        kena429 === 1 && statusTerakhir === 429, { kena429, statusTerakhir });
    }
  } finally {
    d.anakSrv.kill('SIGINT');
    await new Promise((r) => setTimeout(r, 300));
  }
}

// ---------- Uji npm run seed:produksi ----------
// 13a-13c: inti seed (isiProduksi) diuji IN-PROCESS pada pg-mem berisi SKEMA
// SAJA (tanpa data demo) — memverifikasi isi basis data langsung.
// 13d-13f: CLI dipanggil sebagai proses anak (jalur pg-mem uji otomatis
// SIPENA_UJI_SEED=inmem di dalam scripts/seed-produksi.js).
async function ujiSeedProduksi() {
  console.log('\n=== 13. npm run seed:produksi (unit + kategori resmi + 1 admin, tanpa demo) ===');
  const { isiProduksi, validasiProduksi } = require('../scripts/seed-produksi');
  const { cocokSandi } = require('../src/utils/sandi');

  // Basis data uji: skema saja, TANPA data demo apa pun
  const { newDb } = require('pg-mem');
  const dbUji = newDb();
  const Adapter = dbUji.adapters.createPg();
  const poolUji = new Adapter.Pool({});
  const skema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((b) => !/^DROP TABLE/i.test(b.trim()))
    .join('\n');
  await poolUji.query(skema);
  const q = (sql, params) => poolUji.query(sql, params);
  const hitung = async (tabel) => Number((await q(`SELECT COUNT(*) AS n FROM ${tabel}`)).rows[0].n);

  // 13a Validasi identik dengan aplikasi
  const sandiLemah = (() => {
    try { validasiProduksi({ email: 'a@b.id', sandi: 'lemah' }); return false; }
    catch (e) { return /minimal 8/.test(e.message + JSON.stringify(e.rincian || {})); }
  })();
  uji('seed:produksi sandi lemah ditolak (aturan sama dgn aplikasi)', sandiLemah);

  const emailSalah = (() => {
    try { validasiProduksi({ email: 'bukan-email', sandi: 'SandiKuat123' }); return false; }
    catch (e) { return /email/i.test(e.message + JSON.stringify(e.rincian || {})); }
  })();
  uji('seed:produksi email tidak valid ditolak', emailSalah);

  // 13b Isi produksi pada basis data bersih
  const hasil = await isiProduksi({ query: q }, {
    email: 'admin.produksi@bpsbandarlampung.id', sandi: 'Produksi123', nama: 'Admin Produksi Uji',
  });
  uji('isiProduksi: 3 unit kerja dibuat', hasil.total_unit === 3 && hasil.unit_baru === 3, hasil);
  uji('isiProduksi: 4 kategori resmi dibuat (3 tiket + WBS)', hasil.total_kategori === 4 && hasil.kategori_baru === 4, hasil);
  uji('isiProduksi: admin dibuat dengan id_staf', hasil.admin.id_staf > 0, hasil.admin);

  const stafRows = (await q('SELECT nama, email, kata_sandi, peran, id_unit, aktif FROM staf')).rows;
  uji('tabel staf berisi TEPAT 1 baris admin', stafRows.length === 1 && stafRows[0].peran === 'admin', stafRows.map((s) => s.email));
  uji('hash sandi admin cocok dengan sandi asli (scrypt)', cocokSandi('Produksi123', stafRows[0].kata_sandi) === true);
  uji('sandi salah tidak cocok dengan hash', cocokSandi('Salah123', stafRows[0].kata_sandi) === false);
  const idSekretariat = (await q("SELECT id_unit FROM unit_kerja WHERE nama_unit = 'Sekretariat (PST)'")).rows[0].id_unit;
  uji('admin terhubung unit Sekretariat (PST)', stafRows[0].id_unit === idSekretariat && stafRows[0].aktif === true);
  const katRows = (await q('SELECT nama_kategori FROM kategori ORDER BY id_kategori')).rows.map((r) => r.nama_kategori);
  uji('kategori resmi SOP + kanal WBS',
    JSON.stringify(katRows) === JSON.stringify(['Pengaduan', 'Aspirasi', 'Permintaan Informasi', 'Whistleblowing System (WBS)']), katRows);

  uji('TANPA akun pelapor demo (pelapor = 0)', (await hitung('pelapor')) === 0);
  uji('TANPA petugas demo lain (staf = 1)', (await hitung('staf')) === 1);
  uji('TANPA tiket demo (pengaduan = 0)', (await hitung('pengaduan')) === 0);
  uji('TANPA tanggapan demo', (await hitung('tanggapan')) === 0);
  uji('TANPA lampiran demo', (await hitung('lampiran')) === 0);
  uji('TANPA riwayat status demo', (await hitung('riwayat_status')) === 0);
  uji('TANPA token autentikasi demo', (await hitung('token_autentikasi')) === 0);

  // 13c Idempoten & unik lintas tabel
  const ulang = await isiProduksi({ query: q }, {
    email: 'admin2.produksi@bpsbandarlampung.id', sandi: 'Produksi124', nama: 'Admin Kedua',
  });
  uji('jalankan ulang: unit tidak terduplikasi (tetap 3)', ulang.total_unit === 3 && ulang.unit_baru === 0, ulang);
  uji('jalankan ulang: kategori tidak terduplikasi (tetap 4)', ulang.total_kategori === 4 && ulang.kategori_baru === 0, ulang);

  const bentrokStaf = await isiProduksi({ query: q }, { email: 'admin.produksi@bpsbandarlampung.id', sandi: 'Produksi123' })
    .then(() => null, (e) => e);
  uji('email admin yang sudah ada -> ditolak (409, tanpa menimpa sandi)', bentrokStaf && bentrokStaf.kode === 409, bentrokStaf && bentrokStaf.message);

  await q("INSERT INTO pelapor (nama, email, kata_sandi, aktif) VALUES ('Pelapor Uji', 'pelapor.sama@gmail.com', NULL, TRUE)");
  const bentrokPelapor = await isiProduksi({ query: q }, { email: 'PELAPOR.sama@gmail.com', sandi: 'Produksi123' })
    .then(() => null, (e) => e);
  uji('email milik pelapor -> ditolak (unik lintas tabel staf/pelapor)', bentrokPelapor && bentrokPelapor.kode === 409, bentrokPelapor && bentrokPelapor.message);

  // 13d CLI dengan argumen lengkap → selesai (jalur pg-mem uji otomatis)
  {
    const anakCli = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'seed-produksi.js'),
      '--email', 'admin.cli@bpsbandarlampung.id', '--sandi', 'SandiCli123'], {
      env: { ...process.env, SIPENA_UJI_SEED: 'inmem' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let keluaran = '';
    anakCli.stdout.on('data', (d) => { keluaran += d; });
    anakCli.stderr.on('data', (d) => { keluaran += d; });
    const kode = await new Promise((r) => anakCli.on('close', r));
    uji('CLI seed:produksi (argumen lengkap) keluar kode 0', kode === 0, keluaran.slice(-400));
    uji('CLI mencetak ringkasan admin + "Tanpa tiket & tanpa akun demo"',
      /Seed Produksi Selesai/.test(keluaran) && /Tanpa tiket & tanpa akun demo/.test(keluaran), keluaran.slice(-400));
    uji('CLI mencetak unit & kategori resmi pada ringkasan',
      /Unit kerja     : 3 \(baru: 3\)/.test(keluaran) && /Kategori resmi : 4 \(baru: 4\)/.test(keluaran), keluaran.slice(-600));
  }

  // 13e CLI sandi lemah → ditolak SEBELUM koneksi basis data
  {
    const anakCli = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'seed-produksi.js'),
      '--email', 'admin.cli@bpsbandarlampung.id', '--sandi', 'lemah'], {
      env: { ...process.env, SIPENA_UJI_SEED: 'inmem' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let keluaran = '';
    anakCli.stdout.on('data', (d) => { keluaran += d; });
    anakCli.stderr.on('data', (d) => { keluaran += d; });
    const kode = await new Promise((r) => anakCli.on('close', r));
    uji('CLI sandi lemah -> gagal dengan pesan aturan sandi', kode !== 0 && /minimal 8/.test(keluaran), { kode, out: keluaran.slice(-300) });
  }

  // 13f CLI tanpa argumen & tanpa terminal → panduan jelas (bukan crash/prompt menggantung)
  {
    const anakCli = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'seed-produksi.js')], {
      env: { ...process.env, SIPENA_UJI_SEED: 'inmem' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let keluaran = '';
    anakCli.stdout.on('data', (d) => { keluaran += d; });
    anakCli.stderr.on('data', (d) => { keluaran += d; });
    const kode = await new Promise((r) => anakCli.on('close', r));
    uji('CLI tanpa argumen (bukan TTY) -> panduan penggunaan + kode != 0',
      kode !== 0 && /--email/.test(keluaran), { kode, out: keluaran.slice(-300) });
  }
}

// ---------- Peluncuran server uji ----------
const serverPath = path.join(__dirname, '..', 'src', 'server.js');
const anak = spawn(process.execPath, [serverPath], {
  env: { ...process.env, SIPENA_DEMO: 'inmem', PORT: '3300' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logServer = '';
anak.stdout.on('data', (d) => { logServer += d; });
anak.stderr.on('data', (d) => { logServer += d; });

(async () => {
  try {
    if (!(await tungguServer())) {
      console.error('Server uji tidak siap. Log:\n', logServer);
      process.exit(1);
    }
    await jalankanUji();
    await ujiGerbangPdfSeed();
    await ujiTrustProxyCsp();
    await ujiSeedProduksi();
  } catch (err) {
    gagal += 1;
    daftarGagal.push(`Kesalahan harness: ${err.message}`);
    console.error(err);
  } finally {
    anak.kill('SIGINT');
    setTimeout(() => {
      console.log(`\n========== HASIL: ${lulus} lulus, ${gagal} gagal ==========`);
      if (daftarGagal.length) {
        console.log('Rincian kegagalan:');
        daftarGagal.forEach((g) => console.log(' -', g));
        console.log('\nLog server:\n', logServer.slice(-3000));
        process.exit(1);
      }
      process.exit(0);
    }, 600);
  }
})();
