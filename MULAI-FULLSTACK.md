# SIPENA FULLSTACK — Node.js + Express + PostgreSQL

Versi **fullstack** dari SIPENA BPS (Sistem Pengaduan Statistik, Unit PST
BPS Kota Bandar Lampung): **dua portal dalam satu server**, REST API sungguhan,
dan basis data **PostgreSQL** yang menet (data tidak hilang saat restart).

> Versi demo tanpa instalasi (klik HTML) ada pada paket terpisah
> `Sipena Demo UI`. Paket ini adalah versi "aslinya" — persis seperti
> aplikasi yang di-deploy ke server.
>
> Panduan setup dalam bentuk PDF (siap cetak): **`Panduan-Setup-SIPENA.pdf`**.

```
┌────────────────────────────────────────────────────────────┐
│  Satu server Node.js (port 3000)                           │
│                                                            │
│  Portal Publik   : http://localhost:3000/                  │
│                    pelapor: daftar (langsung aktif),       │
│                    biodata wajib, buat pengaduan, lacak    │
│                                                            │
│  Portal Internal : http://localhost:3000/internal/         │
│                    admin & petugas: verifikasi, disposisi, │
│                    status, tanggapan, dashboard, laporan,  │
│                    data master, pelapor & biodata          │
│                                                            │
│  REST API        : /api        (portal publik)             │
│                    /internal-api (portal internal)         │
│                                                            │
│  Basis data      : PostgreSQL (tabel pelapor, staf,        │
│                    pengaduan, tanggapan, riwayat_status,   │
│                    lampiran, kategori, unit_kerja, token)  │
│  Berkas          : backend uploads/ (bukti & dokumentasi)  │
└────────────────────────────────────────────────────────────┘
```

---

## 1. Syarat (sekali saja)

| Perangkat | Catatan |
|---|---|
| **Node.js 18+** | Unduh LTS di <https://nodejs.org>. Cek: `node --version` |
| **PostgreSQL 12+** | Windows: installer resmi <https://www.postgresql.org/download/windows/> (ingat kata sandi `postgres`). Linux: `sudo apt install postgresql` |

Tidak perlu `psql` CLI — pembuatan database, skema, dan data demo dilakukan
otomatis oleh `npm run setup`.

---

## 2. Cara Menjalankan

### Windows
1. Ekstrak folder **Sipena Fullstack** (jangan dari dalam zip).
2. Dobel-klik **`mulai-fullstack.bat`**.
3. Skrip otomatis: pasang dependensi (`npm install`) → buat database +
   skema + data demo (`node db/setup.js`) → nyalakan server → buka browser.

### Linux / macOS
```bash
cd Sipena\ Fullstack
./mulai-fullstack.sh          # atau manual di bawah
```

### Manual (semua OS)
```bash
npm install                   # 1. dependensi
copy .env.example .env        # 2. (Windows) — Linux: cp .env.example .env
                              #    isi DATABASE_URL dengan sandi PostgreSQL Anda
npm run setup                 # 3. buat database + skema + data demo
npm start                     # 4. jalankan server
```

Buka:
- **Portal Publik** — <http://localhost:3000/>
- **Portal Internal** — <http://localhost:3000/internal/login.html>

> Ganti port: ubah `PORT` di `.env`, atau `npm start -- --port 4000`.

---

## 3. Akun Demo

| Portal | Peran | Email | Kata Sandi |
|---|---|---|---|
| Publik | Pelapor | `budi.santoso@gmail.com` | `Demo1234` |
| Publik | Pelapor (lain) | `siti.rahma@gmail.com`, `agus.wick@yahoo.co.id`, `dewi.lestari@outlook.com`, `mfajar21@gmail.com` | `Demo1234` |
| Internal | Admin | `admin@bpsbandarlampung.id` | `Admin123!` |
| Internal | Petugas PST | `pst@bpsbandarlampung.id` | `Petugas123!` |
| Internal | Petugas Produksi | `produksi@bpsbandarlampung.id` | `Petugas123!` |
| Internal | Petugas IPDS | `ipds@bpsbandarlampung.id` | `Petugas123!` |
| Internal | Petugas nonaktif (uji) | `petugaslama@bpsbandarlampung.id` | `Petugas123!` |

Data demo: **5 staf + 5 pelapor, 22 tiket** dalam semua status dan seluruh kanal
(Portal Online + Tatap Muka/WhatsApp/Email/Surat), lengkap dengan tanggapan,
dokumentasi tindak lanjut (gambar/video), riwayat, dan lampiran bukti.

