# Phase 2: MongoDB Data Model & Architecture Design

**Application:** AI Career Assistant  
**Target Database:** MongoDB (via `MONGODB_URI` environment variable)  
**Target Driver:** Official MongoDB Node.js Driver (`mongodb`) + TypeScript + existing Zod `4.6.7`  
**Explicit Constraints Honored:**
- Official `mongodb` Node.js driver only — **no Prisma**, **no Drizzle ORM for MongoDB**.
- Existing authentication (**Firebase Authentication**, `src/middleware/auth.ts`, `src/lib/firebase.ts`, `src/lib/firebase-admin.ts`) remains **100% unchanged**. External auth ID (`decoded.uid`) is preserved verbatim as a unique indexed `string` — never converted to `ObjectId`. *(Note: Codebase inspection confirmed the active auth provider is Firebase Auth, not Clerk.)*
- Existing PostgreSQL database, data, and `pg`/`drizzle-orm` packages remain **completely intact and untouched** as the read-only ETL source and instant rollback target.

---

## 1. PostgreSQL → MongoDB Collection Mapping (10 Tables → 8 Domain Collections + `counters`)

Rather than blindly copying 10 SQL tables, two tightly coupled bounded relations (`users` ↔ `profiles` and `roadmaps` ↔ `roadmap_items`) are consolidated via document embedding based on actual query access patterns, while unbounded or independently queried entities remain referenced collections.

| # | PostgreSQL Table(s) | MongoDB Collection | Modeling Strategy | Rationale |
| :- | :--- | :--- | :--- | :--- |
| 1 | `users` + `profiles` | **`users`** | **Embed `profile` (1:1)** | Every authenticated request runs `getOrCreateUserWithProfile`, and `buildUserContext`, `/api/me/init`, `/api/profile` always read/write them together. Embedding collapses **4 SQL round-trips into 1 atomic `findOneAndUpdate(..., { upsert: true })`** and eliminates race conditions. Worst-case size < 8 KB. |
| 2 | `resumes` | **`resumes`** | **Referenced (1:N)** | Independently listed, updated, deleted, and downloaded via `/api/resumes/:id`. Each document can store up to 40 KB `extractedText` + 7-section `content`. Bounded to 10/user by app logic. |
| 3 | `resume_analyses` | **`resume_analyses`** | **Referenced (1:N)** | **Unbounded growth** (users can re-analyze resumes arbitrarily many times). Kept separate to stay well below 16 MB and allow lightweight projected history queries (`GET /api/resumes/:id/analyses`, limit 15). |
| 4 | `skill_gap_analyses` | **`skill_gap_analyses`** | **Referenced (1:N)** | **Unbounded history** per user. Queried independently by `{ userId, createdAt: -1 }`. |
| 5 | `roadmaps` + `roadmap_items` | **`roadmaps`** | **Embed `items[]` (1:N bounded)** | Zod caps roadmaps at max 6 phases × 8 steps = **48 items max** (~15 KB total). Embedding eliminates the SQL `INNER JOIN` on `PATCH /api/roadmap/items/:id` and lets step updates verify ownership, mutate the step, and return all sibling items for progress recalculation in **1 atomic `findOneAndUpdate`**. |
| 6 | `chat_messages` | **`chat_messages`** | **Referenced (1:N)** | **Unbounded append-only conversation log**. Must NEVER be embedded in `users` to avoid hitting MongoDB's 16 MB document limit. |
| 7 | `companies` | **`companies`** | **Referenced (Global directory)** | Shared catalog (24 seeded verified companies), queried publicly by `GET /api/companies` and referenced by `company_suggestions`. |
| 8 | `company_suggestions` | **`company_suggestions`** | **Referenced (M:N join collection)** | Stores 4–6 AI-matched company IDs + reasons per user. Joined live via `$lookup` against `companies` so directory URL/role updates propagate immediately without stale snapshots. |
| 9 | *(PostgreSQL `serial` sequences)* | **`counters`** | **Atomic sequence helper** | Provides atomic `$inc` numeric IDs seeded from `MAX(pg_id)` / PG sequence `last_value` so API contracts, frontend TypeScript types, Gemini W7 prompts, and unit tests require **zero breaking changes**. |

