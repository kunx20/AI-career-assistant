import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, profiles } from './schema.ts';
import { isMongoProviderActive } from './provider.ts';
import { mongoGetOrCreateUserWithProfile } from './mongo-repo.ts';
import { withTransientDbRetry } from '../lib/db-retry.ts';

export async function getOrCreateUserWithProfile(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    if (isMongoProviderActive()) {
      return await withTransientDbRetry(() =>
        mongoGetOrCreateUserWithProfile(uid, email, displayName)
      );
    }

    return await withTransientDbRetry(async () => {
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      const isNew = existing.length === 0;

      const [user] = await db
        .insert(users)
        .values({ uid, email })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email },
        })
        .returning();

      const [profile] = await db
        .insert(profiles)
        .values({
          userId: user.id,
          fullName: displayName?.trim() || '',
        })
        .onConflictDoNothing({ target: profiles.userId })
        .returning();

      const activeProfile =
        profile ??
        (
          await db
            .select()
            .from(profiles)
            .where(eq(profiles.userId, user.id))
            .limit(1)
        )[0];

      return { user, profile: activeProfile, isNew };
    });
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to initialize user account right now.', {
      cause: error,
    });
  }
}
