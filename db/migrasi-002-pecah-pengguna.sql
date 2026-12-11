-- ============================================================
-- Migrasi 002 — Pecah tabel `pengguna` menjadi `pelapor` + `staf` (v8)
-- SIPENA BPS — Sistem Pengaduan Masyarakat BPS Kota Bandar Lampung (PST)
--
-- CARA MENJALANKAN (data lama tidak hilang; id akun dipertahankan):
--   1. Pastikan server SIPENA dimatikan.
--   2. Cadangkan basis data (disarankan):
--        pg_dump "$DATABASE_URL" > backup-pra-migrasi.sql
--   3. Jalankan migrasi:
--        psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql
--      atau, bila memakai .env:
--        set -a; source .env; set +a; \
--        psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql
--   4. Mulai ulang server: npm start (atau dobel-klik mulai-fullstack.bat).
--   5. Mode demo cepat (npm run demo) TIDAK butuh migrasi — selalu memakai
--      skema + data demo terbaru di memori.
--
-- Yang dilakukan skrip ini:
--   1. Membuat tabel `pelapor` (portal publik) dan `staf` (portal internal).
--   2. Memindahkan seluruh baris `pengguna` tanpa mengubah id:
--      peran 'pelapor' -> pelapor; peran 'petugas'/'admin' -> staf.
--   3. Menyelaraskan semua tabel anak:
--      - pengaduan        : id_pelapor -> pelapor; id_petugas DIUBAH NAMA
--                           menjadi id_staf -> staf;
--      - tanggapan        : id_pengguna diganti pasangan id_pelapor/id_staf
--                           (tepat satu terisi, dijaga CHECK) + FK ke dua tabel;
--      - riwayat_status   : idem tanggapan;
--      - token_autentikasi: idem tanggapan.
--   4. Menghapus tabel `pengguna`.
-- Skrip berjalan dalam SATU transaksi: bila ada langkah gagal, seluruh
-- perubahan dibatalkan (ROLLBACK) dan data tetap pada struktur lama.
-- ============================================================

-- Penjaga: tolak bila sudah dimigrasi atau tabel lama tidak ada.
DO $penjaga$
BEGIN
  IF to_regclass('public.pelapor') IS NOT NULL THEN
    RAISE EXCEPTION 'Migrasi sudah diterapkan sebelumnya (tabel "pelapor" sudah ada). Tidak ada yang perlu dilakukan.';
  END IF;
  IF to_regclass('public.pengguna') IS NULL THEN
    RAISE EXCEPTION 'Tabel "pengguna" tidak ditemukan — struktur basis data bukan versi lama v7.';
  END IF;
END
$penjaga$;

BEGIN;

