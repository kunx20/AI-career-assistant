# AI Career Assistant — Master UI/UX Issue Register

**Audit Mode:** Read-Only Deep Inspection  
**Total Unique Issues Logged:** **26** (`4 Critical`, `9 High`, `9 Medium`, `4 Low`)  
**Verification Breakdown:** **23 Verified**, **3 Partially Verified**, **0 Fabricated**

---

## Summary Index by Priority & Category

### By Priority

| Priority | Count | Issue IDs |
|---|---:|---|
| **Critical** | 4 | `NAV-001`, `A11Y-001`, `A11Y-002`, `UX-001` |
| **High** | 9 | `A11Y-003`, `A11Y-004`, `RESP-001`, `UX-002`, `UX-003`, `VIS-001`, `VIS-002`, `FRM-001`, `FE-001` |
| **Medium** | 9 | `RESP-002`, `RESP-003`, `THM-001`, `THM-002`, `VIS-003`, `UX-004`, `UX-005`, `A11Y-005`, `FE-002` |
| **Low** | 4 | `NAV-002`, `UX-006`, `VIS-004`, `FE-003` |

### By Category

| Category | Count | Issue IDs |
|---|---:|---|
| **Accessibility (`A11Y`)** | 5 | `A11Y-001`, `A11Y-002`, `A11Y-003`, `A11Y-004`, `A11Y-005` |
| **UX & Usability (`UX`)** | 6 | `UX-001`, `UX-002`, `UX-003`, `UX-004`, `UX-005`, `UX-006` |
| **Visual Design (`VIS`)** | 4 | `VIS-001`, `VIS-002`, `VIS-003`, `VIS-004` |
| **Responsive Design (`RESP`)** | 3 | `RESP-001`, `RESP-002`, `RESP-003` |
| **Frontend Experience (`FE`)** | 3 | `FE-001`, `FE-002`, `FE-003` |
| **Navigation & IA (`NAV`)** | 2 | `NAV-001`, `NAV-002` |
| **Theme & Color (`THM`)** | 2 | `THM-001`, `THM-002` |
| **Forms & Profile (`FRM`)** | 1 | `FRM-001` |

---

## Critical Priority Issues (4)

### `NAV-001` — Complete Absence of URL Routing Breaks Browser Back/Forward, Deep Links & Page Refresh

| Field | Details |
|---|---|
| **Issue ID** | `NAV-001` |
| **Issue Title** | No URL-based routing: all 11 views share `/`, causing Browser Back to exit the app |
| **Category** | Navigation & Information Architecture |
| **Affected Page** | Global Application (all 10 workspace views + `/`) |
| **Component** | `App` root route state manager |
| **File Path** | `/src/App.tsx:63` |
| **Current Behaviour** | Navigation is stored exclusively in React `useState<WorkspaceRoute>('dashboard')`. The address bar remains `http://localhost:3000/` on every workspace page. Clicking Browser Back from `Roadmap` navigated directly to `about:blank`. Refreshing `Profile` in Preview Mode booted the user back to the Landing Page and discarded all edits. |
| **Expected Behaviour** | Every workspace page has a dedicated semantic URL (`/dashboard`, `/profile`, `/resumes/builder`, `/resumes/upload`, `/resumes/analysis`, `/skill-gap`, `/roadmap`, `/career-guide`, `/companies/matches`, `/companies/directory`) backed by browser history so Back/Forward, bookmarks, and refreshes preserve the user's location. |
| **Problem Explanation** | Breaking standard browser navigation violates fundamental web usability heuristics (Nielsen's User Control and Freedom). Users cannot share links to a resume or analysis, cannot use Back/Forward across steps in their career workflow, and lose their place on any browser refresh. |
| **User Impact** | High disorientation and accidental data loss: pressing the hardware/browser Back button ejects the user completely out of AI Career Assistant. |
| **Recommendation** | Introduce `react-router-dom` (or History API router) with clean nested routes under `/app/*` (or dedicated paths), preserving `?preview=1` state in URL/sessionStorage and adding a proper frontend 404 fallback route. |
| **Priority** | **Critical** |
| **Effort** | Medium (1–2 days) |
| **Evidence** | Live Playwright Journey 5 (`runtime-audit-data.json`: `urlBeforeBack: "http://localhost:3000/"`, `headingBeforeBack: "Interactive Career Roadmap"`, `urlAfterBack: "about:blank"`, `headingAfterBack: null`); Journey 4 reload (`resetToLandingAfterReload: true`); `/src/App.tsx:63`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `A11Y-001` — Dashboard KPI Cards Are Non-Semantic `<div onClick>` Elements Unreachable by Keyboard

| Field | Details |
|---|---|
| **Issue ID** | `A11Y-001` |
| **Issue Title** | Four interactive Dashboard KPI cards lack keyboard focus, `role="button"`, and key handlers |
| **Category** | Accessibility (WCAG 2.2 SC 2.1.1 Keyboard, SC 4.1.2 Name/Role/Value) |
| **Affected Page** | `dashboard` |
| **Component** | `DashboardView` KPI summary grid (`Career Readiness`, `Saved Resumes`, `Latest ATS Score`, `Matched Companies`) |
| **File Path** | `/src/components/DashboardView.tsx:235, 271, 284, 302` |
| **Current Behaviour** | All 4 primary dashboard metric cards attach `onClick={() => onNavigate(...)}` directly to `<div>` elements with `cursor-pointer` and no `tabIndex`, no `role="button"`, and no `onKeyDown` (`Enter`/`Space`) handler. |
| **Expected Behaviour** | Interactive cards should be native `<button type="button">` elements (or wrap an internal semantic `<a href>`/`<button>` stretched via CSS) so keyboard users can Tab to each card, see a visible focus ring, and activate it with `Enter` or `Space`. |
| **Problem Explanation** | Keyboard-only and screen-reader users skip right past all four primary dashboard navigation entry points without any indication that they are clickable. |
| **User Impact** | Complete keyboard accessibility barrier on the app's primary landing screen for assistive technology and power-keyboard users. |
| **Recommendation** | Convert the four KPI card containers in `DashboardView.tsx` to semantic `<button type="button" className="text-left ... focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">`. |
| **Priority** | **Critical** |
| **Effort** | Low (1–2 hours) |
| **Evidence** | Live Playwright DOM audit (`runtime-audit-data.json`: `nonKeyboardDivs.length === 4` across all 6 Dashboard viewports); `/src/components/DashboardView.tsx:235, 271, 284, 302`; `dashboard-light-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `A11Y-002` — Modals & Mobile Drawer Fail Dialog Semantics, Escape Dismissal & Form Label Association

| Field | Details |
|---|---|
| **Issue ID** | `A11Y-002` |
| **Issue Title** | Add Target Company modal and Mobile Nav Drawer lack `role="dialog"`, `aria-modal`, `Escape` close, focus trap, and form label bindings |
| **Category** | Accessibility (WCAG 2.2 SC 1.3.1, SC 2.1.1, SC 2.1.2, SC 3.3.2, SC 4.1.2) |
| **Affected Page** | `company-directory` (`Add Custom Target Company` modal) & Global Mobile `<1024px` (`WorkspaceShell` mobile drawer) |
| **Component** | `CompaniesView` modal, `WorkspaceShell` mobile drawer, `InlineResumeQuickEditor` form |
| **File Path** | `/src/components/CompaniesView.tsx:416–510`, `/src/components/WorkspaceShell.tsx:169–204`, `/src/components/InlineResumeQuickEditor.tsx:227–578` |
| **Current Behaviour** | Neither the `Add Custom Target Company` modal nor the mobile nav drawer sets `role="dialog"` or `aria-modal="true"`. Pressing `Escape` does not close either overlay (`addCompanyModalClosesOnEscape: false`, `mobileDrawerClosesOnEscape: false`). Focus is not trapped inside open overlays or restored on close. Inside `Add Custom Target Company`, **all 5 `<label>` tags** (`Company Name`, `Industry`, `Location`, `Career Page URL`, `Target Roles (comma separated)`) lack `htmlFor`/`id` association and there is no top-right `X` close button. `InlineResumeQuickEditor` similarly renders unassociated `<label>` tags. |
| **Expected Behaviour** | Every modal/drawer implements the WAI-ARIA Dialog pattern (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`), closes on `Escape` and backdrop click, traps keyboard focus while open, returns focus to its trigger on close, includes a visible `X` button with `aria-label`, and explicitly associates every `<label htmlFor="...">` with its matching input `id`. |
| **Problem Explanation** | Screen readers fail to announce modal boundaries, read background page content behind the modal, and cannot identify unlabeled form controls; keyboard users cannot dismiss overlays with `Escape`. |
| **User Impact** | Severe accessibility failure for screen-reader and keyboard users trying to navigate on mobile or add a custom company. |
| **Recommendation** | Build a single reusable accessible `<Dialog>` / `<Drawer>` primitive (or adopt `@radix-ui/react-dialog`) and wire explicit `id`/`htmlFor` pairs across `CompaniesView.tsx` and `InlineResumeQuickEditor.tsx`. |
| **Priority** | **Critical** |
| **Effort** | Medium (0.5–1 day) |
| **Evidence** | Live Playwright modal & drawer checks (`runtime-audit-data.json`: `addCompanyModalA11y: { hasRoleDialog: false, hasAriaModal: false, totalModalLabels: 5, unassocModalLabels: [5 items] }`, `addCompanyModalClosesOnEscape: false`, `mobileDrawerA11y: { hasRoleDialog: false, hasAriaModal: false }`, `mobileDrawerClosesOnEscape: false`); `add-company-modal-dark-1440.png`; `mobile-drawer-light-375.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-001` — Dashboard ATS Score Trend Permanently Stuck at "0 Analyses Recorded" Despite Completed Runs

