# Database Source & Deployment Configuration Verification Report

**Application:** AI Career Assistant  
**Investigation Date:** `2026-12-06`  
**Mode:** Strictly Read-Only Investigation (Zero DB writes, zero code changes, `DB_PROVIDER` unchanged)  
**Conclusion:** **UNCONFIRMED AS EXTERNAL PRODUCTION SOURCE — OWNER VERIFICATION IN GCP CONSOLE REQUIRED**

---

## 1. Current Application Database

- **Configured Database Name (`SQL_DB_NAME`):** `cloud_sql_development_database`
- **Database Engine:** `PostgreSQL 18.6` (`x86_64-pc-linux-gnu`)
- **Application Wiring:**
  - Runtime pool (`src/db/index.ts`): Connects exclusively via `process.env.SQL_HOST`, `process.env.SQL_DB_NAME`, `process.env.SQL_USER`, and `process.env.SQL_PASSWORD`.
  - Schema / Drizzle Kit (`src/db/drizzle.config.ts`): Connects exclusively via `process.env.SQL_HOST`, `process.env.SQL_DB_NAME`, `process.env.SQL_ADMIN_USER`, and `process.env.SQL_ADMIN_PASSWORD`.
- **Observed Data & Activity (Metadata Only — Zero PII):**
  - 10 active Drizzle tables (`56` rows total: `1` user, `1` profile, `4` resumes, `6` resume analyses, `1` skill gap analysis, `1` roadmap, `13` roadmap items, `0` chat messages, `24` companies, `5` company suggestions) + `1` unreferenced legacy table `mock_interviews` (`1` row).
  - Activity timestamps span `2026-11-29T13:35:30Z` (user creation) to `2026-12-05T06:51:10Z` (latest resume update and resume analysis).

---

## 2. Current Cloud SQL Instance

- **Cloud SQL Instance Connection Name:** `static-solution-6drm3:asia-southeast1:ai-studio-75c9dd74`
  - **GCP Project Hosting Cloud SQL:** `static-solution-6drm3` (matches `firebase-applet-config.json` `projectId` and `authDomain: static-solution-6drm3.firebaseapp.com`).
  - **Region:** `asia-southeast1`
  - **Instance ID:** `ai-studio-75c9dd74` (matches the AI Studio applet ID prefix `75c9dd74-...`, confirming it was provisioned by AI Studio specifically for this applet).
- **Connection Transport:** Cloud SQL Unix socket mounted at `/app/cloudsql/static-solution-6drm3:asia-southeast1:ai-studio-75c9dd74` (only 1 socket entry exists inside `/app/cloudsql`).
- **Databases Present on This Cloud SQL Instance (`pg_database`):**
  1. `cloud_sql_development_database` (`9,041,599` bytes) — Sole application database on this instance.
  2. `postgres` (`7,823,887` bytes) — Verified read-only: **0 user tables** in schema `public`.
  3. `cloudsqladmin` (`8,206,015` bytes) — Google Cloud SQL internal system database.
- **Active Connections Snapshot (`pg_stat_activity`):** Only this workspace connection (`cloud_sql_development_database`) and Google's internal `cloudsqlagent` (`cloudsqladmin`). No external production services were observed connected at inspection time.

---

## 3. Database Environment Classification

- **Current Runtime Classification:** **Development (`NODE_ENV="development"`)**
- **Cloud Run Runtime Metadata (Current Workspace Container):**
  - **Cloud Run Service (`K_SERVICE`):** `ais-dev-g6j5ijdpz44sj32zycqog3`
  - **Active Revision (`K_REVISION`):** `ais-dev-g6j5ijdpz44sj32zycqog3-00002-4m6`
  - **Configuration (`K_CONFIGURATION`):** `ais-dev-g6j5ijdpz44sj32zycqog3`
  - **AI Studio Runtime Project / Region:** `ais-asia-northeast1-2036225316` (numeric `536344496089`), region `asia-northeast1`
  - **Development App URL (`APP_URL`):** `https://ais-dev-g6j5ijdpz44sj32zycqog3-536344496089.asia-northeast1.run.app`
- **Database Classification:** Because both the database name (`cloud_sql_development_database`) and runtime (`NODE_ENV=development`, `K_SERVICE=ais-dev-...`) are explicitly labeled **development**, this environment is classified as the **AI Studio Development Environment**.

---

## 4. Production Database Identification & Deployment Inspection

### 4.1 Deployed Application Endpoints Checked (Read-Only HTTP Probes)
- **Local Workspace Server (`http://localhost:3000/api/health`):** `HTTP 200` (`application/json`).
- **Development App URL (`https://ais-dev-g6j5ijdpz44sj32zycqog3-536344496089.asia-northeast1.run.app/api/health`):** `HTTP 302` (AI Studio preview auth gate routing to the same `ais-dev-...` service).
- **Shared / Preview App URL (`https://ais-pre-g6j5ijdpz44sj32zycqog3-536344496089.asia-northeast1.run.app/api/health` and `/api/companies`):** Both returned **`HTTP 404`** (`text/html`), indicating **no Shared/Preview (`ais-pre`) deployment is currently active** at that URL.

### 4.2 Deployment, Container, CI/CD & Secret Manager Inspection
- **Repository Deployment & CI/CD Files:** Recursive workspace scan confirmed **none exist** in the repository (no `Dockerfile`, `docker-compose.yml`, `cloudbuild.yaml`, `.github/workflows/`, `firebase.json`, `apphosting.yaml`, `app.yaml`, `vercel.json`, `render.yaml`, or `fly.toml`).
- **Environment Variable Names Observed (Metadata Only — Zero Secret Values):**
  - Container runtime DB/Cloud Run env vars: `APP_URL`, `CLOUD_RUN_TIMEOUT_SECONDS`, `GOOGLE_RUNTIME`, `NODE_ENV`, `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`.
  - Local `.env` keys: `MONGODB_USERNAME`, `MONGODB_PASSWORD`, `MONGODB_URI`, `MONGODB_DB_NAME`, `DB_PROVIDER` (`postgres`).
