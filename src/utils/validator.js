// Pembersih dan validator isian — pesan validasi identik dengan
// format { success, data: {isian: pesan}, message } yang dibaca frontend.
const bersihkan = (v) => String(v ?? '').trim();

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));

// Kata sandi minimal 8 karakter, mengandung huruf dan angka
const isSandiKuat = (s) => {
  const t = String(s || '');
  return t.length >= 8 && /[A-Za-z]/.test(t) && /\d/.test(t);
};

// Tolak tipe bukan string (mis. JSON {"kata_sandi":12345}) -> 422, bukan 500
function wajibString(nilai, nama) {
  if (nilai !== undefined && nilai !== null && typeof nilai !== 'string') {
    // eslint-disable-next-line global-require
    const { ApiError } = require('./errors');
    throw new ApiError(422, 'Periksa kembali isian Anda.', { [nama]: 'Isian harus berupa teks.' });
  }
}

// Escape untuk klausa ILIKE agar % _ \ dari pengguna tidak menyebabkan pola liar
const escapeLike = (s) => String(s || '').replace(/[\\%_]/g, (c) => `\\${c}`);

module.exports = { bersihkan, isEmail, isSandiKuat, wajibString, escapeLike };
