import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import type { AnyBulkWriteOperation, Collection, Document } from 'mongodb';
import {
  closeMongoClient,
  ensureMongoIndexes,
  getMongoCollections,
  getMongoDb,
  resolveMongoDbName,
} from '../src/db/mongo.ts';
import type { CounterDoc, CounterSequenceName } from '../src/db/mongo-types.ts';
import { withTransientDbRetry } from '../src/lib/db-retry.ts';
import {
  transformAndValidateSnapshot,
  type MigrationIssue,
  type MigrationSourceSnapshot,
  type TransformedMigrationDataset,
} from '../src/lib/migration-transform.ts';

// Load .env.local (secrets, gitignored) before .env without ever printing values
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: false });
}
dotenv.config({ override: false });

export interface CliOptions {
  dryRun: boolean;
  batchSize: number;
  resume: boolean;
  checkpointPath: string;
  targetDbName: string;
}

export interface CheckpointState {
  startedAt: string;
  updatedAt: string;
  targetDbName: string;
  completedCollections: Record<string, { processedCount: number; lastId: number }>;
  countersInitialized: boolean;
}

export interface CollectionPlanSummary {
  collection: string;
  sourceRecords: number;
  alreadyInTarget: number;
  expectedInserts: number;
  conflicts: number;
  writtenInserts: number;
  failedRecords: number;
  maxBsonBytes: number;
}

export interface MigrationExecutionReport {
  mode: 'dry-run' | 'execute';
  startedAt: string;
  completedAt: string;
  durationMs: number;
  targetDbName: string;
  batchSize: number;
  resumedFromCheckpoint: boolean;
  sourceCounts: Record<string, number>;
  collectionSummaries: CollectionPlanSummary[];
  plannedCounters: Record<CounterSequenceName, number>;
  existingTargetCounters: Partial<Record<CounterSequenceName, number>>;
  validationIssues: MigrationIssue[];
  conflictIssues: MigrationIssue[];
  executionErrors: Array<{ collection: string; batchIndex: number; message: string }>;
  totalExpectedInserts: number;
  totalWrittenInserts: number;
  totalConflicts: number;
  totalFailedRecords: number;
  readyForExecution: boolean;
}

const DEFAULT_CHECKPOINT_PATH = path.resolve(
  process.cwd(),
  '.migration-checkpoints',
  'pg-to-mongo-checkpoint.json'
);

export function parseCliArgs(argv: string[]): CliOptions {
  let dryRun = false;
  let resume = false;
  let batchSize = 500;
  let checkpointPath = DEFAULT_CHECKPOINT_PATH;
  let targetDbName = resolveMongoDbName();

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--resume') {
      resume = true;
    } else if (arg.startsWith('--batch-size=')) {
      const parsed = Number(arg.slice('--batch-size='.length));
      if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 5000) {
        throw new Error('Invalid --batch-size value; expected integer between 1 and 5000.');
      }
      batchSize = parsed;
    } else if (arg.startsWith('--checkpoint=')) {
      checkpointPath = path.resolve(process.cwd(), arg.slice('--checkpoint='.length));
    } else if (arg.startsWith('--db=')) {
      const val = arg.slice('--db='.length).trim();
      if (!val) throw new Error('Invalid --db value; database name cannot be empty.');
      targetDbName = val;
    }
  }

  return { dryRun, batchSize, resume, checkpointPath, targetDbName };
}

function loadCheckpoint(checkpointPath: string): CheckpointState | null {
  if (!fs.existsSync(checkpointPath)) return null;
  const raw = fs.readFileSync(checkpointPath, 'utf8');
  return JSON.parse(raw) as CheckpointState;
}