> **Explicit Scope Exclusion (`mock_interviews`):** The unreferenced legacy PostgreSQL table `mock_interviews` (1 historical row, absent from `src/db/schema.ts` and unreferenced in `src/`/`server/`) is **explicitly excluded** from MongoDB. No `legacy_mock_interviews_archive` collection will be created in `ai_career_assistant`; the original table and record remain untouched in PostgreSQL and preserved in `.backups/`.

---

## 2. Primary Key & Zero-Breakage ID Strategy

### 2.1 External Auth ID (`users.uid`)
- Preserved verbatim as `uid: string` with a **unique index** `{ uid: 1 }`.
- Never cast or converted to `ObjectId`.

### 2.2 Dual-Layer Document Keys (`_id: ObjectId` + `id: number`)
Every domain document uses:
1. **`_id: ObjectId`**: Native MongoDB primary key (auto-generated on insert, standard MongoDB replication/sharding key).
2. **`id: number`** (unique indexed positive integer):
   - **Migrated rows (Phase 5 ETL)**: Preserve their exact PostgreSQL `serial` `id` verbatim (`1:1`), and all foreign-key references (`userId`, `resumeId`, `skillGapId`, `companyId`, `roadmapId`, embedded `items[].id`) keep their exact integer values alongside optional `userObjectId: ObjectId` where helpful.
   - **New inserts (Runtime)**: Allocated atomically via `getNextSequence(db, 'resumes')` using `counters.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })`. During Phase 5 ETL, each counter is initialized to `max(existing pg id)` so new IDs never collide with migrated rows.

### 2.3 Why This Strategy Beats Exposing Raw `ObjectId` Hex Strings on the API
- **Zero Frontend Breakage**: All 11 React views (`src/types/career.ts`, `src/App.tsx`, `ResumeAnalysisView`, `RoadmapView`, `CompaniesView`, etc.), Preview Mode demo data, and all 64 existing unit tests keep working with zero breaking changes.
- **Zero Gemini Prompt Drift**: `companySuggestionsAiOutputSchema` (`src/lib/schemas.ts:186`) and `buildCompanySuggestionsPrompt` (`server/prompts/workflows.ts:209`) stay 100% compatible.
- **100% Idempotent ETL**: Re-running `scripts/migrate-pg-to-mongo.ts` upserts deterministically on `{ id }` (and `{ uid }` for `users`, `{ name }` for `companies`), guaranteeing zero duplicates.
- **Instant Rollback Parity**: Entity IDs match PostgreSQL `1:1`, so rolling back never breaks active client sessions or cached IDs.
- **Malformed ID Safety**: Every `:id` route continues validating strictly via `parseIdParam` (positive safe integer) AND any internal `ObjectId` helper validates via `isValidObjectId(val)` (`/^[a-fA-F0-9]{24}$/` + `ObjectId.isValid`), eliminating runtime malformed-ID (`BSONError` / `P2023`-equivalent) crashes.

---

## 3. Collection Document Structures (TypeScript Interfaces)

All document types will live in `src/db/mongo-types.ts` (Phase 3) and reuse existing Zod schemas from `src/lib/schemas.ts` (`ResumeContent`, `ResumeAnalysisReport`, `ProfileUpdateInput`, `RoadmapItemStatus`).

### 3.1 `users` Collection (embeds `profile`)
```ts
export interface EmbeddedProfileDoc {
  id: number;          // Preserved PostgreSQL profiles.id (or equals user.id for new users)
  fullName: string;
  phone: string;
  education: string;
  skills: string[];    // Max 60 items
  experience: string;  // Max 2,000 chars
  linkedin: string;
  github: string;
  targetRole: string;
  updatedAt: Date;
}

export interface UserDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID (preserved from PG users.id)
  uid: string;         // Unique Firebase Auth UID (verbatim string)
  email: string;
  createdAt: Date;
  profile: EmbeddedProfileDoc;
}
```
*API serializer maps `user.profile` → `{ id: user.profile.id, userId: user.id, ...user.profile }` (100% identical to `ProfileRecord`).*

