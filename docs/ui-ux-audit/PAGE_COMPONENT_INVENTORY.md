# AI Career Assistant — Page, Route, Feature & Component Inventory

**Audit Mode:** Read-Only Architecture & UI/UX Inspection  
**Audit Date:** December 5, 2026  
**Repository Snapshot:** Unmodified source tree inspected at `/src`, `/server`, `/index.html`, `/package.json`

---

## 1. Verified Technology Stack (Correction to Initial Brief)

The initial audit brief assumed Next.js, Clerk Authentication, and Prisma ORM. Direct verification against `/package.json`, `/vite.config.ts`, `/server.ts`, and `/src/` confirms the **actual production stack** is:

| Layer | Assumed in Brief | Actual Verified Implementation | Verified Source |
|---|---|---|---|
| **Framework & Bundler** | Next.js (App/Pages Router) | React `^19.0.1` + Vite `^8.3.0` Single-Page Application (SPA) | `/package.json`, `/vite.config.ts` |
| **Routing** | Next.js Router | **No URL router installed** — pure React `useState<WorkspaceRoute>` inside `App.tsx` | `/src/App.tsx:63` |
| **Language** | TypeScript | TypeScript `^7.0.2` (strict client + server types) | `/package.json`, `/tsconfig.json` |
| **Authentication** | Clerk Authentication | Firebase Authentication (`firebase` `^13.4.0` Google Popup + `firebase-admin` `^14.5.1` Bearer JWT verification) | `/src/context/AuthContext.tsx`, `/server/middleware/auth.ts` |
| **Database & ORM** | PostgreSQL + Prisma ORM | PostgreSQL (`pg` `^8.23.1`) + **Drizzle ORM** (`drizzle-orm` `^0.45.4`, `drizzle-kit` `^0.31.10`) | `/package.json`, `/src/db/schema.ts` |
| **Backend Server** | Next.js API Routes | Express `^4.21.2` (`server.ts` mounting Vite middleware in dev, static `dist/` in prod) | `/server.ts`, `/server/routes/api.ts` |
| **Styling System** | Tailwind CSS | Tailwind CSS `^4.3.3` (`@tailwindcss/vite`, class-based `@custom-variant dark (&:where(.dark, .dark *));`) | `/src/index.css`, `/vite.config.ts` |
| **Icons** | Unspecified | `lucide-react` `^0.546.0` | `/package.json` |
| **Animation** | Unspecified | `motion` `^12.23.24` installed in `package.json` **but unused anywhere in `src/`** (pure CSS transitions only) | `/package.json`, grep across `/src` |
| **UI Component Library** | Unspecified | None (100% hand-coded Tailwind JSX primitives; no Radix UI, Headless UI, or shadcn/ui) | `/package.json`, `/src/components/` |
| **Fonts** | Unspecified | Google Fonts: `Plus Jakarta Sans` (display), `DM Sans` (body), `JetBrains Mono` (monospace) | `/index.html`, `/src/index.css` |
| **AI & Document Tools** | Unspecified | `@google/genai` `^3.6.1`, `pdfkit` `^0.21.0`, `unpdf` `^2.2.3`, `mammoth` `^1.13.0`, `zod` `^4.6.7` | `/package.json` |

---

## 2. Complete Route & View Inventory

Because the application does **not** use Next.js App Router, Pages Router, or React Router, **all 11 UI views share a single browser URL (`/`)**, with an optional query parameter (`/?autostart=1`) that auto-enters the client-side Interactive Preview sandbox.

### 2.1 Frontend Routes & Logical Views (11 Discovered)

