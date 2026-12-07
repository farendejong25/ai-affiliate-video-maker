// ElevenLabs (butuh ELEVENLABS_API_KEY). Model multilingual mendukung Bahasa Indonesia.
// Suara bawaan (premade) ElevenLabs: bisa dipakai di paket Free.
// Untuk suara penutur asli Indonesia dari Voice Library, isi ELEVENLABS_VOICE_* di .env.
const DEFAULT_VOICES = {
  female_natural: "EXAVITQu4vr4xnSDxMaL", // Sarah
  male_natural: "nPczCjzI2devNBz1zQrb", // Brian
  energetic: "TX3LPaxmHKxFdv7VOQHJ", // Liam
  relaxed: "XrExE9yKIg1WjnnlVkGX", // Matilda
};
const ENV_KEYS = {
  female_natural: "ELEVENLABS_VOICE_FEMALE",
  male_natural: "ELEVENLABS_VOICE_MALE",
  energetic: "ELEVENLABS_VOICE_ENERGETIC",
  relaxed: "ELEVENLABS_VOICE_RELAXED",
};
const STYLE = { female_natural: 0.2, male_natural: 0.2, energetic: 0.7, relaxed: 0.1 };

// Ubah alignment per karakter menjadi timing per kata
function charsToWords(alignment) {
  if (!alignment) return [];
  const { characters, character_start_times_seconds: st, character_end_times_seconds: et } = alignment;
  const words = [];
  let cur = null;
  characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
    } else if (!cur) cur = { text: ch, start: st[i], end: et[i] };
    else { cur.text += ch; cur.end = et[i]; }
  });
  if (cur) words.push(cur);
  return words;
}

export const elevenlabsProvider = {
  id: "elevenlabs",
  label: "ElevenLabs",
  isConfigured: () => Boolean(process.env.ELEVENLABS_API_KEY),
  speedRange: [0.7, 1.2],

  async synthesize({ text, character, speed }) {
    const voiceId = process.env[ENV_KEYS[character]] || DEFAULT_VOICES[character];
    const model = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          model_id: model,
          // language_code hanya didukung model turbo/flash v2.5; model lain menolaknya
          ...(/(turbo|flash)_v2_5/.test(model) ? { language_code: "id" } : {}),
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: STYLE[character],
            speed: Math.min(1.2, Math.max(0.7, speed)),
          },
        }),
      }
    );
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 401) throw new Error("API key ElevenLabs salah atau tidak aktif.");
      if (/quota_exceeded/.test(body)) throw new Error("Kuota karakter ElevenLabs bulan ini habis.");
      if (res.status === 402 || /paid_plan_required|library/i.test(body))
        throw new Error("Suara ini butuh paket berbayar ElevenLabs. Kosongkan ELEVENLABS_VOICE_* untuk memakai suara bawaan.");
      throw new Error(`ElevenLabs error ${res.status}: ${body.slice(0, 300)}`);
    }
    const json = await res.json();
    return {
      audio: Buffer.from(json.audio_base64, "base64"),
      mime: "audio/mpeg",
      words: charsToWords(json.normalized_alignment || json.alignment),
    };
  },
};