---

## 3b. Upgrade dari versi lama (v7 → v8): pecah tabel pengguna

Versi v8 memecah tabel `pengguna` menjadi `pelapor` (portal publik) dan
`staf` (portal internal). Untuk basis data lama yang berisi data nyata:

```bash
# 1. matikan server SIPENA
# 2. cadangkan (disarankan)
pg_dump "$DATABASE_URL" > backup-pra-migrasi.sql
# 3. jalankan migrasi (data lama TIDAK hilang; id akun dipertahankan)
psql "$DATABASE_URL" -f db/migrasi-002-pecah-pengguna.sql
# 4. nyalakan ulang server
npm start
```

`npm run setup` pada basis data kosong langsung membuat struktur v11 tanpa
perlu migrasi, dan `npm run demo` selalu memakai skema terbaru di memori.
Aturan v9–v11 yang berlaku: **registrasi langsung aktif tanpa verifikasi
email**, **NIK dihapus** dari biodata, **bukti wajib hanya untuk kategori
Pengaduan** (Aspirasi/Permintaan Informasi opsional), **SLA & auto-selesai
memakai hari kerja** (tindak lanjut 3 hari, balasan 5 hari), **admin dapat
menyesuaikan urgensi** dan ikut menyelesaikan tiket, **petugas dapat
mengembalikan tiket ke admin**, serta **WBS menjadi kategori ke-4 kanal
tautan** — memilihnya di form pelapor menampilkan tautan WBS pusat +
konfirmasi "sudah membuka" dan tombol kirim; tiketnya otomatis **Diverifikasi
(auto-acc)** dan masuk ke **Daftar Pengaduan** seperti pengaduan biasa (nama
pelapor tetap tampil) tanpa disposisi ke petugas.

> Upgrade dari struktur v10: jalankan
> `psql "$DATABASE_URL" -f db/migrasi-004-wbs-kategori.sql` — menambah kolom
> `kategori.is_wbs` dan kategori **Whistleblowing System (WBS)**. Tiket WBS
> yang terlanjur dipindah ke Pengaduan oleh migrasi-003 tidak dikembalikan
> otomatis; catat ulang lewat form bila perlu.

---

## 3c. Inisialisasi Produksi (`npm run seed:produksi`)

Untuk pemasangan sungguhan (bukan demo), isi basis data **tanpa tiket dan
tanpa akun demo**:

```bash
# Dengan argumen (cocok untuk otomatisasi)
npm run seed:produksi -- --email admin@bpsbandarlampung.id --sandi SandiRahasia123
npm run seed:produksi -- --email admin@bpsbandarlampung.id --sandi SandiRahasia123 --nama "Rina Wijaya"

# Di terminal: email & kata sandi ditanya interaktif (sandi disamarkan saat diketik)
npm run seed:produksi
```

Yang dilakukan:
1. Membuat database & skema bila belum ada (koneksi dari `DATABASE_URL` di
   `.env`); struktur database yang SUDAH ada tidak disentuh sama sekali.
2. Membuat 3 unit kerja: Sekretariat (PST), Bidang Statistik Produksi,
   Bidang IPDS.
3. Membuat 4 kategori resmi (Pengaduan, Aspirasi, Permintaan Informasi,
   Whistleblowing System - WBS) dengan disposisi ke Sekretariat/PST.
   Kategori WBS adalah kanal tautan: form pelapor menampilkan tautan WBS
   pusat + konfirmasi "sudah membuka", lalu tiketnya direkap internal.
4. Membuat SATU akun Administrator (hash scrypt) yang langsung dapat login
   di `/internal/login.html`.

Yang TIDAK dilakukan: tanpa tiket, tanpa akun pelapor/petugas demo, tanpa
berkas lampiran contoh. Petugas selanjutnya dibuat dari Portal Internal
(menu Pengguna) setelah masuk sebagai admin. Perintah ini aman dijalankan
ulang: unit/kategori yang sudah ada tidak dibuat dua kali, dan email yang
sudah terdaftar ditolak (akun tidak pernah ditimpa).

> Bandingkan: `npm run setup` mengisi data DEMO (22 tiket contoh + akun
> demo) — gunakan `npm run seed:produksi` untuk basis data produksi.

---

## 3d. Tiga Mode Pemasangan (ringkas)

Kode aplikasinya sama; yang berbeda hanya **basis data dan data awal**.

