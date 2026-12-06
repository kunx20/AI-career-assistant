# AI Career Assistant — Phased UI/UX Improvement Roadmap

**Audit Reference:** `UI_UX_AUDIT_REPORT.md` & `AUDIT_ISSUES.md`  
**Total Issues Addressed:** All 26 logged issues (`4 Critical`, `9 High`, `9 Medium`, `4 Low`)  
**Note:** This roadmap is a planning specification created during Audit-Only Mode. **No application code has been modified.**

---

## Implementation Overview

| Phase | Focus Area | Target Issues | Estimated Total Effort | Release Gate |
|---|---|---|---:|---|
| **Phase 1** | Critical Fixes (Routing, Data Integrity, Core A11y, Resilience) | `NAV-001`, `UX-001`, `A11Y-001`, `A11Y-002`, `FE-001` | ~3–4 engineering days | Mandatory before any public beta |
| **Phase 2** | UX Improvements (Workflow Sync, Forms, Auth, Career Guide, Companies, Toasts) | `UX-002`, `UX-003`, `UX-004`, `UX-005`, `UX-006`, `FRM-001`, `NAV-002`, `FE-003` | ~3–4 engineering days | Mandatory for launch readiness |
| **Phase 3** | Visual Redesign & Design System Consolidation | `VIS-001`, `VIS-002`, `VIS-003`, `THM-001`, `THM-002`, `FE-002` | ~4–5 engineering days | Brand & design-system unification |
| **Phase 4** | Responsive & Accessibility Hardening (WCAG 2.2 AA) | `RESP-001`, `RESP-002`, `RESP-003`, `A11Y-003`, `A11Y-004`, `A11Y-005` | ~2–3 engineering days | WCAG 2.2 AA & mobile parity sign-off |
| **Phase 5** | Premium Visual Polish & Onboarding Enhancements | `VIS-004`, plus missing-element enhancements (Onboarding, Skeletons, Empty States, Shortcuts) | ~2–3 engineering days | Public flagship launch polish |

---

## Phase 1 — Critical Fixes (Stop-Ship Reliability & Accessibility)

### 1.1 Implement Real URL Routing & Browser History Support
- **Related Issue IDs:** `NAV-001`, `FE-003`
- **Task Description:** Install and configure `react-router-dom` (keeping the Vite + Express SPA catch-all intact) with semantic routes (`/`, `/dashboard`, `/profile`, `/resumes/builder`, `/resumes/upload`, `/resumes/analysis`, `/skill-gap`, `/roadmap`, `/career-guide`, `/companies/matches`, `/companies/directory`, plus a dedicated `*` 404 screen). Persist Interactive Preview state in `sessionStorage` so page reloads never eject preview users back to Landing. Sync `document.title` automatically via route metadata.
- **Priority:** **Critical**
- **Expected Outcome:** Browser Back/Forward navigates accurately across workspace views; deep links and refreshes preserve location and state; 404 URLs show a clean recovery page.
- **Dependencies:** None (foundational — execute first).
- **Estimated Effort:** Medium (1–2 days)
- **Suggested Implementation Order:** **Step 1**

### 1.2 Fix Dashboard ATS Score Progression Data Desync & Deduplicate Chart
- **Related Issue IDs:** `UX-001`, `FE-002`
- **Task Description:** Unify `analysisHistory` into a single state source shared between `App.tsx`, `DashboardView`, and `ResumeAnalysisView`. Remove the duplicated hand-coded SVG trend chart inside `DashboardView.tsx` and mount the shared `AtsScoreTrendCard` component in both views. Ensure running 1+ analyses immediately updates Dashboard's count and chart.
- **Priority:** **Critical**
- **Expected Outcome:** Dashboard KPI (`92/100`) and ATS Progression Trend card stay 100% synchronized after every analysis run without requiring a reload.
- **Dependencies:** None.
- **Estimated Effort:** Low (2–3 hours)
- **Suggested Implementation Order:** **Step 2**

