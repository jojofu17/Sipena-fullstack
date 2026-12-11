-- ============================================================
-- SIPENA BPS - Skema Basis Data (PostgreSQL) — v8 fullstack
-- Sistem Pengaduan Masyarakat BPS Kota Bandar Lampung (Unit PST)
-- PERUBAHAN v8: tabel `pengguna` dipecah menjadi `pelapor` dan `staf`.
--   - pelapor : pengguna portal publik (registrasi mandiri / dibuat
--     staf untuk kanal luar; tanpa kata sandi = tak dapat login).
--   - staf    : pengguna portal internal (petugas/admin, dibuat admin).
--   - Aktor tanggapan/riwayat_status/token_autentikasi memakai PASANGAN
--     kolom (id_pelapor, id_staf) yang salah satunya wajib terisi
--     (CHECK), bukan kolom aktor_tipe/aktor_id, karena:
--     (1) integritas referensial tetap dijaga FK ke dua tabel nyata —
--         kolom aktor_id polimorfik tidak bisa memakai FK;
--     (2) setiap baris bisa di-JOIN langsung ke tabel aktornya tanpa
--         CASE per tipe, dan nama/peran aktor selalu terlacak;
--     (3) CHECK "tepat satu terisi" menutup celah baris tanpa aktor
--         maupun baris dengan dua aktor sekaligus.
-- Jalankan : node db/setup.js   (otomatis, basis data baru)  atau
--            psql "<DATABASE_URL>" -f db/schema.sql
-- Upgrade data lama (tabel pengguna) : db/migrasi-002-pecah-pengguna.sql
-- Catatan  : semua query aplikasi memakai parameterized query.
-- ============================================================

DROP TABLE IF EXISTS riwayat_status     CASCADE;
DROP TABLE IF EXISTS lampiran           CASCADE;
DROP TABLE IF EXISTS tanggapan          CASCADE;
DROP TABLE IF EXISTS token_autentikasi  CASCADE;
DROP TABLE IF EXISTS pengaduan          CASCADE;
DROP TABLE IF EXISTS kategori           CASCADE;
DROP TABLE IF EXISTS wbs_konfirmasi     CASCADE;
DROP TABLE IF EXISTS pelapor            CASCADE;
DROP TABLE IF EXISTS staf               CASCADE;
DROP TABLE IF EXISTS pengguna           CASCADE;  -- struktur lama (sebelum v8)
DROP TABLE IF EXISTS pengaturan         CASCADE;
DROP TABLE IF EXISTS unit_kerja         CASCADE;

-- 1. Unit kerja: tujuan disposisi pengaduan
CREATE TABLE unit_kerja (
  id_unit    SERIAL PRIMARY KEY,
  nama_unit  VARCHAR(100) NOT NULL UNIQUE
);

