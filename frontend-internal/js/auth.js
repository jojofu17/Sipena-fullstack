// ============================================================
// auth.js (PORTAL INTERNAL) — Sesi petugas/admin (localStorage) + guard.
// Kunci localStorage terpisah dari portal publik; token bersifat internal
// (audience "internal") dan tidak berlaku di API portal publik.
// ============================================================
const Auth = {
  KUNCI_TOKEN: 'sipena_token_internal',
  KUNCI_USER: 'sipena_user_internal',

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

  berandaMenurutPeran(peran) {
    if (peran === 'admin') return ROOT_BASE + 'dashboard.html';
    return ROOT_BASE + 'pengaduan.html'; // petugas
  },

  // Halaman yang boleh diakses tanpa sesi (tidak melakukan redirect 401)
  halamanIniPublik() {
    return /login\.html$/.test(window.location.pathname);
  },

  // Guard halaman: wajib masuk sebagai petugas/admin. Kembalikan data user
  // atau null (halaman sudah dialihkan bila null).
  async guard(peranDiizinkan) {
    if (!this.token() || !this.user()) {
      window.location.href = this.halamanLoginUntukLokasiSekarang();
      return null;
    }
    const u = this.user();
    const izinkan = peranDiizinkan || ['petugas', 'admin'];
    if (!izinkan.includes(u.peran) || u.peran === 'pelapor') {
      this.keluar();
      window.location.href = this.halamanLoginUntukLokasiSekarang();
      return null;
    }
    // Segarkan profil dari server; bila token kedaluwarsa api() sudah mengalihkan
    try {
      const profil = await api('/auth/me');
      localStorage.setItem(this.KUNCI_USER, JSON.stringify(profil));
      return profil;
    } catch (e) {
      return null;
    }
  },
};