| | Demo (in-memory) | Development | Produksi |
|---|---|---|---|
| Perintah utama | `npm run demo` | `npm run setup` lalu `npm start` | lihat alur di bawah |
| Basis data | pg-mem di memori | PostgreSQL | PostgreSQL |
| Data awal | 22 tiket + akun demo otomatis | 22 tiket + akun demo otomatis | hanya unit/kategori resmi + 1 admin |
| Data saat restart | **hilang** (selalu segar) | tetap tersimpan | tetap tersimpan |
| Notifikasi | in-app (lonceng) | in-app (lonceng) | in-app (lonceng) — tanpa email/SMTP |
| `NODE_ENV` | development | development | production |

### Alur produksi (PostgreSQL)

```bash
npm ci                              # 1. dependensi dari package-lock.json

# 2. Buat .env produksi (rahasia JWT acak, TRUST_PROXY, NODE_ENV=production)
node deploy/gen-env-produksi.js \
  --dburl "postgres://sipena_app:SANDI@127.0.0.1:5432/sipena" \
  --appurl "https://pengaduan.domain.go.id" \
  --bindhost 127.0.0.1

npm run seed:produksi -- --email admin@domain.go.id --sandi SandiRahasia123
npm start                           # 4. jalankan di belakang reverse proxy + TLS
```

SIPENA **tidak memakai email keluar**. Notifikasi (tiket baru, disposisi,
balasan, tindak lanjut) tampil di lonceng portal internal maupun pelapor dan
diperbarui otomatis tiap 15 detik. Pendaftar pelapor langsung aktif tanpa
verifikasi email. Untuk lupa kata sandi, permintaan pelapor dicatat dan
diselesaikan bersama petugas (tautan reset tercetak di konsol server, berlaku
1 jam).

**Jangan jalankan pada database produksi:** `npm run setup`/`npm run seed`
(memuat data demo), `npm run reset` (menghapus semua tabel), atau
`npm run demo` (in-memory, ditolak saat `NODE_ENV=production`). Bila
`npm run setup` terlanjur dijalankan dengan `NODE_ENV=production`, data demo
TIDAK dimuat — skrip hanya membuat skema dan mengingatkan perintah
`seed:produksi`.

**Backup rutin:** database PostgreSQL (mis. `pg_dump`) dan folder `uploads/`
(berkas bukti & dokumentasi).

---

## 4. Fitur (sama persis dengan paket demo UI)

1. **Registrasi langsung aktif** — tanpa verifikasi email. Pelapor mendaftar
   dengan nama, email, dan kata sandi, lalu langsung dapat masuk.
2. **Biodata pelapor wajib** (jenis kelamin, tanggal lahir, pendidikan,
   pekerjaan, no. HP/WA, provinsi, **kabupaten/kota — diisi manual**, alamat;
   **tanpa NIK** sesuai SOP) sebelum dapat membuat pengaduan. Biodata hanya
   dapat dilihat **Administrator** (Portal Internal → Data Master → tab
   **Pelapor & Biodata**; petugas 403).
3. **Kota/kabupaten input manual** (bukan dropdown) — bebas sesuai domisili.
4. **Lampiran bukti per kategori**: wajib minimal 1 berkas (JPG/PNG/PDF, maks
   3 berkas) **hanya untuk kategori Pengaduan**; Aspirasi & Permintaan
   Informasi boleh tanpa bukti. Server memeriksa **magic bytes** — berkas
   yang diubah namanya (mis. `.exe` → `.jpg`) ditolak.
5. **Kanal resmi hanya 4** untuk pencatatan manual staf: **Tatap Muka,
   WhatsApp, Email, Surat** (tanpa SMS/telepon/kanal lain) — Portal Online
   tercatat otomatis untuk pelapor lewat web. Rekap per kanal tampil di
   dashboard, laporan, dan CSV.
6. **Kategori form pelapor**: Pengaduan, Aspirasi, Permintaan Informasi, dan
   **Whistleblowing System (WBS)**. Memilih WBS menampilkan tautan
   `https://pengaduan.web.bps.go.id/wbs/beranda` + centang konfirmasi "sudah
   membuka" dan tombol kirim (tanpa urgensi/kronologi/bukti). Tiket WBS yang
   masuk otomatis **Diverifikasi (auto-acc)** dan tampil di **Daftar
   Pengaduan** seperti pengaduan biasa — nama pelapor tetap tercatat, status
   konfirmasi dan waktu kirim terlihat di detail — hanya saja tanpa disposisi
   ke petugas dan tanpa SLA (penanganan berlangsung di WBS pusat; admin cukup
   menandai selesai).
