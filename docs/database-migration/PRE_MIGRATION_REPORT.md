# Phase 5 (Stage A) — Pre-Migration Audit, Backup, Restore Test & Dry-Run Report

**Application:** AI Career Assistant  
**Stage:** Phase 5 — Stage A (Strictly Non-Destructive Audit, Backup, Isolated Restore Verification & Dry Run Only)  
**Active Application Database:** **PostgreSQL** (`DB_PROVIDER="postgres"` — unchanged)  
**Target MongoDB Database:** `ai_career_assistant` (MongoDB Atlas Replica Set — **0 documents written**)  
**Last Updated:** `2026-12-05T15:50:00Z`  
**Status:** **READY FOR STAGE B PENDING USER CONFIRMATIONS** — *No application data has been migrated to MongoDB yet.*

---

## 1. Source Database Inventory & Source Confirmation (PostgreSQL)

- **Connection Verification:** Passed independently via `pg.Pool` (`SELECT version(), current_database()`).
- **Engine:** `PostgreSQL 18.6`
- **Configured Source Database (`SQL_DB_NAME`):** `cloud_sql_development_database`
- **ORM / Schema Definition:** Drizzle ORM (`src/db/schema.ts`, 10 active domain tables).
- **All Databases Visible on Connected Cloud SQL Instance:**
  1. `cloud_sql_development_database` — Contains all 10 active Drizzle tables (56 rows) + 1 unreferenced legacy table `mock_interviews` (1 row) in schema `public`.
  2. `postgres` — Verified read-only: **0 user tables** in schema `public`.
  3. `cloudsqladmin` — Google Cloud SQL internal administration database.
- **User Schemas Inside `cloud_sql_development_database`:** Only `public`.

### Source Database Confirmation Gate (Required Before Stage B)
- Within the connected Cloud SQL instance, `cloud_sql_development_database` is the **only** database containing AI Career Assistant tables and is the sole database referenced by `src/db/index.ts` (`process.env.SQL_DB_NAME`) and `src/db/drizzle.config.ts`.
- **Important Caveat:** Because this database is named `cloud_sql_development_database` and currently holds **1 user account** (`56` active rows + `1` legacy row), this audit **cannot independently confirm** whether a separate external production PostgreSQL database exists outside this workspace environment.
- **Action Required From Owner Before Stage B:** Explicitly confirm that `cloud_sql_development_database` is the intended authoritative source database for migration (or provide the separate production PostgreSQL source if one exists).

---

## 2. Source Table Record Counts & Schema Audit (All 10 Drizzle Tables + Legacy Table)

*(No personal user information is included below; counts and structural metadata only.)*

