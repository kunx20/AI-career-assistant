# Phase 1: Complete PostgreSQL Audit (Read-Only)

**Application:** AI Career Assistant  
**Source Database:** PostgreSQL (Google Cloud SQL Developer Edition via Unix socket `SQL_HOST`)  
**Current Data Layer:** Drizzle ORM `0.45.4` + `drizzle-kit 0.31.11` + `pg 8.23.1`  
**Auth Provider:** Firebase Authentication (`firebase 13.4.0` client / `firebase-admin 14.5.1` server)  
**Audit Policy:** Strictly read-only — zero application code or database schema changes made. Zero PII included.

---

## 1. Schema & Data Architecture Inventory

All 10 PostgreSQL tables are defined in `src/db/schema.ts` (lines 1–178). Every table uses PostgreSQL `serial` auto-incrementing integer primary keys (`id`) and snake_case physical column names mapped to camelCase TypeScript properties. No PostgreSQL native `ENUM` types are declared (string enums are stored in `text` columns and validated in Zod in `src/lib/schemas.ts`).

### 1.1 Table Summary Matrix

| # | Table Name (`src/db/schema.ts`) | PK | Foreign Keys & Cascade Rules | Unique Constraints | JSONB Columns | Timestamps |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `users` (L16–21) | `id` (`serial`) | None | `uid` (`UNIQUE NOT NULL`) | None | `created_at` (`NOT NULL DEFAULT now()`) |
| 2 | `profiles` (L24–39) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`) | `user_id` (`UNIQUE NOT NULL`, enforces 1:1) | `skills` (`string[]`, default `[]`) | `updated_at` (`NOT NULL DEFAULT now()`) |
| 3 | `resumes` (L42–54) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`) | None | `content` (`ResumeContent`) | `created_at`, `updated_at` (`NOT NULL DEFAULT now()`) |
| 4 | `resume_analyses` (L57–69) | `id` (`serial`) | `resume_id -> resumes.id` (`ON DELETE CASCADE`), `user_id -> users.id` (`ON DELETE CASCADE`) | None | `report` (`ResumeAnalysisReport`) | `created_at` (`NOT NULL DEFAULT now()`) |
| 5 | `skill_gap_analyses` (L72–85) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`), `resume_id -> resumes.id` (`ON DELETE SET NULL`, nullable) | None | `existing_skills`, `missing_skills`, `recommended_skills` (`string[]`, default `[]`) | `created_at` (`NOT NULL DEFAULT now()`) |
| 6 | `roadmaps` (L88–99) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`), `skill_gap_id -> skill_gap_analyses.id` (`ON DELETE SET NULL`, nullable) | None | None | `created_at` (`NOT NULL DEFAULT now()`) |
| 7 | `roadmap_items` (L102–114) | `id` (`serial`) | `roadmap_id -> roadmaps.id` (`ON DELETE CASCADE`) | None | None | `completed_at` (nullable) |
| 8 | `chat_messages` (L117–125) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`) | None | None | `created_at` (`NOT NULL DEFAULT now()`) |
| 9 | `companies` (L128–135) | `id` (`serial`) | None (shared global directory) | `name` (`UNIQUE NOT NULL`) | `roles` (`string[]`, default `[]`) | None |
| 10 | `company_suggestions` (L138–148) | `id` (`serial`) | `user_id -> users.id` (`ON DELETE CASCADE`), `company_id -> companies.id` (`ON DELETE CASCADE`) | None | None | `created_at` (`NOT NULL DEFAULT now()`) |

### 1.2 Relationship Graph & Cardinality
- `users` **1 : 1** `profiles` (`profiles.user_id` unique FK, `ON DELETE CASCADE`)
- `users` **1 : N** `resumes` (`resumes.user_id` FK, `ON DELETE CASCADE`; application enforces max 10 resumes/user in `server/routes/api.ts:74,410,488`)
- `resumes` **1 : N** `resume_analyses` (`resume_analyses.resume_id` FK, `ON DELETE CASCADE`; also denormalizes `user_id -> users.id`, `ON DELETE CASCADE`)
- `users` **1 : N** `skill_gap_analyses` (`ON DELETE CASCADE`); optional **N : 1** `resumes` (`resume_id`, `ON DELETE SET NULL`)
- `users` **1 : N** `roadmaps` (`ON DELETE CASCADE`); optional **N : 1** `skill_gap_analyses` (`skill_gap_id`, `ON DELETE SET NULL`)
- `roadmaps` **1 : N** `roadmap_items` (`roadmap_items.roadmap_id` FK, `ON DELETE CASCADE`)
- `users` **1 : N** `chat_messages` (`chat_messages.user_id` FK, `ON DELETE CASCADE`)
- `users` **M : N** `companies` via join/attribute table `company_suggestions` (`user_id` + `company_id`, both `ON DELETE CASCADE`, carrying AI-generated `reason` and `created_at`)

### 1.3 Nullable Columns, Defaults & Logical Enums
- **Nullable columns**:
  - `resumes.file_url` (`text`, currently always inserted as `null`)
  - `resumes.extracted_text` (`text`, up to 40,000 chars for `UPLOADED` resumes, `null` for `BUILT`)
  - `skill_gap_analyses.resume_id` (`integer`, nullable, `ON DELETE SET NULL`)
  - `roadmaps.skill_gap_id` (`integer`, nullable, `ON DELETE SET NULL`)
  - `roadmap_items.completed_at` (`timestamp`, nullable)
- **Logical String Enums (stored as `text`)**:
  - `resumes.source`: `'BUILT' | 'UPLOADED'`
  - `roadmaps.status`: `'ACTIVE' | 'ARCHIVED'` (default `'ACTIVE'`)
  - `roadmap_items.status`: `'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'` (default `'NOT_STARTED'`)
  - `chat_messages.role`: `'USER' | 'ASSISTANT'`
- **Existing Explicit Indexes**: Only primary keys (`id`) and the 3 unique constraints (`users.uid`, `profiles.user_id`, `companies.name`). **No explicit secondary indexes exist** on `user_id`, `resume_id`, `roadmap_id`, `created_at`, or `(user_id, status)` — MongoDB migration must add proper compound indexes for every hot query path.

### 1.4 JSONB Payload Shapes (`src/lib/schemas.ts`)
- `profiles.skills`: `string[]` (max 60 items, max 80 chars each)
- `resumes.content` (`ResumeContent`, `src/lib/schemas.ts:41–66`):
  - `templateId` (10 template IDs), `personal` (`fullName`, `email`, `phone`, `location`, `linkedin`, `github`, `targetRole`), `summary`, `skills: string[]`, `experience: { company, role, duration, bullets[] }[]`, `projects: { name, techStack, description, link }[]`, `education: { institution, degree, year, score }[]`, `achievements: string[]`
- `resume_analyses.report` (`ResumeAnalysisReport`, `src/lib/schemas.ts:105–138`):
  - Optional `hasJobDescription`, `jdTitleOrSummary`, `structure: string[]`, `missingKeywords: string[]`, `weakSections: { section, issue, priority }[]`, `suggestions: string[]`, `rewrittenExamples: { section, before, after }[]`, `missingSkills: string[]`, optional `deterministicBreakdown` (8 numeric fields)
- `skill_gap_analyses.{existing,missing,recommended}_skills`: `string[]`
- `companies.roles`: `string[]`

---

## 2. Codebase Database Footprint (Exact File & Line Inventory)

Zero raw SQL (`$queryRaw`, `sql\`...\``, `pool.query()`) exists anywhere in the repository. All database access is confined to **4 active runtime files** (plus 2 config/entry references).

