import pg from "pg";
import { beginCheckout } from "./performance.js";

type Connected = Parameters<pg.Pool["connect"]>[0];

// pg.Pool.query uses callback checkout, then emits release after the query.
// Keep pg's own queue, error handling and client disposal on both paths.
export class TimedPool extends pg.Pool {
  private readonly pending = new WeakMap<pg.PoolClient, () => void>();

  constructor(options: pg.PoolConfig) {
    super(options);
    this.on("release", (_error, client) => {
      const finish = this.pending.get(client);
      if (!finish) return;
      this.pending.delete(client);
      finish();
    });
  }

  override connect(): Promise<pg.PoolClient>;
  override connect(callback: Connected): void;
  override connect(callback?: Connected) {
    if (!callback) return super.connect();
    const acquired = beginCheckout();
    if (!acquired) return super.connect(callback);
    return super.connect((error, client, release) => {
      const finish = acquired(Boolean(client));
      if (client && finish) this.pending.set(client, finish);
      callback(error, client, release);
    });
  }
}
