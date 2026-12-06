# AI Career Assistant — Audit Test Evidence & Verification Log

**Audit Mode:** Strict Read-Only Inspection (Zero source files modified)  
**Test Environment:** Local Vite + Express dev server at `http://localhost:3000`  
**Browser Engine:** Headless Chromium via `@playwright/cli` (`playwright-cli`)  
**Inspection Date:** December 5, 2026  
**Raw Machine Telemetry File:** `docs/ui-ux-audit/evidence/runtime-audit-data.json`

---

## 1. Inspection Coverage Summary

| Metric | Count / Value | Verification Status |
|---|---:|---|
| Frontend Logical Views Discovered | 11 (`landing` + 10 workspace views) | **VERIFIED** |
| Frontend Views Opened & Inspected in Real Browser | 11 / 11 (100%) | **VERIFIED** |
| UI Components Reviewed (Source + Rendered) | 16 components + 2 context providers | **VERIFIED** |
| Responsive Viewports Tested in Live Chromium | 6 (`375px`, `390px`, `768px`, `1366px`, `1440px`, `1920px`) | **VERIFIED** |
| Themes Tested Live | 2 (`Light`, `Dark`) + `localStorage` reload persistence | **VERIFIED** |
| Actual Screenshots Captured | 22 PNG files in `docs/ui-ux-audit/evidence/` | **VERIFIED** |
| Browser Console Errors / Page Errors / Failed Network Requests | `0` console errors, `0` uncaught exceptions, `0` failed requests | **VERIFIED** |
| Backend Endpoint Smoke Checks (`curl`) | `/api/health` → `HTTP 200`; `/api/me/context` (unauth) → `HTTP 401` | **VERIFIED** |
| Live Firebase Google OAuth + Live PostgreSQL Write Flow | **0** live sign-ins executed (OAuth popup requires interactive Google account) | **NOT TESTED** |

---

## 2. Measured Performance, Asset & Console Observations

All measurements below were captured directly from headless Chromium on `http://localhost:3000/` (local Vite dev server; production minified bundle timing will differ):

| Measurement | Measured Value | Status / Notes |
|---|---|---|
| `document.title` | `"AI Career Assistant"` | Matches `metadata.json` (**VERIFIED**) |
| `DOMContentLoaded` (`domContentLoadedEventEnd`) | **95 ms** | Fast local dev initial render (**VERIFIED**) |
| Window `load` (`loadEventEnd`) | **97 ms** | Fast local dev load (**VERIFIED**) |
| Initial Document Transfer Size | **300 bytes** (cached local dev shell) | Local dev measurement only |
| Loaded Web Font Families (`document.fonts`) | `DM Sans`, `JetBrains Mono`, `Plus Jakarta Sans` (**7 font faces loaded**) | All 3 declared Google Font families loaded cleanly (**VERIFIED**) |
| Hero Image (`/src/assets/images/hero_career_workspace_1795957629113.jpg`) | `complete: true`, natural `1376 × 768` px, rendered `530 × 581` px (`object-cover` portrait crop) | Image loads cleanly with descriptive `alt` text; slight landscape-to-portrait aspect ratio crop wastes ~55% of horizontal pixels (**VERIFIED**) |
| Console Errors / Warnings | **0** errors, **0** warnings | Clean runtime console across all 11 views (**VERIFIED**) |
| Uncaught `pageerror` Exceptions | **0** | No runtime crashes during navigation (**VERIFIED**) |
| Failed Network Requests (`requestfailed`) | **0** | No 404 assets or broken imports (**VERIFIED**) |
| API Health & Auth Guard (`curl`) | `GET /api/health` → `200`; `GET /api/me/context` (no token) → `401` | Protected API rejects unauthenticated requests properly (**VERIFIED**) |

---

## 3. Responsive Viewport Test Matrix (Measured in Live Chromium)

### 3.1 Landing Page (`/` — Light Mode)

