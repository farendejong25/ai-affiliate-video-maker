import { edgeProvider } from "./providers/edge.js";
import { elevenlabsProvider } from "./providers/elevenlabs.js";
import { openaiProvider } from "./providers/openai.js";
import { googleProvider } from "./providers/google.js";

const PROVIDERS = [elevenlabsProvider, googleProvider, openaiProvider, edgeProvider];

export const listProviders = () =>
  PROVIDERS.filter((p) => p.isConfigured()).map((p) => ({ id: p.id, label: p.label, speedRange: p.speedRange }));

export function defaultProviderId() {
  const wanted = (process.env.TTS_PROVIDER || "auto").toLowerCase();
  const available = listProviders();
  if (wanted !== "auto" && available.some((p) => p.id === wanted)) return wanted;
  return available[0].id;
}

export function getProvider(id) {
  const p = PROVIDERS.find((x) => x.id === (id || defaultProviderId()));
  if (!p || !p.isConfigured()) return null;
  return p;
}
