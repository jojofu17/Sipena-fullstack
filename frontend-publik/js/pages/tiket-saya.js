// Halaman Tiket Saya (pelapor): daftar tiket + cari nomor tiket
(async function () {
  const user = await Auth.guard(['pelapor']);
  if (!user) return;
  UI.renderNavbar('tiket');

  const isiTabel = document.getElementById('isi-tabel');
  const paginasi = document.getElementById('paginasi');
  const filterStatus = document.getElementById('filter-status');
  let halaman = 1;

  async function muat() {
    isiTabel.innerHTML = UI.memuat();
    try {
      const data = await api(`/pengaduan?page=${halaman}&limit=10&status=${encodeURIComponent(filterStatus.value)}`);
      if (!data.items.length) {
        isiTabel.innerHTML = `<div class="kartu">${UI.kosong(
          filterStatus.value ? 'Tidak ada tiket dengan status ini' : 'Belum ada pengaduan',
          filterStatus.value ? 'Coba ubah filter status.' : 'Klik "Buat Pengaduan" untuk mengirim pengaduan pertama Anda.',
          'ticket',
        )}</div>`;
      } else {
        isiTabel.innerHTML = `
          <div class="wadah-tabel"><table class="tabel">
            <thead><tr>
              <th>No. Tiket</th><th>Kategori</th><th>Tanggal</th><th>Prioritas</th><th>Status</th><th>SLA (SOP)</th><th></th>
            </tr></thead>
            <tbody>
              ${data.items.map((t) => `
                <tr>
                  <td><a href="${ROOT_BASE}detail-tiket.html?id=${t.id_pengaduan}"><b>${UI.escapeHtml(t.no_tiket)}</b></a></td>
                  <td>
                    ${UI.escapeHtml(t.nama_kategori)}
                    <div class="kecil teks-abu">${UI.escapeHtml(t.nama_unit)}</div>
                  </td>
                  <td>${UI.formatTanggal(t.waktu_dibuat)}</td>
                  <td>${UI.prioritasBadge(t.prioritas)}</td>
                  <td>${UI.statusBadge(t.status)}</td>
                  <td>${UI.badgeSla(t.sla) || '<span class="kecil teks-abu">-</span>'}</td>
                  <td class="aksi-sel"><a class="tombol tombol-sekunder tombol-kecil" href="${ROOT_BASE}detail-tiket.html?id=${t.id_pengaduan}">Detail</a></td>
                </tr>`).join('')}
            </tbody>
          </table></div>`;
      }
      UI.renderPaginasi(paginasi, data, (h) => { halaman = h; muat(); });
    } catch (err) {
      isiTabel.innerHTML = `<div class="kartu">${UI.kosong('Gagal memuat', err.message, 'alert-triangle')}</div>`;
    }
    UI.refreshIcons();
  }

  filterStatus.addEventListener('change', () => { halaman = 1; muat(); });

  // ---- Cari tiket berdasarkan nomor ----
  async function cari() {
    const no = document.getElementById('cari-no').value.trim().toUpperCase();
    if (!no) { UI.toast('Ketik nomor tiket terlebih dahulu.', 'info'); return; }
    try {
      const t = await api(`/pengaduan/cari/${encodeURIComponent(no)}`);
      window.location.href = `${ROOT_BASE}detail-tiket.html?id=${t.id_pengaduan}`;
    } catch (err) {
      UI.toast(err.message, 'gagal');
    }
  }
  document.getElementById('tombol-cari').addEventListener('click', cari);
  document.getElementById('cari-no').addEventListener('keydown', (e) => { if (e.key === 'Enter') cari(); });

  muat();
})();