| Viewport | `scrollWidth` | `innerWidth` | Horizontal Overflow? | Header Height | `<h1>` Count | Targets `<24px` (WCAG 2.2 AA Fail) | Targets `<44px` (Mobile Comfort) | Screenshot |
|---|---:|---:|---|---:|---:|---:|---:|---|
| Small Mobile (`375×812`) | `375` | `375` | No | `69px` | `1` | `0` | `7` | `landing-light-375.png` |
| Standard Mobile (`390×812`) | `390` | `390` | No | `69px` | `1` | `0` | `7` | Measured DOM |
| **Tablet (`768×900`)** | **`771`** | **`768`** | **YES (+3px overflow)** | `69px` | `1` | **`5`** | `11` | Measured DOM |
| Laptop (`1366×900`) | `1366` | `1366` | No | `69px` | `1` | **`5`** | `11` | Measured DOM |
| Desktop (`1440×900`) | `1440` | `1440` | No | `69px` | `1` | **`5`** | `11` | `landing-light-1440.png`, `landing-light-1440-full.png` |
| Large Desktop (`1920×900`) | `1920` | `1920` | No | `69px` | `1` | **`5`** | `11` | Measured DOM |

### 3.2 Workspace Dashboard (`dashboard` — Interactive Preview)

| Viewport | `scrollWidth` | `innerWidth` | Horizontal Overflow? | Header Height | Visible Theme Toggles | Non-Keyboard `<div onClick>` | Targets `<24px` | Targets `<44px` | Screenshot |
|---|---:|---:|---|---:|---:|---:|---:|---:|---|
| Small Mobile (`375×812`) | `375` | `375` | No | `56px` | `1` | **`4`** | **`6`** | `22` | `dashboard-light-375.png`, `mobile-drawer-light-375.png` |
| Standard Mobile (`390×812`) | `390` | `390` | No | `56px` | `1` | **`4`** | **`6`** | `22` | Measured DOM |
| Tablet (`768×900`) | `768` | `768` | No | `56px` | `1` | **`4`** | **`6`** | `22` | `dashboard-light-768.png` |
| Laptop (`1366×900`) | `1366` | `1366` | No | `64px` | **`2` (Duplicated)** | **`4`** | **`6`** | `35` | Measured DOM |
| Desktop (`1440×900`) | `1440` | `1440` | No | `64px` | **`2` (Duplicated)** | **`4`** | **`6`** | `35` | `dashboard-light-1440.png`, `dashboard-dark-1440.png` |
| Large Desktop (`1920×900`) | `1920` | `1920` | No | `64px` | **`2` (Duplicated)** | **`4`** | **`6`** | `35` | Measured DOM |

### 3.3 Additional Mobile (`390×844`) Page Spot-Checks

| Page | `scrollWidth` | `innerWidth` | Page Overflow? | Targets `<24px` | Targets `<44px` | Visual Observation | Screenshot |
|---|---:|---:|---|---:|---:|---|---|
| `profile` (`390px`) | `390` | `390` | No | `0` | `13` | Form stacks cleanly; Save button aligns cleanly | `profile-mobile-390.png` |
| `company-directory` (`390px`) | `390` | `390` | No (clipped inside table wrapper) | **`24`** | `32` | **6-column table slices off `"Healthcare & HealthT..."` and `"Developer Tools & Sa..."` with zero horizontal scroll affordance** | `company-directory-mobile-390.png` |

---

## 4. Per-Page DOM & Accessibility Audit Results (`1440×900`)

| Page | `<h1>` Text | `<h1>` Count | Form `<label>` Count | Unassociated `<label>`s | Unnamed Buttons | Non-Keyboard Clickable `<div>`s | Targets `<24px` | Targets `<44px` | Computed Body Bg (Light / Dark) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `dashboard` (Dark) | `Welcome back, Asha` | 1 | 0 | 0 | 0 | **4** | **6** | 35 | `oklch(0.129 0.042 264.695)` (`slate-950`) |
| `profile` (Light) | `Career Profile` | 1 | 9 | 0 (wrapped inputs) | 0 | 0 | 0 | 26 | `rgb(250, 250, 249)` (`stone-50`) |
| `resume-builder` (Light/Dark) | `Resume Builder` | 1 | 12 | 0 | 0 | 0 | **8** | 52 | `stone-50` / `slate-950` |
| `resume-upload` (Light) | `Resume Upload & Library` | 1 | 0 | 0 | 0 | 0 | **1** | 23 | `stone-50` |
| `resume-analysis` (Light) | `Resume Analysis & ATS Report` | 1 | 2 | 0 | 0 | 0 | **3** | 47 | `stone-50` |
| `skill-gap` (Light) | `Target Role & Skill Gap Analysis` | 1 | 1 | 0 | 0 | 0 | 0 | 32 | `stone-50` |
| `roadmap` (Light) | `Interactive Career Roadmap` | 1 | 0 | 0 | 0 | 0 | 0 | 51 | `stone-50` |
| `career-guide` (Light) | `AI Career Guide` | 1 | 0 | 0 | 0 | 0 | 0 | 18 | `stone-50` |
| `companies` (Light) | `Company Suggestions` | 1 | 0 | 0 | 0 | 0 | **5** | 24 | `stone-50` |
| `company-directory` (Light) | `Company Directory` | 1 | 3 | 0 | 0 | 0 | **24** | 45 | `stone-50` |
| `Add Custom Target Company` Modal | `Add Custom Target Company` (`<h2>`) | — | 5 | **5 / 5 (100% unassociated!)** | 0 | 0 | — | — | Modal lacks `role="dialog"`, `aria-modal="true"`, close `X`, & `Escape` dismissal |

