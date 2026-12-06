import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { closeMongoClient, getMongoDb, resolveMongoDbName } from '../src/db/mongo.ts';
import { seedMongoCompanies } from '../src/db/companies-seed.ts';

const isProduction = process.env.NODE_ENV === 'production';
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: !isProduction });
}
dotenv.config({ override: false });

async function main() {
  const dbName = resolveMongoDbName();
  try {
    const db = await getMongoDb(dbName);
    await db.command({ ping: 1 });
    const result = await seedMongoCompanies(dbName);
    console.log(
      JSON.stringify(
        {
          status: 'ok',
          databaseName: dbName,
          ...result,
        },
        null,
        2
      )
    );
  } finally {
    await closeMongoClient();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify(
      {
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      },
      null,
      2
    )
  );
  process.exit(1);
});