- **GCP / Cloud Run / Secret Manager Visibility Limitations (Critical):**
  - The `gcloud` CLI is **not installed** in this container (`gcloud_not_available`).
  - This container executes inside AI Studio's managed sandbox project (`ais-asia-northeast1-2036225316`), **not** with administrative CLI access to your GCP project (`static-solution-6drm3`) or any other GCP/cloud account.
  - Consequently, this investigation **cannot** directly query:
    - Other Cloud Run services or historical revisions deployed to `static-solution-6drm3` (e.g., via AI Studio's "Deploy to Cloud Run" flow) or another GCP project.
    - Other Cloud SQL instances in `static-solution-6drm3` or another GCP project.
    - Google Secret Manager entries or external hosting platforms (Vercel, Render, Railway, AWS, etc.).

### 4.3 Production Database Status
- **Production Database Identification:** **UNCONFIRMED.** No separate production PostgreSQL database was discovered in the codebase, workspace environment, or on Cloud SQL instance `static-solution-6drm3:asia-southeast1:ai-studio-75c9dd74`, **and** external GCP/Cloud Run production services cannot be enumerated from inside this container.

---

## 5. Other Database Configurations Discovered

| Database / Store | Reference Found? | Details |
| :--- | :---: | :--- |
| Secondary PostgreSQL (`DATABASE_URL`, `POSTGRES_URL`, staging/prod PG) | **No** | Zero references in `src/`, `server/`, `server.ts`, `package.json`, or `.env.example`. |
| Another Cloud SQL Instance | **No** | Only 1 socket mounted at `/app/cloudsql/static-solution-6drm3:asia-southeast1:ai-studio-75c9dd74`. |
| Externally Hosted PostgreSQL (Supabase, Neon, RDS, Railway, etc.) | **No** | Zero references found anywhere in the repository. |
| Firebase Firestore | **No** | `firebase-applet-config.json` has no `firestoreDatabaseId`; Firebase is used solely for **Firebase Authentication** (`static-solution-6drm3`). |
| MongoDB Atlas (`ai_career_assistant`) | **Yes (Target)** | Configured as the Phase 3–5 migration **target** database (currently `0` documents; inactive while `DB_PROVIDER="postgres"`). |

---

## 6. Evidence Supporting Conclusion

1. **Single App-Bound Cloud SQL Instance:** `ai-studio-75c9dd74` in project `static-solution-6drm3` matches this applet's ID prefix (`75c9dd74`) and Firebase Auth project (`static-solution-6drm3`), and contains only one non-system database (`cloud_sql_development_database`).
2. **Real Workspace Usage Data:** `cloud_sql_development_database` holds the app's seeded 24 companies and active user records created/updated between `2026-11-29` and `2026-12-05`.
3. **No Active Shared/Preview Service:** The Shared App URL (`ais-pre-...`) returned `HTTP 404` on `/api/health` and `/api/companies`.
4. **Explicit Development Labeling + Missing GCP Control-Plane Access:** Both `NODE_ENV=development` and `SQL_DB_NAME=cloud_sql_development_database` indicate a development workspace, and without `gcloud` / GCP Console access into `static-solution-6drm3`, we cannot rule out a separately deployed Cloud Run production service pointing at a different database.

---

## 7. Is `cloud_sql_development_database` the Authoritative Source?

**Status: UNCONFIRMED (Likely the only database if you have never deployed a separate production Cloud Run service, but NOT conclusively proven from inside this container.)**

- **If you have ONLY used this AI Studio app in the development preview (`ais-dev-...`) and have NOT deployed a separate production Cloud Run service with its own database:** Then `cloud_sql_development_database` on `static-solution-6drm3:asia-southeast1:ai-studio-75c9dd74` **is** your sole and authoritative database.
- **If you HAVE previously clicked "Deploy to Cloud Run" (or deployed externally) and provisioned a separate production database:** Then a separate production database may hold real user data that is **not** inside `cloud_sql_development_database`.

---

## 8. Owner Verification Checklist Required Before Phase 5 Stage B

Please verify these 3 items in your **Google Cloud Console** (project `static-solution-6drm3`, or any other GCP project you use) and confirm before we run Stage B:

1. **Cloud Run Services:** Open **Cloud Run** in `static-solution-6drm3`. Is there any deployed production service for AI Career Assistant besides the AI Studio dev container? If yes, check its **Variables & Secrets** tab for `SQL_HOST` and `SQL_DB_NAME`.
2. **Cloud SQL Instances & Databases:** Open **Cloud SQL** in `static-solution-6drm3`. Besides `ai-studio-75c9dd74` (`cloud_sql_development_database`), is there any other Cloud SQL instance or any other database (e.g., a production database) holding user data?
3. **Explicit Source Confirmation:** Reply confirming either:
   - **"Confirmed: `cloud_sql_development_database` is my authoritative source — proceed to Phase 5 Stage B"**, **OR**
   - Provide details on the separate production database so we audit and back up that database instead.

> **Additional Operational Note Discovered During Investigation:** Because this Cloud Run development container cold-restarted on `2026-12-06`, the ephemeral local `.backups/` directory created on `2026-12-05` did not persist across the container restart. Once you confirm the authoritative source database, we will generate and verify a fresh PostgreSQL backup immediately before executing Stage B (and recommend exporting a copy outside the ephemeral container).
