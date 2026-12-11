// Error khusus aplikasi dengan kode status HTTP + detail per isian (422).
class ApiError extends Error {
  constructor(status, message, data) {
    super(message || 'Terjadi kesalahan.');
    this.status = status || 500;
    this.data = data || null;
    this.expose = true;
  }
}

module.exports = { ApiError };
