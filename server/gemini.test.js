import assert from "node:assert/strict";
import test from "node:test";
import healthHandler from "../api/health.js";
import { createChatHandler } from "../api/chat.js";
import {
  buildUserParts,
  executeChatRequest,
  extractFriendlyErrorMessage,
  generateSportifyReply,
  getApiKey,
  getCandidateModels,
  getHealthStatus,
  getModel,
  handleChatHttpRequest,
  sanitizeHistory,
  streamSportifyReply,
} from "./gemini.js";
import { createApp } from "./index.js";

test("sanitizeHistory normalizes roles and skips empty entries", () => {
  const result = sanitizeHistory([
    { role: "user", text: "  Who won the 2023 Cricket World Cup? " },
    { role: "assistant", text: "Australia won the 2023 ODI World Cup." },
    { role: "user", content: "" },
    { role: "system", text: "ignored" },
  ]);

  assert.deepEqual(result, [
    { role: "user", parts: [{ text: "Who won the 2023 Cricket World Cup?" }] },
    { role: "model", parts: [{ text: "Australia won the 2023 ODI World Cup." }] },
  ]);
});

test("buildUserParts supports text and image/text attachments", () => {
  const sampleImage = Buffer.from("fake-png-bytes").toString("base64");
  const sampleCsv = Buffer.from("Player,Runs\nVirat Kohli,13906", "utf8").toString("base64");

  const parts = buildUserParts("Analyze these stats", [
    { name: "scoreboard.png", mimeType: "image/png", data: sampleImage },
    { name: "stats.csv", mimeType: "text/csv", data: sampleCsv },
  ]);

  assert.equal(parts.length, 2);
  assert.match(parts[0].text, /Analyze these stats/);
  assert.match(parts[0].text, /Virat Kohli,13906/);
  assert.deepEqual(parts[1], {
    inlineData: {
      mimeType: "image/png",
      data: sampleImage,
    },
  });
});

test("buildUserParts rejects empty prompt without attachments", () => {
  assert.throws(() => buildUserParts("   ", []), /Please enter a sports question/);
});

test("getApiKey treats placeholder key as unconfigured", () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevGoogle = process.env.GOOGLE_API_KEY;
  process.env.GEMINI_API_KEY = "your_gemini_api_key_here";
  delete process.env.GOOGLE_API_KEY;

  try {
    assert.equal(getApiKey(), "");
    assert.equal(getModel(), process.env.GEMINI_MODEL || "gemini-3.5-flash-lite");
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    if (prevGoogle === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = prevGoogle;
  }
});

test("getCandidateModels deduplicates and extractFriendlyErrorMessage parses JSON", () => {
  const models = getCandidateModels("gemini-3.5-flash");
  assert.equal(models[0], "gemini-3.5-flash");
  assert.equal(new Set(models).size, models.length);
  assert.ok(models.includes("gemini-3.5-flash-lite"));

  const friendly = extractFriendlyErrorMessage({
    message: '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
  });
  assert.equal(friendly, "This model is currently experiencing high demand.");
});

test("generateSportifyReply automatically falls back on 503 high demand", async () => {
  const attempted = [];
  const result = await generateSportifyReply(
    { message: "How many players play in cricket?" },
    {
      apiKeyOverride: "fake-key",
      clientFactory: () => ({
        models: {
          generateContent: async ({ model }) => {
            attempted.push(model);
            if (attempted.length === 1) {
              const err = new Error('{"error":{"code":503,"message":"High demand","status":"UNAVAILABLE"}}');
              err.status = 503;
              throw err;
            }
            return { text: "A cricket team has 11 players on the field." };
          },
        },
      }),
    }
  );

  assert.equal(attempted.length, 2);
  assert.equal(result.reply, "A cricket team has 11 players on the field.");
});

