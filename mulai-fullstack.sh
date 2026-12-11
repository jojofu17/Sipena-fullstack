#!/usr/bin/env bash
# ============================================================
# SIPENA BPS FULLSTACK — Peluncur (Linux / macOS)
# Menjalankan server tunggal: Portal Publik + Portal Internal
# + API (Node.js + PostgreSQL).
# ============================================================
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "[SIPENA] Node.js belum terpasang. Pasang dari https://nodejs.org (versi LTS) lalu jalankan lagi."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "[SIPENA] Memasang dependensi (sekali saja, butuh internet)..."
  npm install || { echo "[SIPENA] npm install gagal. Periksa koneksi internet."; exit 1; }
fi

if [ ! -f .env ]; then
  echo "[SIPENA] Berkas .env belum ada - dibuat dari contoh."
  cp .env.example .env
fi

echo "[SIPENA] Memeriksa basis data PostgreSQL..."
node db/setup.js || {
  echo
  echo "[SIPENA] Koneksi PostgreSQL gagal. Pastikan PostgreSQL berjalan dan"
  echo "          DATABASE_URL pada berkas .env sudah benar. Baca MULAI-FULLSTACK.md."
  echo
  echo "[SIPENA] Tanpa PostgreSQL, Anda tetap dapat mencoba versi demo cepat:"
  echo "          jalankan \"npm run demo\" (basis data in-memory)."
  exit 1
}

echo "[SIPENA] Menjalankan server di http://localhost:3000 ..."
node src/server.js
