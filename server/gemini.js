import { GoogleGenAI } from "@google/genai";

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
];

const MAX_HISTORY_ITEMS = 14;
const MAX_ATTACHMENTS = 4;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const FIRST_CHUNK_TIMEOUT_MS = 6000;

const clientCache = new Map();

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_TEXT_TYPES = new Set([
  "text/plain",
  "text/csv",
  "application/json",
  "text/markdown",
]);

export const SPORTIFY_SYSTEM_INSTRUCTION = `You are Sportify AI, a friendly, sharp, and enthusiastic AI sports companion.

Your specialty covers the entire world of sports, including:
- Cricket (Test, ODI, T20I, ICC tournaments) & IPL
- Football / Soccer (FIFA World Cup, UEFA Champions League, Premier League, La Liga, etc.)
- Basketball (NBA, WNBA, FIBA, EuroLeague)
- Tennis (Grand Slams, ATP, WTA)
- Badminton (BWF World Championships, All England, Thomas & Uber Cup)
- The Olympics & Paralympics (Summer & Winter records, medal history, events)
- Sports players, teams, rivalries, coaching tactics, match statistics, sports records, rules & regulations, and tournament formats

Style & Speed Guidelines:
- Give direct, punchy, friendly answers right away—aim for concise paragraphs or 3-5 crisp bullet points unless the user asks for an in-depth breakdown.
- Format cleanly with Markdown (bold key names/stats, and compact tables only when comparing multiple stats).
- Never fabricate live scores, ongoing match results, or unverified statistics. If asked for live scores, clearly note you do not have a live scoreboard feed connected and share relevant context, schedules, or records instead.
- If a user attaches a sports image or stats file, analyze it directly.
- Stay focused on sports; gently guide unrelated prompts back with a friendly sports-companion tone.`;

export function getApiKey() {
  const raw = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "your_gemini_api_key_here") {
    return "";
  }
  return trimmed;
}

export function getModel() {
  return (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

export function getCandidateModels(primaryModel = getModel()) {
  const seen = new Set();
  const candidates = [];
  for (const model of [primaryModel, DEFAULT_MODEL, ...FALLBACK_MODELS]) {
    const clean = String(model || "").trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      candidates.push(clean);
    }
  }
  return candidates;
}

function getDefaultClient(apiKey) {
  let client = clientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({ apiKey });
    clientCache.set(apiKey, client);
  }
  return client;
}

export function extractFriendlyErrorMessage(error) {
  const raw = String(error?.message || "").trim();
  if (!raw) return "Unable to reach Sportify AI right now. Please try again.";

  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw);
      const innerMsg = parsed?.error?.message;
      if (typeof innerMsg === "string" && innerMsg.trim()) {
        return innerMsg.trim();
      }
    } catch {
      // Fall through to raw string cleanup
    }
  }

  return raw;
}

function isRetryableModelError(error) {
  const status = Number(error?.status || error?.statusCode || 0);
  const message = String(error?.message || "").toLowerCase();
  const isAbort = error?.name === "AbortError" || error?.code === 20;
  return (
    isAbort ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    message.includes("high demand") ||
    message.includes("unavailable") ||
    message.includes("overloaded") ||
    message.includes("rate limit") ||
    message.includes("quota") ||
    message.includes("not found") ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("aborted")
  );
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error("Gemini model request timed out.");
      err.status = 504;
      err.code = "MODEL_TIMEOUT";
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

export function sanitizeHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  const normalized = [];
  for (const item of history) {
    if (!item || typeof item !== "object") continue;
    const rawRole = String(item.role || "").toLowerCase();
    const role = rawRole === "assistant" || rawRole === "model" ? "model" : rawRole === "user" ? "user" : null;
    if (!role) continue;

    const textValue = typeof item.text === "string"
      ? item.text
      : typeof item.content === "string"
        ? item.content
        : "";
    const trimmed = textValue.trim();
    if (!trimmed) continue;

    normalized.push({
      role,
      parts: [{ text: trimmed }],
    });
  }

  return normalized.slice(-MAX_HISTORY_ITEMS);
}