### 1.3 Fix Non-Keyboard Dashboard KPI Cards & Accessible Dialog/Drawer Primitives
- **Related Issue IDs:** `A11Y-001`, `A11Y-002`
- **Task Description:** Convert the 4 clickable `<div onClick>` KPI cards in `DashboardView.tsx` to semantic `<button type="button">` (or router `<Link>`) elements with crisp `focus-visible` rings. Create a reusable accessible `<Modal>` / `<Drawer>` component implementing `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape`-key dismissal, focus trapping, focus restoration, backdrop close, and an explicit top-right `X` close button. Bind explicit `htmlFor`/`id` pairs to all 5 form labels in `CompaniesView.tsx` modal and all labels in `InlineResumeQuickEditor.tsx`.
- **Priority:** **Critical**
- **Expected Outcome:** Keyboard and screen-reader users can navigate all dashboard KPIs, dismiss modals/mobile drawer with `Escape`, and hear accurate label announcements on every modal input.
- **Dependencies:** None.
- **Estimated Effort:** Medium (1 day)
- **Suggested Implementation Order:** **Step 3**

### 1.4 Wrap Root & Workspace Outlet in React Error Boundaries
- **Related Issue IDs:** `FE-001`
- **Task Description:** Add a production `ErrorBoundary` component in `/src/components/ui/ErrorBoundary.tsx` wrapping `<App />` in `main.tsx` and the active route view inside `WorkspaceShell.tsx`, offering a clean error UI with `"Try Again"` and `"Return to Dashboard"` actions.
- **Priority:** **High**
- **Expected Outcome:** Runtime rendering errors are gracefully isolated to the active panel instead of white-screening the application.
- **Dependencies:** `1.1` (optional, for `"Return to Dashboard"` route reset).
- **Estimated Effort:** Low (1–2 hours)
- **Suggested Implementation Order:** **Step 4**

---

## Phase 2 — UX Improvements (Core Flows, Forms & Trust)

### 2.1 Upgrade Career Profile Form UX & Profile-to-Resume Sync
- **Related Issue IDs:** `FRM-001`
- **Task Description:** Add dirty-state detection, a `Discard Changes` / `Reset` button, `*` required field indicators, inline URL/phone validation messages, and a balanced desktop 2-column layout (adding a right-hand `Profile Completeness & Linked Modules` summary card to eliminate the 35% right-hand empty void). In `ResumeBuilderView`, add a `"Sync Contact Info from Profile"` action (or automatic prompt when profile contact info differs from the active draft).
- **Priority:** **High**
- **Expected Outcome:** Users gain safe form editing with clear validation, a balanced `1440px` layout, and no confusing mismatch between saved Profile name and Resume Builder header.
- **Dependencies:** Phase 1 complete.
- **Estimated Effort:** Medium (0.5–1 day)
- **Suggested Implementation Order:** **Step 5**

### 2.2 Fix AI Career Guide Viewport Framing & Add Contextual Starter Prompts
- **Related Issue IDs:** `UX-002`
- **Task Description:** Refactor `CareerGuideView` to a viewport-constrained flex column so the message composer and `Send` button are never clipped at the bottom of `1366×768` or `1440×900` screens. When only the initial greeting is present, render 3–4 clickable contextual starter prompt chips derived from the user's active skill gaps and ATS weak sections.
- **Priority:** **High**
- **Expected Outcome:** Zero composer clipping on desktop laptops and immediate guided engagement with the AI Career Guide.
- **Dependencies:** None.
- **Estimated Effort:** Low (2–3 hours)
- **Suggested Implementation Order:** **Step 6**

