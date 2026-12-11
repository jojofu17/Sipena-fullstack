// ============================================================
// demo-data.js — DATA DEMO LENGKAP untuk seed (PostgreSQL asli maupun pg-mem)
// v8: akun dipecah ke tabel `staf` (petugas/admin) dan `pelapor`
// (registrasi mandiri). 22 tiket dalam semua status + 4 kanal manual,
// tanggapan, dokumentasi tindak lanjut, riwayat, dan lampiran bukti
// (berkas fisik ditulis ke folder uploads dari berkas tertanam
// db/lampiran-demo.js). Setiap tanggal dihitung relatif terhadap saat
// seed dibuat sehingga dashboard, grafik, dan indikator SLA selalu segar.
// prioritas = pilihan pelapor/staf saat pembuatan (final, v8).
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const LAMP = require('./lampiran-demo');
const { hashSandi } = require('../src/utils/sandi');

const JALUR_UPLOADS = path.resolve(__dirname, '..', 'uploads');

// ---------- Dataset awal ----------
const UNIT = ['Sekretariat (PST)', 'Bidang Statistik Produksi', 'Bidang IPDS'];

// 4 kategori laporan resmi: 3 kategori tiket + WBS sebagai kategori
// kanal tautan (form menampilkan tautan WBS pusat + konfirmasi, lalu
// tiketnya direkap internal). Bukti wajib hanya untuk kategori Pengaduan.
const KATEGORI = [
  { nama: 'Pengaduan', unit: 1, wajib_bukti: true },
  { nama: 'Aspirasi', unit: 1 },
  { nama: 'Permintaan Informasi', unit: 1 },
  { nama: 'Whistleblowing System (WBS)', unit: 1, is_wbs: true },
];

// Identitas Kepala BPS pada laporan cetak (dapat diubah admin di Data Master)
const PENGATURAN = {
  kepala_nama: 'Drs. Bambang Sutrisno, M.Si.',
  kepala_nip: '19700512 199803 1 002',
};

const SANDI = { admin: 'Admin123!', petugas: 'Petugas123!', pelapor: 'Demo1234' };

// ---------- Staf (tabel staf; urutan insert = id 1..5) ----------
const STAF = [
  { kunci: 'admin', nama: 'Rina Wijaya', email: 'admin@bpsbandarlampung.id', peran: 'admin', unit: 1, sandi: SANDI.admin },
  { kunci: 'pst', nama: 'Dedi Kurniawan', email: 'pst@bpsbandarlampung.id', peran: 'petugas', unit: 1, sandi: SANDI.petugas },
  { kunci: 'produksi', nama: 'Sari Maulida', email: 'produksi@bpsbandarlampung.id', peran: 'petugas', unit: 2, sandi: SANDI.petugas },
  { kunci: 'ipds', nama: 'Andi Prasetyo', email: 'ipds@bpsbandarlampung.id', peran: 'petugas', unit: 3, sandi: SANDI.petugas },
  { kunci: 'lama', nama: 'Hendra Saputra', email: 'petugaslama@bpsbandarlampung.id', peran: 'petugas', unit: 1, sandi: SANDI.petugas, aktif: false },
];

// ---------- Pelapor (tabel pelapor; urutan insert = id 1..5) ----------
const PELAPOR = [
  { nama: 'Budi Santoso', email: 'budi.santoso@gmail.com', sandi: SANDI.pelapor,
    biodata: {
      jenis_kelamin: 'Laki-laki', tanggal_lahir: '1990-05-12',
      pendidikan: 'Sarjana (S1)', pekerjaan: 'Karyawan Swasta', no_hp: '081277881122',
      kabupaten_kota: 'Bandar Lampung', provinsi: 'Lampung',
      alamat: 'Jl. Wolter Monginsidi No. 45, Kec. Kedaton, Bandar Lampung', lengkap: true,
    } },
  { nama: 'Siti Rahmawati', email: 'siti.rahma@gmail.com', sandi: SANDI.pelapor,
    biodata: {
      jenis_kelamin: 'Perempuan', tanggal_lahir: '1993-08-21',
      pendidikan: 'SMA/SMK/Sederajat', pekerjaan: 'Wirausaha', no_hp: '082199335577',
      kabupaten_kota: 'Bandar Lampung', provinsi: 'Lampung',
      alamat: 'Jl. Pagar Alam Permai Blok D No. 12, Kec. Rajabasa, Bandar Lampung', lengkap: true,
    } },
  { nama: 'Agus Wicaksono', email: 'agus.wick@yahoo.co.id', sandi: SANDI.pelapor,
    biodata: {
      jenis_kelamin: 'Laki-laki', tanggal_lahir: '1988-01-03',
      pendidikan: 'Diploma', pekerjaan: 'Guru', no_hp: '085367899012',
      kabupaten_kota: 'Bandar Lampung', provinsi: 'Lampung',
      alamat: 'Jl. Sriwijaya Raya No. 8 RT.03 RW.05, Kec. Tanjungkarang, Bandar Lampung', lengkap: true,
    } },
  { nama: 'Dewi Lestari', email: 'dewi.lestari@outlook.com', sandi: SANDI.pelapor,
    biodata: {
      jenis_kelamin: 'Perempuan', tanggal_lahir: '1995-11-09',
      pendidikan: 'Sarjana (S1)', pekerjaan: 'PNS', no_hp: '081300221144',
      kabupaten_kota: 'Bandar Lampung', provinsi: 'Lampung',
      alamat: 'Perum BTN Sari Lestari Blok C2 No. 5, Kec. Enggal, Bandar Lampung', lengkap: true,
    } },
  { nama: 'Muhammad Fajar', email: 'mfajar21@gmail.com', sandi: SANDI.pelapor,
    biodata: {
      jenis_kelamin: 'Laki-laki', tanggal_lahir: '2000-03-27',
      pendidikan: 'SMP/Sederajat', pekerjaan: 'Pelajar/Mahasiswa', no_hp: '087844551199',
      kabupaten_kota: 'Bandar Lampung', provinsi: 'Lampung',
      alamat: 'Jl. Ganefo Barat No. 21, Kec. Sukarame, Bandar Lampung', lengkap: true,
    } },
];