### 3.2 `resumes` Collection
```ts
export interface ResumeDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID (preserved from PG resumes.id)
  userId: number;      // References users.id
  title: string;
  source: 'BUILT' | 'UPLOADED';
  content: ResumeContent;
  fileUrl: string | null;
  extractedText: string | null; // Up to 40,000 chars
  createdAt: Date;
  updatedAt: Date;
}
```

### 3.3 `resume_analyses` Collection
```ts
export interface ResumeAnalysisDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  resumeId: number;    // References resumes.id
  userId: number;      // References users.id (tenant isolation)
  atsScore: number;    // 0..100
  report: ResumeAnalysisReport;
  modelName: string;
  createdAt: Date;
}
```

### 3.4 `skill_gap_analyses` Collection
```ts
export interface SkillGapAnalysisDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  userId: number;      // References users.id
  resumeId: number | null; // Nullable ref to resumes.id (nullified on resume delete)
  targetRole: string;
  existingSkills: string[];
  missingSkills: string[];
  recommendedSkills: string[];
  createdAt: Date;
}
```

### 3.5 `roadmaps` Collection (embeds `items[]`)
```ts
export interface EmbeddedRoadmapItemDoc {
  id: number;          // Unique numeric step ID (preserved from PG roadmap_items.id)
  roadmapId: number;   // Mirrors parent roadmap.id for API parity
  phaseNumber: number;
  phaseTitle: string;
  itemOrder: number;
  title: string;
  description: string;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  completedAt: Date | null;
}

export interface RoadmapDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  userId: number;      // References users.id
  skillGapId: number | null; // Nullable ref to skill_gap_analyses.id
  status: 'ACTIVE' | 'ARCHIVED';
  targetRole: string;
  createdAt: Date;
  items: EmbeddedRoadmapItemDoc[]; // Strictly bounded (<= 48 items), sorted by (phaseNumber, itemOrder)
}
```

### 3.6 `chat_messages` Collection
```ts
export interface ChatMessageDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  userId: number;      // References users.id
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: Date;
}
```

### 3.7 `companies` Collection
```ts
export interface CompanyDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  name: string;        // Unique index
  industry: string;
  location: string;
  careerPageUrl: string;
  roles: string[];
}
```

### 3.8 `company_suggestions` Collection
```ts
export interface CompanySuggestionDoc {
  _id?: ObjectId;
  id: number;          // Unique numeric ID
  userId: number;      // References users.id
  companyId: number;   // References companies.id
  reason: string;
  createdAt: Date;
}
```

### 3.9 `counters` Collection
```ts
export interface CounterDoc {
  _id: string; // 'users' | 'profiles' | 'resumes' | 'resume_analyses' | 'skill_gap_analyses' | 'roadmaps' | 'roadmap_items' | 'chat_messages' | 'companies' | 'company_suggestions'
  seq: number;
}
```

---

## 4. Referential Integrity & Transactional Cascade Strategy

Because MongoDB does not enforce SQL foreign-key `ON DELETE CASCADE` or `ON DELETE SET NULL`, all multi-collection mutations will run inside an application-level **MongoDB multi-document transaction** (`client.withSession` + `session.withTransaction`) on a Replica Set (e.g., MongoDB Atlas):