---

## 5. Theme Switching & Persistence Test Results

| Test Case | Steps Executed | Expected Behaviour | Actual Measured Result | Status |
|---|---|---|---|---|
| Landing Light → Dark Toggle | Clicked theme toggle in Landing hero | `html.dark` added; surfaces transition to dark slate | Passed (`landing-dark-1440.png`) | **VERIFIED** |
| Workspace Light → Dark Toggle | Clicked `Dark` in sidebar `ThemeToggle` | `html.dark` added; `localStorage['ai-career-assistant-theme'] === 'dark'` | Passed (`dashboard-dark-1440.png`, `resume-builder-dark-1440.png`, `roadmap-dark-1440.png`) | **VERIFIED** |
| Theme Consistency Across Navigation | Switched to Dark on Dashboard → navigated to `Profile` | `html.dark` remains active | Passed (`darkOnProfileBeforeReload: true`) | **VERIFIED** |
| Theme Persistence Across Reload | Executed `page.reload()` from `Profile` in Dark Mode | Dark mode persists without reverting to Light | **Theme persisted** (`isDarkAfterReload: true`, `localStorageTheme: 'dark'`), **BUT user was booted back to Landing Page** (`resetToLandingAfterReload: true`) | **VERIFIED (Theme Pass / Session State Fail)** |
| Inline Script FOUC Prevention | Inspected `/index.html` head script | Blocking pre-paint script reads `localStorage` before React mounts | Present in `/index.html`; prevents flash of wrong theme | **VERIFIED** |

---

## 6. User Journey & Bug Reproduction Results

