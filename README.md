# Sportify AI

A modern, minimal AI Sports Chatbot powered by Google Gemini, featuring a soft glassmorphic white-and-pastel UI, voice input & voice mode, multimodal file/image attachments, and persistent conversation history.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file from `.env.example` and add your Gemini API key:
   ```env
   PORT=3001
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

3. Start both the Express Gemini backend and Vite frontend:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

## Scripts

- `npm run dev` — Starts Express API server (`:3001`) and Vite dev server (`:5173`)
- `npm run build` — Builds the production frontend into `dist/`
- `npm start` — Runs the production Express server serving both `/api/*` and `dist/`
- `npm test` — Runs backend unit and API route tests

## Deployment

### Vercel
- Included serverless routes (`api/health.js`, `api/chat.js`) and `vercel.json` work automatically with Vercel's Vite build.
- Add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-3.5-flash-lite`) under **Project Settings → Environment Variables**, then redeploy.

### Render / Railway / Node Hosting
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- Add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-3.5-flash-lite`) in your service **Environment Variables**.
