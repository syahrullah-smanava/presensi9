/* Dipakai bersama oleh halaman kiosk dan guru. */
const $ = (s) => document.querySelector(s);

const CDN = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';

/* Memanggil fungsi di Kode.gs. Tanpa header khusus agar diterima Apps Script. */
async function panggil(fungsi, ...arg) {
  if (!/^https:\/\/script\.google\.com\/\S+\/exec$/.test(URL_SERVER)) throw new Error('Isi URL /exec di file config.js terlebih dahulu.');
  let r;
  try {
    const jawab = await fetch(URL_SERVER, { method: 'POST', credentials: 'omit', body: JSON.stringify({ fungsi, arg }) });
    r = await jawab.json();
  } catch { throw new Error('Server tidak merespons. Periksa internet dan URL di config.js.'); }
  if (r.galat) throw Object.assign(new Error(r.galat), { kunci: r.kunci, lokasi: r.lokasi });
  return r;
}

/* Posisi perangkat: { lat, lng, akurasi } dalam derajat dan meter. */
function ambilLokasi() {
  const pesan = { 1: 'Izin lokasi ditolak. Klik ikon di kiri alamat web, izinkan Lokasi, lalu muat ulang.', 2: 'Lokasi tidak tersedia. Nyalakan GPS/Lokasi dan Wi-Fi perangkat.', 3: 'Lokasi terlalu lama dibaca. Nyalakan GPS dan Wi-Fi, lalu dekati jendela.' };
  return new Promise((ok, gagal) => {
    if (!navigator.geolocation) return gagal(Object.assign(new Error('Browser ini tidak mendukung lokasi.'), { lokasi: true }));
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => ok({ lat: c.latitude, lng: c.longitude, akurasi: c.accuracy }),
      (e) => gagal(Object.assign(new Error(pesan[e.code] || 'Lokasi tidak terbaca.'), { lokasi: true, ditolak: e.code === 1 })),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  });
}

const GALAT_KAMERA = {
  NotAllowedError: 'Izin kamera ditolak. Klik ikon di kiri alamat web, izinkan Kamera, lalu muat ulang.',
  NotFoundError: 'Kamera tidak ditemukan di perangkat ini.',
  NotReadableError: 'Kamera sedang dipakai aplikasi lain. Tutup Zoom, Meet, atau aplikasi kamera, lalu coba lagi.',
};

function tampilSekolah({ sekolah, logo }) {
  $('#sekolah').textContent = sekolah;
  $('#sekolah').hidden = !sekolah;
  $('#logo').hidden = !logo;
  if (logo) $('#logo').src = logo; else $('#logo').removeAttribute('src');
}

const Wajah = {
  async muat() {
    const n = faceapi.nets;
    await Promise.all([
      n.tinyFaceDetector.loadFromUri(`${CDN}/model`), n.faceLandmark68Net.loadFromUri(`${CDN}/model`),
      n.faceRecognitionNet.loadFromUri(`${CDN}/model`),
    ]);
  },
  async kamera(video) {
    if (!navigator.mediaDevices) throw new Error('Browser ini tidak mendukung kamera. Gunakan Chrome terbaru.');
    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
    } catch (e) { throw new Error(GALAT_KAMERA[e.name] || `Kamera tidak bisa dibuka (${e.name}).`); }
    await video.play();
  },
  mati(video) { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; },

  /* Mengembalikan { masalah } atau { arah, kotak, deskriptor? }. */
  async baca(video, denganDeskriptor) {
    let tugas = faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
      .withFaceLandmarks();
    if (denganDeskriptor) tugas = tugas.withFaceDescriptors();
    const h = await tugas;
    if (!h.length) return { masalah: 'kosong' };
    if (h.length > 1) return { masalah: 'ramai' };
    const kotak = h[0].detection.box;
    if (kotak.width < video.videoWidth * 0.18) return { masalah: 'jauh' };
    /* Posisi hidung di antara tepi rahang: sekitar 0,5 saat lurus, naik saat menoleh ke kiri. */
    const p = h[0].landmarks.positions;
    const arah = (p[30].x - p[0].x) / (p[16].x - p[0].x);
    return { arah, kotak, deskriptor: h[0].descriptor && Array.from(h[0].descriptor) };
  },
  lurus: (arah) => arah > 0.38 && arah < 0.62,
  jarak: (a, b) => Math.hypot(...a.map((x, i) => x - b[i])),
  pesan: {
    kosong: 'Hadapkan wajah ke kamera', ramai: 'Satu orang saja di depan kamera', jauh: 'Mendekat sedikit ke kamera',
  },
};
