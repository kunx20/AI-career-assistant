# MongoDB Primary Database Rollback & Recovery Plan

**Application:** AI Career Assistant  
**Active Primary Database:** MongoDB Atlas (`ai_career_assistant`, `DB_PROVIDER=mongodb`)  
**Warm Rollback Standby Database:** PostgreSQL (`cloud_sql_development_database`, verified intact with 57 rows across 11 tables)  
**Feature Flag Toggle:** `DB_PROVIDER` (`"mongodb"` active | `"postgres"` rollback)  
**Last Updated:** 2026-12-06 (Post-Activation)

---

## 1. Rollback Principles & Safeguards

1. **PostgreSQL & Drizzle Preserved Intact:**
   - The existing Cloud SQL PostgreSQL database (`cloud_sql_development_database`) was **never modified or deleted** (verified live on 2026-12-06: **57 rows** across all 11 tables, including the original 24 companies and legacy development records).
   - `drizzle-orm` (`^0.45.4`), `pg` (`^8.23.1`), `src/db/schema.ts`, and `src/db/index.ts` remain intact in the codebase.
2. **Code-Free Provider Switch:**
   - Switching `DB_PROVIDER` from `"mongodb"` back to `"postgres"` requires **zero code changes** and **zero frontend redeployment**, because API contracts, Firebase Authentication, and numeric IDs remain identical across both providers.
3. **CRITICAL ROLLBACK LIMITATION — DATA DIVERGENCE / STALENESS:**
   - **New writes made while `DB_PROVIDER=mongodb` is active are written ONLY to MongoDB (`ai_career_assistant`) and are NOT replicated to PostgreSQL.**
   - Consequently, as soon as real users create/edit profiles, resumes, analyses, skill gaps, roadmaps, chat messages, or company suggestions in MongoDB, **PostgreSQL becomes stale relative to MongoDB**.
   - Rolling back blindly by flipping `DB_PROVIDER=postgres` will make all post-activation MongoDB writes invisible to users until reconciled!

---

## 2. Rollback Procedures

### Scenario A — Immediate Emergency Rollback (Zero or Negligible Post-Activation MongoDB Writes)
*Use when an Atlas connectivity, auth, or runtime regression requires immediate restoration of service and no critical user writes need reverse-syncing first.*

1. Update **Hosted AI Studio Secrets** (Settings → Secrets):
   - Set `DB_PROVIDER=postgres` and click **Apply changes**.
2. Update local **`.env`**:
   - Set `DB_PROVIDER=postgres`.
3. Restart the Express server (`server.ts`).
4. Verify rollback health:
   - Startup log reports `dbProvider: "postgres"`.
   - `GET /api/health` returns `200 OK`.
   - `GET /api/companies` returns `200 OK` (24 companies from PostgreSQL).
   - Firebase sign-in and `GET /api/me/context` succeed cleanly.
5. Keep MongoDB `ai_career_assistant` untouched (read-only) for root-cause inspection and later data recovery.

---

### Scenario B — Safe Rollback After Real User Writes Have Occurred in MongoDB (Reconciliation Required)
*Use if users have already saved profiles, resumes, analyses, roadmaps, or chats in MongoDB.*

1. **Export MongoDB State First (Mandatory):**
   - Before switching providers, export all 9 collections (`users`, `resumes`, `resume_analyses`, `skill_gap_analyses`, `roadmaps`, `chat_messages`, `companies`, `company_suggestions`, `counters`) from `ai_career_assistant` to a secure off-container snapshot (e.g., encrypted GCS bucket or `mongodump`).
2. **Reconcile MongoDB Writes Into PostgreSQL:**
   - Because MongoDB embeds `profile` inside `users` and `items[]` inside `roadmaps`, reverse-reconciliation must:
     - Upsert `users` and split `users.profile` into `profiles` (`user_id = users.id`).
     - Upsert `resumes`, `resume_analyses`, `skill_gap_analyses`, `chat_messages`, `companies`, `company_suggestions`.
     - Upsert `roadmaps` and split `roadmaps.items[]` into `roadmap_items` (`roadmap_id = roadmaps.id`).
     - Advance all PostgreSQL sequences (`SELECT setval(...)`) monotonically to `GREATEST(max_id, current_seq)` so new PostgreSQL inserts never collide with reconciled IDs.
3. **Switch Provider & Verify:**
   - Set `DB_PROVIDER=postgres` in both Hosted AI Studio Secrets and `.env`.
   - Restart the server and verify row counts, user profiles, and API health.

---

### Scenario C — Backup Durability Note (Container Filesystem vs. Cloud SQL Backups)

- During Phase 5 Stage A (2026-12-05), a full logical SQL/JSON PostgreSQL backup was created under `.backups/` and verified via an isolated temporary PostgreSQL restore test (**57/57 rows SHA-256 matched**, **11/11 sequences matched**).
- **Important Operational Note:** Because `.backups/` is Git-ignored and the AI Studio development container filesystem resets ephemeral untracked directories across container restarts, local `.backups/` files do not persist across container recreations.
- **Current Standby Protection:**
  - The live Cloud SQL database `cloud_sql_development_database` itself remains completely untouched (**57 rows across 11 tables**).
  - For durable long-term archival backups, rely on **Google Cloud SQL Automated Backups / On-Demand Snapshots** (and **MongoDB Atlas Continuous Backups / Automated Snapshots** for `ai_career_assistant`).

---

## 3. Environment Configuration Reference

| Variable | Active Production (`mongodb`) | Rollback (`postgres`) |
| :--- | :--- | :--- |
| `DB_PROVIDER` | `mongodb` | `postgres` |
| `MONGODB_DB_NAME` | `ai_career_assistant` | `ai_career_assistant` |
| `MONGODB_URI` | Verified Atlas SRV URI (Hosted Secrets + `.env`) | Preserved (unused while on `postgres`) |
| `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` | Preserved intact (standby) | Active rollback connection |

---

## 4. Operational Triggers to Monitor on MongoDB

Investigate or trigger rollback if any of the following occur:
- **Atlas Network Access / Dynamic IP Rotation:** Cloud Run outbound IP changes from `34.34.226.209` and triggers `MongoServerSelectionError` / `SSL alert number 80`. *(Fix: update Atlas Network Access or configure Cloud NAT static egress IP before rolling back.)*
- **Authentication Errors:** Any `MongoServerError (code 8000): bad auth` indicating secret mismatch or expired credentials.
- **API 5xx Spike:** Sustained `5xx` error rate > 1% on `/api/*` attributable to MongoDB queries/transactions.
- **Counter / Duplicate-Key Collisions:** Any `E11000` duplicate-key error on numeric `id` fields.
