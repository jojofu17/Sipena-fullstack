// Hash kata sandi memakai scrypt bawaan Node.js (tanpa dependensi tambahan).
// Format tersimpan: scrypt$<salt hex>$<hash hex> (64 byte kunci, N=16384).
// HASH_PALSU dipakai untuk menyetarakan waktu respons login bila email tidak
// terdaftar — tidak ada information leak lewat selisih latensi.
const crypto = require('crypto');

const BIAYA = { N: 16384, r: 8, p: 1 };
const PANJANG_KUNCI = 64;

function hashSandi(sandi) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(sandi), salt, PANJANG_KUNCI, BIAYA).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function cocokSandi(sandi, tersimpan) {
  try {
    const [, salt, hash] = String(tersimpan).split('$');
    if (!salt || !hash) return false;
    const hitung = crypto.scryptSync(String(sandi), salt, PANJANG_KUNCI, BIAYA);
    const target = Buffer.from(hash, 'hex');
    return hitung.length === target.length && crypto.timingSafeEqual(hitung, target);
  } catch (e) {
    return false;
  }
}

const HASH_PALSU = hashSandi('sipena-penyetara-waktu-respons');

module.exports = { hashSandi, cocokSandi, HASH_PALSU };
