// ============================================================
// auth.js (PORTAL PUBLIK) — Sesi pelapor (localStorage) + guard halaman.
// Kunci localStorage spesifik untuk portal publik ini; token ber-audience
// "publik" dan tidak berlaku di sistem lain.
// ============================================================
const Auth = {
  KUNCI_TOKEN: 'sipena_token_publik',
  KUNCI_USER: 'sipena_user_publik',

  simpan(sesi) {
    localStorage.setItem(this.KUNCI_TOKEN, sesi.token);
    localStorage.setItem(this.KUNCI_USER, JSON.stringify(sesi.pengguna));
  },

  token() {
    return localStorage.getItem(this.KUNCI_TOKEN);
  },

  user() {
    try { return JSON.parse(localStorage.getItem(this.KUNCI_USER)); } catch (e) { return null; }
  },

  keluar(alihkan = false) {
    localStorage.removeItem(this.KUNCI_TOKEN);
    localStorage.removeItem(this.KUNCI_USER);
    if (alihkan) window.location.href = this.halamanLoginUntukLokasiSekarang();
  },

  halamanLoginUntukLokasiSekarang() {
    return ROOT_BASE + 'login.html';
  },

  // Portal publik hanya mengenal peran pelapor; peran lain (bila entah bagaimana
  // tersimpan) dibawa kembali ke halaman masuk — tanpa pemberitahuan apa pun.
  berandaMenurutPeran(peran) {
    return peran === 'pelapor' ? ROOT_BASE + 'tiket-saya.html' : ROOT_BASE + 'login.html';
  },

  // Halaman yang boleh diakses tanpa sesi (tidak melakukan redirect 401)
  halamanIniPublik() {
    return /(login|register|sandi|verifikasi|index)\.html$/.test(window.location.pathname);
  },

  // Guard halaman: wajib masuk sebagai pelapor. Kembalikan data user atau null
  // (halaman sudah dialihkan bila null).
  // Opsi: { lewatiGateBiodata: true } untuk halaman biodata itu sendiri.
  async guard(peranDiizinkan, opsi = {}) {
    if (!this.token() || !this.user()) {
      window.location.href = this.halamanLoginUntukLokasiSekarang();
      return null;
    }
    const u = this.user();
    if ((peranDiizinkan && !peranDiizinkan.includes(u.peran)) || u.peran !== 'pelapor') {
      this.keluar();
      window.location.href = this.halamanLoginUntukLokasiSekarang();
      return null;
    }
    // Segarkan profil dari server; bila token kedaluwarsa api() sudah mengalihkan
    try {
      const profil = await api('/auth/me');
      localStorage.setItem(this.KUNCI_USER, JSON.stringify(profil));
      // Gerbang biodata: pelapor wajib melengkapi biodata sebelum memakai
      // fitur lain (buat pengaduan, tiket saya, detail tiket).
      const diHalamanBiodata = /biodata\.html$/.test(window.location.pathname);
      if (profil.peran === 'pelapor' && profil.biodata_lengkap === false
        && !diHalamanBiodata && !(opsi && opsi.lewatiGateBiodata)) {
        window.location.href = ROOT_BASE + 'biodata.html?lengkapi=1';
        return null;
      }
      return profil;
    } catch (e) {
      return null;
    }
  },
};