| # | Table | Records | Min ID | Max ID | PK | Unique Fields | Foreign Keys (`ON DELETE`) | Nullable Columns & Null Counts | Dup IDs | PG Sequence (`last_value`) |
| :- | :--- | ---: | ---: | ---: | :--- | :--- | :--- | :--- | ---: | :--- |
| 1 | `users` | **1** | 1 | 1 | `id` | `uid` | *(none)* | None (`0` nulls) | 0 | `users_id_seq` (`299`, called) |
| 2 | `profiles` | **1** | 1 | 1 | `id` | `user_id` | `user_id -> users.id` (`CASCADE`) | None (`0` nulls) | 0 | `profiles_id_seq` (`293`, called) |
| 3 | `resumes` | **4** | 1 | 4 | `id` | *(none)* | `user_id -> users.id` (`CASCADE`) | `file_url`: `4` nulls; `extracted_text`: `2` nulls | 0 | `resumes_id_seq` (`4`, called) |
| 4 | `resume_analyses` | **6** | 1 | 6 | `id` | *(none)* | `resume_id -> resumes.id` (`CASCADE`), `user_id -> users.id` (`CASCADE`) | None (`0` nulls) | 0 | `resume_analyses_id_seq` (`6`, called) |
| 5 | `skill_gap_analyses` | **1** | 1 | 1 | `id` | *(none)* | `user_id -> users.id` (`CASCADE`), `resume_id -> resumes.id` (`SET NULL`) | `resume_id`: `0` nulls | 0 | `skill_gap_analyses_id_seq` (`1`, called) |
| 6 | `roadmaps` | **1** | 1 | 1 | `id` | *(none)* | `user_id -> users.id` (`CASCADE`), `skill_gap_id -> skill_gap_analyses.id` (`SET NULL`) | `skill_gap_id`: `0` nulls | 0 | `roadmaps_id_seq` (`1`, called) |
| 7 | `roadmap_items` | **13** | 1 | 13 | `id` | *(none)* | `roadmap_id -> roadmaps.id` (`CASCADE`) | `completed_at`: `13` nulls | 0 | `roadmap_items_id_seq` (`13`, called) |
| 8 | `chat_messages` | **0** | `null` | `null` | `id` | *(none)* | `user_id -> users.id` (`CASCADE`) | None (`0` rows) | 0 | `chat_messages_id_seq` (`12`, called) |
| 9 | `companies` | **24** | 1 | 24 | `id` | `name` | *(none)* | None (`0` nulls) | 0 | `companies_id_seq` (`24`, called) |
| 10 | `company_suggestions` | **5** | 1 | 5 | `id` | *(none)* | `user_id -> users.id` (`CASCADE`), `company_id -> companies.id` (`CASCADE`) | None (`0` nulls) | 0 | `company_suggestions_id_seq` (`5`, called) |
| — | **Active Drizzle Subtotal** | **56** | — | — | — | — | 12 active FKs | All nullability rules satisfied | **0** | 10 sequences |
| 11 | `mock_interviews` *(legacy, unreferenced)* | **1** | 1 | 1 | `id` | *(none)* | `user_id -> users.id` (`CASCADE`) | `scorecard_json`, `completed_at` nullable | 0 | `mock_interviews_id_seq` (`1`, called) |
| — | **All `public` Tables Total** | **57** | — | — | — | — | 13 total FKs | Valid | **0** | 11 sequences |

### Legacy `mock_interviews` Decision (Excluded From MongoDB)
- **Audit Finding:** `mock_interviews` has 1 historical row (`id`, `user_id`, `target_role`, `status`, `questions_json`, `answers_json`, `scorecard_json`, `model_name`, `created_at`, `completed_at`), is **not** defined in `src/db/schema.ts`, and is **not** referenced anywhere in `src/` or `server/`.
- **Owner Decision:** **Excluded from MongoDB migration.** Do **not** create a `legacy_mock_interviews_archive` collection; the record is not required in the new application.
- **Preservation Safeguard:** The original `mock_interviews` table and record remain untouched in PostgreSQL (`cloud_sql_development_database`) and preserved in `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.{sql,json}` (verified bit-for-bit in the isolated restore test).

---

## 3. Target Collection Inventory (MongoDB Atlas — `ai_career_assistant`)

- **Connection Verification:** Passed independently via official `mongodb@7.10.0` driver (`ping: { ok: 1 }` with full TLS verification).
- **Database Name:** `ai_career_assistant`

| Collection | Current Document Count | Indexes Present (incl. `_id_`) | Ready for ETL |
| :--- | ---: | ---: | :--- |
| `companies` | 0 | 3 | Yes |
| `users` | 0 | 3 | Yes |
| `resumes` | 0 | 3 | Yes |
| `resume_analyses` | 0 | 4 | Yes |
| `skill_gap_analyses` | 0 | 4 | Yes |
| `roadmaps` | 0 | 4 | Yes |
| `chat_messages` | 0 | 3 | Yes |
| `company_suggestions` | 0 | 4 | Yes |
| `counters` | 0 | 1 | Yes |
| **Total** | **0** | **29** | **Clean & Indexed** |

---

## 4. Data Mapping Results (Per `MONGODB_DATA_MODEL.md`)

