/* Ringkasan, grafik, dan tabel rekap. Satu warna saja karena tiap grafik hanya punya satu ukuran. */
const persen = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const teksPersen = (n) => `${n.toLocaleString('id-ID')}%`;
const tanggalPendek = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' });

function buatEl(tag, isi = '', kelas = '') { return Object.assign(document.createElement(tag), { textContent: isi, className: kelas }); }
function buatSvg(tag, atribut, isi = '') {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(atribut)) e.setAttribute(k, v);
  e.textContent = isi;
  return e;
}

/* Hadir dan terlambat sama-sama dihitung masuk sekolah. */
function hitungLaporan({ tanggal, kelas }) {
  const murid = kelas.flatMap((k) => k.murid);
  const masuk = (m) => m.jumlah[0];
  const rata = (daftar) => persen(daftar.reduce((n, m) => n + masuk(m), 0), daftar.reduce((n, m) => n + m.hari, 0));
  return {
    murid, rata, masuk,
    total: JUDUL_STATUS.map((_, i) => murid.reduce((n, m) => n + m.jumlah[i], 0)),
    harian: tanggal.map((t, i) => {
      const n = murid.filter((m) => m.status[i] === 'hadir' || m.status[i] === 'terlambat').length;
      const dari = murid.filter((m) => m.status[i] !== '-').length;
      return { tanggal: t, n, dari, nilai: persen(n, dari), telat: murid.filter((m) => m.status[i] === 'terlambat').length, menit: murid.reduce((j, m) => j + m.menitHarian[i], 0) };
    }).filter((h) => h.dari),
  };
}

function gambarRingkasan(wadah, l) {
  const kotak = (judul, nilai, utama) => { const d = buatEl('div', '', utama ? 'angka utama-angka' : 'angka'); d.append(buatEl('span', judul), buatEl('strong', nilai)); return d; };
  wadah.replaceChildren(kotak('Rata-rata kehadiran', teksPersen(l.rata(l.murid)), true), ...JUDUL_STATUS.map((j, i) => kotak({ Terlambat: 'Terlambat (kali)', Menit: 'Menit terlambat' }[j] || j, l.total[i].toLocaleString('id-ID'))));
}

