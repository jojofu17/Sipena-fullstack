// Daftar pengaduan petugas/admin: filter, urut prioritas, indikator SLA
(async function () {
  const user = await Auth.guard(['petugas', 'admin']);
  if (!user) return;
  UI.renderSidebar('pengaduan');
  const isAdmin = user.peran === 'admin';

  const isiTabel = document.getElementById('isi-tabel');
  const paginasi = document.getElementById('paginasi');
  let halaman = 1;

  // Muat pilihan kategori
  try {
    const kategori = await api('/kategori');
    document.getElementById('f-kategori').innerHTML += kategori
      .map((k) => `<option value="${k.id_kategori}">${UI.escapeHtml(k.nama_kategori)}</option>`).join('');
  } catch (err) { /* daftar tetap bisa dipakai tanpa filter kategori */ }

  function nilaiFilter() {
    return {
      q: document.getElementById('f-cari').value.trim(),
      status: document.getElementById('f-status').value,
      kategori: document.getElementById('f-kategori').value,
      prioritas: document.getElementById('f-prioritas').value,
      kanal: document.getElementById('f-kanal').value,
      sort: document.getElementById('f-urut').value,
    };
  }

  async function muat() {
    isiTabel.innerHTML = UI.memuat();
    const f = nilaiFilter();
    const query = new URLSearchParams({ page: halaman, limit: 10 });
    Object.entries(f).forEach(([k, v]) => { if (v) query.set(k, v); });
    try {
      const data = await api(`/pengaduan?${query.toString()}`);
      if (!data.items.length) {
        isiTabel.innerHTML = `<div class="kartu">${UI.kosong('Tidak ada pengaduan', 'Coba ubah kata kunci atau filter.', 'search-x')}</div>`;
      } else {
        isiTabel.innerHTML = `
          <div class="wadah-tabel"><table class="tabel">
            <thead><tr>
              <th>No. Tiket</th><th>Pelapor</th><th>Kategori / Unit</th><th>Prioritas</th><th>Status</th>
              ${isAdmin ? '<th>SLA (SOP)</th>' : ''}<th>Masuk</th><th></th>
            </tr></thead>
            <tbody>
              ${data.items.map((t) => `
                <tr>
                  <td><a href="${ROOT_BASE}detail.html?id=${t.id_pengaduan}"><b>${UI.escapeHtml(t.no_tiket)}</b></a></td>
                  <td>${UI.escapeHtml(t.nama_pelapor)}<div class="kecil teks-abu" style="margin-top:2px">via ${UI.escapeHtml(t.kanal || 'Portal Online')}</div></td>
                  <td>${UI.escapeHtml(t.nama_kategori)}${t.is_wbs ? ' <span class="badge badge-status-diproses">WBS</span>' : ''}<div class="kecil teks-abu">${UI.escapeHtml(t.nama_unit)}</div></td>
                  <td>${UI.prioritasBadge(t.prioritas)}</td>
                  <td>${UI.statusBadge(t.status)}</td>
                  ${isAdmin ? `<td>${UI.badgeSla(t.sla) || '<span class="kecil teks-abu">-</span>'}</td>` : ''}
                  <td>${UI.formatTanggal(t.waktu_dibuat)}</td>
                  <td class="aksi-sel">
                    <a class="tombol ${t.status === 'Baru' && isAdmin ? 'tombol-aksen' : 'tombol-sekunder'} tombol-kecil"
                       href="${ROOT_BASE}detail.html?id=${t.id_pengaduan}">
                      ${t.status === 'Baru' && isAdmin ? 'Verifikasi' : 'Buka'}
                    </a>
                  </td>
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

  ['f-status', 'f-kategori', 'f-prioritas', 'f-kanal', 'f-urut'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => { halaman = 1; muat(); });
  });
  let debounceCari;
  document.getElementById('f-cari').addEventListener('input', () => {
    clearTimeout(debounceCari);
    debounceCari = setTimeout(() => { halaman = 1; muat(); }, 400);
  });
  document.getElementById('tombol-refresh').addEventListener('click', () => muat());

  await muat();
})();