7. **SLA bertahap menurut SOP (hari kerja)**: verifikasi maks **3 hari kerja**,
   tindak lanjut maks **5 hari kerja** — indikator per tiket (daftar & detail)
   serta `terlambat_verifikasi` pada dashboard. **Auto-selesai**: tiket
   ditutup otomatis bila pelapor tidak membalas dalam **3 hari kerja** setelah
   tindak lanjut staf atau **5 hari kerja** setelah balasan staf.
8. **Dashboard + laporan periode + ekspor CSV** (BOM + `;` — Excel langsung
   benar) dengan kop identitas dokumen.
9. **Keamanan**: JWT terpisah per portal (audience berbeda — token publik
   ditolak di internal), hash scrypt, helmet CSP, rate limit, RBAC per
   rute, transaksi DB + `SELECT ... FOR UPDATE` anti race-condition, nama
   berkas di-disk diacak, unduhan lampiran lewat API dengan cek hak akses.
10. **Riwayat audit**: setiap perubahan status tercatat dengan nama & waktu.
11. **Tabel pengguna terpisah**: `pelapor` dan `staf` — akun staf dibuat
   admin; aktor tanggapan/riwayat/token memakai pasangan
   `id_pelapor`/`id_staf` dengan CHECK tepat satu terisi.
12. **Dokumentasi tindak lanjut wajib**: catatan tindak lanjut wajib
   menyertakan minimal 1 berkas foto/video (JPG/PNG, MP4/WebM — PDF tidak
   dihitung); tombol **Selesai** nonaktif sampai ada tindak lanjut
   berdokumentasi (server menolak 422/409).
13. **Urgensi fleksibel**: tingkat Urgent/High/Normal dipilih pelapor saat
   membuat tiket (atau staf pada kanal manual); **admin dapat menyesuaikannya**
   saat verifikasi maupun kapan pun selama tiket aktif.
14. **Admin & petugas sama-sama dapat menyelesaikan** tiket. Petugas tetap
   terikat alur ketat (verifikasi → diproses → selesai); admin dapat langsung
   memproses/menyelesaikan tiket terverifikasi.
15. **Kembalikan ke admin**: petugas yang tidak dapat menindaklanjuti dapat
   mengembalikan tiket (dengan catatan wajib) — status kembali ke
   Diverifikasi, penanggung jawab dilepas, dan admin menerima **notifikasi
   titipan**.
16. **Notifikasi (realtime polling 15 detik)**: lonceng di sidebar internal
   dan navbar portal pelapor diperbarui otomatis tanpa refresh.
   - Admin: laporan baru, titipan yang dikembalikan, balasan pelapor.
   - Petugas: tiket yang didisposisikan ke unitnya + balasan pelapor pada
     tiket unitnya.
   - Pelapor: balasan dan tindak lanjut staf pada tiketnya (cuplikan 120
     karakter; klik untuk membuka detail tiket).
   Status "sudah dibaca" disimpan di browser; jumlah belum dibaca tampil
   sebagai lencana merah dan baru dibuka menampilkan toast singkat.
17. **Laporan**: nama & NIP **Kepala BPS** diambil dari menu Pengaturan
   (disimpan di basis data), dapat diubah admin; tanda "akhir laporan"
   dihapus dari dokumen cetak.

---

## 5. Notifikasi In-App — tanpa email

SIPENA **tidak mengirim email sama sekali** dan tidak memerlukan SMTP.
Notifikasi dibaca langsung dari data tanggapan/riwayat dan tampil sebagai
lonceng di portal internal (sidebar) maupun portal pelapor (navbar), dengan
polling 15 detik.

- Registrasi pelapor langsung aktif; tidak ada verifikasi email.
- Email yang dikumpulkan saat registrasi hanya dipakai sebagai identitas akun
  dan kontak pada laporan — bukan kanal notifikasi.
- **Lupa kata sandi:** pelapor mengajukan permintaan di halaman Lupa Kata
  Sandi, lalu petugas membantu reset. Tanpa email, tautan reset dicetak di
  konsol server (`[RESET SANDI] ...`, berlaku 1 jam) dan dapat disalin petugas
  untuk pelapor. Sandi akun staf diatur admin lewat Kelola Data Master.

---

## 6. Perintah Penting