| # | Route / Logical View ID | Actual Browser URL | Access Type | Component | Navigation Entry | Inspection Status | Evidence |
|---|---|---|---|---|---|---|---|
| 1 | `landing` (Public Home) | `/` | Public | `LandingPage` (`/src/components/LandingPage.tsx`) | Default unauthenticated route; `"Exit Preview"` / `"Sign Out"` destination | **VERIFIED** (Desktop, Tablet, Mobile; Light & Dark) | `landing-light-1440.png`, `landing-dark-1440.png`, `landing-light-375.png` |
| 2 | `dashboard` | `/` (state: `route='dashboard'`) | Protected / Preview Sandbox (`/?autostart=1`) | `DashboardView` (`/src/components/DashboardView.tsx`) | Sidebar `Overview > Dashboard`; default post-auth view | **VERIFIED** (All 6 viewports; Light & Dark) | `dashboard-light-1440.png`, `dashboard-dark-1440.png`, `dashboard-light-375.png`, `dashboard-light-768.png` |
| 3 | `profile` | `/` (state: `route='profile'`) | Protected / Preview Sandbox | `ProfileView` (`/src/components/ProfileView.tsx`) | Sidebar `Overview > Profile` | **VERIFIED** (Desktop & 390px Mobile; Light & Dark; Edit tested in Preview) | `profile-light-1440.png`, `profile-mobile-390.png` |
| 4 | `resume-builder` | `/` (state: `route='resume-builder'`) | Protected / Preview Sandbox | `ResumeBuilderView` (`/src/components/ResumeBuilderView.tsx`) | Sidebar `Resumes > Resume Builder`; Dashboard CTA | **VERIFIED** (Desktop; Light & Dark) | `resume-builder-dark-1440.png` |
| 5 | `resume-upload` | `/` (state: `route='resume-upload'`) | Protected / Preview Sandbox | `ResumeUploadView` (`/src/components/ResumeUploadView.tsx`) | Sidebar `Resumes > Resume Upload`; Dashboard CTA | **VERIFIED** (Desktop; Light; file upload backend persistence NOT TESTED) | `resume-upload-light-1440.png` |
| 6 | `resume-analysis` | `/` (state: `route='resume-analysis'`) | Protected / Preview Sandbox | `ResumeAnalysisView` (`/src/components/ResumeAnalysisView.tsx`) | Sidebar `Resumes > Resume Analysis`; Builder CTA; Dashboard KPI click | **VERIFIED** (Desktop; Light; Re-Run Analysis tested twice) | `resume-analysis-light-1440.png` |
| 7 | `skill-gap` | `/` (state: `route='skill-gap'`) | Protected / Preview Sandbox | `SkillGapView` (`/src/components/SkillGapView.tsx`) | Sidebar `Growth Plan > Skill Gap`; Analysis CTA | **VERIFIED** (Desktop; Light) | `skill-gap-light-1440.png` |
| 8 | `roadmap` | `/` (state: `route='roadmap'`) | Protected / Preview Sandbox | `RoadmapView` (`/src/components/RoadmapView.tsx`) | Sidebar `Growth Plan > Roadmap`; Dashboard banner CTA | **VERIFIED** (Desktop; Light & Dark) | `roadmap-dark-1440.png` |
| 9 | `career-guide` | `/` (state: `route='career-guide'`) | Protected / Preview Sandbox | `CareerGuideView` (`/src/components/CareerGuideView.tsx`) | Sidebar `Growth Plan > AI Career Guide`; Roadmap CTA | **VERIFIED** (Desktop; Light; live Gemini chat response NOT TESTED without live auth) | `career-guide-light-1440.png` |
| 10 | `companies` | `/` (state: `route='companies'`) | Protected / Preview Sandbox | `CompaniesView` (`mode="matches"`) | Sidebar `Opportunities > Company Suggestions`; Dashboard KPI click | **VERIFIED** (Desktop; Light) | `companies-light-1440.png` |
| 11 | `company-directory` | `/` (state: `route='company-directory'`) | Protected / Preview Sandbox | `CompaniesView` (`mode="directory"`) | Sidebar `Opportunities > Company Directory`; Suggestions CTA | **VERIFIED** (Desktop, 390px Mobile; Light & Dark incl. Add Company Modal) | `company-directory-light-1440.png`, `company-directory-mobile-390.png`, `add-company-modal-dark-1440.png` |

### 2.2 Dedicated Routes That Do NOT Exist (Verified Absent)

| Expected Route Category | Status in Codebase | Verification |
|---|---|---|
| `/sign-in`, `/sign-up`, `/auth/*` | **Does NOT exist** — Google OAuth popup is triggered directly via button click on `LandingPage` or `WorkspaceShell` (`AuthContext.signInWithGoogle()`). | **VERIFIED** (`/src/context/AuthContext.tsx:66–90`, `/src/App.tsx`) |
| `/settings` | **Does NOT exist** — only Theme toggle exists (in header/sidebar) and Career Profile fields live under `profile`. No account deletion, notification preferences, or session management page. | **VERIFIED** (`/src/components/WorkspaceShell.tsx`, `/src/App.tsx`) |
| Dynamic routes (`/resumes/:id`, `/companies/:id`) | **Does NOT exist** — active resume selection is stored in component state (`selectedResumeId`). | **VERIFIED** (`/src/App.tsx`) |
| 404 / Not Found UI page | **Does NOT exist** on frontend — unknown frontend URLs fall back to `index.html` (rendering `/` in prod) or Vite SPA fallback; only `/api/*` returns JSON `404`. | **VERIFIED** (`/server.ts:36–71`) |
| React Error Boundary / Error Page | **Does NOT exist** — no `ErrorBoundary` component exists anywhere in `/src/`. | **VERIFIED** (grep across `/src/`) |

