/* Rekap kehadiran: susun data, cetak, dan unduh Excel. Semua dibuat di browser. */
/* Terlambat tetap dihitung hadir; kolom Terlambat (kali) dan Menit adalah rinciannya. */
const JUDUL_STATUS = ['Hadir', 'Izin', 'Sakit', 'Alpa', 'Kosong', 'Terlambat', 'Menit'];
const NAMA_STATUS = { hadir: 'Hadir', terlambat: 'Hadir (terlambat)', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' };

const jumlahkan = (c) => {
  const n = (...s) => c.filter((x) => s.includes(x.status)).length;
  return [n('hadir', 'terlambat'), n('izin'), n('sakit'), n('alpa'), n(''), n('terlambat'), c.reduce((j, x) => j + x.menit, 0)];
};
/* Satu kelompok per kelas, menurut kelas murid pada tanggal itu. '-' = belum/tidak lagi di kelas ini. */
function susunRekap({ anggota, catatan, tanggal }, kelasDipilih = '') {
  const peta = new Map(catatan.map((c) => [`${c.tanggal}|${c.nis}`, { status: c.status.trim().toLowerCase(), menit: c.menit }]));
  const kelas = [...new Set(anggota.map((m) => m.kelas))].filter((k) => !kelasDipilih || k === kelasDipilih).map((nama) => ({
    nama,
    murid: anggota.filter((m) => m.kelas === nama).map((m) => {
      const c = tanggal.map((t, i) => (m.hari[i] === '1' ? peta.get(`${t}|${m.nis}`) || { status: '', menit: 0 } : { status: '-', menit: 0 }));
      return { nis: m.nis, nama: m.nama, kelas: nama, status: c.map((x) => x.status), menitHarian: c.map((x) => x.menit), hari: c.filter((x) => x.status !== '-').length, jumlah: jumlahkan(c) };
    }),
  }));
  return { tanggal, kelas };
}

const huruf = (s) => (s === 'terlambat' ? 'H*' : s.charAt(0).toUpperCase());
const tanggalPanjang = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

function gambarCetak(wadah, { tanggal, kelas }, { sekolah, logo, dari, sampai, ttd, hariIni, grafik }) {
  /* Lebih dari 31 hari tidak muat di kertas, jadi hanya jumlahnya yang dicetak. */
  const rinci = tanggal.length <= 31;
  const el = (tag, isi = '', kelasCss = '') => Object.assign(document.createElement(tag), { textContent: isi, className: kelasCss });
  const baris = (tag, isi) => { const tr = el('tr'); tr.append(...isi.map(([x, k]) => el(tag, x, k))); return tr; };
  const lintasBulan = new Set(tanggal.map((t) => t.slice(0, 7))).size > 1;
  wadah.replaceChildren(...kelas.flatMap((k) => {
    const wali = ttd.wali.find((w) => w.kelas === k.nama) || {};
    const tanda = (atas, jabatan, nama, nip) => { const d = el('div'); d.append(el('p', atas), el('p', jabatan), el('p', nama || '\u00a0', nama ? 'nama-ttd' : 'nama-ttd kosong'), el('p', `NIP. ${nip || ''}`)); return d; };
    const tt = el('div', '', 'ttd');
    tt.append(tanda('Mengetahui,', 'Kepala Sekolah', ttd.kepala, ttd.nipKepala), tanda(`${ttd.kota ? `${ttd.kota}, ` : ''}${tanggalPanjang(hariIni)}`, `Wali Kelas ${k.nama}`, wali.nama, wali.nip));
    const hal = el('section', '', k.murid.length > 24 ? 'rapat' : ''), kepala = el('div', '', 'identitas'), teks = el('div'), tabel = el('table'), th = el('thead'), tb = el('tbody');
    if (logo) kepala.append(Object.assign(new Image(), { src: logo, alt: '' }));
    if (sekolah) teks.append(el('p', sekolah));
    teks.append(el('h1', `Rekap Kehadiran Kelas ${k.nama}`), el('p', dari === sampai ? tanggalPanjang(dari) : `${tanggalPanjang(dari)} – ${tanggalPanjang(sampai)}`));
    kepala.append(teks);
    th.append(baris('th', [['No'], ['NIS'], ['Nama'], ...(rinci ? tanggal.map((t) => [lintasBulan ? `${+t.slice(8)}/${+t.slice(5, 7)}` : String(+t.slice(8)), 'tgl']) : []), ...JUDUL_STATUS.map((j) => [j, 'jml'])]));
    k.murid.forEach((m, i) => tb.append(baris('td', [[i + 1], [m.nis], [m.nama], ...(rinci ? m.status.map((s) => [huruf(s), 'tgl']) : []), ...m.jumlah.map((n) => [n, 'jml'])])));
    tabel.append(th, tb);
    hal.append(kepala, tabel, el('p', `${rinci ? 'H = hadir, H* = hadir tetapi terlambat, I = izin, S = sakit, A = alpa. ' : ''}${rinci && k.murid.some((m) => m.status.includes('-')) ? '- = tidak di kelas ini pada tanggal itu. ' : ''}Terlambat = berapa kali (sudah termasuk Hadir), Menit = total menit terlambat. Hari sekolah tercatat: ${tanggal.length}.`, 'keterangan'), tt);
    return grafik ? [hal, halamanGrafik(k, tanggal, el)] : [hal];
  }));
}

/* Halaman tambahan per kelas; tabel dan tanda tangan tetap di halaman pertama. */
function halamanGrafik(k, tanggal, el) {
  const l = hitungLaporan({ tanggal, kelas: [k] }), hal = el('section', '', 'hal-grafik');
  const bagian = (judul, gambar, kelasCss = 'grafik') => {
    const d = el('div', '', kelasCss);
    d.dataset.lebar = 1000;
    gambar(d);
    const b = el('div', '', 'bagian-grafik');
    b.append(el('h2', judul), d);
    return b;
  };
  hal.append(el('h1', `Grafik Kehadiran Kelas ${k.nama}`), el('p', `Rata-rata kehadiran ${teksPersen(l.rata(l.murid))}. Terlambat ${l.total[5]} kali, ${l.total[6].toLocaleString('id-ID')} menit.`),
    bagian('Kehadiran per hari', (d) => gambarGaris(d, l.harian)));
  if (l.total[6]) hal.append(bagian('Menit terlambat per hari', (d) => gambarKolom(d, l.harian)));
  const terendah = [...l.murid].sort((a, b) => l.masuk(a) - l.masuk(b) || a.nama.localeCompare(b.nama)).slice(0, 5);
  hal.append(bagian('Murid dengan kehadiran terendah', (d) => gambarBatang(d, terendah.map((m) => ({ nama: m.nama, nilai: persen(l.masuk(m), m.hari), rinci: '' }))), ''));
  return hal;
}

/* Penulis .xlsx kecil. Excel menjaga nol di depan NIS dan kolomnya tidak tergantung setelan bahasa. */
function buatXlsx(lembar) {
  const aman = (s) => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sel = (v, gaya) => (typeof v === 'number' ? `<c${gaya}><v>${v}</v></c>` : `<c${gaya} t="inlineStr"><is><t xml:space="preserve">${aman(v)}</t></is></c>`);
  const kepala = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org';
  const isi = {
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets>${lembar.map((l, i) => `<sheet name="${aman(l.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${ns}/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lembar.length + 1}" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${ns}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  lembar.forEach((l, i) => {
    isi[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${l.lebar.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${l.baris.map((b, r) => `<row>${b.map((v) => sel(v, r ? '' : ' s="1"')).join('')}</row>`).join('')}</sheetData></worksheet>`;
  });

  /* Zip tanpa kompresi. */
  const crc = (d) => { let c = -1; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const angka = (...p) => { const b = new Uint8Array(p.reduce((n, [, u]) => n + u, 0)), v = new DataView(b.buffer); let o = 0; for (const [x, u] of p) { if (u === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += u; } return b; };
  const enc = new TextEncoder(), badan = [], daftar = [];
  let posisi = 0, besarDaftar = 0;
  for (const [nama, teks] of Object.entries(isi)) {
    const n = enc.encode(nama), d = enc.encode(kepala + teks), c = crc(d);
    const umum = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    badan.push(angka([0x04034b50, 4], ...umum), n, d);
    daftar.push(angka([0x02014b50, 4], [20, 2], ...umum, [0, 2], [0, 2], [0, 2], [0, 4], [posisi, 4]), n);
    posisi += 30 + n.length + d.length;
    besarDaftar += 46 + n.length;
  }
  const jumlah = Object.keys(isi).length;
  return new Blob([...badan, ...daftar, angka([0x06054b50, 4], [0, 2], [0, 2], [jumlah, 2], [jumlah, 2], [besarDaftar, 4], [posisi, 4], [0, 2])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function unduhExcel(rekap, catatan, namaBerkas) {
  const { tanggal, kelas } = rekap;
  const dipilih = new Set(kelas.map((k) => k.nama));
  const blob = buatXlsx([
    { nama: 'Rekap', lebar: [14, 28, 10, ...tanggal.map(() => 11), ...JUDUL_STATUS.map(() => 10)],
      baris: [['NIS', 'Nama', 'Kelas', ...tanggal, ...JUDUL_STATUS], ...kelas.flatMap((k) => k.murid.map((m) => [m.nis, m.nama, m.kelas, ...m.status.map(huruf), ...m.jumlah]))] },
    { nama: 'Rincian', lebar: [12, 8, 8, 14, 28, 10, 18, 10, 10],
      baris: [['Tanggal', 'Masuk', 'Pulang', 'NIS', 'Nama', 'Kelas', 'Status', 'Menit', 'Metode'], ...catatan.filter((c) => dipilih.has(c.kelas))
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.kelas.localeCompare(b.kelas) || a.nama.localeCompare(b.nama))
        .map((c) => [c.tanggal, c.jam, c.pulang, c.nis, c.nama, c.kelas, NAMA_STATUS[c.status] || c.status, c.menit, c.metode])] },
  ]);
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: namaBerkas });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
