import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createProjectServices } from "../api/_lib/project-management-service.js";
import { createWorkspaceServices } from "../api/_lib/workspace-service.js";
import { emptySchedule } from "./api/_lib/empty-schedule.js";
import type { Project } from "../src/features/ProjectManagement/types.js";

const db = new PGlite();
const id = (n: number) => "10000000-0000-4000-8000-" + String(n).padStart(12, "0");
const manager = { userId: id(101), googleSub: "manager", email: "manager@helixnmbu.no", name: "Manager" };
const viewer = { userId: id(102), googleSub: "viewer", email: "viewer@helixnmbu.no", name: "Viewer" };
const deps = { db, authenticate: async (token: string) => token === "manager" ? manager : viewer };
const projects = createProjectServices(deps);
const directory = createWorkspaceServices(deps);
const change = (n: number, moduleKey = "business", after = "include", before = "default") =>
  ({ projectId: id(n), moduleKey, before, after });
const exceptions = [change(17), change(18)];
const compact = (rows: Project[]) => rows.map(({ id, moduleKeys }) => ({ id, moduleKeys })).sort((a, b) => a.id.localeCompare(b.id));
async function both(token: string) {
  const work = await projects.load(token);
  const workspace = await directory.load(token);
  expect(workspace.season).toBe(work.season);
  expect(compact(workspace.projects)).toEqual(compact(work.projects));
  return compact(work.projects);
}
async function configure(changes: unknown, apply = false, season = "S27") {
  type Preview = { season: string; applied: boolean; changes: unknown[]; rollback: unknown[] };
  return (await db.query<{ result: Preview }>("select pg_temp.configure_project_modules($1,$2::jsonb,$3) as result",
    [season, JSON.stringify(changes), apply])).rows[0].result;
}
async function snapshot() {
  return (await db.query(`select
    (select jsonb_agg(p order by p.id) from project_management.projects p) as projects,
    (select jsonb_agg(t order by t.id) from project_management.tasks t) as tasks,
    (select jsonb_agg(b order by b.id) from finance.project_budgets b) as budgets,
    (select jsonb_agg(dm order by dm.member_id,dm.department_id) from project_management.department_members dm) as access,
    (select jsonb_agg(c order by c.project_id) from project_management.project_vehicle_components c) as catalogue`)).rows;
}
const mappings = async () => (await db.query("select * from project_management.project_module_overrides order by project_id,module_key")).rows;