| Perintah | Fungsi |
|---|---|
| `npm start` | Jalankan server (PostgreSQL) |
| `npm run seed` | Muat ulang data demo pada basis data yang sudah ada |
| `npm run seed:produksi` | Inisialisasi produksi: unit + kategori resmi + 1 admin, TANPA data demo (lihat bagian 3c) |
| `npm run demo` | Jalankan **tanpa PostgreSQL** (basis data in-memory, data hilang saat restart) — berguna untuk mencoba cepat |
| `npm run setup` | Buat database (bila belum ada) + skema + data demo bila kosong |
| `npm run reset` | **Hapus semua data** → skema baru → data demo dari nol |
| `npm test` | Uji integrasi 157 skenario (server uji in-memory otomatis) |
| `npm run uji:migrasi` | Verifikasi migrasi v7 → v8 (15 pemeriksaan, pg-mem — tanpa PostgreSQL) |

---

## 7. Struktur Proyek

```
Sipena Fullstack/
├─ mulai-fullstack.bat / .sh     Peluncur sekali klik
├─ .env.example                  Contoh konfigurasi (salin menjadi .env)
├─ package.json                  Dependensi + perintah npm
├─ MULAI-FULLSTACK.md            Dokumen ini
├─ Panduan-Setup-SIPENA.pdf      Versi cetak dari panduan ini (PDF, A4)
├─ db/
│  ├─ schema.sql                 Skema PostgreSQL v11 (11 tabel + indeks)
│  ├─ migrasi-002-pecah-pengguna.sql  Migrasi data v7 → v8 (tanpa kehilangan data)
│  ├─ migrasi-003-wbs-konfirmasi.sql  Migrasi v9 → v10 (tabel wbs_konfirmasi)
│  ├─ migrasi-004-wbs-kategori.sql    Migrasi v10 → v11 (kategori kanal WBS)
│  ├─ setup.js                   Pembuat database + skema + seed (npm run setup)
│  ├─ demo-data.js               Data demo 22 tiket (tanggal relatif)
│  └─ lampiran-demo.js           Berkas contoh tertanam untuk seed
├─ src/
│  ├─ server.js                  Titik masuk (satu server, dua portal)
│  ├─ app.js                     Express: CSP, CORS, API, frontend statis
│  ├─ config/                    env.js, db.js (PostgreSQL), db-demo.js (pg-mem)
│  ├─ routes/                    publik/ & internal/ (auth, pengaduan, master)
│  ├─ controllers/               Tipis — meneruskan ke service
│  ├─ services/                  Bisnis: auth, pengaduan, master, admin
│  ├─ repositories/              SQL layer (pelapor, staf, pengaduan, dll.)
│  ├─ middleware/                JWT, RBAC, rate limit, upload + magic bytes
│  └─ utils/                     sandi (scrypt), tiket, validator, error
├─ frontend-publik/              Portal pelapor (dilayani di /)
├─ frontend-internal/            Portal staf (dilayani di /internal/)
├─ scripts/
│  ├─ uji-migrasi.js             15 pemeriksaan migrasi v7 → v8 (pg-mem)
│  └─ seed-produksi.js           Inisialisasi produksi (npm run seed:produksi)
├─ deploy/
│  └─ gen-env-produksi.js        Pembuat .env produksi (rahasia JWT)
├─ uploads/                      Berkas bukti & dokumentasi (dibuat saat jalan)
└─ tests/uji-integrasi.js        157 skenario uji end-to-end
```

---

## 8. Pemecahan Masalah

| Gejala | Solusi |
|---|---|
| `password authentication failed` | Sandi PostgreSQL salah di `DATABASE_URL` (.env). Windows: sandi yang dibuat saat instalasi PostgreSQL. |
| `ECONNREFUSED 127.0.0.1:5432` | Layanan PostgreSQL tidak berjalan. Windows: cek layanan "postgresql-x64" di Services. Linux: `sudo systemctl start postgresql`. |
| `database "sipena" does not exist` | `npm run setup` akan membuatnya otomatis — pastikan kredensial di `.env` benar. |
| Port 3000 dipakai aplikasi lain | Ubah `PORT` di `.env` atau `npm start -- --port 4000`. |
| Lupa kata sandi akun demo | `npm run reset` (semua data kembali ke kondisi awal). |
| Ingin mencoba tanpa memasang PostgreSQL | `npm run demo` (in-memory). |
| Lampiran pratinjau/video tidak muncul | Berkas seed ada di `uploads/`; jangan menghapus folder tersebut. |

### 8a. Windows: galat PowerShell "running scripts is disabled"