// kunci tampilan -> nama berkas tertanam pada lampiran-demo.js
const BERKAS = {
  'bukti-screenshot-data.png': 'b7c1e4a9d2f8.png',
  'bukti-tabel-dinamis.png': 'c3a7f1e8b5d4.png',
  'bukti-surat-pengantar.pdf': 'e9b4c2a7d6f3.pdf',
  'bukti-foto-lokasi.jpg': 'd5e8a2c7b1f6.jpg',
  'bukti-pesan-penipuan.png': 'a2d6f8c3e1b7.png',
  'bukti-pesan-wa-penipuan.png': 'f1c5b9d3a8e2.png',
  'bukti-email-pst.png': 'b7c1e4a9d2f8.png',
  'bukti-email-kembali.png': 'b8e3d7a4f2c1.png',
  'bukti-kolom-cari.png': 'c3a7f1e8b5d4.png',
  'bukti-badge-prioritas.png': 'b8e3d7a4f2c1.png',
  'bukti-form-tanpa-tiket.png': 'b8e3d7a4f2c1.png',
  'bukti-form-error.png': 'b8e3d7a4f2c1.png',
  'dok-verifikasi-lapangan.png': 'c7a3e6d1f5b9.png',
  'dok-proses-rekonsiliasi.png': 'd9f4b2c8a6e3.png',
  'dok-hasil-pembukuan.png': 'e4a8c3f7b2d5.png',
  'dok-video-rekonsiliasi.mp4': 'f6b3d9a2e7c4.mp4',
  'dok-foto-pengecekan.jpg': 'a9c4f2b7d3e8.jpg',
};