### 2.1 Connection & Configuration Files
| File | Lines | Purpose |
| :--- | :--- | :--- |
| `src/db/index.ts` | L1–30 | Creates singleton `pg.Pool` on `global._postgresPool` using `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` and exports `db = drizzle(pool, { schema })`. |
| `src/db/drizzle.config.ts` | L1–38 | Drizzle Kit PostgreSQL migration config using `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`. |
| `server.ts` | L7 | Imports `createPool` from `./src/db/index.ts` (unused symbol in `server.ts` body). |
| `src/lib/db-retry.ts` | L1–119 | Classifies transient PostgreSQL/socket errors (`ENOENT`, `ECONNRESET`, `57P01`, `57P03`, `08006`) vs non-retryable SQL codes (`28P01`, `42P01`, `23505`, `23503`) with bounded exponential backoff (max 3 attempts). |

### 2.2 User Auth Sync (`src/db/users.ts` & `src/middleware/auth.ts`)
| File | Lines | Operation & SQL Pattern |
| :--- | :--- | :--- |
| `src/middleware/auth.ts` | L32–61 | Verifies Firebase ID token via `adminAuth.verifyIdToken(token)` → calls `getOrCreateUserWithProfile(decoded.uid, email, decoded.name)` → attaches `req.dbUser = { id: number, uid: string, email: string }`. |
| `src/db/users.ts` | L11–50 | Wrapped in `withTransientDbRetry`: (1) `SELECT` `users` by `uid` (`LIMIT 1`) to compute `isNew`; (2) `INSERT INTO users ... ON CONFLICT (uid) DO UPDATE SET email = ... RETURNING *`; (3) `INSERT INTO profiles ... ON CONFLICT (user_id) DO NOTHING RETURNING *`; (4) fallback `SELECT` `profiles` by `user_id` if conflict occurred. |