### 2.3 Backend API Endpoints Discovered (Read-Only Inspection)

| Endpoint | Method(s) | Auth Required | Purpose | Inspection Status |
|---|---|---|---|---|
| `/api/health` | `GET` | Public | Server & DB health check (`HTTP 200` verified live) | **VERIFIED** |
| `/api/me/context` | `GET` | Firebase Bearer JWT | Hydrates unified user context (`HTTP 401` verified unauthenticated) | **VERIFIED** (401 guard) / **NOT TESTED** (live authenticated payload) |
| `/api/auth/sync` | `POST` | Firebase Bearer JWT | Upserts user & profile record on sign-in | **PARTIALLY VERIFIED** (code review only) |
| `/api/profile` | `PUT` | Firebase Bearer JWT | Saves career profile edits to PostgreSQL | **PARTIALLY VERIFIED** (code review; Preview tested locally) |
| `/api/resumes`, `/api/resumes/*` | `GET`, `POST`, `PUT`, `DELETE` | Firebase Bearer JWT | Resume CRUD, upload parsing, PDF export, ATS analysis | **PARTIALLY VERIFIED** (code review only) |
| `/api/skill-gap/*`, `/api/roadmap/*`, `/api/career-guide/*`, `/api/companies/*` | `GET`, `POST`, `PUT`, `DELETE` | Firebase Bearer JWT | Skill gap, roadmap milestones, AI chat, company directory/custom companies | **PARTIALLY VERIFIED** (code review only) |

---

## 3. Complete Component Inventory (All 16 Components + 2 Context Providers)