| Journey / Bug Test | Steps Executed in Live Chromium | Actual Measured Outcome | Verification Status |
|---|---|---|---|
| **Journey 1: New User (Landing → Preview)** | Loaded `/` → inspected value prop & CTAs → clicked `Explore Interactive Preview` → landed on Dashboard | Value proposition clear; **however**, no Sign-Up vs Sign-In distinction, only Google OAuth popup (no email/password), and Preview Mode banner leaks `"PostgreSQL"` jargon. Live Google registration **NOT TESTED**. | **PARTIALLY VERIFIED** |
| **Journey 2: Returning User Login** | Inspected Google OAuth trigger and `AuthContext` | Requires interactive Google OAuth consent popup; cannot safely complete in headless sandbox. | **NOT TESTED** |
| **Journey 3: Profile Management** | Opened `Profile` → changed Full Name `"Asha Rao"` → `"Jordan Patel QA"` → clicked `Save Profile` → verified feedback → checked `Resume Builder` → reloaded page | Inline `"Saved"` feedback appeared; sidebar updated to `"Jordan Patel QA"`; **NO Cancel/Reset button exists** (`hasCancelOrResetButton: false`); **Resume Builder live preview still displayed `"Asha Rao"`** (`resume-builder-dark-1440.png`); reload wiped Preview changes and reset to Landing. Live PostgreSQL `PUT /api/profile` persistence **NOT TESTED**. | **PARTIALLY VERIFIED** |
| **Journey 4: Theme Management** | Toggled Light → Dark on Dashboard → navigated to `Profile` → reloaded page | `html.dark` and `localStorage` persisted cleanly across navigation and reload; however, desktop shows **2 simultaneous theme toggles** (`themeToggles: 2`) and Landing hides its toggle below the hero CTA instead of in the navbar. | **VERIFIED** |
| **Journey 5: Navigation & Browser Back** | Visited all 10 workspace views via sidebar → navigated to `Roadmap` (`Interactive Career Roadmap`) → invoked `page.goBack()` | **CRITICAL FAILURE:** URL never changed from `http://localhost:3000/`. Pressing Browser Back navigated directly to **`about:blank`** (`headingAfterBack: null`), ejecting the user out of the app instead of returning to the previous workspace page! | **VERIFIED** |
| **Journey 6: Logout / Exit Preview & Route Protection** | Clicked `Exit Preview` on Desktop → verified redirect to Landing → ran unauthenticated `curl` against `/api/me/context` | `Exit Preview` returned cleanly to Landing (`returnedToLanding: true`). Unauthenticated `GET /api/me/context` returned **`HTTP 401`**. Live Firebase `signOut()` session invalidation **NOT TESTED**. | **PARTIALLY VERIFIED** |
| **Bug Check: Dashboard ATS Trend Desync** | Opened `Resume Analysis` → clicked `Re-Run Analysis` twice → navigated back to `Dashboard` | **CONFIRMED REAL BUG:** Dashboard displays `"Latest ATS Score: 92/100"` right above an ATS Score Progression Trend card that STILL states **`"0 analyses recorded"`** and **`"Need at least 2 analyses to show trend chart"`** (`hasZeroAnalysesText: true`, `hasNeedAtLeast2Text: true`) because `App.tsx` stores `analysisHistory` separately from `context.analysisHistory`. | **VERIFIED** |
| **Bug Check: Mobile Drawer Keyboard & ARIA** | Resized to `375×812` → opened mobile nav drawer → inspected ARIA & pressed `Escape` | **CONFIRMED:** `hasRoleDialog: false`, `hasAriaModal: false`, `mobileDrawerClosesOnEscape: false`. | **VERIFIED** |
| **Bug Check: Add Target Company Modal A11y** | Opened `Company Directory` → clicked `Add Target Company` → inspected ARIA, `<label>` associations, & pressed `Escape` | **CONFIRMED:** `hasRoleDialog: false`, `hasAriaModal: false`, `addCompanyModalClosesOnEscape: false`, **5/5 labels unassociated** (`Company Name`, `Industry`, `Location`, `Career Page URL`, `Target Roles (comma separated)`), no `X` close button. | **VERIFIED** |

---

## 7. Complete Screenshot Index (`docs/ui-ux-audit/evidence/`)

All 22 screenshots below are genuine headless Chromium captures of the live unmodified application:

