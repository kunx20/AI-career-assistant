export type AccountSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export type AccountSyncSnapshot<TResult> =
  | { userId: null; status: 'idle' }
  | { userId: string; status: 'syncing' }
  | { userId: string; status: 'synced'; result: TResult }
  | { userId: string; status: 'error'; error: unknown };

export interface AuthSessionSnapshot<TUser, TResult> {
  user: TUser | null;
  authLoading: boolean;
  accountSync: AccountSyncSnapshot<TResult>;
}

type SyncOutcome<TResult> =
  | { success: true; result: TResult }
  | { success: false; error: unknown };

export function createInitialAuthSession<TUser, TResult>(): AuthSessionSnapshot<
  TUser,
  TResult
> {
  return {
    user: null,
    authLoading: true,
    accountSync: { userId: null, status: 'idle' },
  };
}

export class AuthSessionController<TUser extends { uid: string }, TResult> {
  private snapshot: AuthSessionSnapshot<TUser, TResult> = createInitialAuthSession();
  private generation = 0;
  private disposed = false;
  private readonly inFlightByUid = new Map<string, Promise<SyncOutcome<TResult>>>();
  private readonly completedByUid = new Map<string, { success: true; result: TResult }>();
  private readonly failedByUid = new Map<string, unknown>();

  constructor(
    private readonly syncAccount: (user: TUser) => Promise<TResult>,
    private readonly onChange: (snapshot: AuthSessionSnapshot<TUser, TResult>) => void
  ) {}

  getSnapshot(): AuthSessionSnapshot<TUser, TResult> {
    return this.snapshot;
  }

  setUser(user: TUser | null): Promise<void> {
    this.disposed = false;

    if (!user) {
      if (
        !this.snapshot.user &&
        !this.snapshot.authLoading &&
        this.snapshot.accountSync.status === 'idle'
      ) {
        return Promise.resolve();
      }

      this.generation += 1;
      this.completedByUid.clear();
      this.failedByUid.clear();
      this.snapshot = {
        user: null,
        authLoading: false,
        accountSync: { userId: null, status: 'idle' },
      };
      this.onChange(this.snapshot);
      return Promise.resolve();
    }

    if (this.snapshot.user?.uid === user.uid) {
      this.snapshot = { ...this.snapshot, user, authLoading: false };
      this.onChange(this.snapshot);
      if (this.snapshot.accountSync.status === 'syncing') {
        return this.startSync(user, this.generation, false);
      }
      return Promise.resolve();
    }

    this.generation += 1;
    const generation = this.generation;
    this.snapshot = {
      user,
      authLoading: false,
      accountSync: { userId: user.uid, status: 'syncing' },
    };
    this.onChange(this.snapshot);
    return this.startSync(user, generation, false);
  }

  retry(): Promise<void> {
    const user = this.snapshot.user;
    if (!user || this.snapshot.accountSync.status !== 'error') {
      return Promise.resolve();
    }

    this.generation += 1;
    const generation = this.generation;
    this.snapshot = {
      ...this.snapshot,
      accountSync: { userId: user.uid, status: 'syncing' },
    };
    this.onChange(this.snapshot);
    return this.startSync(user, generation, true);
  }

  dispose(): void {
    this.disposed = true;
    this.generation += 1;
  }

  private startSync(user: TUser, generation: number, retry: boolean): Promise<void> {
    const userId = user.uid;
    const completed = this.completedByUid.get(userId);
    if (completed) {
      this.applyOutcome(userId, generation, completed);
      return Promise.resolve();
    }

    if (!retry && this.failedByUid.has(userId)) {
      this.applyOutcome(
        userId,
        generation,
        { success: false, error: this.failedByUid.get(userId) }
      );
      return Promise.resolve();
    }

    let request = this.inFlightByUid.get(userId);
    if (!request) {
      request = Promise.resolve()
        .then(() => this.syncAccount(user))
        .then(
          (result): SyncOutcome<TResult> => ({ success: true, result }),
          (error: unknown): SyncOutcome<TResult> => ({ success: false, error })
        );
      this.inFlightByUid.set(userId, request);
      void request.then((outcome) => {
        if (this.inFlightByUid.get(userId) === request) {
          this.inFlightByUid.delete(userId);
        }
        if (this.snapshot.user?.uid !== userId) return;
        if (outcome.success) {
          this.completedByUid.set(userId, { success: true, result: outcome.result });
          this.failedByUid.delete(userId);
        } else {
          this.failedByUid.set(userId, outcome.error);
        }
      });
    }

    return request.then((outcome) => this.applyOutcome(userId, generation, outcome));
  }

  private applyOutcome(
    userId: string,
    generation: number,
    outcome: SyncOutcome<TResult>
  ): void {
    if (
      this.disposed ||
      generation !== this.generation ||
      this.snapshot.user?.uid !== userId
    ) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      accountSync: outcome.success
        ? { userId, status: 'synced', result: outcome.result }
        : { userId, status: 'error', error: outcome.error },
    };
    this.onChange(this.snapshot);
  }
}
