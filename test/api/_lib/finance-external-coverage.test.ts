import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { createFinanceServices } from "../../../api/_lib/finance-service.js";
import { loadFundingScenarios } from "../../../api/_lib/finance-summary.js";
import {
  applyProjectBudgetMigrations, approveProjectBudgetDepartmentPackage, projectBudgetFixture as f,
  projectBudgetIdentity, seedProjectBudgetLegacy, setupProjectBudgetBase, submitProjectBudgetDepartmentPackage,
  type ProjectBudgetFixtureRole, type ProjectBudgetTestDatabase,
} from "./project-budget-test-db.js";

it("marks approved entries as externally covered without changing cash receipts, then restores priorities on release", async () => {
  const pg = new PGlite();
  const db: ProjectBudgetTestDatabase = {
    exec: sql => pg.exec(sql),
    query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await pg.query<T>(sql, params)).rows }),
  };
  try {
    await setupProjectBudgetBase(db);
    await seedProjectBudgetLegacy(db);
    await applyProjectBudgetMigrations(db);
    await db.exec(readFileSync(new URL("../../../db/migrations/087_external_budget_coverage.sql", import.meta.url), "utf8"));
    await db.query("insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','\"S27\"','Test',$1::uuid)", [f.head]);

    const service = createFinanceServices({ db, authenticate: async token => projectBudgetIdentity(token as ProjectBudgetFixtureRole) });
    async function write(role: ProjectBudgetFixtureRole, body: Record<string, unknown>) {
      return service.mutate(role, { requestId: crypto.randomUUID(), ...body });
    }
    const header = await write("lead", { action: "createProjectBudget", projectId: f.project, responsibleDepartmentId: f.department });
    let budget = await service.projectBudget("lead", header.id!);
    for (const description of ["Dedicated fasteners", "Workshop mount"]) {
      await write("lead", {
        action: "saveProjectBudgetEntry", projectBudgetId: budget.id, expectedRevision: budget.revision,
        entry: { description, systemId: f.system, category: "material", plannedNok: "100.00", ordinaryPriority: "P2", reuseStatus: "new", status: "planned" },
      });
      budget = await service.projectBudget("lead", header.id!);
    }
    await write("lead", { action: "submitProjectBudget", projectBudgetId: budget.id, expectedRevision: budget.revision });
    budget = await service.projectBudget("lead", header.id!);
    budget = (await submitProjectBudgetDepartmentPackage(service, budget, "departmentLead")).budget;
    budget = await approveProjectBudgetDepartmentPackage(service, budget);
    const entryIds = budget.approvedVersion!.entries.map(entry => entry.entryId).sort();

    const version = async () => Number((await db.query<{ version: string }>("select version::text from finance.view_versions where singleton")).rows[0].version);
    const action = { action: "markExternalBudgetCoverage", requestId: crypto.randomUUID(), seasonCode: "S27", expectedViewVersion: await version(), entryIds, source: "NMBU workshop" };
    await expect(service.mutate("finance", action)).rejects.toMatchObject({ status: 403 });
    await expect(write("head", { ...action, entryIds: [...entryIds, f.electronicEntry] })).rejects.toMatchObject({ status: 409 });
    expect((await db.query("select id from finance.external_budget_coverage")).rows).toEqual([]);
    const before = (await loadFundingScenarios(db.query, "S27", false)).find(scenario => scenario.key === "current")!;
    const saved = await service.mutate("head", action);
    expect(await service.mutate("head", { ...action, entryIds: [...entryIds].reverse() })).toEqual(saved);
    const effective = () => db.query("select planned_ore::text, ordinary_priority, priority, external_covered_ore::text from finance.effective_budget_entries where id=any($1::uuid[]) order by id", [entryIds]);
    expect((await effective()).rows).toEqual(entryIds.map(() => ({
      planned_ore: "10000", ordinary_priority: "P2", priority: "P0", external_covered_ore: "10000",
    })));
    const after = (await loadFundingScenarios(db.query, "S27", false)).find(scenario => scenario.key === "current")!;
    expect(Number(before.needNok) - Number(after.needNok)).toBe(200);
    expect(after.eligibleFundingNok).toBe(before.eligibleFundingNok);
    expect((await service.projectBudget("head", budget.id)).approvedVersion?.entries.every(entry => entry.priority === "P0")).toBe(true);
    await write("head", {
      action: "releaseExternalBudgetCoverage", seasonCode: "S27", expectedViewVersion: await version(),
      entryIds, reason: "Coverage was withdrawn.",
    });
    expect((await effective()).rows).toEqual(entryIds.map(() => ({
      planned_ore: "10000", ordinary_priority: "P2", priority: "P2", external_covered_ore: "0",
    })));
    expect((await db.query("select release_reason from finance.external_budget_coverage")).rows)
      .toEqual(entryIds.map(() => ({ release_reason: "Coverage was withdrawn." })));
  } finally {
    await pg.close();
  }
}, 30000);
