export type DatabaseProvider = 'postgres' | 'mongodb';

/**
 * Resolves the active runtime database provider.
 * PostgreSQL remains the strict default until Phase 5 data migration
 * and parity verification are complete and DB_PROVIDER="mongodb" is explicitly set.
 */
export function getActiveDatabaseProvider(
  env: Record<string, string | undefined> = process.env
): DatabaseProvider {
  const raw = (env.DB_PROVIDER ?? env.DB_BACKEND ?? '').trim().toLowerCase();
  if (raw === 'mongodb' || raw === 'mongo') {
    return 'mongodb';
  }
  return 'postgres';
}

export function isMongoProviderActive(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getActiveDatabaseProvider(env) === 'mongodb';
}
