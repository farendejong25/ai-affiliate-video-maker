// Efek suara untuk voice-over. Tempo tidak berubah (subtitle tetap sinkron).
// - female    : naikkan warna suara (formant) + nada  -> suara cewek
// - calm_male : nada sedikit turun, hangat, lembut, sedikit ruang -> cowok halus & menenangkan
// - studio    : kurangi noise, ratakan volume, suara lebih jelas (bisa digabung)
export const FX_PRESETS = ["none", "female", "calm_male"];

const n3 = (v) => Number(v).toFixed(3);

export function voiceFxFilter({ preset = "none", strength = 0.75, studio = false } = {}) {
  const s = Math.min(1, Math.max(0, Number(strength) || 0));
  const f = [];
  if (studio) {
    f.push(
      "highpass=f=80",
      "afftdn=nr=12:nf=-40",
      "acompressor=threshold=-20dB:ratio=3:attack=10:release=150:makeup=2",
      "equalizer=f=3000:t=q:w=1:g=2"
    );
  }
  if (preset === "female" && s > 0) {
    const formant = 1 + 0.2 * s; // geser warna suara (ikut nada)
    const extra = 1 + 0.4 * s; // tambahan nada tanpa mengubah warna suara
    f.push(
      `rubberband=pitch=${n3(formant)}:formant=shifted:pitchq=quality`,
      `rubberband=pitch=${n3(extra)}:formant=preserved:pitchq=quality`,
      `equalizer=f=220:t=q:w=1:g=${n3(-3 * s)}`,
      `equalizer=f=4500:t=q:w=1.2:g=${n3(1.5 * s)}`
    );
  }
  if (preset === "calm_male" && s > 0) {
    f.push(
      `rubberband=pitch=${n3(1 - 0.08 * s)}:formant=preserved:pitchq=quality`,
      `equalizer=f=160:t=q:w=1.2:g=${n3(3 * s)}`,
      `highshelf=f=6000:g=${n3(-5 * s)}`,
      "acompressor=threshold=-24dB:ratio=2.5:attack=25:release=300:makeup=1.5",
      `aecho=0.85:0.9:35|60:${n3(0.14 * s)}|${n3(0.08 * s)}`
    );
  }
  // samakan kenyaringan agar suara berefek tidak lebih pelan dari aslinya
  if (f.length) f.push("loudnorm=I=-16:TP=-1.5:LRA=11");
  f.push("alimiter=limit=0.95");
  return f.join(",");
}

export const isFxActive = (o = {}) => o.studio || (FX_PRESETS.includes(o.preset) && o.preset !== "none" && Number(o.strength) > 0);
