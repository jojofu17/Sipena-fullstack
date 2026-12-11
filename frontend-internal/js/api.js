// ============================================================
// api.js (PORTAL INTERNAL) — Satu-satunya pintu panggilan REST API.
// Halaman TIDAK BOLEH memanggil fetch() langsung; selalu lewat
// fungsi di sini agar token, error, dan format respons seragam.
// Semua panggilan menuju API portal internal (/internal-api) di
// server-internal; token publik dari portal pelapor ditolak di sini.
// ============================================================
const API_BASE = window.API_BASE
  || (location.protocol === 'file:' ? 'http://localhost:3001/internal-api' : '/internal-api');

// Semua halaman portal internal berada datar di root folder.
const ROOT_BASE = '';

class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data || null; // detail per isian dari backend (422)
  }
}

async function api(path, { method = 'GET', body, formData } = {}) {
  const headers = {};
  const token = Auth.token();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: formData || (body ? JSON.stringify(body) : undefined),
    });
  } catch (e) {
    throw new ApiError(0, 'Tidak dapat terhubung ke server. Pastikan server SIPENA berjalan.');
  }

  let json = null;
  try { json = await res.json(); } catch (e) { /* respons bukan JSON */ }

  if (!res.ok) {
    // Sesi kedaluwarsa/token tidak valid: keluar otomatis (kecuali di halaman publik)
    if (res.status === 401 && !Auth.halamanIniPublik()) {
      Auth.keluar(true);
      return new Promise(() => {}); // hentikan alur, halaman sedang dialihkan
    }
    throw new ApiError(res.status, (json && json.message) || `Terjadi kesalahan (${res.status}).`, json && json.data);
  }
  return json ? json.data : null;
}

// Unduh berkas (lampiran / ekspor CSV) dengan header Authorization
async function apiUnduh(path, namaBerkas) {
  const headers = {};
  const token = Auth.token();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, { headers });
  if (!res.ok) throw new ApiError(res.status, 'Gagal mengunduh berkas.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaBerkas;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Ambil berkas sebagai object URL (untuk pratinjau gambar/video di halaman
// tanpa mengunduh). Bila halaman dibuka via file://, apiBerkasUrl cukup
// mengembalikan null — pratinjau hanya disajikan saat aplikasi berjalan
// lewat server.
async function apiBerkasUrl(path) {
  if (location.protocol === 'file:') return null;
  const headers = {};
  const token = Auth.token();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API_BASE + path, { headers });
  if (!res.ok) throw new ApiError(res.status, 'Gagal memuat pratinjau berkas.');
  return URL.createObjectURL(await res.blob());
}