| Field | Details |
|---|---|
| **Issue ID** | `UX-001` |
| **Issue Title** | Data desync between Resume Analysis history and Dashboard ATS Progression Trend card |
| **Category** | UX & Functional Reliability |
| **Affected Page** | `dashboard` & `resume-analysis` |
| **Component** | `DashboardView` inline ATS trend chart vs `App.tsx` `analysisHistory` state |
| **File Path** | `/src/components/DashboardView.tsx:332–447`, `/src/App.tsx` |
| **Current Behaviour** | Dashboard shows `"Latest ATS Score: 92/100"` in the KPI row, yet immediately below it the `ATS Score Progression Trend` card shows `"0 analyses recorded"` and `"Need at least 2 analyses to show trend chart"`. Even after clicking `Re-Run Analysis` twice on `Resume Analysis`, returning to Dashboard still shows `"0 analyses recorded"` because `DashboardView` reads `context.analysisHistory` while `App.tsx` stores newly recorded history points in separate state. |
| **Expected Behaviour** | Every completed ATS analysis immediately updates a single source-of-truth `analysisHistory` array consumed by both `DashboardView` and `ResumeAnalysisView`, rendering the real progression chart as soon as 2+ runs exist and showing accurate counts for 1 run. |
| **Problem Explanation** | Direct contradiction between two adjacent cards (`92/100` vs `0 analyses recorded`) destroys user trust in the platform's analytics and leaves a primary dashboard visualization permanently broken in Preview Mode (and desynced until full context reload). |
| **User Impact** | Users believe their resume analyses were not saved or that the ATS scoring engine is malfunctioning. |
| **Recommendation** | Consolidate `analysisHistory` into the shared context state (or pass `analysisHistory` explicitly into `DashboardView`), eliminate the duplicate SVG chart code in `DashboardView.tsx`, and render the shared `AtsScoreTrendCard` component on both screens. |
| **Priority** | **Critical** |
| **Effort** | Low (2–3 hours) |
| **Evidence** | Live Playwright reproduction (`runtime-audit-data.json`: `dashboardAnalysisHistoryDesync.dashboardTrendAfterRuns: { hasZeroAnalysesText: true, hasNeedAtLeast2Text: true }` after 2 `Re-Run Analysis` clicks); `dashboard-light-1440.png`; `dashboard-dark-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

## High Priority Issues (9)

### `A11Y-003` — Widespread WCAG 2.2 SC 2.5.8 Target Size Failures (`<24×24px`) Across 7 Pages

| Field | Details |
|---|---|
| **Issue ID** | `A11Y-003` |
| **Issue Title** | Up to 24 interactive controls per page fall below WCAG 2.2 AA 24×24px minimum target size |
| **Category** | Accessibility & Mobile Usability (WCAG 2.2 SC 2.5.8) |
| **Affected Page** | `company-directory` (24 targets), `resume-builder` (8), `dashboard` (6), `landing` (5 on ≥768px), `companies` (5), `resume-analysis` (3), `resume-upload` (1) |
| **Component** | Inline action links (`Visit Careers`, `View Full Roadmap`), compact pills, icon actions, table links |
| **File Path** | `/src/components/CompaniesView.tsx`, `/src/components/DashboardView.tsx`, `/src/components/ResumeBuilderView.tsx`, `/src/components/LandingPage.tsx` |
| **Current Behaviour** | Live bounding-box measurement found **24 controls `<24px`** on `Company Directory` (both `1440px` and `390px` mobile), **8** on `Resume Builder`, **6** on `Dashboard`, **5** on `Company Suggestions`, **5** on `Landing` (`≥768px`), and **22–52 controls `<44px`** across workspace views. |
| **Expected Behaviour** | All interactive buttons and standalone links meet WCAG 2.2 Level AA minimum **24×24 CSS px** (with sufficient spacing), and mobile touch controls target **44×44 CSS px** (WCAG AAA / Apple HIG / Material). |
| **Problem Explanation** | Undersized click/tap targets cause frequent mis-taps on touchscreens and impede users with motor impairments or fine-pointer difficulties. |
| **User Impact** | Frustrating mobile interaction on Company Directory and Dashboard, plus WCAG 2.2 Level AA non-compliance. |
| **Recommendation** | Enforce `min-h-[36px] md:min-h-[32px]` (minimum `24px` height everywhere, `44px` on mobile touch buttons/links) by adding adequate padding (`py-1.5 px-2.5` or `min-h-11` on mobile) to inline action links and icon buttons. |
| **Priority** | **High** |
| **Effort** | Low–Medium (0.5 day) |
| **Evidence** | Live Playwright bounding-box scan (`runtime-audit-data.json`: `companyDirectory390.targetsUnder24: 24`, `dashboard[375].targetsUnder24: 6`, `resumeBuilderLight1440.targetsUnder24: 8`). |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `A11Y-004` — Zero `prefers-reduced-motion` Support Across Animations & Smooth Scrolling

| Field | Details |
|---|---|
| **Issue ID** | `A11Y-004` |
| **Issue Title** | Global smooth scrolling, pulsing loaders, and 1-second SVG gauge animations ignore `prefers-reduced-motion` |
| **Category** | Accessibility (WCAG 2.2 SC 2.3.3 Animation from Interactions) |
| **Affected Page** | Global (`/src/index.css`), `dashboard`, `roadmap`, `resume-analysis`, `companies` |
| **Component** | Global CSS & progress rings/spinners/skeletons |
| **File Path** | `/src/index.css:20`, `/src/components/DashboardView.tsx`, `/src/components/RoadmapView.tsx` |
| **Current Behaviour** | `html { scroll-behavior: smooth; }` runs unconditionally, and `animate-pulse`, `animate-spin`, and `transition-all duration-1000` progress ring animations have zero `@media (prefers-reduced-motion: reduce)` or Tailwind `motion-reduce:` fallbacks. |
| **Expected Behaviour** | When a user enables OS-level Reduced Motion, smooth scrolling falls back to `auto` and decorative transitions/pulses disable or shorten to instant state changes. |
| **Problem Explanation** | Uncontrolled motion and 1-second sweeping transitions can trigger vestibular discomfort for motion-sensitive users. |
| **User Impact** | Accessibility barrier for users relying on OS reduced-motion preferences. |
| **Recommendation** | Add `@media (prefers-reduced-motion: reduce)` in `/src/index.css` (resetting `scroll-behavior: auto` and animation/transition durations) and apply Tailwind `motion-reduce:transition-none` on SVG progress rings. |
| **Priority** | **High** |
| **Effort** | Low (1 hour) |
| **Evidence** | Source grep across `/src` confirmed **0** occurrences of `prefers-reduced-motion` or `motion-reduce`; `/src/index.css:20`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `RESP-001` — Company Directory 6-Column Table Clips Text Mid-Word on Mobile (`390px`) With Zero Scroll Cue

| Field | Details |
|---|---|
| **Issue ID** | `RESP-001` |
| **Issue Title** | Mobile Company Directory clips columns at right edge without responsive card layout or scroll indicator |
| **Category** | Responsive Design |
| **Affected Page** | `company-directory` |
| **Component** | `CompaniesView` directory table (`mode="directory"`) |
| **File Path** | `/src/components/CompaniesView.tsx:315–410` |
| **Current Behaviour** | At `390×844` mobile, only `Company` and half of `Industry` fit on screen (`"Healthcare & HealthT"`, `"Developer Tools & Sa"`), while `Location`, `Role Match`, `Roles`, and `Careers Page` / `Delete` actions are hidden off-screen inside an `overflow-x-auto` wrapper with no scroll gradient or swipe cue. |
| **Expected Behaviour** | Below `md` (`768px`), render each company as a structured vertical mobile card showing Name, Industry, Location, Match badge, Roles, and a full-width `Visit Careers` CTA (keeping the `<table>` for tablet/desktop). |
| **Problem Explanation** | Mobile users see chopped text and cannot discover the match percentage or career page links without guessing that the table scrolls sideways. |
| **User Impact** | Core company discovery workflow is visually broken and severely degraded on mobile phones. |
| **Recommendation** | Implement a dual responsive layout (`hidden md:block` for `<table>`, `md:hidden space-y-3` card stack for mobile) in `CompaniesView.tsx`. |
| **Priority** | **High** |
| **Effort** | Low–Medium (3–4 hours) |
| **Evidence** | Visual inspection of `docs/ui-ux-audit/evidence/company-directory-mobile-390.png` + `/src/components/CompaniesView.tsx:315–410`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-002` — AI Career Guide Composer Clipped Below Viewport Fold & Empty Canvas Lacks Starter Prompts

