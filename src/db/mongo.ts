import {
  MongoClient,
  ReadPreference,
  type ClientSession,
  type Collection,
  type Db,
  type MongoClientOptions,
} from 'mongodb';
import {
  MONGO_COLLECTIONS,
  type ChatMessageDoc,
  type CompanyDoc,
  type CompanySuggestionDoc,
  type CounterDoc,
  type CounterSequenceName,
  type ResumeAnalysisDoc,
  type ResumeDoc,
  type RoadmapDoc,
  type SkillGapAnalysisDoc,
  type UserDoc,
} from './mongo-types.ts';

export const DEFAULT_MONGODB_DB_NAME = 'ai_career_assistant';

declare global {
  var _mongoClient: MongoClient | undefined;
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoIndexesEnsured: boolean | undefined;
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Set MONGODB_URI in your environment secrets or .env.local before connecting to MongoDB.'
    );
  }
  return uri;
}

export function resolveMongoDbName(overrideName?: string): string {
  const candidate =
    overrideName?.trim() ||
    process.env.MONGODB_DB_NAME?.trim() ||
    DEFAULT_MONGODB_DB_NAME;
  return candidate || DEFAULT_MONGODB_DB_NAME;
}

const MONGO_CLIENT_OPTIONS: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 1,
  maxIdleTimeMS: 30_000,
  serverSelectionTimeoutMS: 10_000,
  connectTimeoutMS: 10_000,
  socketTimeoutMS: 30_000,
  retryWrites: true,
  retryReads: true,
};

/**
 * Returns a process-wide singleton connected MongoClient cached on globalThis
 * so dev reloads and concurrent requests never exhaust Atlas connection pools.
 * Lazy: never connects at module import time.
 */
export async function getMongoClient(): Promise<MongoClient> {
  if (!globalThis._mongoClientPromise) {
    const uri = getMongoUri();
    const client = new MongoClient(uri, MONGO_CLIENT_OPTIONS);
    globalThis._mongoClient = client;
    globalThis._mongoClientPromise = client.connect().catch((err) => {
      // Close failed client cleanly and clear cached promise so subsequent calls can retry fresh
      void client.close().catch(() => {});
      globalThis._mongoClient = undefined;
      globalThis._mongoClientPromise = undefined;
      throw err;
    });
  }
  return globalThis._mongoClientPromise;
}

/**
 * Returns the configured MongoDB database instance (defaults to `ai_career_assistant`).
 */
export async function getMongoDb(dbName?: string): Promise<Db> {
  const client = await getMongoClient();
  return client.db(resolveMongoDbName(dbName));
}

export interface TypedMongoCollections {
  users: Collection<UserDoc>;
  resumes: Collection<ResumeDoc>;
  resumeAnalyses: Collection<ResumeAnalysisDoc>;
  skillGapAnalyses: Collection<SkillGapAnalysisDoc>;
  roadmaps: Collection<RoadmapDoc>;
  chatMessages: Collection<ChatMessageDoc>;
  companies: Collection<CompanyDoc>;
  companySuggestions: Collection<CompanySuggestionDoc>;
  counters: Collection<CounterDoc>;
}

/**
 * Returns strongly typed handles for every application collection.
 */
export async function getMongoCollections(
  dbName?: string
): Promise<TypedMongoCollections> {
  const db = await getMongoDb(dbName);
  return {
    users: db.collection<UserDoc>(MONGO_COLLECTIONS.users),
    resumes: db.collection<ResumeDoc>(MONGO_COLLECTIONS.resumes),
    resumeAnalyses: db.collection<ResumeAnalysisDoc>(MONGO_COLLECTIONS.resumeAnalyses),
    skillGapAnalyses: db.collection<SkillGapAnalysisDoc>(MONGO_COLLECTIONS.skillGapAnalyses),
    roadmaps: db.collection<RoadmapDoc>(MONGO_COLLECTIONS.roadmaps),
    chatMessages: db.collection<ChatMessageDoc>(MONGO_COLLECTIONS.chatMessages),
    companies: db.collection<CompanyDoc>(MONGO_COLLECTIONS.companies),
    companySuggestions: db.collection<CompanySuggestionDoc>(
      MONGO_COLLECTIONS.companySuggestions
    ),
    counters: db.collection<CounterDoc>(MONGO_COLLECTIONS.counters),
  };
}

/**
 * Atomically allocates the next positive integer ID for a collection,
 * preserving 1:1 API/frontend compatibility with migrated PostgreSQL serial IDs.
 */
export async function getNextSequence(
  sequenceName: CounterSequenceName,
  session?: ClientSession,
  dbName?: string
): Promise<number> {
  const { counters } = await getMongoCollections(dbName);
  const result = await counters.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: 1 } },
    {
      upsert: true,
      returnDocument: 'after',
      ...(session ? { session } : {}),
    }
  );
  if (!result || typeof result.seq !== 'number') {
    throw new Error(`Failed to allocate next sequence ID for ${sequenceName}.`);
  }
  return result.seq;
}

/**
 * Allocates a contiguous block of `count` sequential integer IDs in a single atomic op
 * (ideal for embedded roadmap_items or batch inserts).
 */