### 2.3 Unified Context Builder (`server/lib/user-context.ts`)
Called by `/api/me/context`, `/api/skill-gap`, `/api/roadmap`, `/api/chat`, `/api/company-suggestions`, and `/api/report/pdf`:

| Lines | Table(s) | Query Pattern |
| :--- | :--- | :--- |
| L24–28 | `profiles` | `SELECT * WHERE user_id = ? LIMIT 1` |
| L30–34 | `resumes` | `SELECT * WHERE user_id = ? ORDER BY created_at DESC` |
| L38–50 | `resume_analyses` | `SELECT * WHERE resume_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1` |
| L52–57 | `skill_gap_analyses` | `SELECT * WHERE user_id = ? ORDER BY created_at DESC LIMIT 1` |
| L59–64 | `roadmaps` | `SELECT * WHERE user_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1` |
| L66–72 | `roadmap_items` | `SELECT * WHERE roadmap_id = ? ORDER BY phase_number ASC, item_order ASC` |
| L76–94 | `company_suggestions` **INNER JOIN** `companies` | `SELECT suggestion + nested company WHERE user_id = ? ORDER BY created_at DESC` |
| L96–101 | `resume_analyses` | `SELECT * WHERE user_id = ? ORDER BY created_at DESC LIMIT 15` (reversed in JS for chronological chart) |

### 2.4 Express API Routes (`server/routes/api.ts`)
All routes use `parseIdParam` (`server/routes/api.ts:99–103`), which currently parses positive **integers** (`Number.parseInt(raw, 10)`).