| Field | Details |
|---|---|
| **Issue ID** | `UX-002` |
| **Issue Title** | Chat input is partially cut off on 1440×900 desktop and greeting state presents a giant empty void without prompt suggestions |
| **Category** | UX & Layout Proportions |
| **Affected Page** | `career-guide` |
| **Component** | `CareerGuideView` |
| **File Path** | `/src/components/CareerGuideView.tsx` |
| **Current Behaviour** | On a standard `1440×900` laptop/desktop screen (with preview banner visible), the fixed-height chat container pushes the message textarea and `Send` button partially below the bottom edge of the viewport, while displaying ~450px of blank empty space below the greeting bubble with zero clickable starter prompts. |
| **Expected Behaviour** | Size the chat layout dynamically to the remaining viewport height (`h-[calc(100dvh-14rem)]` / flex column inside main canvas) so the composer is always 100% visible above the fold, and show 3–4 context-aware starter prompt buttons (e.g., `"How do I close my Docker & Redis gaps?"`, `"Tighten my latest experience bullet"`). |
| **Problem Explanation** | Chat tools should never force vertical page scrolling just to reach the input bar, nor greet first-time users with a blank white box that creates prompt paralysis. |
| **User Impact** | Immediate friction on entry to AI Career Guide; reduced engagement with the conversational mentor. |
| **Recommendation** | Refactor `CareerGuideView` to use a viewport-constrained flex container (`min-h-[420px] max-h-[calc(100dvh-16rem)]`) and render clickable contextual starter prompt chips above the composer when message count `<= 1`. |
| **Priority** | **High** |
| **Effort** | Low (2–3 hours) |
| **Evidence** | Visual inspection of `docs/ui-ux-audit/evidence/career-guide-light-1440.png` + `/src/components/CareerGuideView.tsx`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-003` — Company Suggestions Displays Identical "50% Match" Boilerplate & Irrelevant Industry Matches

| Field | Details |
|---|---|
| **Issue ID** | `UX-003` |
| **Issue Title** | Company Suggestions shows uniform "50% Match" scores, repetitive copy, grammar error, and off-target healthcare match for Software Engineer |
| **Category** | UX & Content Credibility |
| **Affected Page** | `companies` |
| **Component** | `CompaniesView` (`mode="matches"`) & preview match generator |
| **File Path** | `/src/components/CompaniesView.tsx`, `/src/lib/preview-data.ts` |
| **Current Behaviour** | Every single suggested company card (`Apollo Hospitals`, `Atlassian`, `BrowserStack`, `Cloudflare`, `CRED`) renders an identical green `"50% Match"` badge and copy-pasted template sentence (`"Strong overlap between your TypeScript, React, and PostgreSQL experience and [Company]'s [Industry] engineering teams..."`). Even **Apollo Hospitals** (whose listed roles are `Healthcare Operations Analyst · Data Analyst · Clinical Systems Specialist`) is surfaced first as a `"50% Match"` for a Full-Stack Software Engineer, with a typo (`"Apollo Hospitals's"`). |
| **Expected Behaviour** | Suggestions should be ranked by genuine role/skill relevance (filtering out unrelated non-engineering roles), display differentiated realistic match scores (`91%`, `86%`, `78%`) with specific matched skills vs missing skills per company, and use grammatically correct possessives. |
| **Problem Explanation** | Identical scores and obviously mismatched companies (e.g., Healthcare Operations Analyst for a Full-Stack Engineer) immediately shatter user confidence in the AI matching engine. |
| **User Impact** | Users perceive the Company Suggestions feature as fake or broken and ignore its recommendations. |
| **Recommendation** | Fix the role-matching scoring & sorting algorithm (both server and preview mock data) so role overlap determines match rank, show concrete matched-skill chips per company, and fix possessive string formatting (`Hospitals'`). |
| **Priority** | **High** |
| **Effort** | Medium (0.5 day) |
| **Evidence** | Visual inspection of `docs/ui-ux-audit/evidence/companies-light-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `VIS-001` — Generic AI-SaaS Gradient Banner & Inconsistent Visual Identity Between Landing & Dashboard

| Field | Details |
|---|---|
| **Issue ID** | `VIS-001` |
| **Issue Title** | Dashboard breaks the calm editorial Landing aesthetic with a loud gradient glow banner, mixed corner radii, and inconsistent card borders |
| **Category** | Visual Design & Brand Cohesion |
| **Affected Page** | `dashboard` vs all other workspace pages |
| **Component** | `DashboardView` hero banner & KPI cards |
| **File Path** | `/src/components/DashboardView.tsx:195–315` |
| **Current Behaviour** | While `LandingPage` uses a restrained architectural Swiss aesthetic, `DashboardView` opens with a heavy saturated indigo/blue/slate gradient banner featuring a blurred glow blob (`blur-3xl`), translucent frosted icon box, and sparkle pill (`Smart Next Best Action`). Additionally, Dashboard uses `rounded-2xl` cards while every other workspace view uses `rounded-xl`; in Light Mode, Card 1 (`Career Readiness`) displays a permanent blue highlight border (`border-blue-300`) that disappears in Dark Mode (`dashboard-light-1440.png` vs `dashboard-dark-1440.png`). |
| **Expected Behaviour** | Maintain a unified, calm architectural design system across Landing and Dashboard: replace the loud gradient banner with a crisp structured accent-bordered callout strip, standardize card corner radii (`rounded-xl`) and surface elevation tokens, and treat all 4 KPI cards consistently across both themes. |
| **Problem Explanation** | Generic purple/blue glow banners are the #1 visual cliché of templated AI-generated dashboards and clash directly with the product's otherwise clean editorial typography. |
| **User Impact** | Reduces perceived craft and visual credibility immediately upon entering the workspace. |
| **Recommendation** | Redesign the `Next Best Action` banner as a refined crisp surface card with a subtle left accent bar (`border-l-4 border-blue-600`) and clear typography; unify `rounded-xl` and border states across all KPI cards in Light and Dark modes. |
| **Priority** | **High** |
| **Effort** | Medium (0.5–1 day) |
| **Evidence** | Visual comparison of `landing-light-1440.png`, `dashboard-light-1440.png`, and `dashboard-dark-1440.png`; `/src/components/DashboardView.tsx:195–315`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `VIS-002` — Fragmented Button System & Awkward Two-Row Header Action Wrapping on Desktop

| Field | Details |
|---|---|
| **Issue ID** | `VIS-002` |
| **Issue Title** | No unified Button primitive: competing primary button colors (blue vs charcoal vs stark white) and misaligned header action groups |
| **Category** | Visual Design & Component Consistency |
| **Affected Page** | `resume-builder`, `resume-analysis`, `roadmap`, `companies`, `dashboard` |
| **Component** | Page header CTA groups across all 10 workspace views |
| **File Path** | `/src/components/ResumeBuilderView.tsx`, `/src/components/ResumeAnalysisView.tsx`, `/src/components/RoadmapView.tsx`, `/src/components/CompaniesView.tsx` |
| **Current Behaviour** | Three incompatible primary button styles compete across the app: cobalt blue (`bg-blue-600`), stark dark charcoal (`bg-slate-900` on `Resume Analysis` light mode), and stark pure white (`bg-white text-slate-900` on `Roadmap` and `Resume Builder` dark mode). Furthermore, on `1440px` desktop, top-right header action groups wrap onto two uneven rows (`Resume Builder`, `Resume Analysis`, `Company Suggestions`) while staying horizontal on `Dashboard` and `Roadmap`. |
| **Expected Behaviour** | A single reusable `<Button variant="primary | secondary | ghost | danger" size="sm | md | lg">` component with one consistent primary brand accent in both Light and Dark modes, and a standardized `PageHeader` layout keeping 1–2 primary/secondary actions cleanly aligned on a single horizontal row on desktop. |
| **Problem Explanation** | Hand-coded inline Tailwind classes across 16 files inevitably drift, confusing users about which CTA is the primary action on each page. |
| **User Impact** | Weakened action hierarchy and an unpolished, patchwork visual impression across screens. |
| **Recommendation** | Create shared UI primitives (`/src/components/ui/Button.tsx`, `Card.tsx`, `PageHeader.tsx`, `Badge.tsx`, `Input.tsx`) and adopt them uniformly across all views. |
| **Priority** | **High** |
| **Effort** | Medium–High (1.5–2 days) |
| **Evidence** | Visual inspection of `resume-builder-dark-1440.png`, `resume-analysis-light-1440.png`, `roadmap-dark-1440.png`, `companies-light-1440.png`, `dashboard-light-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `FRM-001` — Profile Form Lacks Cancel/Reset, Dirty-State Warning, Validation & Fails to Sync Loaded Resume Draft