-- ------------------------------------------------------------
-- 1. Tabel baru
-- ------------------------------------------------------------
CREATE TABLE pelapor (
  id_pelapor          SERIAL PRIMARY KEY,
  nama                VARCHAR(100) NOT NULL,
  email               VARCHAR(150) UNIQUE,
  kata_sandi          VARCHAR(200),
  email_terverifikasi BOOLEAN      NOT NULL DEFAULT FALSE,
  kode_verifikasi     VARCHAR(6),
  kode_kedaluwarsa    TIMESTAMPTZ,
  token_verifikasi    VARCHAR(64),
  biodata             JSONB,
  aktif               BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE staf (
  id_staf      SERIAL PRIMARY KEY,
  nama         VARCHAR(100) NOT NULL,
  email        VARCHAR(150) NOT NULL UNIQUE,
  kata_sandi   VARCHAR(200) NOT NULL,
  peran        VARCHAR(10)  NOT NULL CHECK (peran IN ('petugas','admin')),
  id_unit      INT REFERENCES unit_kerja(id_unit),
  aktif        BOOLEAN      NOT NULL DEFAULT TRUE,
  dibuat_pada  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 2. Pindahkan data (id dipertahankan 1:1 agar referensi lama tetap cocok)
-- ------------------------------------------------------------
INSERT INTO pelapor (id_pelapor, nama, email, kata_sandi, email_terverifikasi,
                     kode_verifikasi, kode_kedaluwarsa, token_verifikasi, biodata, aktif, dibuat_pada)
SELECT id_pengguna, nama, email, kata_sandi, email_terverifikasi,
       kode_verifikasi, kode_kedaluwarsa, token_verifikasi, biodata, aktif, dibuat_pada
FROM pengguna
WHERE peran = 'pelapor';

INSERT INTO staf (id_staf, nama, email, kata_sandi, peran, id_unit, aktif, dibuat_pada)
SELECT id_pengguna, nama, email, kata_sandi, peran, id_unit, aktif, dibuat_pada
FROM pengguna
WHERE peran IN ('petugas', 'admin');

-- Lanjutkan urutan id dari nilai maksimum (agar INSERT baru tidak bentrok)
SELECT setval(pg_get_serial_sequence('pelapor', 'id_pelapor'),
              COALESCE((SELECT MAX(id_pelapor) FROM pelapor), 1));
SELECT setval(pg_get_serial_sequence('staf', 'id_staf'),
              COALESCE((SELECT MAX(id_staf) FROM staf), 1));

-- ------------------------------------------------------------
-- 3a. pengaduan: ganti rujukan pengguna -> pelapor/staf
-- ------------------------------------------------------------
ALTER TABLE pengaduan DROP CONSTRAINT IF EXISTS pengaduan_id_pelapor_fkey;
ALTER TABLE pengaduan DROP CONSTRAINT IF EXISTS pengaduan_id_petugas_fkey;
ALTER TABLE pengaduan RENAME COLUMN id_petugas TO id_staf;
ALTER TABLE pengaduan
  ADD CONSTRAINT pengaduan_id_pelapor_fkey FOREIGN KEY (id_pelapor) REFERENCES pelapor(id_pelapor);
ALTER TABLE pengaduan
  ADD CONSTRAINT pengaduan_id_staf_fkey FOREIGN KEY (id_staf) REFERENCES staf(id_staf);

-- ------------------------------------------------------------
-- 3b. tanggapan: id_pengguna -> pasangan id_pelapor/id_staf
-- ------------------------------------------------------------
ALTER TABLE tanggapan ADD COLUMN id_pelapor INT;
ALTER TABLE tanggapan ADD COLUMN id_staf INT;
UPDATE tanggapan t
  SET id_pelapor = t.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = t.id_pengguna AND g.peran = 'pelapor';
UPDATE tanggapan t
  SET id_staf = t.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = t.id_pengguna AND g.peran IN ('petugas', 'admin');
ALTER TABLE tanggapan DROP CONSTRAINT IF EXISTS tanggapan_id_pengguna_fkey;
ALTER TABLE tanggapan DROP COLUMN id_pengguna;
ALTER TABLE tanggapan ADD CONSTRAINT chk_tanggapan_aktor CHECK (
  (id_pelapor IS NOT NULL AND id_staf IS NULL)
  OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
);
ALTER TABLE tanggapan
  ADD CONSTRAINT tanggapan_id_pelapor_fkey FOREIGN KEY (id_pelapor) REFERENCES pelapor(id_pelapor);
ALTER TABLE tanggapan
  ADD CONSTRAINT tanggapan_id_staf_fkey FOREIGN KEY (id_staf) REFERENCES staf(id_staf);

-- ------------------------------------------------------------
-- 3c. riwayat_status: idem tanggapan
-- ------------------------------------------------------------
ALTER TABLE riwayat_status ADD COLUMN id_pelapor INT;
ALTER TABLE riwayat_status ADD COLUMN id_staf INT;
UPDATE riwayat_status r
  SET id_pelapor = r.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = r.id_pengguna AND g.peran = 'pelapor';
UPDATE riwayat_status r
  SET id_staf = r.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = r.id_pengguna AND g.peran IN ('petugas', 'admin');
ALTER TABLE riwayat_status DROP CONSTRAINT IF EXISTS riwayat_status_id_pengguna_fkey;
ALTER TABLE riwayat_status DROP COLUMN id_pengguna;
ALTER TABLE riwayat_status ADD CONSTRAINT chk_riwayat_aktor CHECK (
  (id_pelapor IS NOT NULL AND id_staf IS NULL)
  OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
);
ALTER TABLE riwayat_status
  ADD CONSTRAINT riwayat_status_id_pelapor_fkey FOREIGN KEY (id_pelapor) REFERENCES pelapor(id_pelapor);
ALTER TABLE riwayat_status
  ADD CONSTRAINT riwayat_status_id_staf_fkey FOREIGN KEY (id_staf) REFERENCES staf(id_staf);

-- ------------------------------------------------------------
-- 3d. token_autentikasi: idem tanggapan
-- ------------------------------------------------------------
ALTER TABLE token_autentikasi ADD COLUMN id_pelapor INT;
ALTER TABLE token_autentikasi ADD COLUMN id_staf INT;
UPDATE token_autentikasi tk
  SET id_pelapor = tk.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = tk.id_pengguna AND g.peran = 'pelapor';
UPDATE token_autentikasi tk
  SET id_staf = tk.id_pengguna
  FROM pengguna g
  WHERE g.id_pengguna = tk.id_pengguna AND g.peran IN ('petugas', 'admin');
ALTER TABLE token_autentikasi DROP CONSTRAINT IF EXISTS token_autentikasi_id_pengguna_fkey;
ALTER TABLE token_autentikasi DROP COLUMN id_pengguna;
ALTER TABLE token_autentikasi ADD CONSTRAINT chk_token_aktor CHECK (
  (id_pelapor IS NOT NULL AND id_staf IS NULL)
  OR (id_pelapor IS NULL AND id_staf IS NOT NULL)
);
ALTER TABLE token_autentikasi
  ADD CONSTRAINT token_autentikasi_id_pelapor_fkey FOREIGN KEY (id_pelapor) REFERENCES pelapor(id_pelapor) ON DELETE CASCADE;
ALTER TABLE token_autentikasi
  ADD CONSTRAINT token_autentikasi_id_staf_fkey FOREIGN KEY (id_staf) REFERENCES staf(id_staf) ON DELETE CASCADE;

-- ------------------------------------------------------------
-- 4. Indeks aktor (setara db/schema.sql v8)
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_tanggapan_pelapor ON tanggapan(id_pelapor);
CREATE INDEX IF NOT EXISTS idx_tanggapan_staf    ON tanggapan(id_staf);
CREATE INDEX IF NOT EXISTS idx_riwayat_pelapor   ON riwayat_status(id_pelapor);
CREATE INDEX IF NOT EXISTS idx_riwayat_staf      ON riwayat_status(id_staf);
CREATE INDEX IF NOT EXISTS idx_token_pelapor     ON token_autentikasi(id_pelapor);
CREATE INDEX IF NOT EXISTS idx_token_staf        ON token_autentikasi(id_staf);
CREATE INDEX IF NOT EXISTS idx_pengaduan_staf    ON pengaduan(id_staf);

-- ------------------------------------------------------------
-- 5. Hapus tabel lama.
--    CASCADE menghapus sisa objek dependen (mis. constraint FK dengan
--    penamaan non-bawaan yang tidak tertangkap DROP CONSTRAINT IF EXISTS
--    di langkah 3). Pada skema bawaan, seluruh FK lama sudah dilepas di
--    langkah 3 sehingga CASCADE tidak menghapus apa pun lagi.
-- ------------------------------------------------------------
DROP TABLE pengguna CASCADE;

COMMIT;