export async function allocateSequenceRange(
  sequenceName: CounterSequenceName,
  count: number,
  session?: ClientSession,
  dbName?: string
): Promise<number[]> {
  if (count <= 0) return [];
  const { counters } = await getMongoCollections(dbName);
  const result = await counters.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: count } },
    {
      upsert: true,
      returnDocument: 'after',
      ...(session ? { session } : {}),
    }
  );
  if (!result || typeof result.seq !== 'number') {
    throw new Error(`Failed to allocate sequence range for ${sequenceName}.`);
  }
  const start = result.seq - count + 1;
  return Array.from({ length: count }, (_, idx) => start + idx);
}

/**
 * Executes a callback inside a MongoDB Atlas-compatible multi-document ACID transaction
 * (requires Replica Set topology, which MongoDB Atlas provides by default).
 * Never run DDL operations (such as createIndexes) inside this callback.
 */
export async function runInMongoTransaction<T>(
  work: (session: ClientSession) => Promise<T>
): Promise<T> {
  const client = await getMongoClient();
  return client.withSession(async (session) => {
    let outcome!: T;
    await session.withTransaction(
      async () => {
        outcome = await work(session);
      },
      {
        readPreference: ReadPreference.primary,
        readConcern: { level: 'majority' },
        writeConcern: { w: 'majority' },
      }
    );
    return outcome;
  });
}

/**
 * Idempotently creates all required single-field, unique, and compound indexes
 * across the 8 domain collections so user-facing queries use IXSCAN (zero COLLSCAN).
 * Safe to invoke multiple times; caches completion per process unless `force = true`.
 */
export async function ensureMongoIndexes(options: {
  force?: boolean;
  dbName?: string;
} = {}): Promise<void> {
  if (globalThis._mongoIndexesEnsured && !options.force) {
    return;
  }

  const cols = await getMongoCollections(options.dbName);

  await Promise.all([
    // 1. users (embeds profile)
    cols.users.createIndexes([
      { key: { uid: 1 }, name: 'uniq_users_uid', unique: true },
      { key: { id: 1 }, name: 'uniq_users_id', unique: true },
    ]),

    // 2. resumes
    cols.resumes.createIndexes([
      { key: { id: 1 }, name: 'uniq_resumes_id', unique: true },
      { key: { userId: 1, createdAt: -1 }, name: 'idx_resumes_user_created' },
    ]),

    // 3. resume_analyses
    cols.resumeAnalyses.createIndexes([
      { key: { id: 1 }, name: 'uniq_resume_analyses_id', unique: true },
      {
        key: { userId: 1, resumeId: 1, createdAt: -1, id: -1 },
        name: 'idx_resume_analyses_user_resume_created',
      },
      {
        key: { userId: 1, createdAt: -1 },
        name: 'idx_resume_analyses_user_created',
      },
    ]),

    // 4. skill_gap_analyses
    cols.skillGapAnalyses.createIndexes([
      { key: { id: 1 }, name: 'uniq_skill_gap_id', unique: true },
      { key: { userId: 1, createdAt: -1 }, name: 'idx_skill_gap_user_created' },
      { key: { userId: 1, resumeId: 1 }, name: 'idx_skill_gap_user_resume' },
    ]),

    // 5. roadmaps (embeds bounded items[])
    cols.roadmaps.createIndexes([
      { key: { id: 1 }, name: 'uniq_roadmaps_id', unique: true },
      {
        key: { userId: 1, status: 1, createdAt: -1 },
        name: 'idx_roadmaps_user_status_created',
      },
      {
        key: { userId: 1, 'items.id': 1 },
        name: 'idx_roadmaps_user_item_id',
      },
    ]),

    // 6. chat_messages
    cols.chatMessages.createIndexes([
      { key: { id: 1 }, name: 'uniq_chat_messages_id', unique: true },
      { key: { userId: 1, createdAt: 1 }, name: 'idx_chat_messages_user_created' },
    ]),

    // 7. companies
    cols.companies.createIndexes([
      { key: { id: 1 }, name: 'uniq_companies_id', unique: true },
      { key: { name: 1 }, name: 'uniq_companies_name', unique: true },
    ]),

    // 8. company_suggestions
    cols.companySuggestions.createIndexes([
      { key: { id: 1 }, name: 'uniq_company_suggestions_id', unique: true },
      {
        key: { userId: 1, createdAt: -1 },
        name: 'idx_company_suggestions_user_created',
      },
      { key: { companyId: 1 }, name: 'idx_company_suggestions_company_id' },
    ]),
  ]);

  globalThis._mongoIndexesEnsured = true;
}

/**
 * Gracefully closes the singleton MongoClient during server shutdown or ETL exit.
 */
export async function closeMongoClient(): Promise<void> {
  if (globalThis._mongoClient) {
    try {
      await globalThis._mongoClient.close();
    } finally {
      globalThis._mongoClient = undefined;
      globalThis._mongoClientPromise = undefined;
      globalThis._mongoIndexesEnsured = undefined;
    }
  }
}