| Field | Details |
|---|---|
| **Issue ID** | `FRM-001` |
| **Issue Title** | Career Profile omits Cancel/Reset, client-side URL/phone validation, required markers, and leaves Resume Builder preview stale |
| **Category** | Forms & User Profile |
| **Affected Page** | `profile` & `resume-builder` |
| **Component** | `ProfileView`, `ResumeBuilderView` |
| **File Path** | `/src/components/ProfileView.tsx`, `/src/components/ResumeBuilderView.tsx` |
| **Current Behaviour** | `ProfileView` has no Cancel/Discard button (`hasCancelOrResetButton: false`), no indicator for unsaved changes, no `*` required-field markers, no URL validation feedback on LinkedIn/GitHub fields, and an unbalanced layout leaving ~35% blank void on the right side of a `1440px` screen. Additionally, editing Full Name from `"Asha Rao"` to `"Jordan Patel QA"` updated the sidebar immediately, **but** navigating to `Resume Builder` still rendered `"Asha Rao"` in the live resume preview and Personal Details form. |
| **Expected Behaviour** | Provide explicit required indicators, inline format validation (URL/phone), a `Discard Changes` button + dirty-state banner when edited, a balanced layout (or companion Profile Completeness / Context Sync summary panel in the right column on desktop), and a clear prompt or option to sync updated profile contact fields into the active resume. |
| **Problem Explanation** | Profile subtitles explicitly promise `"Shared automatically with Resume Builder, Skill Gap, Roadmap, AI Career Guide, and Company Suggestions"`, so stale personal details in Resume Builder directly contradict the UI copy. |
| **User Impact** | Users expect profile updates to reflect in their resume and lack safe recovery (`Cancel`) or validation guidance when editing profile data. |
| **Recommendation** | Add dirty-state tracking with `Reset` button, Zod/inline field validation, a right-hand Profile Completeness card on desktop, and a `"Sync from Profile"` button (or auto-sync prompt) inside `ResumeBuilderView`. |
| **Priority** | **High** |
| **Effort** | Medium (0.5–1 day) |
| **Evidence** | Live Playwright Journey 3 (`runtime-audit-data.json`: `profileEditPreview.hasCancelOrResetButton: false`); visual comparison of `profile-light-1440.png` and `resume-builder-dark-1440.png` (sidebar says `Jordan Patel QA`, preview still says `Asha Rao`). |
| **Verification** | **Partially Verified** (Preview Mode verified live; live PostgreSQL `PUT /api/profile` persistence not tested) |
| **Confidence** | **High** |

