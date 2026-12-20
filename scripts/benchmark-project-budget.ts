// Run from the checkout with node --import tsx scripts/benchmark-project-budget.ts
// Isolated PGlite fixture and fixed identities. No HTTP, authentication or live services.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import { initialMemberFixtureBudget, setupMemberReadFixture } from "../test/api/_lib/project-budget-member-read-fixture.js";
import { projectBudgetFixture as f, type ProjectBudgetTestDatabase } from "../test/api/_lib/project-budget-test-db.js";

const pg = new PGlite();
let queries = 0;
let delayMs = 0;
const db: ProjectBudgetTestDatabase = {
  exec: sql => pg.exec(sql),
  async query<T>(sql: string, params?: unknown[]) {
    queries++;
    if (delayMs) await sleep(delayMs);
    return { rows: (await pg.query<T>(sql, params)).rows };
  },
};

try {
  const services = await setupMemberReadFixture(db);
  const approved = await initialMemberFixtureBudget(services);

  async function measure(projects: number, role: "lead" | "member", simulatedDelayMs = 0) {
    const times: number[] = [];
    const counts = new Set<number>();
    for (let sample = -4; sample < 40; sample++) {
      delayMs = sample < 0 ? 0 : simulatedDelayMs;
      queries = 0;
      const start = performance.now();
      const result = await services.projectBudgets(role, f.project);
      const elapsed = performance.now() - start;
      assert.equal(result.scopes.length, 1);
      assert.equal(result.scopes[0].projectId, f.project);
      assert.equal(result.budgets[0].id, approved.id);
      assert.equal(result.budgets[0].approvedTotalNok, "1000.00");
      if (sample >= 0) {
        times.push(elapsed);
        counts.add(queries);
      }
    }
    delayMs = 0;
    times.sort((a, b) => a - b);
    const percentile = (q: number) => Number(times[Math.ceil(q * times.length) - 1].toFixed(2));
    console.log(JSON.stringify({
      projects, role, simulatedDelayMs, samples: times.length, queries: [...counts],
      p50Ms: percentile(0.50), p95Ms: percentile(0.95),
    }));
  }

  await measure(2, "lead");
  await db.query(`insert into project_management.projects(id,season,name,lead_ids,departments)
    select gen_random_uuid(),'S27','Synthetic '||i,array[$1::uuid],array['Mechanical & Production']
    from generate_series(3,25) i`, [f.lead]);
  await measure(25, "lead");
  await measure(25, "member");
  await measure(25, "lead", 5);
} finally {
  await pg.close();
}
