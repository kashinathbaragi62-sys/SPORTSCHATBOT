import { GoogleGenAI } from "@google/genai";

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const MAX_HISTORY_ITEMS = 20;
const MAX_ATTACHMENTS = 4;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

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

export const SPORTIFY_SYSTEM_INSTRUCTION = `You are Sportify AI, a friendly, enthusiastic, and highly knowledgeable AI sports companion.

Your specialty covers the entire world of sports, including:
- Cricket (Test, ODI, T20I, ICC tournaments) & IPL
- Football / Soccer (FIFA World Cup, UEFA Champions League, Premier League, La Liga, etc.)
- Basketball (NBA, WNBA, FIBA, EuroLeague)
- Tennis (Grand Slams, ATP, WTA)
- Badminton (BWF World Championships, All England, Thomas & Uber Cup)
- The Olympics & Paralympics (Summer & Winter records, medal history, events)
- Sports players, teams, rivalries, coaching tactics, and biographies
- Match statistics, career milestones, and official sports records
- Official rules, scoring systems, fouls, and tournament formats/regulations

Style & Guidelines:
- Be warm, welcoming, clear, and conversational—like a sharp sports analyst chatting with a fellow fan.
- Format responses cleanly using Markdown: use short paragraphs, scannable bullet points, bold labels for key figures/records, and concise Markdown tables when comparing players, teams, or match stats.
- Stay accurate and honest: never fabricate live scores, match results, or unverified statistics. If a user asks for real-time in-progress match scores or events beyond your available data, clearly state that you don't have a live scoreboard feed connected right now and offer context, schedules, head-to-head history, or records instead.
- If a user uploads a sports image (scoreboard, lineup, formation, equipment, or stat sheet), analyze it directly and thoughtfully.
- Keep responses focused on sports; if a prompt is unrelated to sports, gently steer back or answer briefly with a friendly sports-companion tone.`;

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

export async function generateSportifyReply(
  { message, history = [], attachments = [] },
  {
    apiKeyOverride,
    timeoutMs = 12000,
    clientFactory = (apiKey) => new GoogleGenAI({ apiKey }),
  } = {}
) {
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

  const contents = [
    ...sanitizedHistory,
    { role: "user", parts: userParts },
  ];

  const ai = clientFactory(apiKey);
  let lastError = null;

  for (const model of candidateModels) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: SPORTIFY_SYSTEM_INSTRUCTION,
            temperature: 0.7,
          },
        }),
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
      const friendly = extractFriendlyErrorMessage(error);
      const status = Number(error?.status || error?.statusCode || 500);

      if (status === 401 || status === 403 || /api key/i.test(friendly)) {
        const authError = new Error(
          "Your Gemini API key appears invalid or unauthorized. Please check GEMINI_API_KEY in your environment variables."
        );
        authError.status = 401;
        authError.code = "API_KEY_INVALID";
        throw authError;
      }

      if (isRetryableModelError(error)) {
        continue;
      }

      const nonRetryable = new Error(friendly);
      nonRetryable.status = status >= 400 && status < 600 ? status : 500;
      nonRetryable.code = error?.code || "GEMINI_ERROR";
      throw nonRetryable;
    }
  }

  const finalFriendly = extractFriendlyErrorMessage(lastError);
  const finalStatus = Number(lastError?.status || lastError?.statusCode || 503);

  if (finalStatus === 429 || /quota|rate limit/i.test(finalFriendly)) {
    const rateError = new Error("Gemini API is temporarily busy. Please wait a few seconds and try again.");
    rateError.status = 429;
    rateError.code = "RATE_LIMITED";
    throw rateError;
  }

  if (finalStatus === 503 || /high demand|unavailable|overloaded/i.test(finalFriendly)) {
    const busyError = new Error("Gemini models are experiencing temporary high demand. Please send your message again in a moment.");
    busyError.status = 503;
    busyError.code = "MODEL_BUSY";
    throw busyError;
  }

  const wrapped = new Error(finalFriendly);
  wrapped.status = finalStatus >= 400 && finalStatus < 600 ? finalStatus : 500;
  wrapped.code = lastError?.code || "GEMINI_ERROR";
  throw wrapped;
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