### 2.3 Fix Company Suggestions Relevance Scoring & Differentiation
- **Related Issue IDs:** `UX-003`
- **Task Description:** Replace uniform `"50% Match"` scores and copy-pasted descriptions with real skill/role overlap scoring and filtering (so a Full-Stack Software Engineer does not receive `Apollo Hospitals — Healthcare Operations Analyst` as their #1 suggestion). Render specific matched-skill chips per company card and fix possessive grammar (`Apollo Hospitals'`).
- **Priority:** **High**
- **Expected Outcome:** Company Suggestions feels genuinely intelligent, role-accurate, and differentiated.
- **Dependencies:** None.
- **Estimated Effort:** Medium (0.5 day)
- **Suggested Implementation Order:** **Step 7**

### 2.4 Add Global Accessible Toast System & Destructive Action Confirmations
- **Related Issue IDs:** `UX-004`
- **Task Description:** Build a lightweight `<ToastProvider>` (`aria-live="polite"`) for consistent feedback across Profile Save, Resume Export, Analysis Complete, Milestone Toggled, and Custom Company Added/Deleted. Add a reusable confirmation dialog before permanent resume or custom company deletion.
- **Priority:** **Medium**
- **Expected Outcome:** Consistent, calm feedback across every user mutation and protection against accidental deletes.
- **Dependencies:** `1.3` (reusable accessible `<Modal>` primitive).
- **Estimated Effort:** Medium (0.5 day)
- **Suggested Implementation Order:** **Step 8**

### 2.5 Refine Authentication UX, Error Copy & Sidebar/Breadcrumb Nomenclature
- **Related Issue IDs:** `UX-005`, `NAV-002`, `UX-006`
- **Task Description:** Map Firebase error codes (`auth/popup-blocked`, `auth/popup-closed-by-user`) to clear human-readable alerts with retry/redirect guidance; add a clean Sign-In / Get Started dialog explaining new-account vs returning Google sign-in. Standardize sidebar labels, breadcrumbs, and page titles from one `ROUTE_META` table (`NAV-002`). Update Dashboard `Up Next Milestones` cards to display concise `"Phase 2"` badges and `line-clamp-2` titles (`UX-006`).
- **Priority:** **Medium**
- **Expected Outcome:** Smoother first-time authentication recovery, coherent naming across navigation chrome, and readable milestone cards on Dashboard.
- **Dependencies:** `1.1`.
- **Estimated Effort:** Medium (0.5 day)
- **Suggested Implementation Order:** **Step 9**

---

## Phase 3 — Visual Redesign & Design System Consolidation

### 3.1 Establish Semantic Design Tokens & Single Neutral Scale (Light + Dark)
- **Related Issue IDs:** `THM-002`, `THM-001`
- **Task Description:** Define semantic CSS variables in `/src/index.css` (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--text-secondary`, `--border-subtle`, `--accent-primary`) using one unified neutral scale (`slate` or `zinc` — eliminating the warm `stone` vs cool `slate` clash in Light Mode). Frame `ResumePreviewSheet` in Dark Mode inside an elevated dark drafting mat (`bg-slate-900/90 p-5 ring-1 ring-white/10`) to soften paper luminance contrast. Remove the duplicate desktop theme toggle (`lg:hidden` on header icon toggle), move Landing's theme toggle into the top navbar, and add a `System` theme option.
- **Priority:** **Medium**
- **Expected Outcome:** Crisp, harmonious Light and Dark surfaces with zero duplicated theme chrome.
- **Dependencies:** None.
- **Estimated Effort:** Medium (1 day)
- **Suggested Implementation Order:** **Step 10**

### 3.2 Build Shared UI Primitive Library & Standardize Page Headers/Buttons
- **Related Issue IDs:** `VIS-002`, `FE-002`
- **Task Description:** Create `/src/components/ui/` primitives (`Button`, `Card`, `Badge`, `Input`, `Textarea`, `Select`, `PageHeader`, `EmptyState`). Enforce **one** consistent primary CTA style (`bg-blue-600 hover:bg-blue-700 text-white` in Light Mode; `bg-blue-500 hover:bg-blue-400 text-white` in Dark Mode) across every page — removing conflicting dark-charcoal (`Resume Analysis`) and stark-white (`Roadmap`, `Resume Builder`) primary CTAs. Align all desktop `PageHeader` action bars on a single horizontal row (`shrink-0 flex-nowrap`). Remove unused `motion` dependency from `package.json` if not adopted in Phase 5.
- **Priority:** **High**
- **Expected Outcome:** Unified, flagship-grade component consistency across all 11 views with dramatically cleaner code maintainability.
- **Dependencies:** `3.1`.
- **Estimated Effort:** Medium–High (2 days)
- **Suggested Implementation Order:** **Step 11**

### 3.3 Redesign Dashboard Hero & Scrub Technical Database Jargon From Copy
- **Related Issue IDs:** `VIS-001`, `VIS-003`
- **Task Description:** Replace the generic gradient glow `Smart Next Best Action` banner in `DashboardView.tsx` with a refined architectural callout card (crisp surface, subtle left accent bar, clear primary CTA, no `blur-3xl` glow blob or sparkle pill). Standardize Dashboard cards to `rounded-xl` and make all 4 KPI card borders consistent across Light and Dark modes (removing the accidental light-mode blue highlight on Card 1). Scrub all `"PostgreSQL"` / `"seeded in PostgreSQL"` infrastructure terms from consumer-facing copy across `LandingPage`, `WorkspaceShell`, and `CompaniesView`.
- **Priority:** **High**
- **Expected Outcome:** Dashboard feels unmistakably cohesive with the refined architectural Landing Page and speaks in clear, user-centered language.
- **Dependencies:** `3.1`, `3.2`.
- **Estimated Effort:** Medium (1 day)
- **Suggested Implementation Order:** **Step 12**

---

## Phase 4 — Responsive & Accessibility Hardening (WCAG 2.2 AA)

### 4.1 Convert Mobile Company Directory to Responsive Card Stack & Fix Tablet/Mobile Layouts
- **Related Issue IDs:** `RESP-001`, `RESP-002`, `RESP-003`
- **Task Description:** Implement a responsive mobile card list (`md:hidden`) for `CompaniesView` Directory (`mode="directory"`) so mobile users see full Company Name, Industry, Location, Match Badge, Roles, and a comfortable full-width `Visit Careers` button without clipped table text. Eliminate the `+3px` horizontal overflow on `LandingPage` at `768px`. Reorganize `DashboardView` mobile header actions into a balanced full-width primary + 2-column secondary grid so KPIs stay near the fold on `375px` screens.
- **Priority:** **High**
- **Expected Outcome:** Zero horizontal overflow across all 6 viewports (`375px`–`1920px`) and crisp mobile usability across every data-dense screen.
- **Dependencies:** `3.2`.
- **Estimated Effort:** Medium (1 day)
- **Suggested Implementation Order:** **Step 13**

### 4.2 Enforce WCAG 2.2 AA Target Sizes, Reduced Motion & Complete ARIA Coverage
- **Related Issue IDs:** `A11Y-003`, `A11Y-004`, `A11Y-005`
- **Task Description:** Audit and pad all interactive links/buttons across `Company Directory` (24 targets), `Resume Builder` (8), `Dashboard` (6), `Company Suggestions` (5), `Landing` (5), and `Resume Analysis` (3) to exceed WCAG 2.2 SC 2.5.8 (`>=24×24px` everywhere, `>=44×44px` on mobile touch targets). Add global `@media (prefers-reduced-motion: reduce)` handling in `/src/index.css` and `motion-reduce:` modifiers on progress rings and loaders. Add dynamic `aria-label={`Delete ${company.name}`}` to custom company delete buttons. Run a follow-up Playwright + axe-core + keyboard-only verification pass across both themes.
- **Priority:** **High**
- **Expected Outcome:** Measurable WCAG 2.2 Level AA readiness across target sizes, keyboard navigation, reduced motion, and accessible names.
- **Dependencies:** `1.3`, `4.1`.
- **Estimated Effort:** Medium (1–1.5 days)
- **Suggested Implementation Order:** **Step 14**

---

## Phase 5 — Premium Visual Polish & Launch Enhancements

### 5.1 Optimize Hero Visual Framing & Add First-Time User Onboarding Checklist
- **Related Issue IDs:** `VIS-004`, Missing Elements (Onboarding, Skeletons, Empty States)
- **Task Description:** Adjust the `LandingPage` hero image container aspect ratio (`aspect-[4/3]`) and serve an optimized `.webp` asset with explicit `width`/`height` and `fetchpriority="high"`. Introduce a lightweight, dismissible 4-step **Getting Started Checklist** on Dashboard for brand-new users (1. Complete Profile → 2. Build or Upload Resume → 3. Run ATS Check → 4. Start Roadmap). Replace bare loading spinners with layout-matching skeleton placeholders on `Dashboard`, `ResumeAnalysis`, and `Companies`.
- **Priority:** **Low / Launch Polish**
- **Expected Outcome:** Faster perceived performance, zero layout shift, and guided activation for newly registered users.
- **Dependencies:** Phases 1–4 complete.
- **Estimated Effort:** Medium (1.5–2 days)
- **Suggested Implementation Order:** **Step 15**

### 5.2 Add Dedicated Account Settings Page & Optional Keyboard Command Palette
- **Related Issue IDs:** Missing Elements (Settings, Keyboard Power UX)
- **Task Description:** Add a `/settings` page covering Theme preference (`Light / Dark / System`), linked Google account info, data export (JSON/PDF bundle), and safe account deletion confirmation. Optionally introduce a `Cmd/Ctrl+K` quick-jump command menu across the 10 workspace modules (inspired by Linear/Vercel navigation ergonomics).
- **Priority:** **Low / Product Enhancement**
- **Expected Outcome:** Complete SaaS account lifecycle ergonomics and effortless workspace navigation for returning power users.
- **Dependencies:** `1.1`, `3.1`, `3.2`.
- **Estimated Effort:** Medium (1–1.5 days)
- **Suggested Implementation Order:** **Step 16**