| # | Component Name | File Path | Purpose | Used On Pages | Reusable? | Variants / Modes? | Light Theme | Dark Theme | Responsive Behaviour | Inspection Status |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `ThemeProvider` / `useTheme` | `/src/context/ThemeContext.tsx` | Manages Light/Dark state, `localStorage` (`ai-career-assistant-theme`), `html.dark` class, `color-scheme` | Global (`/src/main.tsx`) | Yes (Context) | `'light' \| 'dark'` (no `'system'` option) | Yes | Yes | N/A | **VERIFIED** (DOM + reload persistence) |
| 2 | `AuthProvider` / `useAuth` | `/src/context/AuthContext.tsx` | Wraps Firebase Auth (`onAuthStateChanged`, `signInWithPopup`, `signOut`) and profile sync | Global (`/src/main.tsx`) | Yes (Context) | Authenticated vs Unauthenticated | N/A | N/A | N/A | **PARTIALLY VERIFIED** (unauthenticated state & error code paths verified; live Google OAuth NOT TESTED) |
| 3 | `ThemeToggle` | `/src/components/ThemeToggle.tsx` | Switches between Light and Dark themes | `LandingPage`, `WorkspaceShell` (twice on desktop) | Yes | `variant="icon" \| "segmented"` | Yes | Yes | `icon` in header, `segmented` in sidebar & landing hero | **VERIFIED** (Light/Dark toggle & persistence) |
| 4 | `WorkspaceShell` | `/src/components/WorkspaceShell.tsx` | Authenticated/Preview shell: fixed 240px desktop sidebar, sticky top header, mobile drawer, preview banner | All 10 workspace views | Yes (Layout) | Preview mode vs Signed-in mode; Desktop sidebar vs Mobile drawer | Yes | Yes | Drawer `<1024px`, fixed sidebar `>=1024px`; drawer lacks `role="dialog"` & `Escape` close | **VERIFIED** (375, 390, 768, 1366, 1440, 1920px) |
| 5 | `LandingPage` | `/src/components/LandingPage.tsx` | Public marketing landing page (header, hero, metrics bar, 3-step workflow, feature grid, footer) | `/` (Landing) | No (Page) | Single layout | Yes | Yes | Mostly responsive; **3px horizontal overflow at `768px`** (`sw:771 > iw:768`) | **VERIFIED** (All 6 viewports; Light & Dark) |
| 6 | `DashboardView` | `/src/components/DashboardView.tsx` | Workspace home: welcome header, quick actions, Next Best Action banner, 4 KPI cards, inline ATS trend chart, Up Next milestones, Skill Readiness, Matched Companies | `dashboard` | No (Page) | Empty vs Populated states | Yes (mixed `stone`/`slate`, inconsistent blue border on card 1) | Yes | Stacks cleanly; mobile action buttons form jagged left-aligned stack | **VERIFIED** (All 6 viewports; Light & Dark) |
| 7 | `ProfileView` | `/src/components/ProfileView.tsx` | Career profile editor (Full Name, read-only Email, Target Role, Phone, LinkedIn, GitHub, Skills, Education, Experience) | `profile` | No (Page) | Single form | Yes | Yes | Stacks cleanly at `390px`; awkward left-aligned `max-w-3xl` void at `1440px+` | **VERIFIED** (1440px & 390px; Light; edit tested) |
| 8 | `ResumeBuilderView` | `/src/components/ResumeBuilderView.tsx` | 7-section structured resume form + layout picker + live preview sheet + AI section rewrite + ATS PDF export | `resume-builder` | No (Page) | Edit vs Blank; 10 templates | Yes | Yes (white paper sheet sits starkly on dark slate) | 2-col split on `xl`, stacks below; header action buttons wrap awkwardly on `1440px` | **VERIFIED** (1440px Light & Dark) |
| 9 | `ResumeLayoutPicker` | `/src/components/ResumeLayoutPicker.tsx` | 10-card visual miniature layout selector for ATS-safe resume templates | `ResumeBuilderView` | Partially (single consumer) | 10 template previews (`01`–`10`) | Yes | Yes | 5-col desktop grid, collapses to 2-col on mobile | **VERIFIED** (`resume-builder-dark-1440.png`) |
| 10 | `ResumePreviewSheet` | `/src/components/ResumePreviewSheet.tsx` | Live styled HTML resume preview matching PDF layout selection | `ResumeBuilderView` | Partially (single consumer) | 10 template themes | Yes (always paper-white document) | Paper remains white (intentional document preview) | Scales inside right pane | **VERIFIED** (`resume-builder-dark-1440.png`) |
| 11 | `ResumeUploadView` | `/src/components/ResumeUploadView.tsx` | Drag-and-drop PDF/DOCX uploader + saved resume library list (set active / delete / analyze) | `resume-upload` | No (Page) | Idle, Dragging, Uploading, Library list | Yes | Yes | Single column cards, adapts cleanly | **VERIFIED** (Desktop UI; real file upload NOT TESTED) |
| 12 | `ResumeAnalysisView` | `/src/components/ResumeAnalysisView.tsx` | Deterministic (65%) + AI rubric (35%) ATS report, JD paste box, section breakdown, Before/After rewrites, Weak Sections, missing keyword insertion, PDF report | `resume-analysis` | No (Page) | Role-Based vs Job Description mode; Inline edit mode | Yes | Yes | Header actions wrap awkwardly; competes with 2 primary button colors | **VERIFIED** (Desktop Light; Re-Run Analysis tested) |
| 13 | `InlineResumeQuickEditor` | `/src/components/InlineResumeQuickEditor.tsx` | Inline resume section editor launched directly from Weak Sections in `ResumeAnalysisView` (Summary, Skills, Experience, Projects, Education) | `ResumeAnalysisView` | Partially (single consumer) | 5 section tabs | Yes | Yes | Compact drawer/panel; code review found unassociated `<label>` tags | **PARTIALLY VERIFIED** (code-inspected; section tabs verified in prior code) |
| 14 | `AtsScoreTrendCard` | `/src/components/AtsScoreTrendCard.tsx` | Standalone SVG trend line chart + interactive point tooltips for ATS score history | `ResumeAnalysisView` (**duplicated separately** inside `DashboardView`) | Intended reusable, **duplicated** | Empty vs Trend line | Yes | Yes | Fluid SVG width | **PARTIALLY VERIFIED** (code + runtime desync verified) |
| 15 | `SkillGapView` | `/src/components/SkillGapView.tsx` | Target role selector, readiness percentage meter, matched vs missing skills breakdown, recommended project ideas | `skill-gap` | No (Page) | Target role selector | Yes | Yes | 2-col skill grid collapses on mobile | **VERIFIED** (`skill-gap-light-1440.png`) |
| 16 | `RoadmapView` | `/src/components/RoadmapView.tsx` | Role track switcher (6 tracks), circular progress ring, Recommended Next Focus card, Phase filters, Journey Path vs Sprint Board views | `roadmap` | No (Page) | `Journey Path` vs `Sprint Board` view modes; 6 tracks | Yes | Yes (uses white primary CTA in dark mode, unlike blue CTAs elsewhere) | 3-col track grid collapses cleanly | **VERIFIED** (`roadmap-dark-1440.png`) |
| 17 | `CareerGuideView` | `/src/components/CareerGuideView.tsx` | Context-aware career Q&A chat interface with Clear History control | `career-guide` | No (Page) | Chat stream | Yes | Yes | Fixed container height clips chat composer at bottom of `1440×900` viewport | **VERIFIED** (`career-guide-light-1440.png`; live Gemini reply NOT TESTED) |
| 18 | `CompaniesView` | `/src/components/CompaniesView.tsx` | Dual-mode component: AI-matched Company Suggestions cards (`mode="matches"`) and searchable/filterable Verified Company Directory table + Add Target Company modal (`mode="directory"`) | `companies`, `company-directory` | Yes (Dual-mode) | `mode="matches" \| "directory"` + Modal | Yes | Yes | **Directory table clips text on `390px` mobile**; **24 targets `<24px`**; Modal fails a11y (`role`, `Escape`, 5 unassociated labels) | **VERIFIED** (`companies-light-1440.png`, `company-directory-light-1440.png`, `company-directory-mobile-390.png`, `add-company-modal-dark-1440.png`) |

