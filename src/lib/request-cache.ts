export class RequestCache<TResult> {
  private generation = 0;
  private readonly values = new Map<string, TResult>();
  private readonly requests = new Map<string, Promise<TResult>>();

  get version(): number {
    return this.generation;
  }

  isCurrent(version: number): boolean {
    return this.generation === version;
  }

  has(key: string): boolean {
    return this.values.has(key);
  }

  get(key: string): TResult | undefined {
    return this.values.get(key);
  }

  load(key: string, fetcher: () => Promise<TResult>): Promise<TResult> {
    if (this.values.has(key)) {
      return Promise.resolve(this.values.get(key)!);
    }

    const pending = this.requests.get(key);
    if (pending) return pending;

    const generation = this.generation;
    let request: Promise<TResult>;
    request = Promise.resolve()
      .then(fetcher)
      .then((result) => {
        if (this.generation === generation) {
          this.values.set(key, result);
        }
        return result;
      })
      .finally(() => {
        if (this.requests.get(key) === request) {
          this.requests.delete(key);
        }
      });
    this.requests.set(key, request);
    return request;
  }

  clear(): void {
    this.generation += 1;
    this.values.clear();
    this.requests.clear();
  }
}