export function buildUserParts(message, attachments = []) {
  const parts = [];
  const trimmedMessage = typeof message === "string" ? message.trim() : "";

  if (!Array.isArray(attachments)) {
    const err = new Error("Attachments must be an array.");
    err.status = 400;
    throw err;
  }

  if (attachments.length > MAX_ATTACHMENTS) {
    const err = new Error(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
    err.status = 400;
    throw err;
  }

  const textAttachmentNotes = [];

  for (const attachment of attachments) {
    if (!attachment || typeof attachment !== "object") {
      const err = new Error("Invalid attachment format.");
      err.status = 400;
      throw err;
    }

    const mimeType = String(attachment.mimeType || "").toLowerCase();
    const name = String(attachment.name || "attachment").slice(0, 120);
    const data = typeof attachment.data === "string" ? attachment.data.trim() : "";

    if (!data) {
      const err = new Error(`Attachment "${name}" is empty.`);
      err.status = 400;
      throw err;
    }

    const estimatedBytes = Math.ceil((data.length * 3) / 4);
    if (estimatedBytes > MAX_ATTACHMENT_BYTES) {
      const err = new Error(`Attachment "${name}" exceeds the 5 MB size limit.`);
      err.status = 400;
      throw err;
    }

    if (ALLOWED_IMAGE_TYPES.has(mimeType)) {
      const normalizedMime = mimeType === "image/jpg" ? "image/jpeg" : mimeType;
      parts.push({
        inlineData: {
          mimeType: normalizedMime,
          data,
        },
      });
    } else if (ALLOWED_TEXT_TYPES.has(mimeType) || mimeType.startsWith("text/")) {
      const decoded = Buffer.from(data, "base64").toString("utf8").slice(0, 12000);
      textAttachmentNotes.push(`[Attached file: ${name}]\n${decoded}`);
    } else {
      const err = new Error(`Unsupported file type "${mimeType || "unknown"}" for "${name}". Please attach an image or text file.`);
      err.status = 400;
      throw err;
    }
  }

  const combinedText = [trimmedMessage, ...textAttachmentNotes].filter(Boolean).join("\n\n");

  if (combinedText) {
    parts.unshift({ text: combinedText });
  } else if (parts.length > 0) {
    parts.unshift({ text: "Please analyze this sports attachment and share helpful insights." });
  } else {
    const err = new Error("Please enter a sports question or attach a file.");
    err.status = 400;
    throw err;
  }

  return parts;
}

function mapFinalError(error) {
  const friendly = extractFriendlyErrorMessage(error);
  const status = Number(error?.status || error?.statusCode || 503);

  if (status === 401 || status === 403 || /api key/i.test(friendly)) {
    const authError = new Error(
      "Your Gemini API key appears invalid or unauthorized. Please check GEMINI_API_KEY in your environment variables."
    );
    authError.status = 401;
    authError.code = "API_KEY_INVALID";
    return authError;
  }

  if (status === 429 || /quota|rate limit/i.test(friendly)) {
    const rateError = new Error("Gemini API is temporarily busy. Please wait a few seconds and try again.");
    rateError.status = 429;
    rateError.code = "RATE_LIMITED";
    return rateError;
  }

  if (status === 503 || /high demand|unavailable|overloaded/i.test(friendly)) {
    const busyError = new Error("Gemini models are experiencing temporary high demand. Please send your message again in a moment.");
    busyError.status = 503;
    busyError.code = "MODEL_BUSY";
    return busyError;
  }

  const wrapped = new Error(friendly);
  wrapped.status = status >= 400 && status < 600 ? status : 500;
  wrapped.code = error?.code || "GEMINI_ERROR";
  return wrapped;
}

function prepareRequest({ message, history = [], attachments = [] }, apiKeyOverride) {
  const apiKey = apiKeyOverride ?? getApiKey();
  if (!apiKey) {
    const err = new Error(
      "Gemini API key is not configured yet. Set GEMINI_API_KEY in your .env file or deployment environment variables."
    );
    err.status = 503;
    err.code = "API_KEY_MISSING";
    throw err;
  }

  const candidateModels = getCandidateModels(getModel());
  const sanitizedHistory = sanitizeHistory(history);
  const userParts = buildUserParts(message, attachments);
  const contents = [...sanitizedHistory, { role: "user", parts: userParts }];
  const config = {
    systemInstruction: SPORTIFY_SYSTEM_INSTRUCTION,
    temperature: 0.7,
    maxOutputTokens: 700,
  };

  return { apiKey, candidateModels, contents, config };
}

export async function generateSportifyReply(
  { message, history = [], attachments = [] },
  {
    apiKeyOverride,
    timeoutMs = FIRST_CHUNK_TIMEOUT_MS,
    clientFactory = getDefaultClient,
  } = {}
) {
  const { apiKey, candidateModels, contents, config } = prepareRequest(
    { message, history, attachments },
    apiKeyOverride
  );
  const ai = clientFactory(apiKey);
  let lastError = null;

  for (const model of candidateModels) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({ model, contents, config }),
        timeoutMs
      );

      const reply = (response?.text || "").trim();
      if (!reply) {
        const emptyErr = new Error("Sportify AI received an empty response. Please try rephrasing your question.");
        emptyErr.status = 502;
        lastError = emptyErr;
        continue;
      }

      return { reply, model };
    } catch (error) {
      lastError = error;
      const mapped = mapFinalError(error);
      if (mapped.code === "API_KEY_INVALID") {
        throw mapped;
      }
      if (isRetryableModelError(error)) {
        continue;
      }
      throw mapped;
    }
  }

  throw mapFinalError(lastError);
}