Bila Anda menjalankan `npm`/`node` dari **PowerShell** dan muncul pesan seperti
`npm : File ... npm.ps1 cannot be loaded because running scripts is disabled on this system`,
itu bukan galat SIPENA — itu **kebijakan eksekusi PowerShell** yang secara bawaan
melarang skrip (`Restricted`). Tiga cara mengatasinya, pilih salah satu:

1. **Paling mudah — pakai Command Prompt (cmd.exe)**, bukan PowerShell:
   buka *Start* → ketik `cmd` → Enter → `cd` ke folder proyek → jalankan
   `mulai-fullstack.bat` atau perintah `npm` seperti biasa. Tidak perlu
   mengubah pengaturan apa pun.
2. **Panggil npm lewat `npm.cmd`** dari PowerShell tanpa mengubah kebijakan:
   ```powershell
   .\npm.cmd install          # atau: cmd /c npm install
   node .\db\setup.js         # perintah node tidak terpengaruh kebijakan
   ```
3. **Izinkan skrip untuk pengguna saat ini saja** (jalankan sekali, sebagai
   pengguna biasa — bukan `Unrestricted` dan tidak perlu Administrator):
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```
   Untuk mengembalikan seperti semula: `Set-ExecutionPolicy -Scope CurrentUser Restricted`.

> Catatan: dobel-klik `mulai-fullstack.bat` dari File Explorer selalu berjalan
> di Command Prompt sehingga **tidak pernah** terkena kebijakan PowerShell.

### 8b. Uninstall bersih

**A. Mode demo (`npm run demo`) — uninstall paling sederhana:**

1. Hentikan server (`Ctrl+C`).
2. Hapus folder proyek `Sipena Fullstack`. Selesai — basis data demo ada di
   memori proses dan hilang otomatis saat server dimatikan; tidak ada data
   lain yang tertinggal di komputer (selain `node_modules` di dalam folder).

**B. PostgreSQL (dipakai `npm start` / `npm run setup`) — ikuti urutan ini:**

1. Hentikan server SIPENA (`Ctrl+C`).
2. Hapus data dari PostgreSQL (pilih salah satu):
   - lewat aplikasi SQL/psql: `DROP DATABASE sipena;`
   - atau tanpa psql: hapus folder proyek lalu abaikan basis datanya —
     tetap disarankan menghapus database agar tidak menumpuk.
3. Hapus folder proyek `Sipena Fullstack` (termasuk `node_modules` dan
   folder `uploads/` berisi berkas lampiran).
4. (Opsional) Copot PostgreSQL bila tidak dipakai aplikasi lain:
   Windows: *Settings → Apps* → hapus "PostgreSQL <versi>"; Linux:
   `sudo apt remove --purge postgresql*` lalu `sudo apt autoremove`.
5. (Opsional) Copot Node.js bila tidak dipakai aplikasi lain:
   unduh/uninstall lewat installer di <https://nodejs.org>.

> Perbedaan penting: data demo `npm run demo` **hilang sendiri** saat server
> berhenti, sedangkan data `npm start` **tetap ada di PostgreSQL** sampai
> database-nya dihapus — jadi untuk mode PostgreSQL, langkah 2 adalah kunci
> uninstall bersih.

---

## 9. Menjalankan di Jaringan Kantor (opsional)

- Portal publik boleh terbuka umum; **portal internal sebaiknya dibatasi**
  firewall/VPN atau reverse proxy (mis. Nginx) di depan `/internal`.
- Produksi wajib: `NODE_ENV=production` + **dua `JWT_SECRET_*` berbeda,
  masing-masing ≥ 32 karakter** (server menolak start bila kosong/sama).
- Atur `APP_URL` ke domain asli agar tautan email menunjuk dengan benar.
- **Di depan reverse proxy** (Nginx/IIS)? Set `TRUST_PROXY=<jumlah lapis proxy>`
  di `.env` (mis. `TRUST_PROXY=1`) agar pembatas laju (rate limit) mengenali
  IP asli dari `X-Forwarded-For`. Bila dibiarkan 0/kosong, header X-Forwarded-For
  diabaikan — pelanggan tidak dapat memalsukan IP untuk melewati batas laju.
- **Intranet murni HTTP tanpa TLS**? Set `CSP_UPGRADE_HTTP=false` di `.env`
  agar direktif CSP `upgrade-insecure-requests` dilepas — browser tidak
  memaksa memuat sumber daya lewat `https://` (halaman tetap berfungsi di
  HTTP). Default `true` (cocok untuk penempatan HTTPS).
