# AI Career Assistant — Project Report

**Project Title:** AI Career Assistant (Interconnected Resume Builder, ATS Analyzer, Skill Gap Mapper, Visual Career Roadmap, AI Career Guide, Verified Company Matcher & AI Mock Interview Simulator)  
**Architecture:** Full-Stack TypeScript Web Application (React 19 + Vite 8 + Express + Drizzle ORM + Cloud SQL for PostgreSQL + Firebase Authentication + Multi-Provider AI Engine with Gemini Primary + Groq Fallback)

---

## 1. Abstract

Job seekers and students often struggle with disconnected career tools: one website for resume templates, another for ATS checking, spreadsheets for tracking skill gaps, static blog posts for learning roadmaps, unverified job boards, and separate interview prep apps. **AI Career Assistant** unifies the entire career preparation workflow inside a single, interconnected full-stack platform.

Every feature reads from a unified server-side user context (`buildUserContext(userId)`), combining the user's profile, built or uploaded resumes, hybrid ATS analysis scores (with optional Job Description JD-matching and OCR fallback for image-only PDFs), role-specific skill gaps, phase-wise roadmap progress, curated company directory records, score history trends, and interactive AI mock interviews. The system ensures high reliability by enforcing **code-computed numeric scoring and progress percentages**, **strict Zod schema validation** on all AI outputs, **zero hallucinated company records**, **10 ATS-safe resume layout templates with matching PDF export**, **interactive visual career roadmaps**, and **downloadable Career & ATS Report PDFs**.

---

## 2. Problem Statement

1. **Fragmented Career Preparation:** Users manually copy-paste resume content across disconnected resume editors, ATS checkers, and interview simulators without shared context.
2. **Unreliable AI Scoring & Hallucinations:** Purely AI-generated ATS scores fluctuate between runs, and unconstrained chatbots frequently invent fake companies, broken career links, or fabricated resume achievements.
3. **ATS-Broken Resume Exports & Scanned PDF Blindness:** Decorative multi-column PDF templates often break linear text extraction, and image-only scanned PDFs fail standard text parsers.
4. **Static Roadmaps with Low Engagement:** Plain text learning lists fail to track milestone progress, preserve completed steps on regeneration, or motivate consistent execution.

---

## 3. Objectives

- Build an end-to-end **career workflow suite** backed by a normalized **PostgreSQL schema**.
- Support **both building resumes from scratch** (with **10 selectable ATS-friendly layouts** and live preview) and **uploading existing PDF/DOCX files** with magic-byte verification, structured parsing, and **Gemini Multimodal OCR fallback** for scanned/image-only PDFs.
- Compute **stable, explainable ATS scores** using a hybrid formula (**65% deterministic code rules + 35% AI recruiter rubric**), supporting **optional Job Description (JD) keyword overlap matching** with prompt-injection defense.
- Provide **interactive Role Roadmaps** with a Role Track Explorer, Radial Progress Dial, Career Readiness Stage, Recommended Next Focus card, Connected Journey Path, and 3-column Sprint Board—with **progress percentages calculated strictly in code**.
- Deliver **verified Company Suggestions** strictly filtered against real PostgreSQL `companies` rows.
- Enable **Context-Aware AI Mock Interviews (Workflow W8)** with deterministic scoring and actionable feedback.
- Enable **one-click downloadable PDF files** for both **ATS Resumes** and comprehensive **Career & ATS Analysis Reports** including score trends and mock interview summaries.

---

## 4. System Architecture

```text
Browser (React 19 + Tailwind CSS v4 SPA)
   │
   ├── Firebase Authentication (Google Sign-In -> Verified ID Token)
   │
   ▼
Express API Server (server.ts -> /api/*)
   ├── Security Headers & Structured Logger (server/lib/logger.ts)
   ├── Auth Middleware (Firebase Admin SDK token verification + user ownership check)
   ├── Per-User Rate Limiter (20 AI POST requests per 15 min per user)
   ├── Unified Context Aggregator (server/lib/user-context.ts -> buildUserContext)
   ├── Pure Deterministic Math & Guardrails (src/lib/career-math.ts + src/lib/schemas.ts)
   ├── Multi-Provider AI Gateway (server/lib/ai.ts -> Gemini Primary + Groq Fallback + Telemetry)
   ├── Pure-Node PDF Engines
   │     ├── server/lib/pdf.ts         (10 ATS-Safe Resume Layouts)
   │     └── server/lib/report-pdf.ts  (Career & ATS Analysis Report PDF)
   └── Drizzle ORM -> Cloud SQL for PostgreSQL (Normalized Relational Tables)
```

### Interconnected Data Hub