test("generateSportifyReply falls back when a model times out", async () => {
  const attempted = [];
  const result = await generateSportifyReply(
    { message: "Who won Wimbledon 2024?" },
    {
      apiKeyOverride: "fake-key",
      timeoutMs: 25,
      clientFactory: () => ({
        models: {
          generateContent: async ({ model }) => {
            attempted.push(model);
            if (attempted.length === 1) {
              await new Promise((resolve) => setTimeout(resolve, 120));
            }
            return { text: "Carlos Alcaraz won Wimbledon 2024 men's singles." };
          },
        },
      }),
    }
  );

  assert.equal(attempted.length, 2);
  assert.equal(result.reply, "Carlos Alcaraz won Wimbledon 2024 men's singles.");
});

test("GET /api/health and POST /api/chat return expected JSON", async () => {
  const app = createApp({
    chatHandler: async ({ message, history }) => ({
      reply: `Mock Sportify answer for: ${message} (history: ${history.length})`,
      model: "gemini-3.5-flash-lite",
    }),
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, "Sportify AI");

    const chatRes = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Tell me about IPL records",
        history: [{ role: "user", text: "Hi" }],
      }),
    });
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    assert.equal(chatJson.reply, "Mock Sportify answer for: Tell me about IPL records (history: 1)");
    assert.equal(chatJson.model, "gemini-3.5-flash-lite");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("serverless /api/health and /api/chat handlers work across platforms", async () => {
  const createMockRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) { out.headers[k] = v; },
      status(code) { out.statusCode = code; return this; },
      json(payload) { out.body = payload; return this; },
    };
  };

  const healthRes = createMockRes();
  healthHandler({}, healthRes);
  assert.equal(healthRes.out.statusCode, 200);
  assert.deepEqual(healthRes.out.body, getHealthStatus());

  const chatHandler = createChatHandler(async ({ message }) => ({
    reply: `Serverless reply: ${message}`,
    model: "gemini-3.5-flash-lite",
  }));

  const getRes = createMockRes();
  await chatHandler({ method: "GET" }, getRes);
  assert.equal(getRes.out.statusCode, 405);

  const postRes = createMockRes();
  await chatHandler({ method: "POST", body: JSON.stringify({ message: "FIFA World Cup" }) }, postRes);
  assert.equal(postRes.out.statusCode, 200);
  assert.equal(postRes.out.body.reply, "Serverless reply: FIFA World Cup");

  const execRes = await executeChatRequest({ message: "NBA" }, async ({ message }) => ({ reply: message }));
  assert.equal(execRes.status, 200);
});

test("streamSportifyReply streams chunks and handleChatHttpRequest emits SSE frames", async () => {
  const chunks = [];
  const res = await streamSportifyReply(
    { message: "Who won Euro 2024?" },
    {
      apiKeyOverride: "fake-key",
      onChunk: (chunk) => chunks.push(chunk),
      clientFactory: () => ({
        models: {
          generateContentStream: async function* () {
            yield { text: "Spain " };
            yield { text: "won Euro 2024." };
          },
        },
      }),
    }
  );

  assert.deepEqual(chunks, ["Spain ", "won Euro 2024."]);
  assert.equal(res.reply, "Spain won Euro 2024.");

  const written = [];
  const headers = {};
  let ended = false;
  await handleChatHttpRequest(
    { stream: true, message: "Hello" },
    {
      setHeader(k, v) { headers[k] = v; },
      write(chunk) { written.push(chunk); },
      end() { ended = true; },
      status() { return this; },
      json() { return this; },
    },
    {
      streamFn: async (_req, { onChunk }) => {
        onChunk("Fast ");
        onChunk("reply!");
        return { reply: "Fast reply!", model: "gemini-3.5-flash-lite" };
      },
    }
  );

  assert.equal(ended, true);
  assert.match(headers["Content-Type"], /text\/event-stream/);
  assert.match(written.join(""), /"chunk":"Fast "/);
  assert.match(written.join(""), /"done":true/);
});