| # | Filename | Page / View | Theme | Viewport | Key Findings Visible |
|---|---|---|---|---|---|
| 1 | `landing-light-1440.png` | Landing Page (above fold) | Light | `1440×900` | Clean hero; ThemeToggle awkwardly placed below CTA instead of top navbar |
| 2 | `landing-light-1440-full.png` | Landing Page (full page) | Light | `1440×900` | Complete vertical hierarchy, workflow steps, feature grid, footer |
| 3 | `landing-dark-1440.png` | Landing Page (above fold) | Dark | `1440×900` | Dark slate background + crisp contrast |
| 4 | `landing-light-375.png` | Landing Page | Light | `375×812` | Clean mobile stack; header height `69px` |
| 5 | `dashboard-light-1440.png` | Dashboard (above fold) | Light | `1440×900` | Double theme toggles; generic gradient AI banner; blue border highlight on Card 1; `"0 analyses recorded"` desync |
| 6 | `dashboard-light-1440-full.png` | Dashboard (full page) | Light | `1440×900` | Full layout including Skill Readiness & Matched Companies sections |
| 7 | `dashboard-dark-1440.png` | Dashboard (above fold) | Dark | `1440×900` | Double theme toggles; Card 1 loses Light Mode blue border highlight; nested cards |
| 8 | `dashboard-light-375.png` | Dashboard | Light | `375×812` | Jagged left-aligned 3-button action staircase pushing KPIs below fold |
| 9 | `dashboard-light-768.png` | Dashboard | Light | `768×900` | Tablet layout; sidebar collapses to drawer |
| 10 | `mobile-drawer-light-375.png` | Mobile Navigation Drawer | Light | `375×812` | Slide-out drawer; lacks `role="dialog"`, `aria-modal`, & `Escape` close |
| 11 | `profile-light-1440.png` | Career Profile | Light | `1440×900` | 35% empty whitespace void on right; no Cancel/Reset; no required markers |
| 12 | `profile-mobile-390.png` | Career Profile | Light | `390×844` | Clean single-column mobile form stack |
| 13 | `resume-builder-dark-1440.png` | Resume Builder | Dark | `1440×900` | Header CTA wraps to 2 rows; white CTA conflicts with blue CTA convention; preview shows stale `"Asha Rao"` after Profile name edit |
| 14 | `resume-upload-light-1440.png` | Resume Upload & Library | Light | `1440×900` | Upload dropzone and saved resume cards |
| 15 | `resume-analysis-light-1440.png` | Resume Analysis & ATS Report | Light | `1440×900` | 2-row right CTA stack; dark charcoal vs cobalt blue competing primary buttons |
| 16 | `skill-gap-light-1440.png` | Target Role & Skill Gap | Light | `1440×900` | Role selector, readiness bar, matched/missing skills |
| 17 | `roadmap-dark-1440.png` | Interactive Career Roadmap | Dark | `1440×900` | Strong visual layout; stark white CTAs vs blue CTAs elsewhere; breadcrumb vs sidebar label mismatch |
| 18 | `career-guide-light-1440.png` | AI Career Guide | Light | `1440×900` | Large empty chat void; composer input clipped at bottom of `900px` viewport; no starter prompt chips |
| 19 | `companies-light-1440.png` | Company Suggestions | Light | `1440×900` | Stacked top-right buttons; identical `"50% Match"` badges & boilerplate copy; mismatched Apollo Hospitals healthcare roles; `"PostgreSQL"` UI copy |
| 20 | `company-directory-light-1440.png` | Company Directory | Light | `1440×900` | Filter bar & 24-row company table (`24` links under `24px` target height) |
| 21 | `company-directory-mobile-390.png` | Company Directory | Light | `390×844` | 6-column table slices text mid-word (`"Healthcare & HealthT..."`) with no scroll cue |
| 22 | `add-company-modal-dark-1440.png` | Add Custom Target Company Modal | Dark | `1440×900` | Missing `X` close button, missing required `*` markers, 5 unassociated labels, no `Escape` close |

*(Note: 22 PNG screenshots + `runtime-audit-data.json` = 23 evidence files in `docs/ui-ux-audit/evidence/`.)*

---

## 8. Untested Areas & Explicit Testing Limitations

To maintain complete audit integrity, the following areas were **NOT TESTED** live and are clearly marked across all reports:

1. **Live Firebase Google OAuth Sign-In / Registration (`NOT TESTED`):** Requires interactive Google account credentials and OAuth consent popup, which cannot be safely automated in headless Chromium without real user credentials. Auth error-handling and popup logic were inspected via source code (`/src/context/AuthContext.tsx`).
2. **Live Authenticated PostgreSQL Read/Write Persistence (`NOT TESTED`):** Creating/updating profiles, resumes, analyses, custom companies, and roadmap states against the live Cloud SQL PostgreSQL instance was not executed to avoid modifying real database state and because no test user session was authenticated. Preview Mode client-state flows were verified instead.
3. **Live File Upload Parsing (`PDF` / `DOCX` via `unpdf` & `mammoth`) (`NOT TESTED`):** Requires authenticated multipart `POST /api/resumes/upload`. UI dropzone and states were inspected; server parser was not invoked.
4. **Live Gemini AI Runtime Responses (`AI Career Guide`, `AI Rewrite`, `AI Rubric`) (`NOT TESTED`):** Preview Mode uses deterministic client mocks; live server-side `@google/genai` latency, markdown formatting edge cases, and error-recovery banners were evaluated via code inspection only.
5. **Real Screen Reader Assistive Technology Testing (`NVDA`, `JAWS`, `VoiceOver`) (`NOT TESTED`):** Accessibility findings are based on live Chromium DOM/ARIA/keyboard inspection and WCAG 2.2 AA rules, not full screen-reader vocalization runs.
6. **Production Bundle Lighthouse Audit (`NOT TESTED`):** Performance numbers (`95ms` DCL / `97ms` load) were collected on the unminified local Vite dev server; Core Web Vitals (`LCP`, `CLS`, `INP`) on a deployed production build were not measured.
