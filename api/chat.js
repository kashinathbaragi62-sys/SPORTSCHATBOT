import { executeChatRequest, generateSportifyReply } from "../server/gemini.js";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "12mb",
    },
  },
};

export function createChatHandler(replyFn = generateSportifyReply) {
  return async function handler(req, res) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method not allowed", code: "METHOD_NOT_ALLOWED" });
    }

    const { status, body } = await executeChatRequest(req.body, replyFn);
    return res.status(status).json(body);
  };
}

export default createChatHandler();