| Operation | Route | Transactional Integrity Steps |
| :--- | :--- | :--- |
| **Account Erasure** | `DELETE /api/me` | Inside 1 transaction: delete from `company_suggestions`, `chat_messages`, `roadmaps`, `skill_gap_analyses`, `resume_analyses`, `resumes`, and `users` all matching `{ userId }` / `{ id: userId }`. Guarantees zero orphaned PII. |
| **Resume Deletion** | `DELETE /api/resumes/:id` | Inside 1 transaction: (1) `resumes.deleteOne({ id: resumeId, userId })` — abort with 404 if `deletedCount === 0`; (2) `resume_analyses.deleteMany({ resumeId, userId })` (replicates `ON DELETE CASCADE`); (3) `skill_gap_analyses.updateMany({ resumeId, userId }, { $set: { resumeId: null } })` (replicates `ON DELETE SET NULL`). |
| **Roadmap Regeneration** | `POST /api/roadmap` | Inside 1 transaction: (1) `roadmaps.updateMany({ userId, status: 'ACTIVE' }, { $set: { status: 'ARCHIVED' } })`; (2) `roadmaps.insertOne({ ..., status: 'ACTIVE', items })`. Atomic swap — user never sees 0 or 2 active roadmaps. |
| **Company Suggestions Refresh** | `POST /api/company-suggestions` | Inside 1 transaction: (1) verify all `companyId`s exist in `companies`; (2) `company_suggestions.deleteMany({ userId })`; (3) `company_suggestions.insertMany(verifiedDocs)`. Atomic replacement. |
| **Roadmap Step Update** | `PATCH /api/roadmap/items/:id` | Single-document atomic `roadmaps.findOneAndUpdate({ userId, 'items.id': itemId }, { $set: { 'items.$.status': status, 'items.$.completedAt': ... } }, { returnDocument: 'after' })` — ownership check + mutation + sibling items read in 1 atomic operation (no transaction needed!). |
| **Skill Gap Creation** | `POST /api/skill-gap` | Validates `resumeId` belongs to `userId` (if provided), updates `users.profile.targetRole` + inserts `skill_gap_analyses` document cleanly. |

*Note on Standalone Dev Fallback*: A dedicated `runInTransaction(fn)` helper will execute `session.withTransaction(...)` on replica sets (MongoDB Atlas / `rs0`) and surface a clear diagnostic warning if a non-replica-set local `mongod` is used in development.

---

## 5. Complete Indexing Plan (Zero `COLLSCAN` on User-Facing Queries)

Every index below is derived directly from the `WHERE` + `ORDER BY` clauses audited in `POSTGRESQL_AUDIT.md` and will be created idempotently via `ensureMongoIndexes(db)` (Phase 3):

| Collection | Index Definition | Type / Options | Exact Query Served |
| :--- | :--- | :--- | :--- |
| `users` | `{ uid: 1 }` | `unique: true` | `requireAuth` → `getOrCreateUserWithProfile` on every authenticated request |
| `users` | `{ id: 1 }` | `unique: true` | Lookups by numeric `userId`, `PUT /api/profile`, `DELETE /api/me` |
| `resumes` | `{ id: 1 }` | `unique: true` | `GET/PUT/DELETE /api/resumes/:id`, ETL upsert |
| `resumes` | `{ userId: 1, createdAt: -1 }` | Compound | `GET /api/resumes`, `buildUserContext` latest resume + count check |
| `resume_analyses` | `{ id: 1 }` | `unique: true` | ETL upsert & tie-breaking |
| `resume_analyses` | `{ userId: 1, resumeId: 1, createdAt: -1, id: -1 }` | Compound | `GET /api/resumes/:id/analysis`, `GET /api/resumes/:id/analyses` (latest 15), `buildUserContext` |
| `resume_analyses` | `{ userId: 1, createdAt: -1 }` | Compound | `buildUserContext` user-wide latest 15 analyses, `DELETE /api/me` |
| `skill_gap_analyses` | `{ id: 1 }` | `unique: true` | ETL upsert |
| `skill_gap_analyses` | `{ userId: 1, createdAt: -1 }` | Compound | `GET /api/skill-gap/latest`, `buildUserContext`, `DELETE /api/me` |
| `skill_gap_analyses` | `{ userId: 1, resumeId: 1 }` | Compound | `DELETE /api/resumes/:id` (`ON DELETE SET NULL` cleanup) |
| `roadmaps` | `{ id: 1 }` | `unique: true` | ETL upsert |
| `roadmaps` | `{ userId: 1, status: 1, createdAt: -1 }` | Compound | `GET /api/roadmap`, `POST /api/roadmap` archive, `buildUserContext` |
| `roadmaps` | `{ userId: 1, 'items.id': 1 }` | Multikey compound | `PATCH /api/roadmap/items/:id` (atomic ownership + step update!) |
| `chat_messages` | `{ id: 1 }` | `unique: true` | ETL upsert |
| `chat_messages` | `{ userId: 1, createdAt: 1 }` | Compound | `GET /api/chat`, `POST /api/chat` history load, `DELETE /api/chat` |
| `companies` | `{ id: 1 }` | `unique: true` | `$lookup` join from `company_suggestions`, `POST /api/company-suggestions` |
| `companies` | `{ name: 1 }` | `unique: true` | `GET /api/companies` alphabetical sort & duplicate prevention |
| `company_suggestions` | `{ id: 1 }` | `unique: true` | ETL upsert |
| `company_suggestions` | `{ userId: 1, createdAt: -1 }` | Compound | `GET /api/company-suggestions`, `buildUserContext`, `DELETE /api/me` |
| `company_suggestions` | `{ companyId: 1 }` | Single | Reverse lookup / orphan verification in Phase 5 |

