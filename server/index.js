import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { executeChatRequest, generateSportifyReply, getApiKey, getHealthStatus } from "./gemini.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

export function createApp({ chatHandler = generateSportifyReply } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    res.json(getHealthStatus());
  });

  app.post("/api/chat", async (req, res) => {
    const { status, body } = await executeChatRequest(req.body, chatHandler);
    res.status(status).json(body);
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
