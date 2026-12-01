# [adversity]

30-second animated English-learning short-film studio built with React, Vite, Express, and Gemini API.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set `GEMINI_API_KEY` in `.env`.
3. Start the dev server (port 3000):
   ```bash
   npm run dev
   ```

## Deploying to Vercel

This project is preconfigured for Vercel (`vercel.json` + serverless Express entry at `api/index.ts`):

1. Push this repository to GitHub (or deploy directly with `vercel`).
2. Import the project in the Vercel dashboard (Framework Preset: **Vite**).
3. Add **Environment Variable** in Vercel Project Settings:
   - `GEMINI_API_KEY`: Your Google Gemini API key
4. Deploy. Static assets are built into `dist/` and `/api/*` requests are routed to `api/index.ts`.
