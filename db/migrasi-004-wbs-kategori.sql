-- ============================================================
-- Migrasi v10 -> v11: WBS kembali menjadi kategori ke-4 (kanal tautan).
--   - Tambah kolom kategori.is_wbs.
--   - Tambahkan kategori "Whistleblowing System (WBS)" (tanpa bukti).
--   - Tiket WBS yang terlanjur dipindah ke Pengaduan oleh migrasi-003
--     tidak dikembalikan otomatis; catat ulang lewat form bila perlu.
-- Aman dijalankan pada basis data v10 (migrasi-003 sudah dijalankan).
-- ============================================================
BEGIN;

ALTER TABLE kategori ADD COLUMN IF NOT EXISTS is_wbs BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO kategori (nama_kategori, id_unit, wajib_bukti, tampil_pelapor, is_wbs)
SELECT 'Whistleblowing System (WBS)', MIN(id_unit), FALSE, TRUE, TRUE
FROM unit_kerja
WHERE NOT EXISTS (SELECT 1 FROM kategori WHERE is_wbs = TRUE);

UPDATE kategori
SET is_wbs = TRUE, wajib_bukti = FALSE, tampil_pelapor = TRUE
WHERE nama_kategori = 'Whistleblowing System (WBS)';

COMMIT;