---

### `FE-001` — Zero React Error Boundaries Leave the Entire SPA Vulnerable to White-Screen Crashes

| Field | Details |
|---|---|
| **Issue ID** | `FE-001` |
| **Issue Title** | No React ErrorBoundary wraps the root app or workspace views |
| **Category** | Frontend Experience & Resilience |
| **Affected Page** | Global Application |
| **Component** | `main.tsx` / `App.tsx` |
| **File Path** | `/src/main.tsx`, `/src/App.tsx` |
| **Current Behaviour** | Neither `/src/main.tsx` nor `/src/App.tsx` wraps the component tree or active workspace views in a React `ErrorBoundary`. Any runtime rendering exception (e.g., malformed AI JSON payload or null nested field) crashes the entire React tree to a blank screen with zero recovery button. |
| **Expected Behaviour** | Wrap the application root and the `<WorkspaceShell>` route outlet in dedicated `ErrorBoundary` components with a calm fallback UI, helpful message, and `"Reload Section"` / `"Return to Dashboard"` recovery actions. |
| **Problem Explanation** | AI-driven data pipelines (`ResumeAnalysis`, `Roadmap`, `CareerGuide`) carry higher schema-variance risk than static CRUD apps; an unguarded render tree turns minor payload anomalies into catastrophic blank screens. |
| **User Impact** | Complete loss of UI usability without explanation if any component throws during render. |
| **Recommendation** | Add a reusable `ErrorBoundary` class component wrapping both `<App />` and the active workspace content pane. |
| **Priority** | **High** |
| **Effort** | Low (1–2 hours) |
| **Evidence** | Source code inspection of `/src/main.tsx`, `/src/App.tsx`, and grep across `/src` confirming **0** `ErrorBoundary` or `componentDidCatch` implementations. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

## Medium Priority Issues (9)

### `RESP-002` — Landing Page Triggers 3px Horizontal Overflow at Tablet (`768px`)

| Field | Details |
|---|---|
| **Issue ID** | `RESP-002` |
| **Issue Title** | Horizontal overflow (`scrollWidth: 771px > innerWidth: 768px`) on Landing Page at 768px tablet breakpoint |
| **Category** | Responsive Design |
| **Affected Page** | `/` (`LandingPage`) |
| **Component** | `LandingPage` |
| **File Path** | `/src/components/LandingPage.tsx` |
| **Current Behaviour** | At exactly `768px` width (standard portrait tablet), `document.documentElement.scrollWidth` measures `771px` (`+3px` horizontal overflow). |
| **Expected Behaviour** | `scrollWidth <= innerWidth` across all 6 tested breakpoints (`375px` through `1920px`) with zero horizontal scrollbar. |
| **Problem Explanation** | Even subtle 3px overflow causes unwanted horizontal rubber-banding on iPad/tablet touch browsers. |
| **User Impact** | Slight horizontal wiggle/scroll jitter on portrait tablets. |
| **Recommendation** | Inspect the `md:` grid/flex items on `LandingPage.tsx` (specifically the top nav bar and hero/metrics row at `768px`), ensure `min-w-0` on grid children and `overflow-x-clip` on the outer landing wrapper. |
| **Priority** | **Medium** |
| **Effort** | Low (1 hour) |
| **Evidence** | Live Playwright viewport sweep (`runtime-audit-data.json`: `viewports.landing["768"]: { sw: 771, iw: 768, overflowX: true }`). |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `RESP-003` — Mobile Dashboard Quick Actions Form Awkward Staircase & Push KPIs Completely Below Fold