*(No TTL indexes are added because user career records—resumes, analyses, roadmaps, and chat history—must persist until explicitly cleared or deleted by the user.)*

---

## 6. Validation & Document Size Safety Audit

### 6.1 Runtime & Schema Validation
- **Application Layer (Primary)**: All incoming payloads continue through existing **Zod `4.6.7`** schemas in `src/lib/schemas.ts` (`resumeContentSchema`, `profileUpdateSchema`, `analyzeResumeRequestSchema`, `roadmapItemStatusSchema`, etc.).
- **ID Validation Guard**: Strict `parseIdParam` (positive safe integer) + `isValidObjectId` utility prevents BSON/ObjectId cast exceptions (`BSONError`) before any query runs.
- **Database Layer (Defense-in-Depth)**: Optional `$jsonSchema` collection validators (`validationAction: 'warn'` during ETL, switchable to `'error'` post-cutover) ensuring `uid`, `id`, `userId`, and required timestamps always have valid BSON types.

### 6.2 16 MB Document Limit Verification
| Collection | Bounded? | Estimated Worst-Case Size | 16 MB Safety Margin |
| :--- | :--- | :--- | :--- |
| `users` (with embedded `profile`) | Yes (max 60 skills, 2 KB experience) | ~6 KB | > 2,600× safety margin |
| `resumes` | Yes (`extractedText` capped at 40 KB) | ~65 KB | > 240× safety margin |
| `resume_analyses` | Yes (single report per doc) | ~18 KB | > 880× safety margin |
| `skill_gap_analyses` | Yes (skill string arrays) | ~4 KB | > 4,000× safety margin |
| `roadmaps` (with embedded `items[]`) | Yes (Zod max 6 phases × 8 items = 48) | ~20 KB | > 800× safety margin |
| `chat_messages` | Yes (1 message per doc, max 2 KB user / ~8 KB AI) | ~10 KB | > 1,600× safety margin |
| `companies` | Yes (single company metadata) | ~2 KB | > 8,000× safety margin |
| `company_suggestions` | Yes (single suggestion + reason <= 360 chars) | ~1 KB | > 16,000× safety margin |

All unbounded collections (`resume_analyses`, `skill_gap_analyses`, `chat_messages`) are **referenced, never embedded**.

---

## 7. Planned Code Changes & Migration Roadmap (Phases 3–6 Preview)