| Route | Lines | Operation(s) & Notes |
| :--- | :--- | :--- |
| `GET /api/companies` | L151–189 | `SELECT * FROM companies ORDER BY name ASC`; in-memory JS filtering for `q`, `industry`, `location` (case-insensitive via `.toLowerCase()`). No SQL `ILIKE` or full-text search. |
| `POST /api/companies/custom` | L192–228 | **Not persisted to DB** — returns ephemeral `{ id: Date.now(), userId: dbUser.id, ... }`. |
| `DELETE /api/companies/custom/:id` | L231–244 | **Not persisted to DB** — validates integer ID and returns `{ success: true, deletedId }`. |
| `POST /api/me/init` | L250–271 | `SELECT * FROM profiles WHERE user_id = ? LIMIT 1` (user/profile already ensured by `requireAuth`). |
| `GET /api/me/context` | L274–283 | Calls `buildUserContext(req.dbUser!.id)`. |
| `DELETE /api/me` | L286–294 | **`DELETE FROM users WHERE id = ?`** — relies heavily on PostgreSQL `ON DELETE CASCADE` to wipe `profiles`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `roadmap_items`, `chat_messages`, and `company_suggestions`. **Must become explicit transactional cascade delete in MongoDB.** |
| `GET /api/profile` | L297–309 | `SELECT * FROM profiles WHERE user_id = ? LIMIT 1`. |
| `PUT /api/profile` | L312–344 | `INSERT INTO profiles ... ON CONFLICT (user_id) DO UPDATE SET ... RETURNING *` (PostgreSQL upsert). |
| `fillEmptyProfileFields()` | L347–385 | `SELECT` + `UPDATE profiles SET ... WHERE user_id = ?` after resume build/upload. |
| `POST /api/resumes/build` | L388–459 | Count check (`SELECT id FROM resumes WHERE user_id = ?`, max 10) → `INSERT INTO resumes ... RETURNING *` → `fillEmptyProfileFields`. |
| `POST /api/resumes/upload` | L462–578 | Count check (max 10) → PDF/DOCX text extraction + Gemini parse → `INSERT INTO resumes ... RETURNING *` → `fillEmptyProfileFields`. |
| `GET /api/resumes` | L581–593 | `SELECT * FROM resumes WHERE user_id = ? ORDER BY created_at DESC`. |
| `GET /api/resumes/:id` | L596–632 | Ownership-scoped `SELECT` `resumes` by `(id, user_id)` + latest `resume_analyses` by `(resume_id, user_id)`. |
| `PUT /api/resumes/:id` | L635–672 | Ownership-scoped `UPDATE resumes SET title?, content, updated_at WHERE id = ? AND user_id = ? RETURNING *`. |
| `DELETE /api/resumes/:id` | L675–696 | **`DELETE FROM resumes WHERE id = ? AND user_id = ? RETURNING id`** — relies on PostgreSQL `ON DELETE CASCADE` to remove child `resume_analyses` and `ON DELETE SET NULL` to nullify `skill_gap_analyses.resume_id`. **Must be replicated transactionally in MongoDB.** |
| `GET /api/resumes/:id/pdf` | L699–730 | Ownership-scoped `SELECT` `resumes` → `renderAtsResumePdf`. |
| `POST /api/resumes/:id/analyze` | L733–825 | Ownership-scoped `SELECT` `resumes` + `profiles` → ATS calculation + Gemini → `INSERT INTO resume_analyses ... RETURNING *`. |
| `GET /api/resumes/:id/analyses` | L828–879 | Ownership check on `resumes` → `SELECT` latest 15 `resume_analyses` ordered by `(created_at DESC, id DESC)`, reversed in JS. |
| `GET /api/resumes/:id/analysis` | L882–907 | `SELECT * FROM resume_analyses WHERE resume_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`. |
| `POST /api/skill-gap` | L910–964 | Calls `buildUserContext` → `UPDATE profiles SET target_role = ?` → `INSERT INTO skill_gap_analyses ... RETURNING *`. |
| `GET /api/skill-gap/latest` | L967–980 | `SELECT * FROM skill_gap_analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`. |
| `POST /api/roadmap` | L983–1079 | Calls `buildUserContext` → `UPDATE roadmaps SET status = 'ARCHIVED' WHERE user_id = ? AND status = 'ACTIVE'` → `INSERT INTO roadmaps` → bulk `INSERT INTO roadmap_items VALUES (...) RETURNING *`. (Currently non-transactional across the 3 writes; MongoDB should make this atomic/embedded.) |
| `GET /api/roadmap` | L1082–1090 | Calls `buildUserContext` and returns `activeRoadmap`. |
| `PATCH /api/roadmap/items/:id` | L1093–1144 | **`INNER JOIN` `roadmap_items` with `roadmaps`** to verify `roadmaps.user_id = req.dbUser.id` → `UPDATE roadmap_items SET status, completed_at` → `SELECT` sibling items ordered by `(phase_number ASC, item_order ASC)` → recompute progress in JS. |
| `GET /api/chat` | L1147–1162 | `SELECT * FROM chat_messages WHERE user_id = ? ORDER BY created_at ASC`. |
| `POST /api/chat` | L1165–1305 | Calls `buildUserContext` + `SELECT` `chat_messages` history → `INSERT` user message → scope check / Gemini → `INSERT` assistant message. |
| `DELETE /api/chat` | L1308–1316 | `DELETE FROM chat_messages WHERE user_id = ?`. |
| `GET /api/company-suggestions` | L1319–1327 | Calls `buildUserContext` and returns `companySuggestions`. |
| `POST /api/company-suggestions` | L1330–1402 | `SELECT * FROM companies ORDER BY id ASC` → Gemini match → validate IDs → `DELETE FROM company_suggestions WHERE user_id = ?` → bulk `INSERT INTO company_suggestions` → `buildUserContext`. |
| `GET /api/report/pdf` | L1405–1465 | Calls `buildUserContext` → `renderCareerReportPdf`. |

---

## 3. PostgreSQL-Specific Features & Migration Risk Register

