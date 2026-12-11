@echo off
rem ============================================================
rem SIPENA BPS FULLSTACK — Peluncur (Windows)
rem Menjalankan server tunggal: Portal Publik + Portal Internal
rem + API (Node.js + PostgreSQL).
rem ============================================================
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [SIPENA] Node.js belum terpasang. Unduh dan pasang dari https://nodejs.org ^(versi LTS^) lalu jalankan lagi.
  pause
  exit /b 1
)

if not exist node_modules (
  echo [SIPENA] Memasang dependensi \(sekali saja, butuh internet\^)...
  call npm install
  if errorlevel 1 (
    echo [SIPENA] npm install gagal. Periksa koneksi internet lalu coba lagi.
    pause
    exit /b 1
  )
)

if not exist .env (
  echo [SIPENA] Berkas .env belum ada - dibuat dari contoh.
  copy /y .env.example .env >nul
)

echo [SIPENA] Memeriksa basis data PostgreSQL...
node db/setup.js
if errorlevel 1 (
  echo.
  echo [SIPENA] Koneksi PostgreSQL gagal. Pastikan PostgreSQL berjalan dan
  echo          DATABASE_URL pada berkas .env sudah benar. Baca MULAI-FULLSTACK.md.
  echo.
  echo [SIPENA] Tanpa PostgreSQL, Anda tetap dapat mencoba versi demo cepat:
  echo          jalankan "npm run demo" (basis data in-memory).
  pause
  exit /b 1
)

echo [SIPENA] Menjalankan server di http://localhost:3000 ...
start "" http://localhost:3000
node src/server.js
pause
