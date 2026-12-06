# PostgreSQL → MongoDB Database Migration Plan

**Application:** AI Career Assistant  
**Source Database:** PostgreSQL 18.6 (`cloud_sql_development_database` via `pg` + Drizzle ORM — pending explicit owner confirmation as authoritative source)  
**Target Database:** MongoDB Atlas Replica Set (`ai_career_assistant` via official `mongodb@7.10.0` Node.js Driver)  
**Authentication Provider:** Firebase Authentication (unchanged; `users.uid` preserved verbatim as unique indexed string)  
**Active Traffic Safeguard:** `DB_PROVIDER` remains `"postgres"` until Phase 6 cutover is explicitly approved and verified.

---

## 1. End-to-End Phased Execution Roadmap

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 0–1** | Stack inventory, read-only PostgreSQL schema/query audit (`POSTGRESQL_AUDIT.md`) | Completed |
| **Phase 2** | MongoDB data architecture & 10-table → 8-collection + `counters` model (`MONGODB_DATA_MODEL.md`) | Completed |
| **Phase 3** | Official `mongodb` driver install, singleton client, types, indexes, live Atlas pre-flight (`CONNECTION_SETUP.md`) | Completed |
| **Phase 4** | Dual-provider backend (`DB_PROVIDER` default `"postgres"`), MongoDB repository, 5 ACID transactions, live Atlas CRUD/tx tests (`CODE_MIGRATION_LOG.md`) | Completed |
| **Phase 5 — Stage A** | Pre-migration audit, full 11-table PG backup, isolated temp-DB restoration test (57/57 rows, 11/11 seqs), dry run (`PRE_MIGRATION_REPORT.md`) | Completed |
| **Phase 5 — Stage B** | Initial PostgreSQL → MongoDB data transfer of the 10 active tables (56 rows → 42 domain docs + 10 `counters`) into `ai_career_assistant`, full parity verification (`mock_interviews` excluded); PostgreSQL stays active | **Awaiting Approval** |
| **Phase 6 — Cutover** | Hosted secret alignment, brief write-freeze + full authoritative `--reconcile`, final parity check, flip `DB_PROVIDER="mongodb"`, smoke tests, 7–14 day PG hot-standby soak | Pending |

---

## 2. Source Database Confirmation Policy

- The connected Cloud SQL instance contains only one application database: **`cloud_sql_development_database`** (`postgres` has 0 user tables; `cloudsqladmin` is system-only).
- Because the database name includes `development` and currently holds 1 user record (`56` active rows + `1` legacy row), Stage B **must not assume** this contains all external production data.
- **Pre-Stage-B Gate:** Owner explicitly confirms either:
  - **(A)** `cloud_sql_development_database` IS the intended source database to migrate into `ai_career_assistant`, **OR**
  - **(B)** A separate production PostgreSQL instance exists and its read-only connection details will be configured before Stage B begins.

---

## 3. Live Data Synchronization Strategy (Inserts, Updates, Deletes & Counters)

### 3.1 Why `$setOnInsert` Alone Is Insufficient for Live PostgreSQL
During Stage B, PostgreSQL remains the active live application database (`DB_PROVIDER="postgres"`). While `scripts/migrate-pg-to-mongo.ts` uses `$setOnInsert` on `{ id }` during initial backfill to avoid overwriting unrelated target records, **`$setOnInsert` is strictly insert-only**:
- It **cannot** propagate PostgreSQL `UPDATE`s (e.g., user edits profile or resume, updates roadmap step status, changes email, or refreshes company metadata).
- It **cannot** propagate PostgreSQL `DELETE`s (e.g., user deletes a resume, clears chat history, replaces company suggestions, or deletes their account).

### 3.2 Evaluation of Synchronization Approaches

| Option | Handles Inserts | Handles Updates | Handles Deletes | Operational Risk | Verdict |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **A. Two-Pass Migration + Short Write-Freeze Full Reconciliation (`--mode=reconcile`)** | Yes | Yes (100%) | Yes (100%) | Very Low (~15–30s write pause; < 5s sync runtime) | **RECOMMENDED** |
| **B. Timestamp Watermark Incremental Sync (`updated_at` / `created_at`)** | Yes | **Partial** (`companies`, `roadmaps`, `roadmap_items`, `skill_gap_analyses`, `company_suggestions` have **no `updated_at` column**) | **No** (hard deletes leave no tombstones without DB triggers) | High (silent drift on roadmap progress & deleted items) | **Rejected as primary** |
| **C. Application Dual-Write (write PG + Mongo on every request)** | Yes | Yes | Yes | High (partial-failure split-brain if one DB fails mid-request; breaks single-source-of-truth) | **Rejected** |
| **D. PostgreSQL Logical Replication CDC (Debezium / pgoutput)** | Yes | Yes | Yes | Over-engineered for ~56 rows (~84 KB); requires dedicated CDC infrastructure & WAL slot lifecycle | **Unnecessary at current scale** |

### 3.3 Recommended Strategy: Two-Pass Backfill + Write-Freeze Full Authoritative Reconciliation

Before Phase 6 cutover, extend `scripts/migrate-pg-to-mongo.ts` with an explicit `--mode=reconcile` flag (used **only** after taking a fresh pre-cutover PG backup and enabling the API write-freeze):

1. **Pass 1 — Stage B Initial Load (Zero Downtime):**
   - Run `scripts/migrate-pg-to-mongo.ts` (default safe insert-only mode) while PostgreSQL serves live traffic.
   - Verify full structural, referential, and field-level parity against the snapshot.
   - Run read-only MongoDB query benchmarks (`IXSCAN` verification via `explain('executionStats')`).