### Phase 3: MongoDB Connection, Env & Schema Setup
- **Install**: `mongodb` (official Node.js driver — only 1 new package; NO Prisma; keep `pg` and `drizzle-orm` intact for Phase 5 ETL and rollback).
- **Create**:
  - `src/db/mongo.ts` — Singleton `MongoClient` cached on `globalThis._mongoClientPromise` using `process.env.MONGODB_URI` (pool `maxPoolSize: 10`, `minPoolSize: 1`, `serverSelectionTimeoutMS: 10000`, `socketTimeoutMS: 30000`), `getMongoDb()`, `getNextSequence()`, `runInTransaction()`, and `ensureMongoIndexes()`.
  - `src/db/mongo-types.ts` — Strongly typed MongoDB collection interfaces + response serializers matching existing API contracts.
  - `docs/database-migration/CONNECTION_SETUP.md`.
- **Update**:
  - `.env.example` — Document `MONGODB_URI` (primary MongoDB connection string, no secrets) and `DB_BACKEND="mongodb"` (with instant rollback toggle `"postgres"` if needed) while keeping PostgreSQL untouched for ETL.
  - `src/lib/db-retry.ts` — Extend transient error classification to handle MongoDB transient errors (`MongoNetworkError`, `MongoServerSelectionError`, `TransientTransactionError`) alongside non-retryable Mongo duplicate-key (`11000`) errors.

### Phase 4: Application Query & Codebase Migration
- **Update** (only 4 runtime files + tests; **zero frontend component breakage**):
  - `src/db/users.ts` — Replace 4 Drizzle queries with 1 atomic MongoDB `users.findOneAndUpdate(..., { upsert: true })` (plus clean `getUserWithProfile`).
  - `server/lib/user-context.ts` — Replace 8 Drizzle queries with parallel MongoDB queries (`users`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `company_suggestions` with `$lookup` to `companies`).
  - `server/routes/api.ts` — Migrate all 25+ endpoints to MongoDB driver queries, transactional cascade deletes (`DELETE /api/me`, `DELETE /api/resumes/:id`), atomic roadmap step updates (`PATCH /api/roadmap/items/:id`), and atomic roadmap/suggestion replacement.
  - `server.ts` — Replace unused `createPool` import with graceful MongoDB index warm-up/shutdown hook (`closeMongoClient` on `SIGTERM`/`SIGINT`).
- **Keep Untouched**: `src/db/index.ts`, `src/db/schema.ts`, `src/db/drizzle.config.ts` (preserved for Phase 5 ETL read-only source & instant rollback), `src/middleware/auth.ts` (Firebase Auth verification untouched), and all React UI components!
- **Deliverable**: `docs/database-migration/CODE_MIGRATION_LOG.md` + `tsc --noEmit` + `npm test` green.

### Phase 5: Idempotent ETL & Parity Verification
- **Create**:
  - `scripts/migrate-pg-to-mongo.ts` — Reads PostgreSQL via existing `pg.Pool` (`SQL_*` or `LEGACY_POSTGRES_URL`), supports `--dry-run`, batches 500 records/chunk, migrates in strict referential order (`companies` → `users`+`profiles` → `resumes` → `resume_analyses` → `skill_gap_analyses` → `roadmaps`+`roadmap_items` → `chat_messages` → `company_suggestions` → seed `counters`), uses idempotent `$set` upserts on `{ id }` so re-running creates zero duplicates.
  - `scripts/verify-migration.ts` — Compares counts across all 10 tables → 8 collections, deep-compares random samples field-by-field, verifies zero orphaned references, and checks `users.uid` parity.
  - `docs/database-migration/DATA_MIGRATION_RUNBOOK.md`.

### Phase 6: Testing, Performance & Rollback Readiness
- Run full unit suite + add MongoDB repository/cascade/index integration tests.
- Verify `explain('executionStats')` shows `IXSCAN` (zero unintended `COLLSCAN`) on user-facing queries.
- Create `docs/database-migration/CUTOVER_AND_ROLLBACK.md` with maintenance freeze, final delta sync, smoke tests, and instant PostgreSQL rollback steps.
