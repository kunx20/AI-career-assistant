# Phase 4 — Backend Code Migration Log (PostgreSQL / Drizzle ORM → MongoDB Node.js Driver)

## 1. Architectural Safeguard: Zero-Downtime Dual-Provider Feature Flag

Per Phase 4 requirements, **PostgreSQL remains the active production application database** until Phase 5 data migration and parity validation are explicitly approved and completed.

- **Feature Flag (`src/db/provider.ts`)**:
  - `getActiveDatabaseProvider()` inspects `process.env.DB_PROVIDER` (or legacy alias `DB_BACKEND`).
  - **Strict Default**: `'postgres'` whenever unset, empty, or set to any value other than `'mongodb'` / `'mongo'`.
  - **Opt-In Cutover**: Only switches runtime database operations to MongoDB when `DB_PROVIDER="mongodb"` is explicitly configured.
- **Zero Destructive Changes**:
  - Existing PostgreSQL database, Drizzle schema (`src/db/schema.ts`), Drizzle migrations, and `pg` / `drizzle-orm` dependencies remain 100% intact.
  - Firebase Authentication (`src/middleware/auth.ts`, `src/context/AuthContext.tsx`) and React UI components were not modified.
  - Rollback to PostgreSQL is instantaneous (unset `DB_PROVIDER` or set `DB_PROVIDER="postgres"`).

---

## 2. Modified & Created Files

### Created Files
1. `src/db/provider.ts` — Feature flag resolver (`DatabaseProvider`, `getActiveDatabaseProvider`, `isMongoProviderActive`).
2. `src/db/mongo-repo.ts` — Strongly typed MongoDB repository layer implementing all application CRUD operations, filtering, sorting, `$lookup` joins, atomic embedded updates, and multi-document ACID transactions using the official `mongodb@7.10.0` Node.js Driver.
3. `server/lib/mongo-repo.integration.test.ts` — 10-case live MongoDB Atlas integration suite exercising every repository method, cross-user ownership check, `$lookup` context assembly, and multi-document ACID transaction against an isolated temporary database (`ai_career_p4_test`, dropped in `after()`).
4. `docs/database-migration/CODE_MIGRATION_LOG.md` — This migration log.

### Modified Files (Planned Phase 4 Scope Only)
1. `src/db/users.ts` — Routes `getOrCreateUserWithProfile()` to `mongoGetOrCreateUserWithProfile()` when `isMongoProviderActive()`, preserving the existing Drizzle PostgreSQL path as default.
2. `server/lib/user-context.ts` — Routes `buildUserContext()` to `mongoBuildUserContext()` when `isMongoProviderActive()`, preserving the existing Drizzle PostgreSQL path as default.
3. `server/routes/api.ts` — Dual-provider wiring across all 19 database-backed API endpoints while preserving identical HTTP contracts, numeric `id` fields, Firebase `uid` ownership checks, and validation schemas.
4. `server.ts` — Loads `.env` through dotenv (with override behavior based on `NODE_ENV`), invokes `ensureMongoIndexes()` on startup **only** when `isMongoProviderActive()`, logs the active `dbProvider`, and wires `SIGTERM`/`SIGINT` graceful shutdown calling `closeMongoClient()`.
5. `src/lib/mongo-setup.test.ts` — Added unit tests confirming `getActiveDatabaseProvider()` strictly defaults to `'postgres'` and only activates `'mongodb'` when explicitly set.
6. `.env.example` — Documented `DB_PROVIDER="postgres"` feature flag.

---

## 3. Replaced / Dual-Wired Database Operations Matrix