-- 2. Pelapor: pengguna portal publik.
--    email/kata_sandi boleh NULL: akun pelapor kanal luar (tatap muka/
--    WhatsApp/email/surat) yang dibuat staf TIDAK punya kata sandi dan
--    (bila tanpa email) tidak dapat login. biodata (JSONB) hanya milik
--    pelapor dan hanya dapat dilihat Administrator.
--    Akun registrasi langsung aktif (tanpa verifikasi email).
CREATE TABLE pelapor (
  id_pelapor          SERIAL PRIMARY KEY,
  nama                VARCHAR(100) NOT NULL,
  email               VARCHAR(150) UNIQUE,                 -- NULL utk akun kanal luar tanpa email (tak dapat login)
  kata_sandi          VARCHAR(200),                        -- hash scrypt (NULL = akun tanpa akses)
  biodata             JSONB,
  sandi_diubah_pada   TIMESTAMPTZ,                         -- token JWT terbit sebelum waktu ini ditolak
  aktif               BOOLEAN      NOT NULL DEFAULT TRUE,  -- nonaktifkan, bukan hapus
  dibuat_pada         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 3. Staf: pengguna portal internal (petugas/admin), dibuat oleh admin.
--    petugas wajib memiliki unit kerja; admin boleh lintas unit.
CREATE TABLE staf (
  id_staf      SERIAL PRIMARY KEY,
  nama         VARCHAR(100) NOT NULL,
  email        VARCHAR(150) NOT NULL UNIQUE,
  kata_sandi   VARCHAR(200) NOT NULL,                      -- hash scrypt
  peran              VARCHAR(10)  NOT NULL CHECK (peran IN ('petugas','admin')),
  id_unit            INT REFERENCES unit_kerja(id_unit),
  sandi_diubah_pada  TIMESTAMPTZ,                           -- token JWT terbit sebelum waktu ini ditolak
  aktif              BOOLEAN      NOT NULL DEFAULT TRUE,    -- nonaktifkan, bukan hapus
  dibuat_pada        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 4. Kategori laporan resmi (Pengaduan / Aspirasi / Permintaan Informasi /
--    Whistleblowing System - WBS); kategori menentukan unit tujuan disposisi.
--    is_wbs         : kategori kanal tautan — form pelapor menampilkan tautan
--                     WBS pusat + konfirmasi "sudah membuka", tidak meminta
--                     kronologi/urgensi/bukti. Tiket yang terkirim menjadi
--                     rekap internal (tabel wbs_konfirmasi menyimpan waktunya).
--    wajib_bukti    : pelapor WAJIB melampirkan bukti (hanya kategori Pengaduan).
--    tampil_pelapor : kategori tampil di form pelapor (admin dapat menyembunyikan
--                     kategori tertentu dari form).
CREATE TABLE kategori (
  id_kategori   SERIAL PRIMARY KEY,
  nama_kategori VARCHAR(120) NOT NULL UNIQUE,
  id_unit       INT NOT NULL REFERENCES unit_kerja(id_unit),
  wajib_bukti   BOOLEAN NOT NULL DEFAULT FALSE,
  tampil_pelapor BOOLEAN NOT NULL DEFAULT TRUE,
  is_wbs        BOOLEAN NOT NULL DEFAULT FALSE
);

-- 5. Pengaduan (tiket). kanal: Portal Online (pelapor web) + 4 kanal manual
--    resmi yang dicatat staf: Tatap Muka, WhatsApp, Email, Surat (tanpa SMS/telepon).
--    prioritas = tingkat urgensi yang dipilih pelapor saat membuat tiket
--    (staf memilih atas nama pelapor pada kanal manual). Admin dapat
--    menyesuaikannya bila verifikasi menilai urgensi berbeda.
--    auto_selesai_pada = batas hari kerja penutupan otomatis: 3 hari kerja
--    setelah catatan tindak lanjut, 5 hari kerja setelah balasan staf.
--    Balasan pelapor menghapus batas ini (percakapan berlanjut).
CREATE TABLE pengaduan (
  id_pengaduan     SERIAL PRIMARY KEY,
  no_tiket         VARCHAR(20)  NOT NULL UNIQUE,           -- format BPS-YYYYMMDD-XXXX (tanggal + kode acak); nomor lama BPS-XXXXXX tetap diterima
  id_pelapor       INT NOT NULL REFERENCES pelapor(id_pelapor),
  id_kategori      INT NOT NULL REFERENCES kategori(id_kategori),
  id_staf          INT REFERENCES staf(id_staf),           -- petugas penanggung jawab, diisi saat verifikasi/ditangani
  kronologi        TEXT NOT NULL,
  prioritas        VARCHAR(10) CHECK (prioritas IN ('Urgent','High','Normal')), -- pilihan pelapor saat pembuatan; admin boleh menyesuaikan
  status           VARCHAR(15) NOT NULL DEFAULT 'Baru'
                   CHECK (status IN ('Baru','Diverifikasi','Diproses','Selesai','Ditolak')),
  alasan_penolakan TEXT,
  kanal            VARCHAR(20)  NOT NULL DEFAULT 'Portal Online'
                   CHECK (kanal IN ('Portal Online','Tatap Muka','WhatsApp','Email','Surat')),
  no_hp_pelapor    VARCHAR(25),                             -- pelapor kanal luar (tidak punya akun)
  instansi_pelapor VARCHAR(100),
  waktu_dibuat     TIMESTAMPTZ NOT NULL DEFAULT now(),
  waktu_selesai    TIMESTAMPTZ,
  auto_selesai_pada TIMESTAMPTZ
);

-- 6. Tanggapan: balasan (pelapor<->staf) atau catatan tindak lanjut (staf).
--    Aktor ditulis sebagai pasangan id_pelapor/id_staf — tepat satu terisi.
CREATE TABLE tanggapan (
  id_tanggapan SERIAL PRIMARY KEY,
  id_pengaduan INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_pelapor   INT REFERENCES pelapor(id_pelapor),
  id_staf      INT REFERENCES staf(id_staf),
  jenis        VARCHAR(15) NOT NULL CHECK (jenis IN ('balasan','tindak_lanjut')),
  isi          TEXT NOT NULL,
  waktu        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tanggapan_aktor CHECK (
    (id_pelapor IS NOT NULL AND id_staf IS NULL)
    OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
  )
);

-- 7. Lampiran: bukti tiket (id_tanggapan NULL) ATAU dokumentasi tindak lanjut
--    (foto/video hasil proses staf; WAJIB untuk setiap tindak lanjut).
--    Berkas fisik di folder backend/uploads dengan nama acak;
--    lokasi_berkas bukan URL publik — unduhan selalu lewat API
--    yang memeriksa hak akses.
CREATE TABLE lampiran (
  id_lampiran   SERIAL PRIMARY KEY,
  id_pengaduan  INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_tanggapan  INT REFERENCES tanggapan(id_tanggapan) ON DELETE CASCADE,
  nama_berkas   VARCHAR(255) NOT NULL,  -- nama asli untuk tampilan/unduhan
  lokasi_berkas VARCHAR(120) NOT NULL,  -- nama acak di disk
  jenis         VARCHAR(80)  NOT NULL,  -- MIME type
  ukuran        INT NOT NULL            -- byte
);

-- 8. Riwayat status: jejak audit setiap perubahan status.
--    Aktor pasangan id_pelapor/id_staf — tepat satu terisi.
CREATE TABLE riwayat_status (
  id_riwayat   SERIAL PRIMARY KEY,
  id_pengaduan INT NOT NULL REFERENCES pengaduan(id_pengaduan) ON DELETE CASCADE,
  id_pelapor   INT REFERENCES pelapor(id_pelapor),
  id_staf      INT REFERENCES staf(id_staf),
  status_baru  VARCHAR(15) NOT NULL,
  waktu        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_riwayat_aktor CHECK (
    (id_pelapor IS NOT NULL AND id_staf IS NULL)
    OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
  )
);

-- 9. Token autentikasi: reset kata sandi (1 jam).
--    Aktor pasangan id_pelapor/id_staf — tepat satu terisi.
CREATE TABLE token_autentikasi (
  id_token   SERIAL PRIMARY KEY,
  id_pelapor INT REFERENCES pelapor(id_pelapor) ON DELETE CASCADE,
  id_staf    INT REFERENCES staf(id_staf) ON DELETE CASCADE,
  jenis      VARCHAR(20) NOT NULL CHECK (jenis IN ('reset_sandi')),
  token      VARCHAR(64) NOT NULL UNIQUE,
  kedaluwarsa TIMESTAMPTZ NOT NULL,
  dipakai    BOOLEAN NOT NULL DEFAULT FALSE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_token_aktor CHECK (
    (id_pelapor IS NOT NULL AND id_staf IS NULL)
    OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
  )
);

-- 10. Pengaturan aplikasi (key-value): identitas Kepala BPS pada laporan cetak.
CREATE TABLE pengaturan (
  kunci           VARCHAR(50) PRIMARY KEY,
  nilai           TEXT,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Konfirmasi WBS: pelapor menandai (dari kanal publik) bahwa dirinya
--     sudah membuka tautan WBS pusat. BUKAN tiket — portal internal hanya
--     menampilkan rekap "sudah membuka / belum", satu baris per pelapor.
CREATE TABLE wbs_konfirmasi (
  id_konfirmasi SERIAL PRIMARY KEY,
  id_pelapor    INT NOT NULL UNIQUE REFERENCES pelapor(id_pelapor) ON DELETE CASCADE,
  waktu         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== INDEKS =====
CREATE INDEX idx_pengaduan_no_tiket  ON pengaduan(no_tiket);
CREATE INDEX idx_pengaduan_pelapor   ON pengaduan(id_pelapor);
CREATE INDEX idx_pengaduan_staf      ON pengaduan(id_staf);
CREATE INDEX idx_pengaduan_status    ON pengaduan(status);
CREATE INDEX idx_pengaduan_prioritas ON pengaduan(prioritas);
CREATE INDEX idx_pengaduan_kanal     ON pengaduan(kanal);
CREATE INDEX idx_pengaduan_auto_selesai ON pengaduan(auto_selesai_pada);
CREATE INDEX idx_lampiran_pengaduan  ON lampiran(id_pengaduan);
CREATE INDEX idx_lampiran_tanggapan  ON lampiran(id_tanggapan);
CREATE INDEX idx_tanggapan_pengaduan ON tanggapan(id_pengaduan);
CREATE INDEX idx_tanggapan_pelapor   ON tanggapan(id_pelapor);
CREATE INDEX idx_tanggapan_staf      ON tanggapan(id_staf);
CREATE INDEX idx_riwayat_pengaduan   ON riwayat_status(id_pengaduan);
CREATE INDEX idx_riwayat_pelapor     ON riwayat_status(id_pelapor);
CREATE INDEX idx_riwayat_staf        ON riwayat_status(id_staf);
CREATE INDEX idx_token_pelapor       ON token_autentikasi(id_pelapor);
CREATE INDEX idx_token_staf          ON token_autentikasi(id_staf);
CREATE INDEX idx_wbs_konfirmasi_waktu ON wbs_konfirmasi(waktu);