| Field | Details |
|---|---|
| **Issue ID** | `RESP-003` |
| **Issue Title** | Three stacked intrinsic-width buttons on 375px mobile Dashboard waste vertical space and push KPIs off-screen |
| **Category** | Responsive Design & Mobile UX |
| **Affected Page** | `dashboard` (`375px` & `390px`) |
| **Component** | `DashboardView` header actions |
| **File Path** | `/src/components/DashboardView.tsx:167–192` |
| **Current Behaviour** | On `375×812` mobile, `Build Resume`, `Upload PDF / DOCX`, and `Download Report PDF` wrap onto 3 separate left-aligned rows of unequal widths, leaving right-side gaps and pushing the entire KPI summary grid below the 812px viewport fold. |
| **Expected Behaviour** | Make `Build Resume` a clean full-width primary CTA on mobile with the two secondary actions neatly paired side-by-side (`grid-cols-2`) or tucked into a compact action row, bringing the `Career Readiness` KPI cleanly above the fold. |
| **Problem Explanation** | Jagged stacked buttons look unpolished on phones and degrade above-the-fold information density. |
| **User Impact** | Mobile users must scroll past a preview banner, 3 uneven buttons, and a tall gradient card before seeing any career metric. |
| **Recommendation** | Apply `grid grid-cols-2 sm:flex` (with `col-span-2 sm:col-span-1` on `Build Resume`) to the Dashboard header action group. |
| **Priority** | **Medium** |
| **Effort** | Low (1 hour) |
| **Evidence** | Visual inspection of `docs/ui-ux-audit/evidence/dashboard-light-375.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `THM-001` — Duplicated Theme Switcher on Desktop & Awkward Hero Placement on Landing Page

| Field | Details |
|---|---|
| **Issue ID** | `THM-001` |
| **Issue Title** | Two simultaneous theme toggles on desktop workspace; Landing toggle hidden below hero CTA instead of navbar |
| **Category** | Theme UX & Layout Hygiene |
| **Affected Page** | Global Workspace (`≥1024px`) & `/` (`LandingPage`) |
| **Component** | `WorkspaceShell`, `LandingPage`, `ThemeToggle` |
| **File Path** | `/src/components/WorkspaceShell.tsx:155, 230`, `/src/components/LandingPage.tsx:129` |
| **Current Behaviour** | On desktop (`1366px`, `1440px`, `1920px`), `WorkspaceShell` displays **two visible theme controls at the same time** — an icon toggle (`Dark`/`Light`) in the top-right header AND a full `Light | Dark` segmented switch at the bottom of the left sidebar (`themeToggles: 2`). Meanwhile, on `LandingPage`, the top header has NO theme switch; instead, the segmented toggle floats below the hero footnote. Additionally, `ThemeContext` offers no `System` preference option. |
| **Expected Behaviour** | Show exactly **one** consistent theme toggle per viewport: in the top-right header on `LandingPage` (next to Sign In), and either in the workspace header (hidden from sidebar) OR only in the sidebar on desktop (`lg:hidden` on the header icon button). Add optional `System` mode support. |
| **Problem Explanation** | Duplicate controls create visual clutter and signal uncoordinated chrome layout; hiding the Landing toggle mid-hero breaks user expectations for header-mounted theme toggles. |
| **User Impact** | Minor confusion and redundant UI chrome across every desktop workspace page. |
| **Recommendation** | Add `lg:hidden` to the workspace header `ThemeToggle` (so mobile keeps the header toggle while desktop uses the sidebar footer switch), and move the `LandingPage` `ThemeToggle` (`variant="icon"`) into the top `<header>` bar. |
| **Priority** | **Medium** |
| **Effort** | Low (1 hour) |
| **Evidence** | Live Playwright DOM count (`runtime-audit-data.json`: `dashboard[1440].themeToggles: 2`); visual inspection of `landing-light-1440.png`, `dashboard-light-1440.png`, `dashboard-dark-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `THM-002` — Light Mode Mixes Warm Stone Canvas With Cool Slate Typography/Borders & High-Glare Resume Sheet in Dark Mode

| Field | Details |
|---|---|
| **Issue ID** | `THM-002` |
| **Issue Title** | Warm `stone-50`/`stone-200` neutral tokens clash subtly with cool `slate-*` components; pure white resume preview lacks framing in Dark Mode |
| **Category** | Theme & Color System |
| **Affected Page** | Global Light Mode & `resume-builder` Dark Mode |
| **Component** | `/src/index.css`, `WorkspaceShell`, `DashboardView`, `ResumePreviewSheet` |
| **File Path** | `/src/index.css:23`, `/src/components/DashboardView.tsx`, `/src/components/ResumeBuilderView.tsx` |
| **Current Behaviour** | Light Mode sets `body` to warm `bg-stone-50` (`#fafaf9`) and several borders to `border-stone-200`, while cards, inputs, badges, and headings use cool blue-tinted `slate-900`/`slate-500`/`slate-200`. In Dark Mode on `Resume Builder`, the pure `#ffffff` document preview sits directly against `#0f172a` slate with minimal container bezel framing, creating intense luminance contrast glare. |
| **Expected Behaviour** | Standardize on one cohesive neutral scale (`zinc` or `slate` tokens mapped to semantic CSS variables `--surface-canvas`, `--surface-card`, `--border-subtle`) across both themes, and frame the paper `ResumePreviewSheet` inside a slightly elevated muted mat (`bg-slate-900/90 p-5 ring-1 ring-white/10`) in Dark Mode. |
| **Problem Explanation** | Mixing warm and cool gray scales creates subtle chromatic disharmony across cards and dividers. |
| **User Impact** | Reduced visual cohesion in Light Mode and higher eye strain during long dark-mode resume editing sessions. |
| **Recommendation** | Define semantic CSS custom properties in `/src/index.css` for canvas, surface, elevated surface, muted text, and borders using a single neutral temperature family. |
| **Priority** | **Medium** |
| **Effort** | Medium (0.5–1 day) |
| **Evidence** | Computed style telemetry (`bodyBg: rgb(250, 250, 249)` warm stone vs `bodyColor: oklch(0.208 0.042 265.755)` cool slate); `dashboard-light-1440.png`, `resume-builder-dark-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `VIS-003` — Technical Database Jargon ("PostgreSQL") Leaks Directly Into Consumer-Facing UI Copy

| Field | Details |
|---|---|
| **Issue ID** | `VIS-003` |
| **Issue Title** | User-facing marketing, banners, and page subtitles repeatedly expose internal infrastructure ("PostgreSQL") |
| **Category** | Visual Copy & Product Polish |
| **Affected Page** | `landing`, Global Workspace Preview Banner, `companies`, `company-directory` |
| **Component** | `LandingPage`, `WorkspaceShell`, `CompaniesView` |
| **File Path** | `/src/components/LandingPage.tsx:125`, `/src/components/WorkspaceShell.tsx:249`, `/src/components/CompaniesView.tsx:245, 251` |
| **Current Behaviour** | Consumer copy reads `"PostgreSQL persistence"`, `"Sign in with Google anytime to save your own data to PostgreSQL."`, `"Matched strictly against verified companies in PostgreSQL"`, and `"Verified organizations and custom target companies seeded in PostgreSQL."`. |
| **Expected Behaviour** | Replace developer/database implementation jargon with user-benefit language: `"Cloud-synced workspace"`, `"Sign in with Google anytime to save your progress"`, and `"Matched against our verified hiring directory"`. |
| **Problem Explanation** | Job seekers (including non-technical roles like Product Managers or Analysts) do not care about the backend RDBMS; exposing `"seeded in PostgreSQL"` makes the product feel like an engineering prototype rather than a finished career platform. |
| **User Impact** | Erodes consumer polish and confuses non-engineering job seekers. |
| **Recommendation** | Audit and rewrite all microcopy across `LandingPage`, `WorkspaceShell`, and `CompaniesView` to focus on user outcomes rather than database implementation. |
| **Priority** | **Medium** |
| **Effort** | Low (30 minutes) |
| **Evidence** | Visual inspection of `landing-light-1440.png`, `dashboard-light-1440.png`, `companies-light-1440.png`, `company-directory-mobile-390.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-004` — No Global Toast Notification System; Key CRUD Actions Lack User Confirmation Feedback

| Field | Details |
|---|---|
| **Issue ID** | `UX-004` |
| **Issue Title** | Ad-hoc feedback states: adding/deleting companies and toggling milestones provide no toast confirmation |
| **Category** | UX & Interaction Feedback |
| **Affected Page** | `company-directory`, `dashboard`, `roadmap`, `profile`, `resume-analysis` |
| **Component** | Global Workspace (no Toast provider exists) |
| **File Path** | `/src/App.tsx`, `/src/components/CompaniesView.tsx`, `/src/components/DashboardView.tsx` |
| **Current Behaviour** | Feedback is implemented inconsistently per page: `ProfileView` shows tiny inline green text, `ResumeAnalysisView` mounts a dismissible top banner, and `CompaniesView` (add/delete custom company) and `DashboardView` (milestone toggle) give zero confirmation toast or undo affordance. Deleting a custom company also triggers immediately without a confirmation dialog. |
| **Expected Behaviour** | Provide a lightweight accessible toast queue (`aria-live="polite"`) for save/add/update/delete confirmations (with `Undo` on destructive actions where feasible) plus a confirmation modal before permanently deleting a resume or custom company. |
| **Problem Explanation** | Users performing state mutations need immediate, consistent confirmation — especially for destructive deletions. |
| **User Impact** | Uncertainty after actions and risk of accidental permanent deletion of saved resumes or custom companies. |
| **Recommendation** | Implement a central `<ToastProvider>` with polite `aria-live` announcements and add a reusable confirmation dialog for delete operations. |
| **Priority** | **Medium** |
| **Effort** | Medium (0.5 day) |
| **Evidence** | Source inspection of `/src/App.tsx` and `/src/components/CompaniesView.tsx:210–242, 396–403` (zero toast component anywhere in `/src/`). |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-005` — Authentication UX Limited to Unexplained Google Popup With Raw Error Strings & No Sign-Up Distinction

