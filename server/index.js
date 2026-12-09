import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { generateSportifyReply, getApiKey, getModel } from "./gemini.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

export function createApp({ chatHandler = generateSportifyReply } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "Sportify AI",
      configured: Boolean(getApiKey()),
      model: getModel(),
    });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const { message = "", history = [], attachments = [] } = req.body || {};
      const result = await chatHandler({ message, history, attachments });
      res.json(result);
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      res.status(status).json({
        error: error?.message || "Something went wrong while talking to Sportify AI.",
        code: error?.code || "CHAT_ERROR",
      });
    }
  });

  if (fs.existsSync(path.join(DIST_DIR, "index.html"))) {
    app.use(express.static(DIST_DIR));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(DIST_DIR, "index.html"));
    });
  }

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    const keyStatus = getApiKey() ? "configured" : "missing GEMINI_API_KEY";
    console.log(`Sportify AI server listening on http://localhost:${port} (Gemini: ${keyStatus})`);
  });
}