beforeAll(async () => {
  await db.exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());`);
  const path = new URL("../db/migrations/", import.meta.url);
  const migration = "101_project_module_overrides.sql";
  for (const filename of readdirSync(path).filter(name => /^\d{3}_.+\.sql$/.test(name) && name < migration).sort()) {
    await db.exec(readFileSync(new URL(filename, path), "utf8"));
  }
  for (const user of [manager, viewer]) {
    await db.query('insert into neon_auth."user"(id,email,"emailVerified",banned) values($1,$2,true,false)', [user.userId, user.email]);
    await db.query('insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)', [user.googleSub, user.userId]);
    await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [user.userId, user.googleSub, user.email, user.name]);
  }
  await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')", [manager.userId]);
  await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'viewer' from project_management.departments where name='Electronics'", [viewer.userId]);
  const names: Record<number, string> = {
    13: "Integrate and Test the Car", 17: "Prepare the Business Plan Presentation", 18: "Secure Funding and Build Support",
    19: "Roll Out the Team's Internal Tools", 20: "Deliver the Cost Report and Judging Binder",
  };
  await db.exec("insert into project_management.vehicle_components(kind,code,name) values('system','SYS-TEST','Fixture')");
  for (let n = 1; n <= 26; n++) {
    const departments = [13, 14, 17, 20].includes(n) ? ["Management", "Electronics"] : ["Management"];
    await db.query("insert into project_management.projects(id,season,name,category,departments,lead_ids) values($1,$2,$3,$4,$5,array[$6::uuid])",
      [id(n), n === 26 ? "S28" : "S27", names[n] ?? "Project " + n, n <= 13 ? "production" : n <= 16 ? "marketing" : "operations", departments, manager.userId]);
    if (n <= 9) await db.query("insert into project_management.project_vehicle_components(project_id,component_id) select $1,id from project_management.vehicle_components where code='SYS-TEST'", [id(n)]);
  }
  await db.exec(`insert into project_management.tasks(id,season,title,category,project_id,deadline,status,priority,kind)
    select gen_random_uuid(),season,'Fixture milestone',category,id,'2027-05-15','todo','normal','milestone'
    from project_management.projects where season='S27';
    insert into project_management.tasks(id,season,title,category,project_id,milestone_id,status,priority,kind)
    select gen_random_uuid(),season,'Fixture work',category,project_id,id,'todo','normal','task'
    from project_management.tasks cross join generate_series(1,4) n where kind='milestone' order by n,project_id limit 93;`);
  await db.query(`insert into finance.seasons(code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id)
    values('S27','Fixture season','2026-08-01','2027-07-31','planning',$1,$1) on conflict(code) do nothing`, [manager.userId]);
  await db.query(`insert into finance.project_budgets(season_id,project_id,responsible_department_id,created_by_member_id,updated_by_member_id)
    select s.id,p.id,d.id,$1,$1 from project_management.projects p
    join finance.seasons s on s.code=p.season join project_management.departments d on d.season=p.season
    where p.season='S27' and d.name='Management' order by p.id limit 16`, [manager.userId]);
  const before = await snapshot();
  expect(before[0]).toMatchObject({ budgets: expect.any(Array), tasks: expect.any(Array) });
  await db.exec("create role authenticated");
  await db.exec(readFileSync(new URL(migration, path), "utf8"));
  await db.exec(emptySchedule);
  expect(await snapshot()).toEqual(before);
  expect(await mappings()).toEqual([]);
  await db.exec(readFileSync(new URL("../db/operators/project-modules.sql", import.meta.url), "utf8"));
}, 60000);
afterAll(() => db.close());

it("denies browser grants and leaves no changes when the applying transaction is interrupted", async () => {
  const privileges = await db.query(`select
    has_table_privilege('authenticated','project_management.project_module_overrides','SELECT,INSERT,UPDATE,DELETE') as access,
    has_function_privilege('authenticated','project_management.project_module_keys(uuid,text,jsonb)','EXECUTE') as execute`);
  expect(privileges.rows).toEqual([{ access: false, execute: false }]);
  await db.exec("begin");
  try {
    await configure(exceptions, true);
    expect(await mappings()).toHaveLength(2);
  } finally {
    await db.exec("rollback");
  }
  expect(await mappings()).toEqual([]);
});

it("rejects malformed, stale, missing or ambiguous entries before changing any association", async () => {
  for (const invalid of [
    change(26), change(400), change(17), change(17, "business", "exclude"), change(19, "business", "include", "exclude"),
    change(19, "other"), change(19, "production", "other"), { ...change(19), projectId: "invalid" },
    { ...change(19), name: "match" }, { ...change(19), before: null },
  ]) {
    await expect(configure([change(17), invalid], true)).rejects.toThrow();
  }
  await expect(configure(exceptions, true, "S28")).rejects.toThrow("active season");
  expect(await mappings()).toEqual([]);
});

it("previews, applies, retries and restores exact S27 exceptions without changing work or grants", async () => {
  const before = await snapshot();
  const preview = await configure(exceptions);
  expect(preview).toMatchObject({ season: "S27", applied: false, changes: exceptions.map(c => ({ ...c, area: "operations", moduleKeys: ["business"] })) });
  expect(await mappings()).toEqual([]);
  expect((await both("manager")).filter(p => p.moduleKeys.includes("business"))).toHaveLength(3);
  const applied = await configure(exceptions, true);
  expect(applied).toEqual({ ...preview, applied: true });
  const stored = await mappings();
  expect(stored).toHaveLength(2);
  expect((await configure(exceptions, true)).rollback).toEqual([]);
  expect(await mappings()).toEqual(stored);
  const all = await both("manager");
  expect(all).toHaveLength(25);
  expect((await projects.load("manager")).tasks.filter(t => t.kind === "task")).toHaveLength(93);
  expect((await db.query("select id from finance.project_budgets")).rows).toHaveLength(16);
  expect(all.filter(p => p.moduleKeys.includes("production")).map(p => p.id)).toEqual(Array.from({ length: 13 }, (_, i) => id(i + 1)));
  expect(all.filter(p => p.moduleKeys.includes("business")).map(p => p.id)).toEqual([14, 15, 16, 17, 18].map(id));
  expect(all.filter(p => !p.moduleKeys.length)).toHaveLength(7);
  expect((await both("viewer")).map(p => p.id)).toEqual([13, 14, 17, 20].map(id));
  expect(await snapshot()).toEqual(before);
  await configure(applied.rollback, true);
  expect(await mappings()).toEqual([]);
  await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')", [viewer.userId]);
  expect(await both("viewer")).toHaveLength(25);
  await db.query("delete from identity.member_roles where member_id=$1 and role_key='project_manager'", [viewer.userId]);
  expect(await both("viewer")).toHaveLength(4);
});

it("keeps independent overrides through area edits and removes them on permitted deletion", async () => {
  const projectId = id(27);
  const project = { name: "Partner work", category: "partnership-deliverables", description: "", departments: ["Management"], leadIds: [manager.userId], deadline: null, moduleKeys: ["production"] };
  const save = { action: "save_project", id: projectId, expectedRevision: 0, project };
  const created = await directory.mutate("manager", save);
  expect(created.projects.find(p => p.id === projectId)?.moduleKeys).toEqual(["business"]);
  await configure([change(27, "production")], true);
  expect((await both("manager")).find(p => p.id === projectId)?.moduleKeys).toEqual(["production", "business"]);
  const revision = await configure([change(27, "production", "exclude", "include"), change(27, "business", "exclude")], true);
  expect((await both("manager")).find(p => p.id === projectId)?.moduleKeys).toEqual([]);
  await configure(revision.rollback, true);
  const saved = await projects.mutate("manager", { ...save, expectedRevision: 1, project: { ...project, category: "operations", moduleKeys: [] } });
  expect(saved.projects.find(p => p.id === projectId)?.moduleKeys).toEqual(["production"]);
  await projects.mutate("manager", { action: "delete_project", id: projectId, expectedRevision: 2 });
  expect(await mappings()).toEqual([]);
});
