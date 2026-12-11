// ============================================================
// Perhitungan hari kerja (Senin–Jumat, zona Asia/Jakarta).
// Dipakai batas SLA SOP dan penutupan otomatis tiket.
// Hari libur nasional belum dikurangkan (daftar kosong — tambahkan
// tanggal "YYYY-MM-DD" bila kebijakan kantor menghendaki).
// ============================================================
const HARI_LIBUR = new Set([]);

const FORMAT_TANGGAL = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});

// Tanggal kalender WIB "YYYY-MM-DD" dari Date/ISO
function tanggalWib(waktu) {
  return FORMAT_TANGGAL.format(waktu instanceof Date ? waktu : new Date(waktu));
}

function geserTanggal(iso, hari) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function hariKerja(iso) {
  if (HARI_LIBUR.has(iso)) return false;
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return dow !== 0 && dow !== 6;
}

// Jumlah hari kerja yang sudah berlalu dari `mulai` hingga `sampai`
// (hari mulai tidak dihitung; Sabtu/Minggu dilewati).
function hitungHariKerja(mulai, sampai = new Date()) {
  let cur = tanggalWib(mulai);
  const akhir = tanggalWib(sampai);
  let jumlah = 0;
  while (cur < akhir && jumlah < 400) {
    cur = geserTanggal(cur, 1);
    if (hariKerja(cur)) jumlah += 1;
  }
  return jumlah;
}

// Tanggal "YYYY-MM-DD" setelah `n` hari kerja dihitung dari `mulai`.
function tambahHariKerja(mulai, n) {
  let cur = tanggalWib(mulai);
  let sisa = n;
  while (sisa > 0) {
    cur = geserTanggal(cur, 1);
    if (hariKerja(cur)) sisa -= 1;
  }
  return cur;
}

// Batas waktu (Date) akhir hari kerja pada tanggal `iso` (23:59:59 WIB)
function akhirHariWib(iso) {
  return new Date(`${iso}T23:59:59+07:00`);
}

// Batas penutupan otomatis: n hari kerja sejak `sejak`, akhir hari WIB
function batasHariKerja(sejak, n) {
  return akhirHariWib(tambahHariKerja(sejak, n));
}

module.exports = {
  tanggalWib, geserTanggal, hariKerja, hitungHariKerja, tambahHariKerja, akhirHariWib, batasHariKerja,
};