function saveCheckpoint(checkpointPath: string, state: CheckpointState): void {
  fs.mkdirSync(path.dirname(checkpointPath), { recursive: true, mode: 0o700 });
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(checkpointPath, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

async function readPostgreSqlSnapshot(pool: Pool): Promise<MigrationSourceSnapshot> {
  const sequenceTables: CounterSequenceName[] = [
    'users',
    'profiles',
    'resumes',
    'resume_analyses',
    'skill_gap_analyses',
    'roadmaps',
    'roadmap_items',
    'chat_messages',
    'companies',
    'company_suggestions',
  ];

  const [
    usersRes,
    profilesRes,
    resumesRes,
    resumeAnalysesRes,
    skillGapRes,
    roadmapsRes,
    roadmapItemsRes,
    chatMessagesRes,
    companiesRes,
    companySuggestionsRes,
  ] = await Promise.all([
    pool.query('SELECT id, uid, email, created_at FROM users ORDER BY id ASC'),
    pool.query(
      'SELECT id, user_id, full_name, phone, education, skills, experience, linkedin, github, target_role, updated_at FROM profiles ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, user_id, title, source, content, file_url, extracted_text, created_at, updated_at FROM resumes ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, resume_id, user_id, ats_score, report, model_name, created_at FROM resume_analyses ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, user_id, resume_id, target_role, existing_skills, missing_skills, recommended_skills, created_at FROM skill_gap_analyses ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, user_id, skill_gap_id, status, target_role, created_at FROM roadmaps ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, roadmap_id, phase_number, phase_title, item_order, title, description, status, completed_at FROM roadmap_items ORDER BY id ASC'
    ),
    pool.query('SELECT id, user_id, role, content, created_at FROM chat_messages ORDER BY id ASC'),
    pool.query(
      'SELECT id, name, industry, location, career_page_url, roles FROM companies ORDER BY id ASC'
    ),
    pool.query(
      'SELECT id, user_id, company_id, reason, created_at FROM company_suggestions ORDER BY id ASC'
    ),
  ]);

  const sequenceLastValues: Partial<Record<CounterSequenceName, number | null>> = {};
  for (const table of sequenceTables) {
    const seqNameRes = await pool.query(`SELECT pg_get_serial_sequence($1, 'id') AS seq`, [table]);
    const seqName = seqNameRes.rows[0]?.seq as string | null;
    if (seqName) {
      const valRes = await pool.query(`SELECT last_value::int AS v, is_called FROM ${seqName}`);
      const row = valRes.rows[0];
      sequenceLastValues[table] = row?.is_called ? Number(row.v) : 0;
    } else {
      sequenceLastValues[table] = null;
    }
  }

  return {
    users: usersRes.rows,
    profiles: profilesRes.rows,
    resumes: resumesRes.rows,
    resumeAnalyses: resumeAnalysesRes.rows,
    skillGapAnalyses: skillGapRes.rows,
    roadmaps: roadmapsRes.rows,
    roadmapItems: roadmapItemsRes.rows,
    chatMessages: chatMessagesRes.rows,
    companies: companiesRes.rows,
    companySuggestions: companySuggestionsRes.rows,
    sequenceLastValues,
  };
}

interface CollectionTask<T extends { id: number }> {
  name: string;
  collection: Collection<T>;
  docs: T[];
  uniqueKeyField?: 'uid' | 'name';
}

async function inspectTargetConflicts<T extends { id: number }>(
  task: CollectionTask<T>,
  conflictIssues: MigrationIssue[]
): Promise<{ alreadyInTarget: Set<number>; conflictIds: Set<number> }> {
  const alreadyInTarget = new Set<number>();
  const conflictIds = new Set<number>();
  if (task.docs.length === 0) {
    return { alreadyInTarget, conflictIds };
  }

  const ids = task.docs.map((d) => d.id);
  const projection: Record<string, number> = { _id: 0, id: 1 };
  if (task.uniqueKeyField) {
    projection[task.uniqueKeyField] = 1;
  }

  const existingByIdRows = await withTransientDbRetry(() =>
    task.collection.find({ id: { $in: ids } } as never, { projection }).toArray()
  );
  const existingByIdMap = new Map<number, Record<string, unknown>>();
  for (const existing of existingByIdRows as unknown as Array<Record<string, unknown>>) {
    existingByIdMap.set(Number(existing.id), existing);
  }

  // Also detect secondary unique key collisions (users.uid or companies.name) with a DIFFERENT id
  const existingByUniqueKey = new Map<string, number>();
  if (task.uniqueKeyField) {
    const keys = task.docs.map((d) => String((d as Record<string, unknown>)[task.uniqueKeyField!]));
    const byKeyRows = await withTransientDbRetry(() =>
      task.collection
        .find({ [task.uniqueKeyField!]: { $in: keys } } as never, { projection })
        .toArray()
    );
    for (const row of byKeyRows as unknown as Array<Record<string, unknown>>) {
      existingByUniqueKey.set(String(row[task.uniqueKeyField!]), Number(row.id));
    }
  }

  for (const doc of task.docs) {
    const existingSameId = existingByIdMap.get(doc.id);
    if (existingSameId) {
      if (task.uniqueKeyField) {
        const expectedVal = String((doc as Record<string, unknown>)[task.uniqueKeyField]);
        const targetVal = String(existingSameId[task.uniqueKeyField] ?? '');
        if (targetVal !== expectedVal) {
          conflictIds.add(doc.id);
          conflictIssues.push({
            collection: task.name,
            recordId: doc.id,
            severity: 'error',
            code: 'TARGET_UNIQUE_KEY_MISMATCH',
            message: `Existing target document with id ${doc.id} has a different ${task.uniqueKeyField}; refusing to overwrite.`,
          });
          continue;
        }
      }
      alreadyInTarget.add(doc.id);
      continue;
    }

    if (task.uniqueKeyField) {
      const keyVal = String((doc as Record<string, unknown>)[task.uniqueKeyField]);
      const conflictingTargetId = existingByUniqueKey.get(keyVal);
      if (conflictingTargetId !== undefined && conflictingTargetId !== doc.id) {
        conflictIds.add(doc.id);
        conflictIssues.push({
          collection: task.name,
          recordId: doc.id,
          severity: 'error',
          code: 'TARGET_SECONDARY_UNIQUE_CONFLICT',
          message: `Target collection already contains matching ${task.uniqueKeyField} under different id ${conflictingTargetId}.`,
        });
      }
    }
  }

  return { alreadyInTarget, conflictIds };
}

export async function runMigration(options: CliOptions): Promise<MigrationExecutionReport> {
  const startedAtDate = new Date();
  const pool = new Pool({
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 5,
    connectionTimeoutMillis: 15000,
  });

  try {
    // 1. Verify connections independently (strictly read-only ping on MongoDB)
    await pool.query('SELECT 1');
    const mongoDb = await getMongoDb(options.targetDbName);
    await mongoDb.command({ ping: 1 });

    // Only ensure indexes during live execution; dry-run stays 100% read-only
    if (!options.dryRun) {
      await ensureMongoIndexes({ dbName: options.targetDbName });
    }

    // 2. Read PostgreSQL source snapshot
    const snapshot = await readPostgreSqlSnapshot(pool);
    const sourceCounts: Record<string, number> = {
      users: snapshot.users.length,
      profiles: snapshot.profiles.length,
      resumes: snapshot.resumes.length,
      resume_analyses: snapshot.resumeAnalyses.length,
      skill_gap_analyses: snapshot.skillGapAnalyses.length,
      roadmaps: snapshot.roadmaps.length,
      roadmap_items: snapshot.roadmapItems.length,
      chat_messages: snapshot.chatMessages.length,
      companies: snapshot.companies.length,
      company_suggestions: snapshot.companySuggestions.length,
    };

    // 3. Transform & validate entire dataset in memory before any write
    const transformed: TransformedMigrationDataset = transformAndValidateSnapshot(snapshot);
    const validationErrors = transformed.issues.filter((i) => i.severity === 'error');

    const cols = await getMongoCollections(options.targetDbName);

    // Strict referential order
    const tasks: Array<CollectionTask<{ id: number }>> = [
      {
        name: 'companies',
        collection: cols.companies as unknown as Collection<{ id: number }>,
        docs: transformed.companies,
        uniqueKeyField: 'name',
      },
      {
        name: 'users',
        collection: cols.users as unknown as Collection<{ id: number }>,
        docs: transformed.users,
        uniqueKeyField: 'uid',
      },
      {
        name: 'resumes',
        collection: cols.resumes as unknown as Collection<{ id: number }>,
        docs: transformed.resumes,
      },
      {
        name: 'resume_analyses',
        collection: cols.resumeAnalyses as unknown as Collection<{ id: number }>,
        docs: transformed.resumeAnalyses,
      },
      {
        name: 'skill_gap_analyses',
        collection: cols.skillGapAnalyses as unknown as Collection<{ id: number }>,
        docs: transformed.skillGapAnalyses,
      },
      {
        name: 'roadmaps',
        collection: cols.roadmaps as unknown as Collection<{ id: number }>,
        docs: transformed.roadmaps,
      },
      {
        name: 'chat_messages',
        collection: cols.chatMessages as unknown as Collection<{ id: number }>,
        docs: transformed.chatMessages,
      },
      {
        name: 'company_suggestions',
        collection: cols.companySuggestions as unknown as Collection<{ id: number }>,
        docs: transformed.companySuggestions,
      },
    ];

    // Inspect existing target counters (read-only)
    const existingCounterDocs = await withTransientDbRetry(() => cols.counters.find({}).toArray());
    const existingTargetCounters: Partial<Record<CounterSequenceName, number>> = {};
    for (const c of existingCounterDocs) {
      existingTargetCounters[c._id] = c.seq;
    }

    // Load checkpoint if resuming live execution
    let checkpoint: CheckpointState | null = null;
    let resumedFromCheckpoint = false;
    if (!options.dryRun && options.resume) {
      checkpoint = loadCheckpoint(options.checkpointPath);
      if (checkpoint && checkpoint.targetDbName === options.targetDbName) {
        resumedFromCheckpoint = true;
      } else {
        checkpoint = null;
      }
    }
    if (!options.dryRun && !checkpoint) {
      checkpoint = {
        startedAt: startedAtDate.toISOString(),
        updatedAt: startedAtDate.toISOString(),
        targetDbName: options.targetDbName,
        completedCollections: {},
        countersInitialized: false,
      };
    }

    const conflictIssues: MigrationIssue[] = [];
    const executionErrors: Array<{ collection: string; batchIndex: number; message: string }> = [];
    const collectionSummaries: CollectionPlanSummary[] = [];

    // 4. Inspect conflicts across all collections first
    const taskPlans: Array<{
      task: CollectionTask<{ id: number }>;
      alreadyInTarget: Set<number>;
      conflictIds: Set<number>;
      pendingDocs: Array<{ id: number }>;
    }> = [];

    for (const task of tasks) {
      const { alreadyInTarget, conflictIds } = await inspectTargetConflicts(task, conflictIssues);
      const pendingDocs = task.docs.filter(
        (d) => !alreadyInTarget.has(d.id) && !conflictIds.has(d.id)
      );
      taskPlans.push({ task, alreadyInTarget, conflictIds, pendingDocs });
    }

    // Fail-safe guard: do NOT execute writes if there are pre-flight validation or conflict errors
    const hasBlockingIssues = validationErrors.length > 0 || conflictIssues.length > 0;

    for (const plan of taskPlans) {
      const { task, alreadyInTarget, conflictIds, pendingDocs } = plan;
      let writtenInserts = 0;
      let failedRecords = conflictIds.size;

      if (!options.dryRun && !hasBlockingIssues && pendingDocs.length > 0) {
        const lastCheckpointId = checkpoint?.completedCollections[task.name]?.lastId ?? 0;
        const docsToWrite = resumedFromCheckpoint
          ? pendingDocs.filter((d) => d.id > lastCheckpointId)
          : pendingDocs;

        const batches = chunkArray(docsToWrite, options.batchSize);
        for (let bIdx = 0; bIdx < batches.length; bIdx++) {
          const batch = batches[bIdx];
          const ops: AnyBulkWriteOperation<Document>[] = batch.map((doc) => ({
            updateOne: {
              filter: { id: doc.id },
              update: { $setOnInsert: doc },
              upsert: true,
            },
          }));
          try {
            const res = await withTransientDbRetry(() =>
              task.collection.bulkWrite(ops as never, { ordered: true })
            );
            writtenInserts += res.upsertedCount;
            if (checkpoint) {
              const prevCount = checkpoint.completedCollections[task.name]?.processedCount ?? 0;
              checkpoint.completedCollections[task.name] = {
                processedCount: prevCount + batch.length,
                lastId: batch[batch.length - 1].id,
              };
              saveCheckpoint(options.checkpointPath, checkpoint);
            }
          } catch (err) {
            failedRecords += batch.length;
            executionErrors.push({
              collection: task.name,
              batchIndex: bIdx,
              message: err instanceof Error ? err.message : 'Batch bulkWrite failed.',
            });
            // Stop immediately on batch failure rather than silently skipping failed records
            break;
          }
        }
      }

      collectionSummaries.push({
        collection: task.name,
        sourceRecords: task.docs.length,
        alreadyInTarget: alreadyInTarget.size,
        expectedInserts: pendingDocs.length,
        conflicts: conflictIds.size,
        writtenInserts,
        failedRecords,
        maxBsonBytes: transformed.maxBsonBytesByCollection[task.name] ?? 0,
      });
    }

    // 5. Monotonically initialize counters ONLY during live execution with zero failures
    if (
      !options.dryRun &&
      !hasBlockingIssues &&
      executionErrors.length === 0 &&
      !(resumedFromCheckpoint && checkpoint?.countersInitialized)
    ) {
      const counterOps: AnyBulkWriteOperation<CounterDoc>[] = (
        Object.entries(transformed.counters) as Array<[CounterSequenceName, number]>
      ).map(([seqName, targetSeq]) => ({
        updateOne: {
          filter: { _id: seqName },
          update: { $max: { seq: targetSeq } },
          upsert: true,
        },
      }));
      await withTransientDbRetry(() => cols.counters.bulkWrite(counterOps, { ordered: true }));
      if (checkpoint) {
        checkpoint.countersInitialized = true;
        saveCheckpoint(options.checkpointPath, checkpoint);
      }
    }

    const completedAtDate = new Date();
    const totalExpectedInserts = collectionSummaries.reduce((acc, c) => acc + c.expectedInserts, 0);
    const totalWrittenInserts = collectionSummaries.reduce((acc, c) => acc + c.writtenInserts, 0);
    const totalConflicts = collectionSummaries.reduce((acc, c) => acc + c.conflicts, 0);
    const totalFailedRecords =
      collectionSummaries.reduce((acc, c) => acc + c.failedRecords, 0) + validationErrors.length;

    return {
      mode: options.dryRun ? 'dry-run' : 'execute',
      startedAt: startedAtDate.toISOString(),
      completedAt: completedAtDate.toISOString(),
      durationMs: completedAtDate.getTime() - startedAtDate.getTime(),
      targetDbName: options.targetDbName,
      batchSize: options.batchSize,
      resumedFromCheckpoint,
      sourceCounts,
      collectionSummaries,
      plannedCounters: transformed.counters,
      existingTargetCounters,
      validationIssues: transformed.issues,
      conflictIssues,
      executionErrors,
      totalExpectedInserts,
      totalWrittenInserts,
      totalConflicts,
      totalFailedRecords,
      readyForExecution: !hasBlockingIssues && executionErrors.length === 0,
    };
  } finally {
    await pool.end();
    await closeMongoClient();
  }
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const report = await runMigration(options);
  console.log(JSON.stringify(report, null, 2));
  if (report.totalFailedRecords > 0 || report.executionErrors.length > 0) {
    process.exitCode = 1;
  }
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  main().catch((err) => {
    console.error(
      JSON.stringify(
        {
          error: err instanceof Error ? err.message : 'Migration script failed.',
        },
        null,
        2
      )
    );
    process.exit(1);
  });
}
