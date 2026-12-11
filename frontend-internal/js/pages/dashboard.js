// Dashboard admin: kartu statistik + grafik Chart.js
(async function () {
  const user = await Auth.guard(['admin']);
  if (!user) return;
  UI.renderSidebar('dashboard');

  const WARNA = {
    primer: '#0B5FA5', aksen: '#F59E0B', hijau: '#16A34A', merah: '#DC2626',
    abu: '#6B7280', oranye: '#EA580C', biruMuda: '#60A5FA', kuning: '#FBBF24',
  };
  const WARNA_STATUS = {
    Baru: WARNA.abu, Diverifikasi: WARNA.primer, Diproses: WARNA.kuning,
    Selesai: WARNA.hijau, Ditolak: WARNA.merah,
  };
  const grafik = {};

  function kartuStatistik(ikon, angka, label) {
    return `<div class="kartu-statistik">
      <span class="ikon-stat"><i data-lucide="${ikon}"></i></span>
      <span><div class="angka-stat">${angka}</div><div class="label-stat">${UI.escapeHtml(label)}</div></span>
    </div>`;
  }

  function buatGrafik(id, konfigurasi) {
    const kanvas = document.getElementById(id);
    if (grafik[id]) grafik[id].destroy();
    grafik[id] = new Chart(kanvas, konfigurasi);
  }

  // ---- Notifikasi masuk: running text + lonceng ----
  const IKON_NOTIF = { baru: 'inbox', titipan: 'undo-2', balasan: 'message-circle' };

  function bukaDaftarNotifikasi(acara) {
    UI.bukaModal(`
      <h3>Notifikasi Masuk</h3>
      <p class="kecil teks-abu" style="margin:4px 0 12px">Laporan baru, titipan petugas, dan balasan pelapor terbaru.</p>
      <div class="notif-list">
        ${acara.length ? acara.map((a) => `
          <button type="button" class="notif-baris" data-id="${a.id_pengaduan}">
            <i data-lucide="${IKON_NOTIF[a.tipe] || 'bell'}"></i>
            <span style="flex:1;min-width:0;font-size:13px">${UI.escapeHtml(a.teks)}<br><b class="teks-abu">${UI.formatTanggalWaktu(a.waktu)}</b></span>
            <i data-lucide="chevron-right"></i>
          </button>`).join('')
        : '<div class="keadaan-kosong" style="padding:16px"><i data-lucide="bell-off"></i><div>Tidak ada notifikasi.</div></div>'}
      </div>
      <div class="modal-aksi"><button class="tombol tombol-sekunder" id="m-batal">Tutup</button></div>`);
    document.getElementById('m-batal').onclick = () => UI.tutupModal();
    document.querySelectorAll('.notif-list [data-id]').forEach((b) => {
      b.onclick = () => { window.location.href = `detail.html?id=${b.dataset.id}`; };
    });
    UI.refreshIcons();
  }

  async function muatNotifikasi(acaraTerakhir) {
    const acara = acaraTerakhir || await api('/notifikasi').catch(() => []);
    const strip = document.getElementById('notif-strip');
    const track = document.getElementById('notif-track');
    const badge = document.getElementById('notif-badge');
    if (!acara.length) { strip.hidden = true; return; }
    strip.hidden = false;
    const butuhPerhatian = acara.filter((a) => a.tipe === 'baru' || a.tipe === 'titipan').length;
    badge.hidden = butuhPerhatian === 0;
    badge.textContent = String(butuhPerhatian);
    const isi = acara.map((a) => `<span class="notif-item" data-id="${a.id_pengaduan}"><i data-lucide="${IKON_NOTIF[a.tipe] || 'bell'}"></i>${UI.escapeHtml(a.teks)}</span>`).join('');
    track.innerHTML = isi + isi; // gandakan agar gulir mulus tanpa jeda
    track.querySelectorAll('[data-id]').forEach((b) => {
      b.onclick = () => { window.location.href = `detail.html?id=${b.dataset.id}`; };
    });
    document.getElementById('notif-bell').onclick = () => bukaDaftarNotifikasi(acara);
    UI.refreshIcons();
  }

  try {
    const d = await api('/dashboard');

    const hitungStatus = (s) => (d.per_status.find((x) => x.status === s) || { jumlah: 0 }).jumlah;
    document.getElementById('grid-statistik').innerHTML = [
      kartuStatistik('inbox', d.total, 'Total Pengaduan'),
      kartuStatistik('clock-4', hitungStatus('Baru'), 'Menunggu Verifikasi'),
      kartuStatistik('loader', hitungStatus('Diproses'), 'Sedang Diproses'),
      kartuStatistik('check-circle-2', hitungStatus('Selesai'), 'Selesai'),
      kartuStatistik('timer', `${d.rata_hari_selesai} hari`, 'Rata-rata Waktu Penyelesaian'),
      kartuStatistik('alarm-clock', d.terlambat_verifikasi, 'Lewat Verifikasi (SLA 3 hari)'),
    ].join('');

    // Grafik per kategori (bar)
    buatGrafik('grafik-kategori', {
      type: 'bar',
      data: {
        labels: d.per_kategori.map((k) => k.nama_kategori),
        datasets: [{ label: 'Jumlah', data: d.per_kategori.map((k) => k.jumlah), backgroundColor: WARNA.primer, borderRadius: 6 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    });

    // Grafik per prioritas (doughnut)
    const WARNA_PRIORITAS = { Urgent: WARNA.merah, High: WARNA.oranye, Normal: WARNA.hijau, 'Belum diverifikasi': '#D1D5DB' };
    buatGrafik('grafik-prioritas', {
      type: 'doughnut',
      data: {
        labels: d.per_prioritas.map((p) => p.prioritas),
        datasets: [{ data: d.per_prioritas.map((p) => p.jumlah), backgroundColor: d.per_prioritas.map((p) => WARNA_PRIORITAS[p.prioritas] || WARNA.abu), borderWidth: 2 }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
    });

    // Grafik per status (doughnut)
    buatGrafik('grafik-status', {
      type: 'doughnut',
      data: {
        labels: d.per_status.map((s) => s.status),
        datasets: [{ data: d.per_status.map((s) => s.jumlah), backgroundColor: d.per_status.map((s) => WARNA_STATUS[s.status] || WARNA.abu), borderWidth: 2 }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
    });

    // Grafik per kanal masuk (bar horizontal) — portal daring + kanal luar
    // yang dicatat staf (WA, telepon, datang langsung, dll.)
    buatGrafik('grafik-kanal', {
      type: 'bar',
      data: {
        labels: d.per_kanal.map((k) => k.kanal),
        datasets: [{ label: 'Jumlah', data: d.per_kanal.map((k) => k.jumlah), backgroundColor: WARNA.biruMuda, borderRadius: 6 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    });

    // Ringkasan teks
    const perUnit = {};
    d.per_kategori.forEach((k) => { perUnit[k.nama_unit] = (perUnit[k.nama_unit] || 0) + k.jumlah; });
    document.getElementById('ringkasan-layanan').innerHTML = `
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:8px">
        <span class="teks-abu">Target verifikasi</span><b>Maks 3 hari kerja &middot; tindak lanjut maks 5 hari kerja (SOP)</b></div>
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:8px">
        <span class="teks-abu">Kanal teratas</span><b>${d.per_kanal.length ? `${UI.escapeHtml(d.per_kanal[0].kanal)} (${d.per_kanal[0].jumlah} tiket)` : '-'}</b></div>
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:8px">
        <span class="teks-abu">Diverifikasi (menunggu unit)</span><b>${hitungStatus('Diverifikasi')} tiket</b></div>
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:8px">
        <span class="teks-abu">Ditolak</span><b>${hitungStatus('Ditolak')} tiket</b></div>
      ${Object.entries(perUnit).map(([unit, jumlah]) => `
        <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:8px">
          <span class="teks-abu">Beban ${UI.escapeHtml(unit)}</span><b>${jumlah} tiket</b></div>`).join('')}
    `;
    UI.toast(`Dashboard dimuat: ${d.total} pengaduan.`, 'info');
    await muatNotifikasi();
    setInterval(() => muatNotifikasi().catch(() => {}), 60 * 1000);
  } catch (err) {
    document.getElementById('grid-statistik').innerHTML = `<div class="kartu-statistik"><span class="kecil" style="color:var(--bahaya)">${UI.escapeHtml(err.message)}</span></div>`;
  }
  UI.refreshIcons();
})();
