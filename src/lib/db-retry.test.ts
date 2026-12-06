import test from 'node:test';
import assert from 'node:assert/strict';
import { isTransientDbError, withTransientDbRetry } from './db-retry.ts';

test('isTransientDbError detects nested Drizzle/pg Cloud SQL socket and connection drops', () => {
  const enoentCause = Object.assign(
    new Error('connect ENOENT /app/cloudsql/proj:region:inst/.s.PGSQL.5432'),
    { code: 'ENOENT' }
  );
  const drizzleWrapped = new Error('Failed query: select * from users', { cause: enoentCause });
  assert.equal(isTransientDbError(drizzleWrapped), true);

  const terminatedCause = new Error('Connection terminated unexpectedly');
  const wrappedTerminated = new Error('Failed query: insert into users', {
    cause: terminatedCause,
  });
  assert.equal(isTransientDbError(wrappedTerminated), true);

  const startingUp = Object.assign(new Error('the database system is starting up'), {
    code: '57P03',
  });
  assert.equal(isTransientDbError(startingUp), true);
});

test('isTransientDbError rejects authentication, schema, and constraint SQL errors', () => {
  const authError = Object.assign(new Error('password authentication failed'), { code: '28P01' });
  const schemaError = Object.assign(new Error('relation "users" does not exist'), {
    code: '42P01',
  });
  const uniqueError = Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
  });

  assert.equal(isTransientDbError(authError), false);
  assert.equal(isTransientDbError(schemaError), false);
  assert.equal(isTransientDbError(uniqueError), false);
  assert.equal(isTransientDbError(new Error('Invalid input payload')), false);
});

test('withTransientDbRetry retries up to 3 attempts with bounded exponential backoff >= 500ms', async () => {
  let attempts = 0;
  const delays: number[] = [];

  const result = await withTransientDbRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('Failed query', {
          cause: new Error('Connection terminated unexpectedly'),
        });
      }
      return 'recovered';
    },
    {
      maxAttempts: 3,
      baseDelayMs: 600,
      jitterMs: 0,
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.equal(result, 'recovered');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [600, 1200]);
});

test('withTransientDbRetry does not retry non-transient errors', async () => {
  let attempts = 0;

  await assert.rejects(
    () =>
      withTransientDbRetry(
        async () => {
          attempts += 1;
          throw Object.assign(new Error('column does not exist'), { code: '42703' });
        },
        {
          sleep: async () => {
            throw new Error('sleep should never be called');
          },
        }
      ),
    /column does not exist/
  );

  assert.equal(attempts, 1);
});

test('isTransientDbError detects MongoDB v7 transient selection/pool errors and rejects auth errors', () => {
  const selectionErr = Object.assign(
    new Error('SSL alert number 80'),
    {
      name: 'MongoServerSelectionError',
      hasErrorLabel: (label: string) => label === 'RetryableError' || label === 'ResetPool',
    }
  );
  assert.equal(isTransientDbError(selectionErr), true);

  const authErr = Object.assign(new Error('bad auth : authentication failed'), {
    name: 'MongoServerError',
    code: 18,
  });
  assert.equal(isTransientDbError(authErr), false);
});