function gambarGaris(wadah, harian) {
  const L = Number(wadah.dataset.lebar) || Math.max(280, wadah.clientWidth), T = 220, kiri = 44, kanan = 52, atas = 14, bawah = 28;
  const x = (i) => (harian.length === 1 ? (kiri + L - kanan) / 2 : kiri + (i * (L - kiri - kanan)) / (harian.length - 1));
  const y = (v) => atas + (1 - v / 100) * (T - atas - bawah);
  const akhir = harian.length - 1;
  const svg = buatSvg('svg', { width: L, height: T, role: 'img', 'aria-label': `Persentase kehadiran per hari, dari ${teksPersen(harian[0].nilai)} sampai ${teksPersen(harian[akhir].nilai)}. Angka lengkap ada di file Excel.` });
  for (const v of [0, 50, 100]) {
    svg.append(buatSvg('line', { x1: kiri, x2: L - kanan, y1: y(v), y2: y(v), class: 'kisi' }), buatSvg('text', { x: kiri - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v}%`));
  }
  const langkah = Math.max(1, Math.ceil(harian.length / Math.max(2, Math.floor((L - kiri - kanan) / 64))));
  harian.forEach((h, i) => { if (i % langkah === 0) svg.append(buatSvg('text', { x: x(i), y: T - 8, 'text-anchor': 'middle' }, tanggalPendek(h.tanggal))); });
  svg.append(buatSvg('polyline', { points: harian.map((h, i) => `${x(i)},${y(h.nilai)}`).join(' '), class: 'garis' }));
  const pandu = buatSvg('line', { y1: atas, y2: T - bawah, class: 'pandu', visibility: 'hidden' });
  const titik = buatSvg('circle', { r: 5, class: 'titik', cx: x(akhir), cy: y(harian[akhir].nilai) });
  svg.append(pandu, titik, buatSvg('text', { x: x(akhir) + 9, y: y(harian[akhir].nilai) + 4, class: 'label-akhir' }, teksPersen(harian[akhir].nilai)));
  const tip = buatEl('div', '', 'tip');
  tip.hidden = true;
  const tunjuk = (i) => {
    const h = harian[i];
    pandu.setAttribute('x1', x(i)); pandu.setAttribute('x2', x(i)); pandu.setAttribute('visibility', 'visible');
    titik.setAttribute('cx', x(i)); titik.setAttribute('cy', y(h.nilai));
    tip.replaceChildren(buatEl('strong', teksPersen(h.nilai)), buatEl('span', `${tanggalPanjang(h.tanggal)}: ${h.n} dari ${h.dari} murid`));
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(x(i) - tip.offsetWidth / 2, 0), L - tip.offsetWidth)}px`;
  };
  svg.addEventListener('pointermove', (e) => {
    const p = e.clientX - svg.getBoundingClientRect().left;
    tunjuk(harian.length === 1 ? 0 : Math.min(akhir, Math.max(0, Math.round(((p - kiri) / (L - kiri - kanan)) * akhir))));
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; pandu.setAttribute('visibility', 'hidden'); titik.setAttribute('cx', x(akhir)); titik.setAttribute('cy', y(harian[akhir].nilai)); });
  wadah.replaceChildren(svg, tip);
}

/* Kolom menit terlambat per hari. Sumbunya sendiri, tidak digabung dengan persentase. */
function gambarKolom(wadah, harian) {
  const L = Number(wadah.dataset.lebar) || Math.max(280, wadah.clientWidth), T = 200, kiri = 44, kanan = 12, atas = 14, bawah = 28;
  const maks = Math.max(...harian.map((h) => h.menit)), pangkat = 10 ** Math.floor(Math.log10(maks / 2 || 1));
  const satuan = [1, 2, 2.5, 5, 10].map((x) => Math.ceil(x * pangkat)).find((x) => x * 2 >= maks), puncak = satuan * 2;
  const lebar = (L - kiri - kanan) / harian.length, tebal = Math.min(24, Math.max(2, lebar - 2));
  const y = (v) => atas + (1 - v / puncak) * (T - atas - bawah), x = (i) => kiri + lebar * (i + 0.5);
  const svg = buatSvg('svg', { width: L, height: T, role: 'img', 'aria-label': `Total menit terlambat per hari, tertinggi ${maks} menit. Rinciannya ada di file Excel.` });
  for (const v of [0, satuan, puncak]) svg.append(buatSvg('line', { x1: kiri, x2: L - kanan, y1: y(v), y2: y(v), class: 'kisi' }), buatSvg('text', { x: kiri - 8, y: y(v) + 4, 'text-anchor': 'end' }, v.toLocaleString('id-ID')));
  const langkah = Math.max(1, Math.ceil(64 / lebar)), tip = buatEl('div', '', 'tip');
  tip.hidden = true;
  harian.forEach((h, i) => {
    if (i % langkah === 0) svg.append(buatSvg('text', { x: x(i), y: T - 8, 'text-anchor': 'middle' }, tanggalPendek(h.tanggal)));
    const a = x(i) - tebal / 2, r = Math.min(4, tebal / 2, y(0) - y(h.menit));
    if (h.menit) svg.append(buatSvg('path', { class: 'kolom', d: `M${a},${y(0)}V${y(h.menit) + r}q0,${-r} ${r},${-r}h${tebal - 2 * r}q${r},0 ${r},${r}V${y(0)}z` }));
    const sasaran = buatSvg('rect', { x: kiri + lebar * i, y: atas, width: lebar, height: T - atas - bawah, fill: 'transparent' });
    sasaran.addEventListener('pointerenter', () => {
      tip.replaceChildren(buatEl('strong', `${h.menit.toLocaleString('id-ID')} menit`), buatEl('span', `${tanggalPanjang(h.tanggal)}: ${h.telat} murid terlambat`));
      tip.hidden = false;
      tip.style.left = `${Math.min(Math.max(x(i) - tip.offsetWidth / 2, 0), L - tip.offsetWidth)}px`;
    });
    svg.append(sasaran);
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  wadah.replaceChildren(svg, tip);
}

function gambarBatang(wadah, data, maks = 100, teks = teksPersen) {
  wadah.replaceChildren(...data.map((d) => {
    const b = buatEl(d.klik ? 'button' : 'div', '', 'batang'), jalur = buatEl('div', '', 'jalur'), isi = buatEl('div', '', 'isi');
    if (d.klik) b.onclick = d.klik;
    isi.style.width = `${(d.nilai / maks) * 100}%`;
    b.title = d.rinci;
    jalur.append(isi);
    b.append(buatEl('span', d.nama), jalur, buatEl('span', teks(d.nilai), 'nilai'));
    return b;
  }));
}

function gambarLaporan(rekap, kelasDipilih) {
  const l = hitungLaporan(rekap), hari = rekap.tanggal.length;
  gambarRingkasan($('#angka-angka'), l);
  $('#catatan-laporan').textContent = `${new Set(l.murid.map((m) => m.nis)).size} murid, ${hari} hari sekolah tercatat. Murid terlambat tetap dihitung hadir; hari tanpa catatan (Kosong) dihitung tidak hadir. Murid dikelompokkan menurut kelasnya pada tanggal itu.`;
  gambarGaris($('#grafik-harian'), l.harian);
  const menit = (m) => m.jumlah[6], adaTelat = l.total[6] > 0;
  $('#kosong-telat').hidden = adaTelat;
  $('#grafik-telat').hidden = $('#bagian-batang-telat').hidden = !adaTelat;
  if (adaTelat) {
    const data = kelasDipilih
      ? l.murid.filter(menit).sort((a, b) => menit(b) - menit(a) || a.nama.localeCompare(b.nama)).slice(0, 10)
        .map((m) => ({ nama: m.nama, nilai: menit(m), rinci: `${m.nama}: ${m.jumlah[5]} kali terlambat`, klik: () => bukaDetail(m) }))
      : rekap.kelas.map((k) => ({ nama: k.nama, nilai: k.murid.reduce((n, m) => n + menit(m), 0), rinci: `Kelas ${k.nama}: ${k.murid.reduce((n, m) => n + m.jumlah[5], 0)} kali terlambat` }));
    $('#judul-batang-telat').textContent = kelasDipilih ? 'Murid dengan menit terlambat terbanyak' : 'Total menit terlambat per kelas';
    gambarKolom($('#grafik-telat'), l.harian);
    gambarBatang($('#grafik-batang-telat'), data, Math.max(...data.map((d) => d.nilai)), (n) => `${n.toLocaleString('id-ID')} mnt`);
  }
  if (kelasDipilih) {
    $('#judul-batang').textContent = 'Murid dengan kehadiran terendah';
    gambarBatang($('#grafik-batang'), [...l.murid].sort((a, b) => l.masuk(a) - l.masuk(b) || a.nama.localeCompare(b.nama)).slice(0, 10)
      .map((m) => ({ nama: m.nama, nilai: persen(l.masuk(m), m.hari), rinci: `${m.nama}: masuk ${l.masuk(m)} dari ${m.hari} hari`, klik: () => bukaDetail(m) })));
  } else {
    $('#judul-batang').textContent = 'Kehadiran per kelas';
    gambarBatang($('#grafik-batang'), rekap.kelas.map((k) => ({ nama: k.nama, nilai: l.rata(k.murid), rinci: `Kelas ${k.nama}: ${k.murid.length} murid` })));
  }
  $('#isi-laporan').replaceChildren(...l.murid.map((m) => {
    const tr = buatEl('tr');
    tr.append(...[tombolNama(m), m.kelas, ...m.jumlah, teksPersen(persen(l.masuk(m), m.hari))].map((x, i) => { const td = buatEl('td', '', i > 1 ? 'kanan' : ''); td.append(x); return td; }));
    return tr;
  }));
}