| Field | Details |
|---|---|
| **Issue ID** | `UX-005` |
| **Issue Title** | Single Google OAuth popup flow lacks dedicated Auth screen, Sign-Up vs Log-In clarity, and friendly popup-blocked recovery |
| **Category** | UX & Onboarding / Authentication |
| **Affected Page** | `/` (`LandingPage`) & Preview Workspace Header |
| **Component** | `LandingPage`, `AuthContext` |
| **File Path** | `/src/context/AuthContext.tsx:66–90`, `/src/components/LandingPage.tsx:50, 111` |
| **Current Behaviour** | There is no dedicated `/sign-in` or `/sign-up` page, no email/password option, and no explanation of how new account creation works vs returning sign-in. Clicking `"Start with Google"` immediately fires `signInWithPopup()`. If a user's browser blocks popups or cancels sign-in, raw Firebase error text is exposed or fails silently without offering a redirect fallback (`signInWithRedirect`). |
| **Expected Behaviour** | Provide a clean authentication modal or `/auth` page clearly explaining `"Sign in or create your free account with Google"`, handle `auth/popup-blocked` gracefully with clear instructions or redirect fallback, and map Firebase error codes to human-friendly messages. |
| **Problem Explanation** | Corporate/mobile browsers frequently block OAuth popups; raw Firebase error codes confuse non-technical users during their very first interaction. |
| **User Impact** | Potential onboarding drop-off for new and returning users on strict mobile or corporate browsers. |
| **Recommendation** | Map Firebase error codes (`auth/popup-blocked`, `auth/popup-closed-by-user`, `auth/network-request-failed`) to friendly inline messages and support fallback auth flow. |
| **Priority** | **Medium** |
| **Effort** | Medium (0.5 day) |
| **Evidence** | Source inspection of `/src/context/AuthContext.tsx:66–90` and `/src/components/LandingPage.tsx:50–120`. |
| **Verification** | **Partially Verified** (Code-inspected; live Google OAuth popup flow NOT TESTED in headless Chromium) |
| **Confidence** | **High** |

---

### `A11Y-005` — Icon-Only Delete Button on Custom Companies Relies on `title` Instead of `aria-label`

| Field | Details |
|---|---|
| **Issue ID** | `A11Y-005` |
| **Issue Title** | Delete custom company icon button lacks accessible `aria-label` |
| **Category** | Accessibility (WCAG 2.2 SC 4.1.2) |
| **Affected Page** | `company-directory` |
| **Component** | `CompaniesView` table row delete button |
| **File Path** | `/src/components/CompaniesView.tsx:396–403` |
| **Current Behaviour** | The trash-icon button rendered for user-added custom companies uses only `title="Delete custom company"` without `aria-label` or screen-reader text (`sr-only`). |
| **Expected Behaviour** | Include `aria-label={`Delete ${company.name}`}` so screen readers announce the specific company being deleted. |
| **Problem Explanation** | Relying solely on `title` produces inconsistent screen-reader announcements and generic context when multiple custom rows exist. |
| **User Impact** | Screen-reader users cannot reliably identify which custom company a delete icon targets. |
| **Recommendation** | Add dynamic `aria-label={`Delete ${company.name}`}` to the button in `CompaniesView.tsx:396`. |
| **Priority** | **Medium** |
| **Effort** | Low (15 minutes) |
| **Evidence** | Code verification at `/src/components/CompaniesView.tsx:396–403` (custom row not pre-populated in Preview Mode default dataset). |
| **Verification** | **Partially Verified** (Source-verified; custom row not persisted in read-only Preview run) |
| **Confidence** | **High** |

---

### `FE-002` — Duplicated ATS Trend Chart Implementation & Unused `motion` Dependency Bloating Package Manifest

| Field | Details |
|---|---|
| **Issue ID** | `FE-002` |
| **Issue Title** | Hand-coded SVG ATS trend chart is duplicated across two components; `motion` package is installed but never imported |
| **Category** | Frontend Architecture & Maintainability |
| **Affected Page** | `dashboard` & `resume-analysis` |
| **Component** | `DashboardView` inline SVG chart vs `AtsScoreTrendCard` |
| **File Path** | `/src/components/DashboardView.tsx:351–447`, `/src/components/AtsScoreTrendCard.tsx`, `/package.json` |
| **Current Behaviour** | Two completely separate hand-coded SVG polyline/area chart implementations exist for the exact same ATS Score History metric, with divergent styling and tooltip behavior — directly contributing to `UX-001`. Meanwhile, `motion` (`^12.23.24`) is listed in `package.json` dependencies despite zero imports anywhere in `/src/`. |
| **Expected Behaviour** | Maintain a single shared, accessible `AtsScoreTrendCard` component reused on both Dashboard and Resume Analysis, and remove unused dependencies from `package.json` (or intentionally adopt `motion` with `MotionConfig reducedMotion="user"`). |
| **Problem Explanation** | Component duplication causes visual drift and synchronization bugs; dead dependencies increase install footprint and audit confusion. |
| **User Impact** | Indirect UX degradation via divergent charts and inconsistent tooltip interactions. |
| **Recommendation** | Replace the inline SVG chart in `DashboardView.tsx` with `<AtsScoreTrendCard />` and prune unused packages during redesign cleanup. |
| **Priority** | **Medium** |
| **Effort** | Low (2 hours) |
| **Evidence** | Source inspection of `/src/components/DashboardView.tsx:351–447`, `/src/components/AtsScoreTrendCard.tsx`, `/package.json`, and repo-wide grep for `from 'motion` (0 matches). |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

## Low Priority Issues (4)

