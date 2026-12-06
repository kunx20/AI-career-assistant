# AI Career Assistant

An interconnected full-stack Career Operating System that unifies resume building, hybrid ATS scoring, skill-gap mapping, interactive career roadmaps, AI mock interviews, verified company matching, and downloadable career reports in a single workspace.

## Key Features

- **10 ATS-Safe Resume Layouts & PDF Export:** Live styled preview with instant single-column, linear-reading-order PDF generation.
- **Smart Resume Upload & OCR Fallback:** Supports PDF and DOCX uploads with magic-byte + MIME verification, a 5 MiB in-memory limit, and multimodal OCR fallback for scanned/image-only PDFs.
- **Hybrid ATS Analyzer & JD Matching:** Combines deterministic code rules (65%) with structured AI rubric evaluation (35%), optional Job Description keyword matching, and an ATS score history trend chart.
- **Interactive Career Roadmap:** Phase-wise learning milestones, progress tracking, readiness scoring, and milestone carryover on regeneration—all percentages computed strictly in code.
- **Context-Aware AI Career Guide:** Grounded in the user's unified career context, bounded to resume and target-domain topics, and protected against prompt-injection attempts.
- **AI Mock Interview Simulator:** Role- and resume-tailored interview questions with structured answer evaluation and scorecards.
- **Target Company Directory & Role Match:** Curated company directory plus user-scoped custom target companies with deterministic role-match percentages.
- **Comprehensive Career Report PDF:** One-click downloadable PDF summarizing ATS breakdown, score trends, skill gaps, roadmap progress, mock interviews, and company matches.

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons |
| **Backend** | Node.js, Express 4, Multer, Zod, express-rate-limit |
| **Database** | MongoDB (Atlas) with PostgreSQL / Drizzle ORM support (`DB_PROVIDER` flag) |
| **Authentication** | Firebase Authentication (Google Sign-In) + Firebase Admin SDK |
| **AI Gateway** | Google Gemini (Primary) + Groq `llama-3.3-70b-versatile` (Automatic Failover) |
| **PDF & Docs** | `pdfkit`, `unpdf`, `mammoth` |
| **Testing** | Node.js built-in test runner (`node:test` via `tsx`) — 102/102 passing tests |

## Security & Reliability

- Strict server-side Firebase ID token verification and per-user data ownership scoping across all protected API routes.
- Per-user rate limiting on AI and upload endpoints.
- Untrusted-data delimiter wrapping and sanitization for Job Descriptions, resumes, and chat history.
- Structured JSON logging with automatic redaction of tokens, passwords, cookies, and API keys.
- Automatic AI provider failover (Gemini to Groq) with strict Zod output validation and bounded timeouts.

## Local Setup

### 1. Clone & Install

```bash
git clone [https://github.com/kunx20/AI-career-assistant.git](https://github.com/kunx20/AI-career-assistant.git)
cd AI-career-assistant
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Key variables:
- `GEMINI_API_KEY` — Primary AI provider key
- `GROQ_API_KEY` — Automatic failover AI provider key
- `DB_PROVIDER` — `mongodb` (default primary) or `postgres`
- `MONGODB_URI` & `MONGODB_DB_NAME` — MongoDB Atlas connection details
- `DISABLE_HMR` — Set to `true` in hosted production environments
- `GOOGLE_APPLICATION_CREDENTIALS` — Path to Firebase Admin service account JSON (for non-GCP hosts)

### 3. Run Locally

```bash
# Start development server
npm run dev

# Run automated test suite
npm test

# Typecheck and build for production
npx tsc --noEmit
npm run build
npm start
```

## Deployment (Frontend on Vercel + Backend on Render)

### Backend (Render Web Service)
1. Connect this GitHub repository as a **Web Service** on Render (`Node` runtime).
2. Set **Build Command** to `npm install && npm run build` and **Start Command** to `npm start`.
3. Add all required server environment variables from `.env.example` (`NODE_ENV=production`, `DISABLE_HMR=true`, `DB_PROVIDER`, `MONGODB_URI`, `MONGODB_DB_NAME`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `APP_URL`).
4. Upload the Firebase Admin service account JSON under **Secret Files** (`firebase-admin.json`) and set `GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/firebase-admin.json`.

### Frontend (Vercel)
1. Import this GitHub repository into **Vercel** (`Vite` framework preset, Build Command `npm run build`, Output Directory `dist`).
2. Configure `vercel.json` rewrites to proxy `/api/*` requests to your Render backend URL and route SPA paths to `/index.html`.
3. Add your live **Vercel domain** (`your-app.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains** and to your Google Cloud API key website restrictions.
