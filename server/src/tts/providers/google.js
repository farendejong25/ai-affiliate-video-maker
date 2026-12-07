// Google Cloud Text-to-Speech (butuh GOOGLE_TTS_API_KEY).
// Free tier Chirp 3 HD ±1 juta karakter/bulan. Hasil audio boleh dipakai di media/aplikasi
// sesuai Google Cloud Terms of Service.
const API = "https://texttospeech.googleapis.com/v1";
const LANG = "id-ID";

// Urutan preferensi suara per karakter. Nama Chirp 3 HD: id-ID-Chirp3-HD-<Nama>
const PREFS = {
  female_natural: { chirp: ["Aoede", "Kore", "Leda"], gender: "FEMALE" },
  male_natural: { chirp: ["Charon", "Orus", "Iapetus"], gender: "MALE" },
  energetic: { chirp: ["Puck", "Zephyr", "Fenrir"], gender: "FEMALE" },
  relaxed: { chirp: ["Sulafat", "Achernar", "Algieba"], gender: "MALE" },
};
const ENV_KEYS = {
  female_natural: "GOOGLE_TTS_VOICE_FEMALE",
  male_natural: "GOOGLE_TTS_VOICE_MALE",
  energetic: "GOOGLE_TTS_VOICE_ENERGETIC",
  relaxed: "GOOGLE_TTS_VOICE_RELAXED",
};
const TIER_ORDER = ["Chirp3-HD", "Chirp-HD", "Neural2", "Wavenet", "Standard"];

let voiceCache = null; // { at, voices }

async function googleError(res) {
  let msg = `HTTP ${res.status}`;
  try {
    const j = await res.json();
    msg = j.error?.message || msg;
  } catch { /* noop */ }
  if (res.status === 400 && /API key not valid/i.test(msg)) return new Error("API key Google Cloud tidak valid.");
  if (res.status === 403 && /billing/i.test(msg)) return new Error("Billing Google Cloud belum diaktifkan untuk project ini.");
  if (res.status === 403 && /(has not been used|disabled|SERVICE_DISABLED)/i.test(msg))
    return new Error("Cloud Text-to-Speech API belum diaktifkan (Enable) di project Google Cloud.");
  if (res.status === 403) return new Error(`Akses Google Cloud ditolak: ${msg}`);
  if (res.status === 429) return new Error("Kuota Google Cloud TTS terlampaui. Coba lagi nanti.");
  return new Error(`Google TTS error: ${msg}`);
}

async function listVoices() {
  if (voiceCache && Date.now() - voiceCache.at < 6 * 3600 * 1000) return voiceCache.voices;
  const res = await fetch(`${API}/voices?languageCode=${LANG}&key=${process.env.GOOGLE_TTS_API_KEY}`);
  if (!res.ok) throw await googleError(res);
  const { voices = [] } = await res.json();
  voiceCache = { at: Date.now(), voices: voices.filter((v) => v.languageCodes?.includes(LANG)) };
  return voiceCache.voices;
}

const tierOf = (name) => {
  const i = TIER_ORDER.findIndex((t) => name.includes(`-${t}-`));
  return i === -1 ? TIER_ORDER.length : i;
};

/** Pilih suara terbaik yang benar-benar tersedia untuk karakter ini. */
async function pickVoice(character) {
  const override = process.env[ENV_KEYS[character]];
  if (override) return override;
  const voices = await listVoices();
  if (!voices.length) throw new Error("Tidak ada suara Bahasa Indonesia di Google Cloud TTS.");
  const pref = PREFS[character];
  for (const n of pref.chirp) {
    const hit = voices.find((v) => v.name === `${LANG}-Chirp3-HD-${n}`);
    if (hit) return hit.name;
  }
  const sorted = [...voices].sort((a, b) => tierOf(a.name) - tierOf(b.name) || a.name.localeCompare(b.name));
  return (sorted.find((v) => v.ssmlGender === pref.gender) || sorted[0]).name;
}

export const googleProvider = {
  id: "google",
  label: "Google Cloud TTS",
  isConfigured: () => Boolean(process.env.GOOGLE_TTS_API_KEY),
  speedRange: [0.5, 2.0],

  async synthesize({ text, character, speed }) {
    const name = await pickVoice(character);
    const res = await fetch(`${API}/text:synthesize?key=${process.env.GOOGLE_TTS_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: LANG, name },
        audioConfig: { audioEncoding: "MP3", speakingRate: speed, sampleRateHertz: 24000 },
      }),
    });
    if (!res.ok) throw await googleError(res);
    const json = await res.json();
    if (!json.audioContent) throw new Error("Google TTS tidak mengembalikan audio.");
    // Google tidak memberi timing per kata untuk Chirp 3 HD -> subtitle diestimasi di client
    return { audio: Buffer.from(json.audioContent, "base64"), mime: "audio/mpeg", words: [], voice: name };
  },
};
