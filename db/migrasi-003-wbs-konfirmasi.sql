-- ============================================================
-- Migrasi 003 — WBS jadi tautan + rekap konfirmasi (v10)
-- SIPENA BPS — Sistem Pengaduan Masyarakat BPS Kota Bandar Lampung (PST)
--
-- CARA MENJALANKAN (data tiket tidak hilang):
--   1. Matikan server SIPENA.
--   2. Cadangkan basis data (disarankan):
--        pg_dump "$DATABASE_URL" > backup-pra-migrasi-003.sql
--   3. Jalankan:
--        psql "$DATABASE_URL" -f db/migrasi-003-wbs-konfirmasi.sql
--   4. Mulai ulang server: npm start.
--
-- Yang dilakukan skrip ini:
--   1. Membuat tabel `wbs_konfirmasi` (satu baris per pelapor: tanda sudah
--      membuka tautan WBS pusat dari kanal publik).
--   2. Memindahkan tiket lama berkategori "Whistleblowing System (WBS)" ke
--      kategori Pengaduan (bila ada).
--   3. Menghapus kategori WBS dari daftar kategori (WBS kini murni tautan).
-- Berjalan dalam SATU transaksi: bila ada langkah gagal, tidak ada yang
-- setengah berubah.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS wbs_konfirmasi (
  id_konfirmasi SERIAL PRIMARY KEY,
  id_pelapor    INT NOT NULL UNIQUE REFERENCES pelapor(id_pelapor) ON DELETE CASCADE,
  waktu         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wbs_konfirmasi_waktu ON wbs_konfirmasi(waktu);

-- Tiket WBS lama (bila ada) dialihkan ke kategori Pengaduan
UPDATE pengaduan
   SET id_kategori = (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Pengaduan' LIMIT 1)
 WHERE id_kategori IN (
   SELECT id_kategori FROM kategori
    WHERE nama_kategori ILIKE '%whistleblowing%' OR nama_kategori ILIKE '%WBS%'
 )
   AND EXISTS (SELECT 1 FROM kategori WHERE nama_kategori = 'Pengaduan');

DELETE FROM kategori
 WHERE (nama_kategori ILIKE '%whistleblowing%' OR nama_kategori ILIKE '%WBS%')
   AND NOT EXISTS (SELECT 1 FROM pengaduan WHERE pengaduan.id_kategori = kategori.id_kategori);

COMMIT;
