# AI Affiliate Video Maker

Aplikasi web untuk membuat video affiliate siap upload ke **TikTok, Shopee Video, dan Instagram Reels**:
upload video mentah → tulis teks promosi → pilih suara AI → generate voice-over → atur subtitle & teks → preview → export MP4 1080×1920.

## Fitur MVP

| Area | Fitur |
|---|---|
| Upload | MP4 / MOV / WebM, portrait & landscape, preview, trim durasi, mode frame 9:16 (Penuh/crop, Latar blur, Utuh) |
| Teks promosi | Banyak segmen teks, preset (Judul, Harga/Diskon, CTA), font, ukuran, warna, gaya outline/kotak, posisi (seret langsung di preview), waktu muncul/hilang |
| Rekam suara sendiri (dubbing) | Naskah dijadwalkan jadi subtitle yang jalan di video (kecepatan baca, pas-kan ke durasi video, geser di timeline), lalu rekam sambil video + subtitle diputar dengan hitung mundur 3-2-1. Rekaman otomatis sinkron dengan video. Bisa juga upload rekaman dari HP |
| Efek suara | Suara cewek, cowok halus & menenangkan, dan Studio jernih (kurangi noise, ratakan volume); kekuatan efek bisa diatur, bandingkan asli vs efek, tempo tetap sehingga subtitle tetap sinkron. Diproses FFmpeg di server (gratis) |
| Suara AI | Bahasa Indonesia, 4 karakter (Perempuan natural, Laki-laki natural, Energik promosi, Santai & elegan), kecepatan bicara, tombol preview suara, tiap baris = 1 klip yang bisa digeser di timeline |
| Subtitle | Otomatis dari narasi, sinkron per kata (timing dari provider TTS bila tersedia), jumlah kata per baris, gaya penuh |
| Audio | Volume audio asli, volume voice-over, musik latar opsional (loop + fade-out) |
| Timeline | Track Video/Teks/Voice-over/Subtitle, seret blok, tarik ujung teks untuk durasi, klik ruler untuk seek |
| Export | MP4 H.264 + AAC, HD 720×1280 (default) atau Full HD 1080×1920, 9:16, 30 FPS, progress upload & render, preview hasil, tombol download |

## Arsitektur

```
client/   React + Vite + Tailwind CSS v4 + Zustand
  src/lib/textRender.js   renderer teks bersama: preview canvas = PNG export (WYSIWYG)
  src/lib/subtitles.js    pemotongan subtitle dari timing kata
  src/hooks/usePlaybackEngine.js  preview real-time: video sebagai jam utama, voice-over & musik disinkronkan (Web Audio gain)
  src/lib/exportProject.js  menyusun data export
server/   Node.js + Express
  src/tts/providers/      edge.js (gratis), google.js, elevenlabs.js, openai.js — tambah provider baru di sini
  src/render/buildArgs.js filter graph FFmpeg (scale/crop/blur, overlay teks, mix audio)
  src/render/jobs.js      antrian render + progress
  src/render/voiceFx.js   filter efek suara (rubberband pitch/formant, EQ, kompresor, loudnorm)
```

- **API key hanya di backend** (`server/.env`). Frontend hanya memanggil `/api/tts` dan `/api/export`.
- Render memakai **FFmpeg native di server** (paket `ffmpeg-static`, tanpa instalasi manual). Ini jauh lebih cepat
  dibanding FFmpeg.wasm untuk H.264 1080×1920 dan tidak membebani HP pengguna.
- Teks & subtitle digambar dengan canvas di browser lalu dikirim sebagai PNG transparan, sehingga hasil export identik dengan preview.

## Menjalankan

Butuh Node.js 18+.

```bash
npm run setup
npm run dev
```

Buka http://localhost:5173. Backend berjalan di http://localhost:3001.

Produksi (satu server menyajikan API + frontend):

```bash
npm run build
npm start
```

lalu buka http://localhost:3001.

## Provider Text-to-Speech

Atur di `server/.env` (lihat `server/.env.example`):

| Provider | Key | Catatan |
|---|---|---|
| `edge` | tidak perlu | Default gratis. Suara neural `id-ID-GadisNeural` & `id-ID-ArdiNeural`, ada timing per kata. Layanan tidak resmi dari Microsoft Edge Read Aloud; untuk produksi komersial gunakan provider berbayar. |
| `google` | `GOOGLE_TTS_API_KEY` | Google Cloud Text-to-Speech. Free tier Chirp 3 HD ±1 juta karakter/bulan (butuh billing aktif). Suara terbaik `id-ID` dipilih otomatis (Chirp 3 HD → Neural2 → WaveNet); timing subtitle diestimasi. |
| `elevenlabs` | `ELEVENLABS_API_KEY` | Model `eleven_multilingual_v2`, timing per karakter untuk subtitle presisi. Voice id bisa diganti per karakter. |
| `openai` | `OPENAI_API_KEY` | `gpt-4o-mini-tts` dengan instruksi gaya bicara; timing subtitle diestimasi. |

`TTS_PROVIDER=auto` memilih ElevenLabs → Google → OpenAI → Edge sesuai key yang tersedia. Semua provider yang aktif bisa dipilih di UI.

## Batasan MVP

- Video maks 500 MB / 10 menit (ubah `MAX_UPLOAD_MB`). Job render & file sementara dihapus otomatis setelah 1 jam.
- Video HEVC (H.265) dari iPhone mungkin tidak bisa dipreview di Chrome/Firefox; gunakan H.264 atau WebM.
- Data proyek belum disimpan (refresh = mulai lagi).
- Rekam suara butuh akses mikrofon: buka lewat `http://localhost` atau HTTPS (browser memblokir mic di alamat `http://192.168...`).

## Ide pengembangan berikutnya

Simpan proyek (IndexedDB), subtitle karaoke per kata, template gaya, auto-ducking musik saat narasi, antrean render dengan Redis/worker, autentikasi & kuota.
