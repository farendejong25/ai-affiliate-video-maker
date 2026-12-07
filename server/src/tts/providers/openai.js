// OpenAI TTS (butuh OPENAI_API_KEY). Tidak memberi timing kata -> subtitle diestimasi di client.
const VOICES = {
  female_natural: { voice: "coral", style: "Bicara natural, hangat, dan jelas seperti review produk jujur." },
  male_natural: { voice: "onyx", style: "Bicara natural, tenang, dan meyakinkan." },
  energetic: { voice: "nova", style: "Bicara sangat energik dan antusias seperti host promo flash sale." },
  relaxed: { voice: "sage", style: "Bicara santai, lembut, dan elegan seperti iklan produk premium." },
};

export const openaiProvider = {
  id: "openai",
  label: "OpenAI TTS",
  isConfigured: () => Boolean(process.env.OPENAI_API_KEY),
  speedRange: [0.5, 2.0],

  async synthesize({ text, character, speed }) {
    const v = VOICES[character];
    const model = process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts";
    const body = { model, voice: v.voice, input: text, response_format: "mp3", speed };
    if (model.includes("gpt-4o")) body.instructions = `Gunakan Bahasa Indonesia. ${v.style}`;
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenAI error ${res.status}: ${err.slice(0, 300)}`);
    }
    return { audio: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg", words: [] };
  },
};