A single server function `buildUserContext(userId)` aggregates:
- `profile` (personal info, links, target role, skills, education, experience)
- `resumes` and `latestResume` (common 7-section JSONB schema)
- `latestAnalysis` (hybrid ATS score + breakdown + JD matching + weak sections + rewrites)
- `analysisHistory` (latest 15 ATS score trend data points)
- `latestSkillGap` (existing, missing, and recommended skills for target role)
- `activeRoadmap` (ordered phase milestones + code-computed progress metrics)
- `companySuggestions` (verified matches joined with `companies`)
- `mockInterviews` (conducted mock interview scorecards and feedback)

---

## 5. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons | Responsive SaaS workspace, 10-layout live preview, interactive visual roadmaps, mock interview simulator |
| **Backend** | Node.js, Express 4, Multer, Zod, express-rate-limit | REST API, file upload validation, schema enforcement, per-user rate limiting, streaming PDF export |
| **Database** | Cloud SQL for PostgreSQL + Drizzle ORM (`pg`) | Relational tables with cascade deletes and JSONB structured fields |
| **Authentication** | Firebase Auth (Google Sign-In) + Firebase Admin SDK | Verified user sessions, token checks, strict per-user record ownership |
| **AI Engine** | `@google/genai` (Gemini Primary) + Groq (Automatic Failover) | Structured JSON generation with Zod validation, telemetry tracking, and retry protection |
| **Document Processing** | `pdfkit`, `unpdf`, `mammoth` | ATS resume PDFs (10 layouts), Career Report PDFs, PDF/DOCX text extraction, Gemini Multimodal OCR fallback |
| **Observability** | Structured JSON Logger (`server/lib/logger.ts`) + AI Telemetry | JSON log emission with secret redaction, latencies, error tracking, and `/api/health` integration |
| **Testing** | Node built-in test runner (`node:test` via `tsx`) + Playwright CLI | Automated logic tests, real PDF ATS extraction tests, browser UI verification |

---

## 6. Database Schema & Relational Integrity

All tables enforce strict user ownership (`user_id REFERENCES users(id) ON DELETE CASCADE`) ensuring complete data isolation and clean cascading teardown via `DELETE /api/me`.
- `users`: Authenticated user mapping (`firebase_uid`, `email`).
- `profiles`: Personal info, target role, experience, skills array, social links.
- `resumes`: 7-section resume content JSONB, template ID, file URL, extracted text.
- `resume_analyses`: ATS scores, AI model name, structured analysis JSONB (deterministic breakdown, missing keywords, weak sections, rewrites, JD metadata).
- `skill_gap_analyses`: Existing, missing, and recommended skills per target role.
- `roadmaps` & `roadmap_items`: Active/archived roadmaps with phase milestones and status tracking.
- `chat_messages`: AI Career Guide conversation history.
- `companies` & `company_suggestions`: Curated tech directory and verified user recommendations.
- `mock_interviews`: Conducted mock interview role, questions, answers, score, and AI feedback summary.

---

## 7. Key Features & Workflows

1. **AI-Powered Resume Analysis & Optional JD Matching:** Hybrid 65/35 scoring with optional Job Description text, sanitized against prompt injection via `<UNTRUSTED_JD_DATA>` delimiters.
2. **Scanned PDF OCR Fallback:** Automatically invokes Gemini Multimodal vision when `unpdf` extracts insufficient text from image-only PDF uploads.
3. **ATS Score Trend Tracking:** Visual SVG/Tailwind trend card displaying the history of recent ATS analysis scores over time.
4. **Context-Aware AI Mock Interview (W8):** Generates realistic interview questions tailored to target role and resume experience, evaluates candidate answers, and computes objective scorecard ratings.
5. **10 ATS-Safe Resume Layouts & PDF Export:** Live styled preview and instant single-column ATS PDF download across 10 professional layouts.
6. **Creative Interactive Career Roadmap:** Role Track Explorer, Radial Progress Dial, Career Readiness Stage, Recommended Next Focus card, Connected Journey Path, and 3-column Sprint Board.
7. **Comprehensive Career & ATS Report PDF:** Single-click downloadable PDF report compiling executive summary, ATS breakdown, skill gap, roadmap progress, score history trend, mock interview summaries, and verified company matches.

---

## 8. Security, Observability & Testing

1. **Security Headers & Secrets Protection:** Express security headers (`X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`), zero client-side API keys, strict Firebase token validation, and parameterised SQL queries.
2. **Structured Logging & Telemetry:** JSON logger with automatic secret redaction (`authorization`, `apiKey`, `token`, `password`, `secret`) and real-time telemetry tracked in `/api/health`.
3. **Automated Testing (`node:test`):** 19 comprehensive test suites validating AI failover, PDF rendering across all 10 templates, career math, OCR detection, JD sanitation, schema backward-compatibility, and roadmap carryover with 100% pass rate.
4. **UI Verification:** Fully verified on mobile (`390×844`) and desktop (`1440×900`) viewports with zero horizontal overflow and zero console errors.
