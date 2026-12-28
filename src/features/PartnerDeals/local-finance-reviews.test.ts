// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from "vitest";
import { localFinanceReviews } from "./local-finance-reviews";

const session = vi.hoisted(() => ({ allowed: true }));
vi.mock("../MemberPlatform/local-platform-profile", () => ({ isLocalPlatformTester: () => session.allowed }));
beforeEach(() => { session.allowed = true; localStorage.clear(); });

it("persists a synthetic resolution and rejects a changed candidate snapshot", async () => {
  const [review] = await localFinanceReviews.load();
  await expect(localFinanceReviews.resolve(review.id, "separate", undefined, undefined,
    review.candidates.map(item => ({ ...item, revision: item.revision + 1 })))).rejects.toMatchObject({ status: 409 });
  expect(await localFinanceReviews.load()).toHaveLength(1);
  await localFinanceReviews.resolve(review.id, "separate", undefined, undefined, review.candidates);
  expect(await localFinanceReviews.load()).toEqual([]);
});

it("rejects reads and writes when the dedicated local tester session ends", async () => {
  const [review] = await localFinanceReviews.load();
  session.allowed = false;
  await expect(localFinanceReviews.load()).rejects.toMatchObject({ status: 403 });
  await expect(localFinanceReviews.resolve(review.id, "separate", undefined, undefined, review.candidates)).rejects.toMatchObject({ status: 403 });
  expect(localStorage.length).toBe(0);
});