| Source PostgreSQL Table(s) | Source Rows | Target MongoDB Collection | Transformation Strategy | Expected Target Docs | Max Transformed BSON Size | 16 MiB Limit Margin |
| :--- | ---: | :--- | :--- | ---: | ---: | :--- |
| `companies` | 24 | `companies` | 1:1 document mapping; `career_page_url` → `careerPageUrl` | **24** | 326 B | > 51,000× |
| `users` + `profiles` | 1 + 1 | `users` | 1:1 merge embedding `profiles` as `user.profile` subdocument | **1** | 1,340 B | > 12,500× |
| `resumes` | 4 | `resumes` | 1:1 mapping; preserves `fileUrl` / `extractedText` nulls & `content` JSON | **4** | 6,324 B | > 2,600× |
| `resume_analyses` | 6 | `resume_analyses` | 1:1 mapping; preserves `resumeId`, `userId`, `atsScore`, `report` | **6** | 5,853 B | > 2,800× |
| `skill_gap_analyses` | 1 | `skill_gap_analyses` | 1:1 mapping; preserves nullable `resumeId` & skill arrays | **1** | 919 B | > 18,200× |
| `roadmaps` + `roadmap_items` | 1 + 13 | `roadmaps` | 1:N merge embedding 13 sorted `roadmap_items` into `roadmap.items[]` | **1** | 4,749 B | > 3,500× |
| `chat_messages` | 0 | `chat_messages` | 1:1 mapping (currently empty) | **0** | 0 B | N/A |
| `company_suggestions` | 5 | `company_suggestions` | 1:1 mapping referencing `userId` and `companyId` | **5** | 253 B | > 66,000× |
| PostgreSQL sequences (10) | 10 seqs | `counters` | Monotonic `$max` upsert (`max(max_row_id, pg_seq_last_value)`) | **10** | < 64 B | > 260,000× |
| `mock_interviews` *(legacy)* | 1 | *(Excluded — not migrated)* | Retained untouched in PostgreSQL & `.backups/` only | **0** | N/A | N/A |
| **Total Migrated to MongoDB** | **56 active rows** | **8 domain + `counters`** | **100% architecture-compliant** | **42 domain docs + 10 counters** | **6,324 B max** | **0.038% of 16 MiB** |

---

## 5. ID & Sequence Preservation Strategy

1. **Numeric Entity IDs Preserved Verbatim:** Every migrated document retains its exact PostgreSQL integer `id` (and embedded `profile.id`, `items[].id`) alongside MongoDB's native `_id: ObjectId`.
2. **Firebase Auth UIDs Preserved Verbatim:** `users.uid` is preserved untouched as a unique indexed UTF-8 `string` (never converted to `ObjectId`).
3. **Foreign-Key References Preserved 1:1:** `userId`, `resumeId`, `skillGapId`, `roadmapId`, and `companyId` retain exact numeric values.
4. **Monotonic `counters` Initialization:** Initialized via `{ $max: { seq: Math.max(maxRowId, pgSeqLastValue) } }`:
   - `users: 299`, `profiles: 293`, `resumes: 4`, `resume_analyses: 6`, `skill_gap_analyses: 1`, `roadmaps: 1`, `roadmap_items: 13`, `chat_messages: 12`, `companies: 24`, `company_suggestions: 5`.

---

## 6. Relationship & Data Integrity Validation

All 23 integrity checks passed with **0 violations** (0 duplicate IDs, 0 duplicate UIDs/emails/company names, 0 users without profiles, 0 orphan FKs across all 12 active FK constraints, 0 ownership mismatches, 0 invalid enum values, max 13 roadmap items vs 48 cap, max BSON doc 6,324 B vs 16 MiB limit).

---

## 7. PostgreSQL Backup & Isolated Temporary Restoration Verification