2. **Pass 2 — Phase 6 Cutover Window (~15–30 Seconds Write-Freeze, Zero Data Drift):**
   - **Step A (Enable Write-Freeze):** Set `MAINTENANCE_WRITE_FREEZE=true` on the Express server. All mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`) return HTTP `503 Service Unavailable` with `Retry-After: 30` and a clean user-facing maintenance message while `GET` reads stay online. Wait 5 seconds for in-flight PostgreSQL transactions to drain.
   - **Step B (Pre-Cutover Final PG Backup):** Capture a fresh verified `.backups/pg-pre-cutover-*.sql` + `.json` snapshot.
   - **Step C (Authoritative Reconciliation `--mode=reconcile --allow-prune`):** Read the frozen PostgreSQL snapshot (now 100% static) and reconcile every collection in strict referential order:

| Change Category | Entity Examples | Exact Reconciliation Operation in MongoDB |
| :--- | :--- | :--- |
| **New records** | New `users`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `chat_messages`, `companies`, `company_suggestions` | `updateOne({ id }, { $set: transformedDoc }, { upsert: true })` — inserts new doc preserving exact numeric `id`, Firebase `uid`, and native `_id`. |
| **Updated records (general)** | Email changes, title edits, score/report adjustments | `updateOne({ id }, { $set: transformedDoc }, { upsert: true })` — updates all mutable fields while preserving MongoDB `_id`. |
| **User profile changes** | `profiles` edits (`full_name`, `skills`, `target_role`, `experience`, `updated_at`) | Re-embeds the latest `profiles` row into `users.profile` via `$set: { email, createdAt, profile: embeddedProfile }` on `{ id: user.id }`. |
| **Resume changes** | `resumes` title, 7-section `content`, `file_url`, `extracted_text`, `updated_at` | Replaces all mutable resume fields via `$set` on `{ id: resume.id }`. |
| **Roadmap & step updates** | `roadmaps.status` (`ACTIVE`/`ARCHIVED`) and `roadmap_items.status` / `completed_at` / ordering | Re-aggregates all child `roadmap_items` for each roadmap, sorts by `(phaseNumber, itemOrder)`, and replaces `roadmaps.items` + `status` atomically via `$set` on `{ id: roadmap.id }`. |
| **Company directory changes** | `companies` `name`, `industry`, `location`, `career_page_url`, `roles` | Reconciles on `{ id: company.id }` via `$set` (with pre-check for `name` uniqueness collisions across different IDs). |
| **Deleted records** | Deleted resumes (+ cascaded analyses), cleared `chat_messages`, replaced `company_suggestions`, deleted user accounts | Computes `staleIds = targetMongoIds \ sourcePgIds` per collection and deletes via `deleteMany({ id: { $in: staleIds } })`. Protected by a safety guard: if `sourcePgIds.size === 0` for `companies` or `users` while target is non-empty, reconciliation aborts unless `--confirm-empty-source` is explicitly passed. |
| **Sequence counters** | All 10 PostgreSQL serial sequences (`users`, `profiles`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `roadmap_items`, `chat_messages`, `companies`, `company_suggestions`) | Monotonic `updateOne({ _id: seqName }, { $max: { seq: Math.max(maxPgId, pgSeqLastValue) } }, { upsert: true })` — never moves a counter backwards. |

   - **Step D (Automated Parity Gate):** Run `scripts/verify-migration.ts` verifying 100% row-count parity across all 10 tables → 8 collections, 100% embedded item count parity (`roadmaps.items`), SHA-256 field-level parity on all records, 0 orphan references, and all 10 `counters` >= PostgreSQL sequences.
   - **Step E (Cutover):** Update `DB_PROVIDER="mongodb"`, `MONGODB_DB_NAME="ai_career_assistant"`, and verified `MONGODB_URI`, set `MAINTENANCE_WRITE_FREEZE=false`, restart server, and execute live smoke tests (`GET /api/health`, `GET /api/companies`, Firebase sign-in, profile read/write, resume CRUD, roadmap step update).

---

## 4. Legacy `mock_interviews` Table Decision (Excluded From MongoDB)

- **Current State:** `mock_interviews` exists in PostgreSQL with **1 row** (`id = 1`, FK `user_id -> users.id`), is absent from `src/db/schema.ts`, and has **0 references** in `src/` or `server/`.
- **Approved Scope Decision:**
  1. **Excluded from MongoDB Migration:** `mock_interviews` and its 1 record will **not** be migrated into MongoDB, and **no** `legacy_mock_interviews_archive` collection will be created.
  2. **Expected Migration Scope Unchanged:** Only the **10 active Drizzle tables (56 rows)** migrate into the **8 MongoDB domain collections (42 documents) + `counters` (10 documents)**.
  3. **Intact in PostgreSQL & Backup:** The original `mock_interviews` table and record remain untouched in PostgreSQL (`cloud_sql_development_database`) and remain preserved inside `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.{sql,json}` (restore-verified).
  4. **Parity Validation Rule:** Post-migration parity checks (`scripts/verify-migration.ts`) explicitly validate the 10 active PostgreSQL tables (56 rows) against the 8 MongoDB collections (42 docs) + 10 `counters`, and confirm that no `legacy_mock_interviews_archive` collection exists in `ai_career_assistant`.

---

## 5. Post-Cutover Soak & PostgreSQL Retirement Criteria

- Keep PostgreSQL running in **read-only warm standby** (untouched, including `mock_interviews`, with `pg`/`drizzle-orm` packages still installed) for **7–14 days** after Phase 6 cutover.
- Only after zero MongoDB incidents, verified Atlas automated backups, verified offline backup retention of `.backups/pg-full-backup-*.{sql,json}`, and explicit owner sign-off should PostgreSQL retirement and Drizzle dependency cleanup be scheduled as a separate Phase 7 task.