| API Route / Module | Existing PostgreSQL / Drizzle Operation | MongoDB Driver Repository Operation | Atomicity / Transaction |
| --- | --- | --- | --- |
| `src/db/users.ts` (`getOrCreateUserWithProfile`) | `users` upsert + `profiles` select/insert | `mongoGetOrCreateUserWithProfile` (`users.findOneAndUpdate` with embedded `profile`) | Single-document atomic upsert |
| `server/lib/user-context.ts` (`buildUserContext`) | 7 SQL queries (`profiles`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `roadmap_items`, `company_suggestions JOIN companies`) | `mongoBuildUserContext` (parallel queries + `company_suggestions` `$lookup` → `companies`) | Read-consistent parallel queries |
| `GET /api/companies` | `SELECT * FROM companies ORDER BY name` + filter | `mongoListCompanies` (`companies.find().sort({ name: 1 })` + `q`/`industry`/`location` filter) | Single-collection read |
| `POST /api/me/init` | `getOrCreateUserWithProfile` | `mongoGetOrCreateUserWithProfile` via `src/db/users.ts` | Single-document atomic upsert |
| `DELETE /api/me` | `DELETE FROM users WHERE id = $1` (`ON DELETE CASCADE`) | `mongoDeleteUserAccountCascade` | **Multi-document ACID Transaction** across 7 collections (`company_suggestions`, `chat_messages`, `roadmaps`, `skill_gap_analyses`, `resume_analyses`, `resumes`, `users`) |
| `GET /api/profile` | `SELECT * FROM profiles WHERE user_id = $1` | `mongoGetProfileByUserId` | Single-document read (`users.profile`) |
| `PUT /api/profile` | `UPDATE profiles ...` / `INSERT INTO profiles` | `mongoUpsertProfile` | Single-document atomic `findOneAndUpdate` |
| `fillEmptyProfileFields` helper | `SELECT` + `UPDATE profiles` | `mongoFillEmptyProfileFields` | Single-document atomic update |
| `POST /api/resumes/build` | `SELECT count` + `INSERT INTO resumes` | `mongoCountResumesByUser` + `mongoCreateResume` | Sequence allocation + insert |
| `POST /api/resumes/upload` | `SELECT count` + `INSERT INTO resumes` + profile fill | `mongoCountResumesByUser` + `mongoCreateResume` + `mongoFillEmptyProfileFields` | Sequence allocation + insert |
| `GET /api/resumes` | `SELECT * FROM resumes WHERE user_id = $1 ORDER BY created_at DESC` | `mongoListResumesByUser` | Indexed read (`userId`, `createdAt: -1`) |
| `GET /api/resumes/:id` | `SELECT * FROM resumes WHERE id = $1 AND user_id = $2` | `mongoGetResumeById` | Ownership-scoped single-doc read |
| `PUT /api/resumes/:id` | `UPDATE resumes SET ... WHERE id = $1 AND user_id = $2` | `mongoUpdateResume` | Ownership-scoped atomic `findOneAndUpdate` |
| `DELETE /api/resumes/:id` | `DELETE FROM resumes` (`CASCADE` analyses, `SET NULL` skill gaps) | `mongoDeleteResumeCascade` | **Multi-document ACID Transaction** (`resumes`, `resume_analyses`, `skill_gap_analyses`) |
| `GET /api/resumes/:id/pdf` | `SELECT * FROM resumes WHERE id = $1 AND user_id = $2` | `mongoGetResumeById` | Ownership-scoped read |
| `POST /api/resumes/:id/analyze` | `SELECT resume`, `SELECT profile`, `INSERT resume_analyses` | `mongoGetResumeById`, `mongoGetProfileByUserId`, `mongoCreateResumeAnalysis` | Sequence allocation + insert |
| `GET /api/resumes/:id/analyses` | `SELECT ... FROM resume_analyses ORDER BY created_at DESC LIMIT 15` | `mongoListResumeAnalysesHistory` (projected latest 15, reversed chronologically) | Indexed projected read |
| `GET /api/resumes/:id/analysis` | `SELECT * FROM resume_analyses ORDER BY created_at DESC LIMIT 1` | `mongoGetLatestResumeAnalysis` | Indexed read |
| `POST /api/skill-gap` | `UPDATE profiles.target_role` + `INSERT skill_gap_analyses` | `mongoCreateSkillGapAndSyncRole` | **Multi-document ACID Transaction** (`users.profile.targetRole` + `skill_gap_analyses`) |
| `GET /api/skill-gap/latest` | `SELECT * FROM skill_gap_analyses ORDER BY created_at DESC LIMIT 1` | `mongoGetLatestSkillGap` | Indexed read |
| `POST /api/roadmap` | `UPDATE roadmaps SET status='ARCHIVED'` + `INSERT roadmaps` + `INSERT roadmap_items` | `mongoCreateActiveRoadmap` | **Multi-document ACID Transaction** (archive prior `ACTIVE` + insert new `ACTIVE` with embedded `items[]`) |
| `PATCH /api/roadmap/items/:id` | `SELECT item` + `SELECT roadmap` + `UPDATE roadmap_items` + `SELECT siblings` | `mongoUpdateRoadmapItemStatus` | Single-document atomic positional update (`{ userId, 'items.id': itemId }`) |
| `GET /api/chat` | `SELECT * FROM chat_messages ORDER BY created_at ASC` | `mongoListChatMessages` | Indexed chronological read |
| `POST /api/chat` | `INSERT chat_messages` (user + assistant) + `buildUserContext` | `mongoInsertChatMessage` + `mongoBuildUserContext` | Sequence allocation + insert |
| `DELETE /api/chat` | `DELETE FROM chat_messages WHERE user_id = $1` | `mongoClearChatMessages` | Ownership-scoped delete |
| `POST /api/company-suggestions` | `SELECT companies` + `DELETE company_suggestions` + `INSERT company_suggestions` | `mongoListCompaniesById` + `mongoReplaceCompanySuggestions` | **Multi-document ACID Transaction** (`deleteMany` + `insertMany`) |

---

## 4. Verification Summary

- **Unit Test Suite (`npm test`)**: **69/69 passed** (0 failures), including all original tests plus MongoDB setup, transient error classification, and `DB_PROVIDER` default safeguard tests.
- **Live MongoDB Atlas Integration Suite (`server/lib/mongo-repo.integration.test.ts`)**: **10/10 passed** against isolated temporary database `ai_career_p4_test` (dropped cleanly after completion), verifying all CRUD operations, filtering, sorting, `$lookup`, cross-user ownership isolation, `_id` stripping, and all 5 multi-document ACID transactions.
- **TypeScript & Vite Build**: `tsc --noEmit` (`lint_applet`) passed with 0 errors; `vite build` (`compile_applet`) succeeded cleanly.
- **PostgreSQL Production Safeguard**: Verified active server continues serving live traffic from PostgreSQL (`DB_PROVIDER` defaults to `'postgres'`), and `ai_career_assistant` on MongoDB Atlas remains empty (0 documents) ready for Phase 5 ETL migration.

## 5. Deferred / Not Yet Executed (Intentional Phase 4 Boundary)

- End-to-end live HTTP route execution with `DB_PROVIDER=mongodb` against real migrated user records is intentionally deferred until Phase 5 populates `ai_career_assistant` from PostgreSQL.
- Live Gemini/Groq AI generation calls (`POST /api/resumes/:id/analyze`, `POST /api/skill-gap`, `POST /api/roadmap`, `POST /api/chat`) were not triggered during Phase 4 repository testing to avoid external AI side effects; their persistence layers were tested directly via the MongoDB repository integration suite.
