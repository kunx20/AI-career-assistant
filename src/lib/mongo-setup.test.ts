import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import {
  DEFAULT_MONGODB_DB_NAME,
  resolveMongoDbName,
} from '../db/mongo.ts';
import {
  isValidMongoObjectId,
  serializeEmbeddedProfile,
  stripMongoInternalId,
  type UserDoc,
} from '../db/mongo-types.ts';
import { isTransientDbError } from './db-retry.ts';

test('resolveMongoDbName defaults to ai_career_assistant and honors overrides', () => {
  const prev = process.env.MONGODB_DB_NAME;
  try {
    delete process.env.MONGODB_DB_NAME;
    assert.equal(resolveMongoDbName(), DEFAULT_MONGODB_DB_NAME);
    assert.equal(resolveMongoDbName(), 'ai_career_assistant');

    process.env.MONGODB_DB_NAME = 'custom_career_db';
    assert.equal(resolveMongoDbName(), 'custom_career_db');
    assert.equal(resolveMongoDbName('override_db'), 'override_db');
  } finally {
    if (prev === undefined) {
      delete process.env.MONGODB_DB_NAME;
    } else {
      process.env.MONGODB_DB_NAME = prev;
    }
  }
});

test('isValidMongoObjectId accepts valid 24-hex ObjectIds and rejects malformed inputs', () => {
  const validHex = new ObjectId().toHexString();
  assert.equal(isValidMongoObjectId(validHex), true);
  assert.equal(isValidMongoObjectId('507f1f77bcf86cd799439011'), true);
  assert.equal(isValidMongoObjectId('not-an-object-id'), false);
  assert.equal(isValidMongoObjectId('123456789012'), false); // 12-char string is rejected strictly
  assert.equal(isValidMongoObjectId('zzzzzzzzzzzzzzzzzzzzzzzz'), false);
  assert.equal(isValidMongoObjectId(12345), false);
  assert.equal(isValidMongoObjectId(null), false);
});

test('serializeEmbeddedProfile and stripMongoInternalId preserve exact API response contracts', () => {
  const now = new Date('2026-12-05T06:00:00.000Z');
  const user: UserDoc = {
    _id: new ObjectId(),
    id: 42,
    uid: 'firebase_uid_abc123',
    email: 'candidate@example.com',
    createdAt: now,
    profile: {
      id: 7,
      fullName: 'Asha Rao',
      phone: '+91 9876543210',
      education: 'B.Tech CSE',
      skills: ['TypeScript', 'MongoDB'],
      experience: '3 years full-stack',
      linkedin: 'https://linkedin.com/in/asharao',
      github: 'https://github.com/asharao',
      targetRole: 'Full-Stack Software Engineer',
      updatedAt: now,
    },
  };

  const serializedProfile = serializeEmbeddedProfile(user);
  assert.deepEqual(serializedProfile, {
    id: 7,
    userId: 42,
    fullName: 'Asha Rao',
    phone: '+91 9876543210',
    education: 'B.Tech CSE',
    skills: ['TypeScript', 'MongoDB'],
    experience: '3 years full-stack',
    linkedin: 'https://linkedin.com/in/asharao',
    github: 'https://github.com/asharao',
    targetRole: 'Full-Stack Software Engineer',
    updatedAt: now,
  });

  const stripped = stripMongoInternalId(user);
  assert.equal('_id' in stripped, false);
  assert.equal(stripped.uid, 'firebase_uid_abc123');
  assert.equal(stripped.id, 42);
});

test('isTransientDbError classifies MongoDB transient vs non-retryable driver errors', () => {
  const networkErr = Object.assign(new Error('socket closed'), { name: 'MongoNetworkError' });
  const txErr = Object.assign(new Error('WriteConflict'), {
    errorLabels: ['TransientTransactionError'],
  });
  const dupKeyErr = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
  const authFailedErr = Object.assign(new Error('Authentication failed'), { code: 18 });

  assert.equal(isTransientDbError(networkErr), true);
  assert.equal(isTransientDbError(txErr), true);
  assert.equal(isTransientDbError(dupKeyErr), false);
  assert.equal(isTransientDbError(authFailedErr), false);
});

test('getActiveDatabaseProvider strictly defaults to postgres and only enables mongodb when explicitly configured', async () => {
  const { getActiveDatabaseProvider, isMongoProviderActive } = await import('../db/provider.ts');

  assert.equal(getActiveDatabaseProvider({}), 'postgres');
  assert.equal(isMongoProviderActive({}), false);

  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: '' }), 'postgres');
  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: 'postgres' }), 'postgres');
  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: 'POSTGRES' }), 'postgres');
  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: 'unknown' }), 'postgres');
  assert.equal(isMongoProviderActive({ DB_PROVIDER: 'postgres' }), false);

  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: 'mongodb' }), 'mongodb');
  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: '  MongoDB  ' }), 'mongodb');
  assert.equal(getActiveDatabaseProvider({ DB_PROVIDER: 'mongo' }), 'mongodb');
  assert.equal(isMongoProviderActive({ DB_PROVIDER: 'mongodb' }), true);

  assert.equal(getActiveDatabaseProvider({ DB_BACKEND: 'mongodb' }), 'mongodb');
  assert.equal(
    getActiveDatabaseProvider({ DB_PROVIDER: 'postgres', DB_BACKEND: 'mongodb' }),
    'postgres'
  );
});

test('APPROVED_COMPANIES_SEED contains exactly 24 unique approved companies with sequential IDs 1..24', async () => {
  const { APPROVED_COMPANIES_SEED } = await import('../db/companies-seed.ts');
  assert.equal(APPROVED_COMPANIES_SEED.length, 24);
  const ids = new Set(APPROVED_COMPANIES_SEED.map((c) => c.id));
  const names = new Set(APPROVED_COMPANIES_SEED.map((c) => c.name));
  assert.equal(ids.size, 24);
  assert.equal(names.size, 24);
  assert.equal(Math.min(...ids), 1);
  assert.equal(Math.max(...ids), 24);
  for (const c of APPROVED_COMPANIES_SEED) {
    assert.ok(c.careerPageUrl.startsWith('https://'));
    assert.ok(c.roles.length > 0);
  }
});