### 7.1 Backup Artifacts (Git-Ignored & Outside Public Folders)
- Stored in `.backups/` (`0700` dir, `0600` files; excluded via `.gitignore`, outside `public/` and `dist/`).
- **JSON Backup:** `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.json` (`84,398` bytes, SHA-256: `cf6d56b4d91428f512d1a8e1030ddb3e62a46ea4ab2aa72bf0a6274762529ac1`)
- **SQL Restore Script:** `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.sql` (`69,258` bytes, SHA-256: `8fea217b824ccd1615743e2cf7d01f62acb43d5705377a4a653f44d600992ae4`)
- **Manifest:** `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.manifest.json`
- *(Note: `pg_dump` CLI is not installed in the container image; backups were generated directly over the PostgreSQL protocol in transaction-wrapped SQL + JSON with exact `setval()` sequence restoration.)*

### 7.2 Live Isolated Temporary PostgreSQL Restoration Test — **PASSED**
Executed against a brand-new temporary database (`pg_restore_verify_1796485722311`) created on the Cloud SQL instance, restored verbatim from `.backups/pg-full-backup-2026-12-05T15-39-37-676Z.sql`, verified against `cloud_sql_development_database`, and dropped cleanly afterward (`DROP DATABASE ... WITH (FORCE)`). The original `cloud_sql_development_database` was **never modified**.

| Table | Source Rows | Restored Rows | SHA-256 Content Match | Source Seq (`last_value`, `is_called`) | Restored Seq (`last_value`, `is_called`) | Sequence Match |
| :--- | ---: | ---: | :---: | :--- | :--- | :---: |
| `users` | 1 | 1 | **PASS** | `299`, `true` | `299`, `true` | **PASS** |
| `profiles` | 1 | 1 | **PASS** | `293`, `true` | `293`, `true` | **PASS** |
| `companies` | 24 | 24 | **PASS** | `24`, `true` | `24`, `true` | **PASS** |
| `resumes` | 4 | 4 | **PASS** | `4`, `true` | `4`, `true` | **PASS** |
| `resume_analyses` | 6 | 6 | **PASS** | `6`, `true` | `6`, `true` | **PASS** |
| `skill_gap_analyses` | 1 | 1 | **PASS** | `1`, `true` | `1`, `true` | **PASS** |
| `roadmaps` | 1 | 1 | **PASS** | `1`, `true` | `1`, `true` | **PASS** |
| `roadmap_items` | 13 | 13 | **PASS** | `13`, `true` | `13`, `true` | **PASS** |
| `chat_messages` | 0 | 0 | **PASS** | `12`, `true` | `12`, `true` | **PASS** |
| `company_suggestions` | 5 | 5 | **PASS** | `5`, `true` | `5`, `true` | **PASS** |
| `mock_interviews` *(legacy)* | 1 | 1 | **PASS** | `1`, `true` | `1`, `true` | **PASS** |
| **Total** | **57** | **57** | **11/11 PASS** | **11 sequences** | **11 sequences** | **11/11 PASS** |

---

## 8. Dry-Run Execution Results

Executed: `npx --yes tsx scripts/migrate-pg-to-mongo.ts --dry-run`

- **Mode:** `dry-run` (strictly read-only against `ai_career_assistant`)
- **Duration:** `5,007 ms` | **Batch Size:** `500`
- **Expected Domain Document Inserts:** **42** (+ **10** counter docs)
- **Actual Documents Written:** **0** (verified post-dry-run: `ai_career_assistant` has **0 documents**)
- **Duplicates / Conflicts / Transformation Issues / Failed Records:** **0 / 0 / 0 / 0**
- **Build & Test Checks:** `npm test` **72/72 passed**, `tsc --noEmit` **0 errors**, `vite build` **succeeded**.

---

## 9. Live Data Synchronization Strategy (Summary)