---

## 4. Feature Implementation Status Matrix

| Feature Area | Implementation Status | Details & Evidence |
|---|---|---|
| **Public Landing Page & Interactive Preview Sandbox** | **Fully Implemented** | Complete landing page with Google Sign-In CTA and client-only Preview Mode (`/?autostart=1`). |
| **Light & Dark Theme System** | **Fully Implemented** | Tailwind v4 class-based dark mode with `localStorage` persistence; no `System` option; duplicated desktop toggle in `WorkspaceShell`. |
| **Firebase Google Authentication** | **Implemented (Runtime NOT TESTED)** | Google OAuth popup + Express JWT middleware (`401` verified on `/api/me/context`); no email/password, no dedicated Sign-In/Sign-Up pages. |
| **Career Dashboard** | **Partially Broken (Data Desync)** | KPIs, milestones, skill readiness, and company cards render, **but** ATS Score Progression Trend is hardcoded to read `context.analysisHistory` which is unsynced in `App.tsx`, leaving it permanently stuck at `"0 analyses recorded"` even after running multiple analyses. |
| **Career Profile Management** | **Fully Implemented (UX Gaps)** | Editable form saves locally in Preview and via `PUT /api/profile` when signed in; lacks Cancel/Reset, dirty-state protection, and client-side field validation. |
| **Structured Resume Builder & 10 ATS Layouts** | **Fully Implemented** | 7 structured sections, 10 template previews, live sheet preview, PDF export; profile edits do not propagate to an already-loaded draft's personal header. |
| **Resume Upload (PDF/DOCX)** | **Implemented (Backend Upload NOT TESTED)** | Drag-and-drop UI + server-side `unpdf`/`mammoth` parsing endpoints exist; unverified live without authenticated session. |
| **Resume Analysis & Inline Quick-Apply** | **Fully Implemented** | Deterministic (65%) + AI rubric (35%) scoring, Before/After one-click rewrites, Weak Sections inline editor (`summary`, `skills`, `experience`, `projects`, `education`), missing keyword insertion. |
| **Skill Gap Analysis** | **Fully Implemented** | Target role selection, matched/missing skill chips, role readiness score, project recommendations. |
| **Interactive Career Roadmap** | **Fully Implemented** | 6 role tracks, circular progress gauge, phase filters, Journey Path & Sprint Board views, instant milestone status toggling. |
| **AI Career Guide Chat** | **Implemented (Live LLM Reply NOT TESTED)** | Context-linked chat UI and Express `/api/career-guide` route exist; preview greeting renders, live Gemini responses require authenticated backend call. |
| **Company Suggestions & Directory** | **Partially Implemented (Quality/UX Gaps)** | Verified directory & custom company modal exist; however, Suggestions renders identical `"50% Match"` scores and boilerplate text even for mismatched industries (e.g., Apollo Hospitals Healthcare roles for a Full-Stack Software Engineer), and directory delete/add lacks toast confirmation. |
| **Mock Interview Module** | **Intentionally Removed** | Removed in prior user request; confirmed absent from navigation, routes, and components. |
| **URL Routing & Deep Linking** | **Not Implemented** | Zero URL routing (`/` for all views); browser Back button exits the application entirely (`about:blank`). |
| **Global Toast / Notification System** | **Not Implemented** | Ad-hoc inline messages only; several actions (Add/Delete Company, Milestone toggle) have no confirmation toast. |
| **Settings / Account Management Page** | **Not Implemented** | No `/settings` route or account management controls. |
| **Onboarding Flow / Product Tour** | **Not Implemented** | First-time users land directly on dense Dashboard with no guided setup checklist. |
| **Error Boundaries & 404 Page** | **Not Implemented** | No React `ErrorBoundary` or frontend fallback view. |
