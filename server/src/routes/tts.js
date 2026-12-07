import { Router } from "express";
import { VOICE_CHARACTERS, isValidCharacter } from "../tts/voices.js";
import { listProviders, defaultProviderId, getProvider } from "../tts/index.js";

const router = Router();
const MAX_CHARS = 2000;

router.get("/config", (_req, res) => {
  res.json({ providers: listProviders(), defaultProvider: defaultProviderId(), voices: VOICE_CHARACTERS, maxChars: MAX_CHARS });
});

router.post("/", async (req, res) => {
  const { text, character, speed = 1, provider } = req.body || {};
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) return res.status(400).json({ error: "Teks narasi kosong." });
  if (clean.length > MAX_CHARS) return res.status(400).json({ error: `Teks terlalu panjang (maks ${MAX_CHARS} karakter).` });
  if (!isValidCharacter(character)) return res.status(400).json({ error: "Karakter suara tidak valid." });

  const p = getProvider(provider);
  if (!p) return res.status(400).json({ error: "Provider TTS tidak tersedia / API key belum diatur di server." });
  const [lo, hi] = p.speedRange;
  const spd = Math.min(hi, Math.max(lo, Number(speed) || 1));

  try {
    const out = await p.synthesize({ text: clean, character, speed: spd });
    res.json({ provider: p.id, mime: out.mime, audioBase64: out.audio.toString("base64"), words: out.words });
  } catch (e) {
    console.error("[tts]", e);
    res.status(502).json({ error: `Gagal membuat suara AI (${p.label}): ${e.message}` });
  }
});

export default router;