Because `$setOnInsert` alone does **not** propagate PostgreSQL `UPDATE`s or `DELETE`s that occur while PostgreSQL remains active between Stage B and final cutover, the full synchronization design is documented in **`docs/database-migration/DATABASE_MIGRATION_PLAN.md` (Section 3)**. In summary:
- **Recommended Mechanism:** Two-pass migration (**Stage B** initial non-disruptive backfill → **Phase 6** brief ~15–30s API write-freeze + full authoritative `--reconcile` pass performing `$set` updates for changed records, guarded `deleteMany` pruning for deleted records, full embedded array re-sync for `users.profile` and `roadmaps.items[]`, and `$max` sequence counter sync).
- **Why Full Reconciliation Under Brief Write-Freeze Beats Timestamp-Only Sync:** Five PostgreSQL tables (`companies`, `roadmaps`, `roadmap_items`, `skill_gap_analyses`, `company_suggestions`) lack an `updated_at` column, and hard deletes leave no tombstones. Full reconciliation on a ~56-row (~84 KB) database finishes in < 5 seconds and guarantees 100% deterministic parity across inserts, updates, and deletes without dual-write split-brain risk.

---

## 10. Potential Migration Risks & Environment Findings

1. **Hosted Environment Secret Alignment (Action Before Phase 6 Cutover):** During Stage A diagnostics, hosted container secrets contained `DB_PROVIDER=mongodb`, an outdated `MONGODB_URI` (`AtlasError: bad auth`), and a misconfigured `MONGODB_DB_NAME` (`<redacted_db_user>`). Development now overrides these cleanly from `.env` (`DB_PROVIDER=postgres`, verified `MONGODB_URI`, `MONGODB_DB_NAME=ai_career_assistant`), and PostgreSQL is serving live traffic cleanly. Hosted deployment secrets **must** be updated before production cutover.
2. **Data Drift Between Stage B and Cutover:** Eliminated by the Phase 6 write-freeze + full authoritative `--reconcile` pass documented in `DATABASE_MIGRATION_PLAN.md`.
3. **Source Database Scope:** Requires explicit user confirmation that `cloud_sql_development_database` is the authoritative source.
4. **Legacy `mock_interviews` Exclusion:** Per owner decision, `mock_interviews` (1 row) is excluded from MongoDB (no archive collection created); original PostgreSQL record and `.backups/` copies remain intact.

---

## 11. Final Migration Readiness Assessment

| Readiness Criterion | Status | Evidence |
| :--- | :---: | :--- |
| PostgreSQL & MongoDB Atlas connectivity verified independently | **PASS** | PG 18.6 + Atlas `ai_career_assistant` `ping: 1` |
| Complete PostgreSQL backup created outside public/Git | **PASS** | `.backups/pg-full-backup-*.{sql,json}` (`0600`) |
| Isolated temporary PostgreSQL backup restoration verified | **PASS** | 57/57 rows SHA-256 matched (incl. `mock_interviews`), 11/11 sequences matched, temp DB dropped |
| Source schema, referential integrity, & 16 MiB BSON checks | **PASS** | 23/23 checks clean across 10 active tables (56 rows), 0 orphans/duplicates, max doc 6.3 KB |
| Dry-run ETL validation (10 active tables → 8 collections + `counters`) | **PASS** | 42 domain docs + 10 counters expected, 0 errors, 0 writes to target |
| Live synchronization strategy (inserts, updates, deletes, counters) | **DOCUMENTED** | `DATABASE_MIGRATION_PLAN.md` (write-freeze + full reconciliation) |
| Legacy `mock_interviews` scope decision | **CONFIRMED** | Excluded from MongoDB; kept untouched in PostgreSQL + `.backups/` |
| Rollback & recovery runbook | **DOCUMENTED** | `ROLLBACK_PLAN.md` |
| **Owner Confirmation: `cloud_sql_development_database` is intended source** | **PENDING USER** | Required before Stage B |
| **Owner Approval: Execute Phase 5 — Stage B** | **PENDING USER** | Waiting for explicit go-ahead |

**Verdict:** Technically **READY** for Phase 5 Stage B (migrating the 10 active PostgreSQL tables / 56 rows → 8 MongoDB domain collections / 42 docs + 10 `counters`) once you confirm `cloud_sql_development_database` as the intended source and explicitly approve Stage B execution.