// Referensi aktor pada tiket: pelapor = indeks PELAPOR (1..5),
// petugas = kunci STAF ('pst' | 'produksi' | 'ipds').
// hLalu = berapa jam lalu (relatif saat seed dibuat)
const TIKET = [
  {
    no: 'BPS-DEMO01', pelapor: 1, kat: 1, prioritas: 'Urgent', status: 'Selesai',
    petugas: 'produksi',
    kronologi: 'Pada publikasi "Profil Kemiskinan Kota Bandar Lampung 2025" di website BPS, angka persentase penduduk miskin pada grafik halaman ringkasan berbeda dengan angka pada tabel dinamis yang dapat diunduh. Saya menemukan selisih 0,4 poin persentase pada periode yang sama. Hal ini membingungkan mahasiswa yang sedang menyusun tugas akhir karena dua angka resmi dari sumber yang sama tidak konsisten. Mohon dicek dan disinkronkan datanya.',
    dibuatH: 38 * 24,
    flow: [['Baru', 38 * 24], ['Diverifikasi', 37 * 24], ['Diproses', 36.5 * 24], ['Selesai', 33.9 * 24]],
    bukti: ['bukti-screenshot-data.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 36.2 * 24, isi: 'Terima kasih atas laporannya. Kami sedang melakukan pengecekan silang antara publikasi PDF dan tabel dinamis. Hasil pemeriksaan akan kami informasikan paling lambat besok.' },
      { oleh: 'pelapor', jenis: 'balasan', hAgo: 36 * 24, isi: 'Baik, terima kasih atas respons cepatnya. Saya melampirkan juga tangkapan layar perbandingan kedua angka bila diperlukan.' },
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 34.5 * 24, isi: 'Pengecekan selesai. Angka pada tabel dinamis merupakan versi revisi Juli 2026 sedangkan grafik pada halaman ringkasan belum diperbarui. Tim publikasi telah menyinkronkan kedua angka ke versi revisi terbaru dan memverifikasi hasilnya di lingkungan uji sebelum diterbitkan ulang.', lamp: ['dok-proses-rekonsiliasi.png', 'dok-video-rekonsiliasi.mp4'] },
    ],
  },
  {
    no: 'BPS-DEMO02', pelapor: 2, kat: 1, prioritas: 'High', status: 'Selesai', kanal: 'Email',
    petugas: 'pst',
    kronologi: 'Saya mengirim permohonan data statistik ke alamat email PST yang tertera di website pada Selasa dan Rabu, namun hingga hari ini belum mendapat balasan apa pun. Nomor telepon layanan juga tidak pernah diangkat saat saya mencoba menelepon. Mohon penanganan karena saya membutuhkan data untuk keperluan proposal usaha.',
    dibuatH: 36 * 24,
    flow: [['Baru', 36 * 24], ['Diverifikasi', 35 * 24], ['Diproses', 34.4 * 24], ['Selesai', 32.5 * 24]],
    bukti: ['bukti-email-pst.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 34.2 * 24, isi: 'Mohon maaf atas ketidaknyamanannya. Kami memeriksa jaringan telepon di layanan PST dan menemukan gangguan pada saluran masuk sejak Senin lalu. Saluran telah dipulihkan hari ini dan seluruh panggilan yang terlewat sudah kami daftarkan untuk ditindaklanjuti.' },
      { oleh: 'pelapor', jenis: 'balasan', hAgo: 33.8 * 24, isi: 'Sudah berhasil dihubungi pagi tadi dan permohonan data saya sedang diproses. Terima kasih.' },
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 33 * 24, isi: 'Permohonan data statistik telah disiapkan dan dikirim ke email pelapor beserta keterangan definisi dan metodologi. Salinan tanda terima pengiriman dilampirkan sebagai dokumentasi tindak lanjut.', lamp: ['dok-proses-rekonsiliasi.png'] },
    ],
  },
  {
    no: 'BPS-DEMO03', pelapor: 3, kat: 2, prioritas: 'Normal', status: 'Selesai',
    petugas: 'ipds',
    kronologi: 'Usulan perbaikan kecil: pada halaman pencarian tiket, kotak isian nomor tiket tidak otomatis menjadi huruf kapital sehingga saya sempat salah mengetik nomor tiket dua kali sebelum berhasil. Alangkah baiknya isian otomatis dikonversi ke huruf besar atau diberi petunjuk agar pengunjung tidak bingung. Secara keseluruhan layanan pengaduan ini sudah bagus dan mudah dipakai.',
    dibuatH: 34 * 24,
    flow: [['Baru', 34 * 24], ['Diverifikasi', 33.2 * 24], ['Diproses', 32.8 * 24], ['Selesai', 31.2 * 24]],
    bukti: ['bukti-kolom-cari.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 31.6 * 24, isi: 'Terima kasih atas masukannya. Isian pencarian nomor tiket kini dikonversi otomatis ke huruf kapital pada sisi server sehingga format BPS-xxxxxx tetap dikenali. Saran serupa untuk pesan petunjuk telah kami catat pada daftar pengembangan berikutnya.', lamp: ['dok-foto-pengecekan.jpg'] },
    ],
  },
  {
    no: 'BPS-DEMO04', pelapor: 4, kat: 1, prioritas: 'Normal', status: 'Ditolak', kanal: 'Tatap Muka',
    kronologi: 'Saya curiga ada penyimpangan yang dilakukan petugas survei yang datang ke rumah saya bulan lalu. Ia meminta imbalan untuk pengisian kuesioner. Namun sayangnya saya tidak sempat mencatat nomor induk petugas tersebut dan tidak menyimpan pesan apa pun. Yang saya ingat hanya bahwa pria itu datang dengan kaos berwarna biru sekitar pukul empat sore.',
    dibuatH: 33 * 24,
    flow: [['Baru', 33 * 24], ['Ditolak', 32.2 * 24]],
    tolakAlasan: 'Laporan tidak disertai identitas petugas, waktu kunjungan yang pasti, atau bukti pendukung apa pun sehingga tidak dapat ditindaklanjuti. Silakan ajukan ulang dengan melampirkan informasi yang lebih lengkap bila ada bukti baru.',
  },
  {
    no: 'BPS-DEMO05', pelapor: 5, kat: 1, prioritas: 'Urgent', status: 'Selesai',
    petugas: 'ipds',
    kronologi: 'Sejak dua hari lalu fitur tabel dinamis di website statistik (kota Bandar Lampung, kode 1275) selalu gagal dimuat dan menampilkan pesan "Gagal mengambil data" begitu tombol Tampilkan ditekan. Unduhan Excel juga menghasilkan berkas kosong. Saya mengajar kelas analisis data hari ini dan membutuhkan tabel tersebut. Mohon dibantu secepatnya.',
    dibuatH: 30 * 24,
    flow: [['Baru', 30 * 24], ['Diverifikasi', 29.4 * 24], ['Diproses', 29.2 * 24], ['Selesai', 28.8 * 24]],
    bukti: ['bukti-tabel-dinamis.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 28.9 * 24, isi: 'Gangguan ditemukan pada layanan basis data tabel dinamis (koneksi maksimum tercapai). Kapasitas koneksi telah dinaikkan dan seluruh laporan tabel dinamis untuk kode wilayah 1275 sudah diuji ulang dan berfungsi normal. Unduhan Excel juga sudah kembali menghasilkan berkas lengkap.', lamp: ['dok-video-rekonsiliasi.mp4'] },
    ],
  },
  {
    no: 'BPS-DEMO06', pelapor: 1, kat: 1, prioritas: 'High', status: 'Selesai',
    petugas: 'produksi',
    kronologi: 'Pada dokumen "Jumlah Usaha Mikro Kecil Menengah (UMKM) menurut Kecamatan" tahun 2025, baris Kecamatan Kedaton menunjukkan jumlah 1.280 unit, sementara publikasi tahun sebelumnya mencatat 1.512 unit dengan tren yang seharusnya naik. Ada kemungkinan terjadi salah ketik atau pergeseran baris pada pembukuan. Mohon dilakukan verifikasi angka dan penerbitan koreksi bila benar salah.',
    dibuatH: 27 * 24,
    flow: [['Baru', 27 * 24], ['Diverifikasi', 26.3 * 24], ['Diproses', 25.8 * 24], ['Selesai', 22.9 * 24]],
    bukti: ['bukti-screenshot-data.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 26 * 24, isi: 'Terima kasih. Kami akan merekonsiliasi angka Kecamatan Kedaton dengan berkas pendataan asli, termasuk memeriksa kemungkinan pergeseran baris yang Anda sebutkan. Proses ini memerlukan beberapa hari kerja.' },
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 23.4 * 24, isi: 'Rekonsiliasi selesai. Terdapat pergeseran baris pada pembukuan angka Kedaton dan Rajabasa Ratu. Angka pada publikasi daring telah dikoreksi dan dokumen PDF versi revisi diterbitkan dengan catatan perubahan. Terima kasih atas ketelitian Anda.', lamp: ['dok-verifikasi-lapangan.png', 'dok-foto-pengecekan.jpg'] },
      { oleh: 'pelapor', jenis: 'balasan', hAgo: 23 * 24, isi: 'Mantap, angka di website sudah berubah dan sesuai. Terima kasih atas kerja timnya.' },
    ],
  },
  {
    no: 'BPS-DEMO07', pelapor: 2, kat: 1, prioritas: 'Normal', status: 'Selesai', kanal: 'WhatsApp',
    petugas: 'pst',
    kronologi: 'Ada akun Facebook bernama "BPS Kota Bala Lampung" (salah tulis sengaja) yang menawarkan jasa pembuatan data statistik berbayar dan memasang logo BPS. Teman saya hampir mentransfer uang sebelum saya ingatkan bahwa layanan resmi BPS tidak berbayar. Akun itu juga mengunggah foto kantor BPS agar terlihat meyakinkan. Mohon ditindaklanjuti agar tidak ada warga yang tertipu.',
    dibuatH: 24 * 24,
    flow: [['Baru', 24 * 24], ['Diverifikasi', 23.5 * 24], ['Diproses', 23.2 * 24], ['Selesai', 20.7 * 24]],
    bukti: ['bukti-pesan-penipuan.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 21.2 * 24, isi: 'Kami telah mengajukan permintaan penurunan akun ke platform terkait melalui saluran resmi dan menerbitkan peringatan di kanal media sosial resmi BPS Kota Bandar Lampung beserta contoh ciri penipuan. Pengumuman juga ditempel di loket PST. Terima kasih atas kewaspadaan Anda.', lamp: ['dok-verifikasi-lapangan.png'] },
    ],
  },
  {
    no: 'BPS-DEMO08', pelapor: 3, kat: 1, prioritas: 'High', status: 'Ditolak', kanal: 'WhatsApp',
    kronologi: 'Saya kena penipuan oleh orang yang mengaku petugas BPS melalui WhatsApp. Ia minta transfer untuk "biaya verifikasi data usaha" sebesar lima ratus ribu dan saya sudah mentransfer. Setelah itu nomornya tidak aktif. Maaf saya juga tidak simpan tangkapan layar percakapan karena ponsel saya sempat rusak dan semua chat hilang saat pemulihan.',
    dibuatH: 22 * 24,
    flow: [['Baru', 22 * 24], ['Ditolak', 21.4 * 24]],
    tolakAlasan: 'Kerugian akibat penipuan yang telah terjadi merupakan ranah pengaduan ke polisi (aturan laporan kejahatan). Sistem pengaduan PST hanya menangani layanan statistik BPS. Kami sarankan melapor ke Polsek/Polres terdekat dan menonaktifkan kiriman dari nomor tersebut.',
  },
  {
    no: 'BPS-DEMO09', pelapor: 4, kat: 1, prioritas: 'Normal', status: 'Selesai',
    petugas: 'ipds',
    kronologi: 'Tombol "Unduh Excel" pada halaman tabel kependudukan menghasilkan berkas .xlsx yang tidak bisa dibuka di laptop saya (pesan berkas rusak). Saya sudah coba di dua laptop berbeda dan dua browser berbeda, hasilnya sama. File CSV tidak bermasalah, hanya Excel. Kemungkinan ada masalah pada proses pembuatan berkas di sisi server.',
    dibuatH: 20 * 24,
    flow: [['Baru', 20 * 24], ['Diverifikasi', 19.5 * 24], ['Diproses', 19.1 * 24], ['Selesai', 17.3 * 24]],
    bukti: ['bukti-form-error.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 19 * 24, isi: 'Terima kasih laporannya. Kami menemukan penyebabnya: proses unduhan Excel dihentikan sebelum selesai untuk tabel dengan baris lebih dari 10.000 sehingga berkasnya terpotong. Perbaikan sedang diterapkan dan akan diuji dengan tabel terbesar kami.' },
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 17.6 * 24, isi: 'Perbaikan telah dipasang. Seluruh tabel besar diuji ulang dan berkas Excel kini tuntas diunduh serta terbuka normal. Silakan coba kembali dan laporkan bila masih ada kendala.', lamp: ['dok-hasil-pembukuan.png'] },
    ],
  },
  {
    no: 'BPS-DEMO10', pelapor: 5, kat: 1, prioritas: 'High', status: 'Selesai', kanal: 'Tatap Muka',
    petugas: 'pst',
    kronologi: 'Loket PST pada Selasa pukul 10.30 ditutup tanpa papan pengumuman. Saya datang khusus dari kecamatan untuk mengurus permohonan data dan harus pulang tanpa dilayani. Minimal tolong pasang papan "loket tutup sementara sampai pukul X" atau pengumuman di website agar pengunjung tidak sia-sia datang.',
    dibuatH: 18 * 24,
    flow: [['Baru', 18 * 24], ['Diverifikasi', 17.2 * 24], ['Diproses', 16.8 * 24], ['Selesai', 14.9 * 24]],
    bukti: ['bukti-foto-lokasi.jpg'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 17 * 24, isi: 'Mohon maaf atas pengalaman yang kurang menyenangkan. Penutupan sementara saat itu karena rapat koordinasi seluruh staf. Masukan Anda tepat; kini loket yang menutup sementara wajib memasang papan pengumuman dengan perkiraan waktu buka kembali.' },
      { oleh: 'pelapor', jenis: 'balasan', hAgo: 16.5 * 24, isi: 'Sudah saya datangi lagi kemarin dan ada petugas di loket. Terima kasih.' },
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 15.4 * 24, isi: 'Papan pengumuman "loket tutup sementara — perkiraan buka kembali pukul X" telah dipasang di loket PST dan protokol serupa disampaikan ke seluruh petugas loket. Dokumentasi papan terpasang dilampirkan.', lamp: ['dok-foto-pengecekan.jpg'] },
    ],
  },
  {
    no: 'BPS-DEMO11', pelapor: 1, kat: 3, prioritas: 'Normal', status: 'Selesai',
    petugas: 'produksi',
    kronologi: 'Saya memohon data jumlah usaha mikro dan kecil menurut kecamatan di Kota Bandar Lampung tahun terbaru beserta definisi masing-masing kategori. Data ini untuk kajian pengembangan UMKM di komunitas kami. Jika tersedia, mohon juga dilampirkan catatan metodologi agar kami dapat menyebut sumber dengan benar di publikasi komunitas.',
    dibuatH: 16 * 24,
    flow: [['Baru', 16 * 24], ['Diverifikasi', 15.3 * 24], ['Diproses', 14.9 * 24], ['Selesai', 13.4 * 24]],
    bukti: ['bukti-surat-pengantar.pdf'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 13.7 * 24, isi: 'Data yang diminta telah disiapkan dan dikirim melalui email beserta dokumen definisi kategori dan catatan metodologi. Untuk pemanfaatan publik, silakan rujuk sumber "BPS Kota Bandar Lampung, Statistik UMKM 2026". Kami berharap kajian komunitas Anda lancar.', lamp: ['dok-hasil-pembukuan.png'] },
    ],
  },
  {
    no: 'BPS-DEMO12', pelapor: 2, kat: 1, prioritas: 'Urgent', status: 'Diproses',
    petugas: 'produksi',
    kronologi: 'Angka jumlah penduduk menurut kecamatan pada halaman "Kota Bandar Lampung dalam Angka 2026" tampak masih memakai proyeksi tahun lalu, terlihat dari total yang tidak berubah meski ada pembaruan tabel kecamatan lain. Saya sedang menyiapkan materi sosialisasi pemilu untuk KPU kota dan membutuhkan angka terbaru. Mohon segera dicek karena jadwal penyusunan materi sudah dekat.',
    dibuatH: 12 * 24,
    flow: [['Baru', 12 * 24], ['Diverifikasi', 11.2 * 24], ['Diproses', 10.6 * 24]],
    bukti: ['bukti-screenshot-data.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 10.4 * 24, isi: 'Terima kasih, laporan ini kami eskalasi ke tim penyusun data kependudukan. Sedang dilakukan penarikan ulang data dari sumber resmi dan penyesuaian tabel. Kemajuan akan kami kabari tiap dua hari kerja.' },
    ],
  },
  {
    no: 'BPS-DEMO13', pelapor: 3, kat: 1, prioritas: 'High', status: 'Diproses', kanal: 'Email',
    petugas: 'pst',
    kronologi: 'Formulir kontak pada bagian bawah website statistik kota mengirim pesan ke alamat email yang sudah tidak dipakai lagi (terlihat dari balasan otomatis alamat tidak ditemukan). Seluruh pertanyaan yang dikirim melalui formulir tersebut mungkin hilang. Mohon alamat penerima diperbarui dan pesan yang terlewat ditinjau.',
    dibuatH: 10 * 24,
    flow: [['Baru', 10 * 24], ['Diverifikasi', 9.4 * 24], ['Diproses', 8.9 * 24]],
    bukti: ['bukti-email-kembali.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 8.7 * 24, isi: 'Benar, alamat penerima formulir belum diperbarui setelah migrasi surel instansi. Perubahan konfigurasi sedang dijadwalkan bersama tim web. Terima kasih atas ketelitiannya.' },
    ],
  },
  {
    no: 'BPS-DEMO14', pelapor: 4, kat: 2, prioritas: 'Normal', status: 'Diproses',
    petugas: 'ipds',
    kronologi: 'Saran fitur: pada halaman pengaduan mohon ditambahkan kolom "riwayat perubahan prioritas" di detail tiket agar pelapor tahu bila admin menaikkan atau menurunkan urgensi tiketnya. Saat ini saya hanya melihat badge prioritas berubah tanpa tahu kapan dan mengapa. Fitur ini akan menambah kepercayaan pengguna terhadap proses verifikasi.',
    dibuatH: 9 * 24,
    flow: [['Baru', 9 * 24], ['Diverifikasi', 8.3 * 24], ['Diproses', 7.7 * 24]],
    bukti: ['bukti-badge-prioritas.png'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'tindak_lanjut', hAgo: 7.2 * 24, isi: 'Saran diterima dan dibahas dengan pengembang. Untuk tahap awal, riwayat status sudah menampilkan setiap perubahan; penambahan keterangan perubahan prioritas akan masuk daftar pengembangan berikutnya. Terima kasih atas idenya yang membangun.', lamp: ['dok-verifikasi-lapangan.png'] },
    ],
  },
  {
    no: 'BPS-DEMO15', pelapor: 5, kat: 3, prioritas: 'High', status: 'Diproses',
    petugas: 'produksi',
    kronologi: 'Mohon data pertumbuhan ekonomi kota (PDRB) menurut sektor perusahaan per tahun untuk lima tahun terakhir dalam format Excel mentah, bukan hanya grafik. Kami menggunakannya untuk analisis tugas kuliah dan butuh angka detail dengan pembahasan. Bila ada ketentuan sitasi resmi, mohon disertakan juga.',
    dibuatH: 7 * 24,
    flow: [['Baru', 7 * 24], ['Diverifikasi', 6.4 * 24], ['Diproses', 5.8 * 24]],
    bukti: ['bukti-surat-permohonan.pdf'],
    tanggapan: [
      { oleh: 'petugas', jenis: 'balasan', hAgo: 5.6 * 24, isi: 'Permohonan sedang diproses di bidang produksi. Berkas Excel lengkap dengan daftar istilah dan ketentuan sitasi akan dikirim ke email Anda. Mohon menunggu maksimal dua hari kerja.' },
    ],
  },
  {
    no: 'BPS-DEMO16', pelapor: 1, kat: 1, prioritas: 'Normal', status: 'Diverifikasi',
    petugas: 'ipds',
    kronologi: 'Halaman visualisasi peta kemiskinan per kelurahan gagal memuat lapisan peta (muncul kotak abu-abu tanpa warna). Sebelumnya halaman ini berfungsi baik. Saya sudah coba Chrome dan Firefox dengan cache dibersihkan, hasilnya sama. Kemungkinan lapisan peta di sisi server yang bermasalah.',
    dibuatH: 6 * 24,
    flow: [['Baru', 6 * 24], ['Diverifikasi', 5.3 * 24]],
    bukti: ['bukti-tabel-dinamis.png'],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO17', pelapor: 2, kat: 1, prioritas: 'High', status: 'Diverifikasi',
    petugas: 'produksi',
    kronologi: 'Di publikasi "Indeks Pembangunan Manusia Kota Bandar Lampung", nilai IPM tahun 2025 untuk kota (79,32) tidak cocok dengan nilai yang tampil pada dashboard nasional BPS (79,28). Selisih kecil namun konsisten. Mohon dicek mana angka yang benar agar sitasi mahasiswa tidak keliru.',
    dibuatH: 5 * 24,
    flow: [['Baru', 5 * 24], ['Diverifikasi', 4.2 * 24]],
    bukti: ['bukti-screenshot-data.png'],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO18', pelapor: 3, kat: 1, prioritas: 'Normal', status: 'Diverifikasi',
    petugas: 'pst',
    kronologi: 'Saya mengirim permohonan data melalui formulir daring tiga hari lalu namun belum menerima nomor tiket atau balasan apa pun. Karena tidak ada tanda pengajuan diterima, saya khawatir permohonan hilang. Mohon dicek status permohonan dengan nama pengirim Agus Wicaksono, terkait data kunjungan wisatawan.',
    dibuatH: 4 * 24,
    flow: [['Baru', 4 * 24], ['Diverifikasi', 3.3 * 24]],
    bukti: ['bukti-form-tanpa-tiket.png'],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO19', pelapor: 4, kat: 2, prioritas: 'Normal', status: 'Baru', kanal: 'Tatap Muka',
    kronologi: 'Usulan kecil: pengumuman jam layanan PST di website masih mencantumkan jam 08.00-16.00 sedangkan di loket tertera 08.00-15.30. Perbedaan sepuluh menit ini membuat pengunjung yang datang menjelang tutup sedikit kecewa. Mohon diseragamkan. Terima kasih atas layanan pengaduan yang mudah ini.',
    dibuatH: 7.5 * 24,
    flow: [['Baru', 7.5 * 24]],
    bukti: [],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO20', pelapor: 5, kat: 1, prioritas: 'High', status: 'Baru', kanal: 'WhatsApp',
    kronologi: 'Saya menerima pesan WhatsApp dari nomor tak dikenal yang mengaku "tim BPS" dan meminta saya mengisi survei lewat tautan di luar serta membayar biaya administrasi 25 ribu via QRIS. Saya tahu survei BPS resmi gratis dan petugas datang langsung, tapi orang tua saya nyaris membayar. Mohon diklarifikasi dan diberi pengumuman agar warga tidak jadi korban.',
    dibuatH: 6.2 * 24,
    flow: [['Baru', 6.2 * 24]],
    bukti: ['bukti-pesan-wa-penipuan.png'],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO21', pelapor: 1, kat: 3, prioritas: 'Normal', status: 'Baru',
    kronologi: 'Selamat pagi. Saya ingin meminta data daftar kegiatan statistik sektoral yang direncanakan tahun 2027 beserta jadwal pelaksanaannya. Data ini untuk perencanaan kerja sama kajian di instansi tempat saya bekerja. Bila ada format resmi permohonan, mohon diinformasikan agar pengajuan saya sah.',
    dibuatH: 2 * 24,
    flow: [['Baru', 2 * 24]],
    bukti: ['bukti-surat-permohonan.pdf'],
    tanggapan: [],
  },
  {
    no: 'BPS-DEMO22', pelapor: 2, kat: 1, prioritas: 'Urgent', status: 'Baru',
    kronologi: 'Angka pertumbuhan ekonomi kota pada berita yang diterbitkan pagi ini (4,97 persen) berbeda dengan angka pada dashboard yang saya buka siang tadi (4,91 persen). Salah satunya pasti keliru atau belum diperbarui. Mohon segera disinkronkan karena angka ini sedang banyak dikutip media lokal untuk pelaporan kinerja daerah.',
    dibuatH: 9,
    flow: [['Baru', 9]],
    bukti: ['bukti-screenshot-data.png'],
    tanggapan: [],
  },
];

