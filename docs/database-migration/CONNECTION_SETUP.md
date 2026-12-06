# Phase 3: MongoDB Connection, Environment & Index Setup

**Driver:** Official MongoDB Node.js Driver (`mongodb`) + TypeScript  
**Database Name:** `ai_career_assistant` (configurable via `MONGODB_DB_NAME`, defaults to `ai_career_assistant`)  
**PostgreSQL Preservation:** `src/db/index.ts`, `src/db/schema.ts`, `src/db/drizzle.config.ts`, `pg`, and `drizzle-orm` remain completely intact as the read-only ETL source and instant rollback path.

---

## 1. Environment Configuration (Dual-DB Safe)

Copy the root `.env.example` to `.env` for local development, then set the following variables in `.env` (ignored by `.env*` in `.gitignore`) or in your deployment platform secrets (Cloud Run / AI Studio Secrets). **Never put real credentials in `.env.example` or commit them.**

```bash
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority"
MONGODB_DB_NAME="ai_career_assistant"
```

- **PostgreSQL source vars** (`SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, or `LEGACY_POSTGRES_URL`) stay untouched so Phase 5 ETL can read PostgreSQL cleanly and Phase 6 rollback remains instant.
- `resolveMongoDbName()` in `src/db/mongo.ts` explicitly resolves `process.env.MONGODB_DB_NAME || 'ai_career_assistant'` and passes it to `client.db(dbName)`, guaranteeing all collections target `ai_career_assistant` even when the Atlas URI omits a database path segment.

---

## 2. Connection Singleton & Pool Settings (`src/db/mongo.ts`)

- **Global Singleton (`globalThis._mongoClientPromise`)**: Prevents connection pool exhaustion across concurrent requests and dev reloads.
- **Lazy Connection**: Does **not** open a socket at module import time; connects on first query and clears the cached promise automatically if an initial connection attempt fails.
- **Pool & Timeout Limits**:
  - `maxPoolSize: 10`, `minPoolSize: 1`, `maxIdleTimeMS: 30_000`
  - `serverSelectionTimeoutMS: 10_000`, `connectTimeoutMS: 10_000`, `socketTimeoutMS: 30_000`
  - `retryWrites: true`, `retryReads: true`
- **Graceful Shutdown**: Export `closeMongoClient()` for clean process termination and standalone ETL script exit.

---

## 3. MongoDB Atlas Transaction Compatibility

- **Helper**: `runInMongoTransaction(work)` in `src/db/mongo.ts` uses `client.withSession` + `session.withTransaction` with:
  - `readPreference: ReadPreference.primary`
  - `readConcern: { level: 'majority' }`
  - `writeConcern: { w: 'majority' }`
- **Atlas Compatibility**: MongoDB Atlas deployments (M0, Flex, and Dedicated clusters) run as Replica Sets and support multi-document ACID transactions natively.
- **Operational Rule**: All collections and indexes are bootstrapped **outside** transactions via `ensureMongoIndexes()`. Never execute DDL inside `runInMongoTransaction`.

---

## 4. Typed Collections & Index Bootstrap (`src/db/mongo-types.ts`, `src/db/mongo.ts`)

- `getMongoCollections()` returns strongly typed handles for all 8 domain collections (`users`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `chat_messages`, `companies`, `company_suggestions`) plus `counters`.
- `ensureMongoIndexes()` idempotently creates all 20 unique, single-field, and compound indexes designed in `MONGODB_DATA_MODEL.md`:
  - `users`: `uniq_users_uid` (`{ uid: 1 }`, unique), `uniq_users_id` (`{ id: 1 }`, unique)
  - `resumes`: `uniq_resumes_id`, `idx_resumes_user_created` (`{ userId: 1, createdAt: -1 }`)
  - `resume_analyses`: `uniq_resume_analyses_id`, `idx_resume_analyses_user_resume_created`, `idx_resume_analyses_user_created`
  - `skill_gap_analyses`: `uniq_skill_gap_id`, `idx_skill_gap_user_created`, `idx_skill_gap_user_resume`
  - `roadmaps`: `uniq_roadmaps_id`, `idx_roadmaps_user_status_created`, `idx_roadmaps_user_item_id` (`{ userId: 1, 'items.id': 1 }`)
  - `chat_messages`: `uniq_chat_messages_id`, `idx_chat_messages_user_created`
  - `companies`: `uniq_companies_id`, `uniq_companies_name`
  - `company_suggestions`: `uniq_company_suggestions_id`, `idx_company_suggestions_user_created`, `idx_company_suggestions_company_id`
- `getNextSequence()` and `allocateSequenceRange()` allocate atomic sequential integer IDs from the `counters` collection so migrated PostgreSQL IDs and new MongoDB records never collide and require zero API/frontend contract changes.
- `isValidMongoObjectId()` guards against malformed 24-hex ObjectId inputs.

---

## 5. Verification Status (Phase 3)

- `mongodb` official Node.js driver installed (zero Prisma packages; PostgreSQL/Drizzle packages untouched).
- `tsc --noEmit`, `vite build`, and unit test suite verified after Phase 3 edits.
- Live Atlas index creation (`ensureMongoIndexes()`) will execute automatically once `MONGODB_URI` is provided in the runtime environment or `.env`.