### `NAV-002` — Inconsistent Page Naming Between Sidebar Labels, Top Breadcrumbs & `<h1>` Headings

| Field | Details |
|---|---|
| **Issue ID** | `NAV-002` |
| **Issue Title** | Route names diverge between Sidebar, Breadcrumb, and Page `<h1>` (e.g., `Roadmap` vs `Career Roadmap` vs `Interactive Career Roadmap`) |
| **Category** | Navigation & Information Architecture |
| **Affected Page** | `roadmap`, `profile`, `skill-gap`, `resume-upload`, `resume-analysis` |
| **Component** | `WorkspaceShell` sidebar/breadcrumb vs page `<h1>` headers |
| **File Path** | `/src/components/WorkspaceShell.tsx:37–64`, `/src/components/RoadmapView.tsx` |
| **Current Behaviour** | Sidebar reads `Roadmap`, top breadcrumb reads `Workspace / Career Roadmap`, and page `<h1>` reads `Interactive Career Roadmap`. Similar drift occurs on `Profile` vs `Career Profile`, `Skill Gap` vs `Target Role & Skill Gap Analysis`, and `Resume Upload` vs `Resume Upload & Library`. |
| **Expected Behaviour** | Align sidebar labels and breadcrumb labels 1:1 from a single route-metadata configuration object, and keep `<h1>` titles tightly matched. |
| **Problem Explanation** | Inconsistent nomenclature adds subtle cognitive load when orienting across 10 workspace tools. |
| **User Impact** | Minor orientation friction for first-time users scanning sidebar vs page headers. |
| **Recommendation** | Drive sidebar labels, breadcrumb labels, and `document.title` from a single `ROUTE_META` map. |
| **Priority** | **Low** |
| **Effort** | Low (1 hour) |
| **Evidence** | Visual inspection of `roadmap-dark-1440.png`, `profile-light-1440.png`, `resume-analysis-light-1440.png`, `skill-gap-light-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `UX-006` — Dashboard "Up Next Milestones" Truncates Milestone Titles & Wraps Long Phase Labels Awkwardly

| Field | Details |
|---|---|
| **Issue ID** | `UX-006` |
| **Issue Title** | Nested milestone cards on Dashboard clip action titles (`"Containerize a full-stack app wit..."`) |
| **Category** | UX & Information Hierarchy |
| **Affected Page** | `dashboard` |
| **Component** | `DashboardView` Up Next Milestones widget |
| **File Path** | `/src/components/DashboardView.tsx:450–515` |
| **Current Behaviour** | Inside the 1/3-width right column of `DashboardView`, phase subtitles (`PHASE 2: DISTRIBUTED SYSTEMS & CLOUD DEPLOYMENT`) wrap to 2 uppercase lines while the actual actionable milestone title is single-line truncated (`...`) right next to the status pill. |
| **Expected Behaviour** | Shorten phase badge to `"Phase 2"` (pill/label), allow milestone titles up to 2 lines (`line-clamp-2`) so users can actually read the task before clicking its status button. |
| **Problem Explanation** | Truncating the main task label forces users to leave the Dashboard just to know what milestone they are marking complete. |
| **User Impact** | Reduced utility of the interactive Dashboard milestone checklist. |
| **Recommendation** | Display concise `"Phase 2"` metadata and `line-clamp-2` on milestone titles inside `DashboardView.tsx`. |
| **Priority** | **Low** |
| **Effort** | Low (30 minutes) |
| **Evidence** | Visual inspection of `dashboard-light-1440.png` and `dashboard-dark-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `VIS-004` — Landing Hero Landscape Image (`1376×768`) Heavy Cropping Into Portrait Box (`530×581`)

| Field | Details |
|---|---|
| **Issue ID** | `VIS-004` |
| **Issue Title** | 16:9 hero photograph is heavily cropped vertically (`object-cover`) into a near-square portrait frame, slicing off the resume on the desk |
| **Category** | Visual Design & Asset Optimization |
| **Affected Page** | `/` (`LandingPage`) |
| **Component** | `LandingPage` hero media frame |
| **File Path** | `/src/components/LandingPage.tsx:136–146` |
| **Current Behaviour** | The hero image has natural dimensions `1376×768` (`1.79:1` landscape) but is rendered inside a `530×581` (`0.91:1` portrait) box, cropping out over half of the original horizontal frame (notice the printed resume on the right side is half-sliced off at the border in `landing-light-1440.png`). |
| **Expected Behaviour** | Match container aspect ratio closer to `4:3` or `3:2` (or provide an appropriately proportioned asset in modern `.webp`/`.avif` format) so the subject composition remains balanced and transfer weight is minimized. |
| **Problem Explanation** | Severe aspect-ratio mismatch wastes downloaded image pixels and cuts key focal details (the printed resume) off the frame edge. |
| **User Impact** | Slightly awkward visual crop and avoidable image payload overhead on mobile connections. |
| **Recommendation** | Adjust the hero image container aspect ratio (`aspect-[4/3] lg:aspect-[5/4]`) or export a dedicated cropped WebP asset with `width`/`height` attributes and `fetchpriority="high"`. |
| **Priority** | **Low** |
| **Effort** | Low (1 hour) |
| **Evidence** | Live Playwright image inspection (`runtime-audit-data.json`: `nat: "1376x768"`, `ren: "530x581"`) + `landing-light-1440.png`. |
| **Verification** | **Verified** |
| **Confidence** | **High** |

---

### `FE-003` — Static Single `document.title` Never Updates Per Active Workspace View

| Field | Details |
|---|---|
| **Issue ID** | `FE-003` |
| **Issue Title** | Browser tab title remains static `"AI Career Assistant"` across all 11 views |
| **Category** | Frontend Experience & Accessibility (WCAG 2.2 SC 2.4.2 Page Titled) |
| **Affected Page** | Global Application |
| **Component** | `App.tsx` |
| **File Path** | `/index.html`, `/src/App.tsx` |
| **Current Behaviour** | Regardless of whether the user is on Dashboard, Resume Builder, or Company Directory, `document.title` stays `"AI Career Assistant"`. |
| **Expected Behaviour** | Dynamically update `document.title` per route (e.g., `"Resume Analysis — AI Career Assistant"`) so browser tabs, history entries, and screen readers clearly identify the active page. |
| **Problem Explanation** | WCAG 2.2 SC 2.4.2 (Level A) requires distinct, descriptive page titles to help assistive technology and multi-tab users orient themselves. |
| **User Impact** | Harder tab switching and degraded screen-reader orientation when moving between modules. |
| **Recommendation** | Add a small `useEffect` synced with the route metadata map to set `document.title = `${routeTitle} — AI Career Assistant`` on every view transition. |
| **Priority** | **Low** |
| **Effort** | Low (30 minutes) |
| **Evidence** | Live Playwright inspection (`document.title === "AI Career Assistant"` on Landing and all workspace views); `/src/App.tsx` has no `document.title` updates. |
| **Verification** | **Verified** |
| **Confidence** | **High** |
