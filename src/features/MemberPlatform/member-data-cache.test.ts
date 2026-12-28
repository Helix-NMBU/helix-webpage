import { afterEach, expect, it, vi } from "vitest";
import { createMemberDataCache, MEMBER_DATA_FRESH_MS } from "./member-data-cache";

afterEach(() => vi.restoreAllMocks());

it("shares a pending record read, reuses a fresh answer and expires it", async () => {
  let now = 100_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const cache = createMemberDataCache<string[]>();
  const load = vi.fn().mockResolvedValue(["task"]);
  const first = cache.read("alice", load);
  expect(cache.read("alice", load)).toBe(first);
  await first;
  await cache.read("alice", load);
  expect(load).toHaveBeenCalledTimes(1);
  now += MEMBER_DATA_FRESH_MS;
  await cache.read("alice", load);
  expect(load).toHaveBeenCalledTimes(2);
});

it("does not cache a late response after invalidation or reuse another account's records", async () => {
  const cache = createMemberDataCache<string[]>();
  let finish!: (value: string[]) => void;
  const pending = cache.read("alice", () => new Promise(resolve => { finish = resolve; }));
  cache.invalidate();
  await cache.read("bob", async () => ["bob's task"]);
  finish(["alice's task"]);
  await pending;
  expect(cache.peek("alice")).toBeUndefined();
  expect(cache.peek("bob")).toEqual(["bob's task"]);
  cache.invalidate();
  expect(cache.peek("bob")).toBeUndefined();
});

it("retries a failed read without caching the failure", async () => {
  const cache = createMemberDataCache<string[]>();
  const load = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(["task"]);
  await expect(cache.read("alice", load)).rejects.toThrow("Offline");
  expect(await cache.read("alice", load)).toEqual(["task"]);
});
