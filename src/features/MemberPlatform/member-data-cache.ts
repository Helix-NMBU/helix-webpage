// Ordinary record data can be reused briefly. Authorization checks do not use this cache.
export const MEMBER_DATA_FRESH_MS = 30_000;

/** Owned by one mounted account session; nothing is written to browser storage. */
export function createMemberDataCache<T>() {
  let generation = 0;
  let entry: { scope: string; value: T; at: number } | undefined;
  let pending: { scope: string; promise: Promise<T> } | undefined;
  function peek(scope: string) {
    return entry?.scope === scope && Date.now() - entry.at < MEMBER_DATA_FRESH_MS ? entry.value : undefined;
  }
  return {
    peek,
    invalidate() { generation++; entry = undefined; pending = undefined; },
    read(scope: string, load: () => Promise<T>): Promise<T> {
      const value = peek(scope);
      if (value !== undefined) return Promise.resolve(value);
      if (pending?.scope === scope) return pending.promise;
      const current = ++generation;
      const promise = load().then(value => {
        if (current === generation) entry = { scope, value, at: Date.now() };
        return value;
      }).finally(() => { if (pending?.promise === promise) pending = undefined; });
      pending = { scope, promise };
      return promise;
    },
  };
}
