import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ttsRouter from "./routes/tts.js";
import exportRouter from "./routes/export.js";
import voiceFxRouter from "./routes/voicefx.js";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/tts", ttsRouter);
app.use("/api/export", exportRouter);
app.use("/api/voicefx", voiceFxRouter);

// Produksi: sajikan hasil build frontend
const dist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || "Server error" });
});

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`AI Affiliate Video Maker API berjalan di http://localhost:${port}`));