// ---------- Util ----------
const jamLalu = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();

const MIME = (nama) => {
  const ext = nama.split('.').pop().toLowerCase();
  return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm' }[ext] || 'application/octet-stream';
};

// PDF contoh minimal (valid) untuk kunci berkas yang tidak tertanam
function buatPdfContoh(judul) {
  const teksStream = `BT /F1 12 Tf 60 760 Td (${judul.replace(/[()\\]/g, ' ')}) Tj ET`;
  const objek = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${teksStream.length} >>\nstream\n${teksStream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const xref = [];
  objek.forEach((isi, i) => {
    xref.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${isi}\nendobj\n`;
  });
  const awalXref = pdf.length;
  pdf += `xref\n0 ${objek.length + 1}\n0000000000 65535 f \n`;
  xref.forEach((ofs) => { pdf += `${String(ofs).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objek.length + 1} /Root 1 0 R >>\nstartxref\n${awalXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// Tulis berkas fisik lampiran ke uploads/ dari dataURL tertanam; kembalikan
// { lokasi, ukuran }. Kunci tanpa berkas tertanam mendapat PDF contoh.
function tulisBerkasLampiran(namaTampilan) {
  const kunci = BERKAS[namaTampilan];
  const ext = namaTampilan.split('.').pop().toLowerCase();
  let bytes = null;
  if (kunci && LAMP[kunci]) {
    const b64 = LAMP[kunci].split(',')[1];
    bytes = Buffer.from(b64, 'base64');
  } else {
    bytes = buatPdfContoh(`Bukti pelaporan contoh: ${namaTampilan}`);
  }
  const namaDisk = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(JALUR_UPLOADS, namaDisk), bytes);
  return { lokasi: namaDisk, ukuran: bytes.length };
}

// ---------- Seed utama ----------
async function isi({ query }) {
  fs.mkdirSync(JALUR_UPLOADS, { recursive: true });

  // 1. Unit & kategori
  const idUnit = [];
  for (const nama of UNIT) {
    // eslint-disable-next-line no-await-in-loop
    const r = await query('INSERT INTO unit_kerja (nama_unit) VALUES ($1) RETURNING id_unit', [nama]);
    idUnit.push(r.rows[0].id_unit);
  }
  const idKat = [];
  for (const k of KATEGORI) {
    // eslint-disable-next-line no-await-in-loop
    const r = await query(
      `INSERT INTO kategori (nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs)
       VALUES ($1, $2, $3, $4, $5) RETURNING id_kategori`,
      [k.nama, idUnit[k.unit - 1], !!k.wajib_bukti, k.tampil_pelapor !== false, !!k.is_wbs],
    );
    idKat.push(r.rows[0].id_kategori);
  }

  // Pengaturan aplikasi (identitas Kepala pada laporan)
  for (const [kunci, nilai] of Object.entries(PENGATURAN)) {
    // eslint-disable-next-line no-await-in-loop
    await query('INSERT INTO pengaturan (kunci, nilai) VALUES ($1, $2)', [kunci, nilai]);
  }

  // 2. Staf (portal internal) — sandi di-hash scrypt
  const idStaf = {};
  for (const s of STAF) {
    // eslint-disable-next-line no-await-in-loop
    const r = await query(
      `INSERT INTO staf (nama, email, kata_sandi, peran, id_unit, aktif, dibuat_pada)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id_staf`,
      [
        s.nama, s.email, hashSandi(s.sandi), s.peran,
        s.unit ? idUnit[s.unit - 1] : null,
        s.aktif === false ? false : true,
        jamLalu(60 * 24),
      ],
    );
    idStaf[s.kunci] = r.rows[0].id_staf;
  }

  // 3. Pelapor (portal publik) — biodata contoh lengkap
  const idPelapor = [];
  for (const p of PELAPOR) {
    // eslint-disable-next-line no-await-in-loop
    const r = await query(
      `INSERT INTO pelapor (nama, email, kata_sandi, biodata, aktif, dibuat_pada)
       VALUES ($1, $2, $3, $4, TRUE, $5) RETURNING id_pelapor`,
      [
        p.nama, p.email, hashSandi(p.sandi),
        JSON.stringify({ ...p.biodata, diperbarui_pada: jamLalu(60 * 24) }),
        jamLalu(60 * 24),
      ],
    );
    idPelapor.push(r.rows[0].id_pelapor);
  }

  // 4. Tiket + riwayat + tanggapan + lampiran
  for (const t of TIKET) {
    const dibuat = jamLalu(t.dibuatH);
    const idPetugas = t.petugas ? idStaf[t.petugas] : null;
    // eslint-disable-next-line no-await-in-loop
    const r = await query(
      `INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, id_staf, kronologi,
          prioritas, status, alasan_penolakan, kanal, waktu_dibuat, waktu_selesai)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id_pengaduan`,
      [
        t.no, idPelapor[t.pelapor - 1], t.kat, idPetugas, t.kronologi,
        t.prioritas || null, t.status, t.tolakAlasan || null,
        t.kanal || 'Portal Online', dibuat,
        t.status === 'Selesai' ? jamLalu(t.flow[t.flow.length - 1][1]) : null,
      ],
    );
    const idP = r.rows[0].id_pengaduan;

    // Riwayat status — aktor pasangan: 'Baru' oleh pelapor; verifikasi/tolak oleh admin;
    // tahap berikutnya oleh petugas penanggung jawab (atau admin bila belum ditetapkan)
    for (const [status, h] of t.flow) {
      const olehStaf = status === 'Baru' ? null
        : (status === 'Diverifikasi' || status === 'Ditolak') ? idStaf.admin
          : (idPetugas || idStaf.admin);
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO riwayat_status (id_pengaduan, id_pelapor, id_staf, status_baru, waktu)
         VALUES ($1, $2, $3, $4, $5)`,
        [idP, olehStaf ? null : idPelapor[t.pelapor - 1], olehStaf, status, jamLalu(h)],
      );
    }

    // Lampiran bukti tiket
    for (const nama of t.bukti || []) {
      const berkas = tulisBerkasLampiran(nama);
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO lampiran (id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran)
         VALUES ($1, NULL, $2, $3, $4, $5)`,
        [idP, nama, berkas.lokasi, MIME(nama), berkas.ukuran],
      );
    }

    // Tanggapan + dokumentasi tindak lanjut
    for (const c of t.tanggapan || []) {
      const olehStafId = c.oleh === 'petugas' ? (idPetugas || idStaf.pst) : null;
      const olehPelaporId = c.oleh === 'petugas' ? null : idPelapor[t.pelapor - 1];
      // eslint-disable-next-line no-await-in-loop
      const g = await query(
        `INSERT INTO tanggapan (id_pengaduan, id_pelapor, id_staf, jenis, isi, waktu)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id_tanggapan`,
        [idP, olehPelaporId, olehStafId, c.jenis, c.isi, jamLalu(c.hAgo)],
      );
      for (const nama of c.lamp || []) {
        const berkas = tulisBerkasLampiran(nama);
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO lampiran (id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [idP, g.rows[0].id_tanggapan, nama, berkas.lokasi, MIME(nama), berkas.ukuran],
        );
      }
    }
  }

  // 5. Skenario uji gerbang Selesai (hanya bila env SIPENA_UJI_SEED=pdf-gate,
  //    dipakai tests/uji-integrasi.js): tiket berstatus Diproses dengan SATU
  //    catatan tindak lanjut yang berlampiran PDF SAJA (bukan foto/video).
  //    Disisipkan lewat jalur data/seed ini — bukan API unggah — untuk
  //    memverifikasi gerbang Selesai memeriksa JENIS berkas di basis data.
  if (process.env.SIPENA_UJI_SEED === 'pdf-gate') {
    const dibuat = jamLalu(48);
    // eslint-disable-next-line no-await-in-loop
    const r = await query(
      `INSERT INTO pengaduan (no_tiket, id_pelapor, id_kategori, id_staf, kronologi,
          prioritas, status, kanal, waktu_dibuat)
       VALUES ('BPS-UJIGAT', $1, $2, $3, $4, 'Normal', 'Diproses', 'Portal Online', $5)
       RETURNING id_pengaduan`,
      [
        idPelapor[0], idKat[1], idStaf.pst,
        'Tiket uji gerbang Selesai: tindak lanjut hanya berlampiran PDF sehingga tidak boleh dapat ditandai Selesai.',
        dibuat,
      ],
    );
    const idP = r.rows[0].id_pengaduan;
    await query(
      `INSERT INTO riwayat_status (id_pengaduan, id_pelapor, id_staf, status_baru, waktu)
       VALUES ($1, $2, NULL, 'Baru', $3), ($1, NULL, $4, 'Diverifikasi', $5), ($1, NULL, $4, 'Diproses', $6)`,
      [idP, idPelapor[0], dibuat, idStaf.admin, jamLalu(40), jamLalu(30)],
    );
    const g = await query(
      `INSERT INTO tanggapan (id_pengaduan, id_pelapor, id_staf, jenis, isi, waktu)
       VALUES ($1, NULL, $2, 'tindak_lanjut', $3, $4) RETURNING id_tanggapan`,
      [idP, idStaf.pst, 'Tindak lanjut hanya disertai berkas PDF — TIDAK dihitung sebagai dokumentasi foto/video.', jamLalu(20)],
    );
    const berkas = tulisBerkasLampiran('dok-hanya-pdf.pdf'); // PDF contoh valid (bukan foto/video)
    await query(
      `INSERT INTO lampiran (id_pengaduan, id_tanggapan, nama_berkas, lokasi_berkas, jenis, ukuran)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [idP, g.rows[0].id_tanggapan, 'dok-hanya-pdf.pdf', berkas.lokasi, MIME('dok-hanya-pdf.pdf'), berkas.ukuran],
    );
  }

  return { unit: idUnit.length, kategori: idKat.length, staf: STAF.length, pelapor: PELAPOR.length, tiket: TIKET.length };
}

// Seed mandiri: node db/demo-data.js (menghapus data lama terlebih dahulu)
if (require.main === module) {
  (async () => {
    const { pastikanSiap, query, tutup } = require('../src/config/db');
    await pastikanSiap();
    await query('TRUNCATE riwayat_status, lampiran, tanggapan, pengaduan, kategori, pelapor, staf, unit_kerja, token_autentikasi, pengaturan RESTART IDENTITY CASCADE');
    const hasil = await isi({ query });
    console.log('[SEED] Data demo dimuat:', hasil);
    await tutup();
  })().catch((err) => {
    console.error('[SEED] Gagal:', err);
    process.exit(1);
  });
}

module.exports = { isi };