export async function streamSportifyReply(
  { message, history = [], attachments = [] },
  {
    onChunk,
    apiKeyOverride,
    timeoutMs = FIRST_CHUNK_TIMEOUT_MS,
    clientFactory = getDefaultClient,
  } = {}
) {
  const { apiKey, candidateModels, contents, config } = prepareRequest(
    { message, history, attachments },
    apiKeyOverride
  );
  const ai = clientFactory(apiKey);
  let lastError = null;

  for (const model of candidateModels) {
    let emitted = false;
    try {
      const stream = ai.models.generateContentStream
        ? await withTimeout(
            ai.models.generateContentStream({ model, contents, config }),
            timeoutMs
          )
        : null;

      if (!stream) {
        const result = await withTimeout(
          ai.models.generateContent({ model, contents, config }),
          timeoutMs
        );
        const text = (result?.text || "").trim();
        if (!text) continue;
        onChunk?.(text);
        return { reply: text, model };
      }

      const iterator = stream[Symbol.asyncIterator]();
      let fullReply = "";

      while (true) {
        const nextPromise = iterator.next();
        const step = emitted ? await nextPromise : await withTimeout(nextPromise, timeoutMs);
        if (step.done) break;

        const piece = step.value?.text || "";
        if (piece) {
          emitted = true;
          fullReply += piece;
          onChunk?.(piece);
        }
      }

      const trimmed = fullReply.trim();
      if (!trimmed) {
        const emptyErr = new Error("Sportify AI received an empty response. Please try rephrasing your question.");
        emptyErr.status = 502;
        lastError = emptyErr;
        continue;
      }

      return { reply: trimmed, model };
    } catch (error) {
      lastError = error;
      const mapped = mapFinalError(error);
      if (mapped.code === "API_KEY_INVALID" || emitted) {
        throw mapped;
      }
      if (isRetryableModelError(error)) {
        continue;
      }
      throw mapped;
    }
  }

  throw mapFinalError(lastError);
}

export function getHealthStatus() {
  return {
    ok: true,
    service: "Sportify AI",
    configured: Boolean(getApiKey()),
    model: getModel(),
  };
}

export async function executeChatRequest(rawBody, replyFn = generateSportifyReply) {
  try {
    const body = typeof rawBody === "string" ? JSON.parse(rawBody || "{}") : rawBody || {};
    const { message = "", history = [], attachments = [] } = body;
    const result = await replyFn({ message, history, attachments });
    return { status: 200, body: result };
  } catch (error) {
    const status = Number.isInteger(error?.status) ? error.status : 500;
    return {
      status,
      body: {
        error: error?.message || "Something went wrong while talking to Sportify AI.",
        code: error?.code || "CHAT_ERROR",
      },
    };
  }
}

export async function handleChatHttpRequest(
  rawBody,
  res,
  { replyFn = generateSportifyReply, streamFn = streamSportifyReply } = {}
) {
  let body;
  try {
    body = typeof rawBody === "string" ? JSON.parse(rawBody || "{}") : rawBody || {};
  } catch {
    return res.status(400).json({ error: "Invalid JSON request body.", code: "INVALID_JSON" });
  }

  if (body.stream) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    try {
      const result = await streamFn(
        {
          message: body.message || "",
          history: body.history || [],
          attachments: body.attachments || [],
        },
        {
          onChunk: (chunk) => {
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          },
        }
      );
      res.write(`data: ${JSON.stringify({ done: true, model: result.model })}\n\n`);
      return res.end();
    } catch (error) {
      res.write(
        `data: ${JSON.stringify({
          error: error?.message || "Something went wrong while talking to Sportify AI.",
          code: error?.code || "CHAT_ERROR",
        })}\n\n`
      );
      return res.end();
    }
  }

  const { status, body: payload } = await executeChatRequest(body, replyFn);
  return res.status(status).json(payload);
}
