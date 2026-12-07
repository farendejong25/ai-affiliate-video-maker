import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { HttpsProxyAgent } from "https-proxy-agent";

// Microsoft Edge Read-Aloud (gratis, tanpa API key). Mendukung id-ID.
const PRESETS = {
  female_natural: { voice: "id-ID-GadisNeural", rate: 1.0, pitch: "+0Hz" },
  male_natural: { voice: "id-ID-ArdiNeural", rate: 1.0, pitch: "+0Hz" },
  energetic: { voice: "id-ID-GadisNeural", rate: 1.12, pitch: "+12Hz" },
  relaxed: { voice: "id-ID-ArdiNeural", rate: 0.92, pitch: "-6Hz" },
};

const escapeXml = (s) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

export const edgeProvider = {
  id: "edge",
  label: "Microsoft Edge Neural (gratis)",
  isConfigured: () => true,
  speedRange: [0.5, 2.0],

  async synthesize({ text, character, speed }) {
    const preset = PRESETS[character];
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    const tts = new MsEdgeTTS(proxy ? { agent: new HttpsProxyAgent(proxy) } : {});
    try {
      await tts.setMetadata(preset.voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
        wordBoundaryEnabled: true,
      });
      const pct = Math.round((preset.rate * speed - 1) * 100);
      const { audioStream, metadataStream } = tts.toStream(escapeXml(text), {
        rate: `${pct >= 0 ? "+" : ""}${pct}%`,
        pitch: preset.pitch,
      });

      const chunks = [];
      const words = [];
      metadataStream?.on("data", (buf) => {
        try {
          const json = JSON.parse(buf.toString());
          for (const m of json.Metadata || []) {
            if (m.Type !== "WordBoundary") continue;
            const d = m.Data;
            // Offset & Duration dalam satuan 100ns
            words.push({
              text: d.text?.Text ?? "",
              start: d.Offset / 1e7,
              end: (d.Offset + d.Duration) / 1e7,
            });
          }
        } catch {
          /* abaikan metadata yang tidak valid */
        }
      });

      await new Promise((resolve, reject) => {
        audioStream.on("data", (c) => chunks.push(c));
        audioStream.on("end", resolve);
        audioStream.on("close", resolve);
        audioStream.on("error", reject);
      });

      const audio = Buffer.concat(chunks);
      if (!audio.length) throw new Error("Edge TTS tidak mengembalikan audio");
      return { audio, mime: "audio/mpeg", words: words.filter((w) => w.text.trim()) };
    } finally {
      try { tts.close(); } catch { /* noop */ }
    }
  },
};