| Feature Found | Exact Location(s) | Migration Impact & Required MongoDB Replacement |
| :--- | :--- | :--- |
| **`serial` Auto-Increment Integer PKs (`id: number`)** | `src/db/schema.ts` (all 10 tables), `server/routes/api.ts:99` (`parseIdParam`), `server/routes/api.ts:913`, `src/lib/schemas.ts:143,186`, `src/types/career.ts` | Critical API contract decision for Phase 2: either migrate IDs to MongoDB `ObjectId` strings (updating `parseIdParam`, Zod schemas, and frontend `id: string | number` types cleanly with `P2023` ObjectId validation) OR preserve deterministic integer/legacy ID mapping. |
| **`ON DELETE CASCADE` (8 foreign keys)** | `src/db/schema.ts:27,45,60,63,75,91,105,120,141,144` — relied upon by `DELETE /api/me` (L288) and `DELETE /api/resumes/:id` (L682) | MongoDB has **no database-level `ON DELETE CASCADE`**. Both `DELETE /api/me` and `DELETE /api/resumes/:id` must execute application-level transactional cascade deletes across all dependent collections. |
| **`ON DELETE SET NULL` (2 foreign keys)** | `skill_gap_analyses.resume_id` (L78), `roadmaps.skill_gap_id` (L94) | When deleting a resume in `DELETE /api/resumes/:id`, explicitly nullify `skill_gap_analyses.resumeId = null` inside the same transaction. |
| **`ON CONFLICT DO UPDATE / DO NOTHING`** | `src/db/users.ts:24,36`, `server/routes/api.ts:330` | Replace with MongoDB/Prisma `upsert` backed by `@unique` indexes (`users.uid`, `profiles.userId`). |
| **SQL `INNER JOIN` queries (2 places)** | `server/lib/user-context.ts:91` (`company_suggestions ⋈ companies`), `server/routes/api.ts:1114` (`roadmap_items ⋈ roadmaps`) | Replace with Prisma `include` / `$lookup` or document embedding (e.g., embedding `items[]` inside `Roadmap` eliminates the `roadmap_items` join completely while preserving step-level updates). |
| **SQL JSONB columns (7 columns)** | `profiles.skills`, `resumes.content`, `resume_analyses.report`, `skill_gap_analyses.*_skills`, `companies.roles` | Maps **natively and cleanly** to MongoDB embedded subdocuments / Prisma `type` composite types and native string arrays — major architectural simplification. |
| **SQL Error Code Classification** | `src/lib/db-retry.ts:10–28` (`57P01`, `57P03`, `08006`, `28P01`, `23505`, `23503`) | Update error classifier for MongoDB/Prisma error codes (`P2002` unique constraint, `P2023` malformed ObjectId, `P2025` record not found, `MongoNetworkError` / `MongoServerSelectionError` transient codes). |
| **Zero Raw SQL / Zero `$transaction` / Zero `skipDuplicates`** | Verified across entire repo via `grep` | Low blast radius: no raw SQL, no PostgreSQL full-text `tsvector`, no SQL `groupBy`/aggregations, and no `skipDuplicates` calls exist. |

---

## 4. Data Ownership & Sensitive Auth Flows

1. **Identity Anchor (`Firebase UID`)**:
   - Client authenticates via Firebase Google Sign-In (`src/lib/firebase.ts`, `src/context/AuthContext.tsx`) and sends `Authorization: Bearer <Firebase ID Token>` on every protected `/api/*` request.
   - Server verifies the token via `adminAuth.verifyIdToken(token)` (`src/middleware/auth.ts:34`), extracting `decoded.uid` (opaque external `String` — **must remain `String` in MongoDB, never converted to `ObjectId`**).
2. **Lazy User Provisioning**:
   - On every authenticated request, `requireAuth` calls `getOrCreateUserWithProfile(decoded.uid, email, decoded.name)` (`src/db/users.ts`), ensuring the `users` document and its 1:1 `profiles` document exist atomically.
3. **Tenant Isolation / Ownership Enforcement**:
   - Every user-owned entity (`profiles`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `chat_messages`, `company_suggestions`) carries `userId` referencing `users.id`.
   - Every single-record read/write/delete route (`GET/PUT/DELETE /api/resumes/:id`, `POST /api/resumes/:id/analyze`, `GET /api/resumes/:id/analyses`, `PATCH /api/roadmap/items/:id`) explicitly scopes its `WHERE` clause to `req.dbUser!.id` to prevent cross-tenant IDOR access.
4. **Full Account Erasure (`DELETE /api/me`)**:
   - Currently deletes only `users` by `id` and depends on cascading FKs to erase all 8 user-owned child tables. In MongoDB, this must transactionally delete across every user-scoped collection so zero orphaned PII remains.
5. **Global Shared Collection (`companies`)**:
   - Currently holds 24 seeded verified companies queried publicly by `GET /api/companies` and referenced by `company_suggestions.company_id`. Must be migrated first (or alongside `users`) in Phase 5 ETL before `company_suggestions`.
