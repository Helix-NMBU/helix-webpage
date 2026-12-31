import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createCostingService } from "../../../api/_lib/bom-costing-service.js";
import { createVehicleCatalogServices } from "../../../api/_lib/vehicle-catalog-service.js";
import { createTestingService } from "../../../api/_lib/bom-testing-service.js";
import { createBomProjectServices } from "../../../api/_lib/bom-project-service.js";
import { createBomServices, type BomDependencies } from "../../../api/_lib/bom-service.js";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createProjectHandler } from "../../../api/_lib/project-management-handler.js";

const db = new PGlite();
const id = (n: number) => "13000000-0000-4000-8000-" + String(n).padStart(12, "0");
const users = ["manager", "owner", "member", "viewer", "outsider"].map((name, i) => ({
  userId: id(i + 1), googleSub: name, email: name + "@helixnmbu.no", name,
}));
const [manager, owner, member, viewer] = users;
const deps: BomDependencies = {
  db, transaction: run => db.transaction(run),
  async authenticate(token) {
    const user = users.find(u => u.name === token);
    if (!user) throw new MemberCvError(401, "Log in to continue.");
    return user;
  },
};
const services = createBomServices(deps);
const links = createBomProjectServices(deps);

const handler = createProjectHandler(undefined, undefined, () => services, () => links, () => createTestingService(deps));
async function call(token: string, body?: unknown, length?: string, query: { view: string; projectId?: string; buildId?: string } = { view: "bom" }) {
  let status = 0;
  let result: unknown;
  const headers: Record<string,string> = {};
  const res = {
    status(code: number) { status = code; return res; },
    json(data: unknown) { result = data; },
    setHeader(key: string, value: string) { headers[key] = value; },
  };
  await handler({ method: body ? "POST" : "GET", query, body,
    headers: { authorization: token ? "Bearer " + token : undefined, "content-length": length },
  } as unknown as VercelRequest, res as unknown as VercelResponse);
  return { status, result, headers };
}

let dashboard: string;
let other: string;
beforeAll(async () => {
  await db.exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());`);
  const path = new URL("../../../db/migrations/", import.meta.url);
  const migration = "102_vehicle_bom.sql";
  for (const filename of readdirSync(path).filter(name => /^\d{3}_.+\.sql$/.test(name) && name < migration).sort()) {
    await db.exec(readFileSync(new URL(filename, path), "utf8"));
  }
  for (const user of users) {
    await db.query('insert into neon_auth."user"(id,email,"emailVerified",banned) values($1,$2,true,false)', [user.userId, user.email]);
    await db.query(`insert into neon_auth.account("accountId","providerId","userId") values($1,'google',$2)`, [user.googleSub, user.userId]);
    await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [user.userId, user.googleSub, user.email, user.name]);
  }
  await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')", [manager.userId]);
  for (const user of users.slice(1,4)) {
    await db.query(`insert into project_management.department_members(department_id,member_id,access_level)
      select id,$1,$2 from project_management.departments where name='Electronics' and season='S27'`,
    [user.userId, user.name === "viewer" ? "viewer" : "member"]);
  }
  await db.query(`insert into finance.seasons(code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id)
    values('S27','Car','2026-08-01','2027-07-31','active',$1,$1),('S28','Other','2027-08-01','2028-07-31','planning',$1,$1)`, [manager.userId]);
  await db.query(`insert into finance.settings(setting_key,setting_value,description,updated_by_member_id)
    values ('current_season','"S27"','Season',$1)`, [manager.userId]);
  await db.query(`insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,member_id)
    select id,'S27',$1 from project_management.vehicle_components where code='LV-DASH'`, [owner.userId]);
  await db.exec(`insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,recorded_name)
    select id,'S27','member' from project_management.vehicle_components where code='LV-DASH';
    create role authenticated`);
  await db.exec(readFileSync(new URL(migration, path), "utf8"));
  for (const filename of readdirSync(path).filter(name => /^\d{3}_.+\.sql$/.test(name) && name > migration).sort()) {
    await db.exec(readFileSync(new URL(filename, path), "utf8"));
  }
  const workspace = await services.load("manager");
  dashboard = workspace.subsystems.find(s => s.code === "LV-DASH")!.id;
  other = workspace.subsystems.find(s => s.code === "CB-FRAME")!.id;
}, 60000);

beforeEach(async () => {
  await db.exec(`truncate project_management.project_component_items, project_management.bom_weights, project_management.bom_cost_reports, project_management.bom_test_events, project_management.bom_stock_movements, project_management.bom_receipts,
    project_management.bom_supply, project_management.bom_demand, project_management.bom_task_links, project_management.bom_project_links, project_management.bom_project_versions, project_management.bom_placements, project_management.bom_builds,
    project_management.bom_revisions, project_management.bom_versions;
    update finance.seasons set status='active' where code='S27';
    update finance.settings set setting_value='"S27"' where setting_key='current_season';
    update neon_auth."user" set banned=false;`);
  // The project-access test revokes this membership.
  await db.query("delete from project_management.department_members where member_id=$1", [owner.userId]);
  await db.query(`insert into project_management.department_members(department_id,member_id,access_level)
    select id,$1,'member' from project_management.departments where name='Electronics' and season='S27'`, [owner.userId]);
});
afterAll(() => db.close());

const car = { id: id(10), name: "S27 car" }, spare = { id: id(11), name: "Spare" };
const revision = (n: number, expectedVersion: number) => ({
  action: "add_revision", season: "S27", expectedVersion, subsystemId: dashboard,
  revision: { id: id(n), name: n === 20 ? "Dashboard" : "Connector", partNumber: n === 20 ? "D" : "C",
    revision: n === 22 ? "B" : "A", kind: n === 20 ? "assembly" : "part", source: "buy", drawingUrl: "https://example.com/drawing" },
});

async function buildTree() {
  // Older seasons can have more than one.
  await db.query("insert into project_management.bom_builds(season_code,id,name) values('S27',$1,'S27 car'),('S27',$2,'Spare')", [id(10), id(11)]);
  await db.exec("insert into project_management.bom_versions(season_code,version) values('S27',2)");
  await services.save("owner", revision(20, 2));
  await services.save("owner", revision(21, 3));
  const parent = { id: id(30), subsystemId: dashboard, buildId: id(10), revisionId: id(20),
    ownerId: member.userId, quantity: 2, unit: "pcs", parentId: null };
  const child = { ...parent, id: id(31), revisionId: id(21), quantity: 3, parentId: parent.id };
  await services.save("owner", { action: "place_revision", placement: parent, season: "S27", expectedVersion: 4 });
  await services.save("owner", { action: "place_revision", placement: child, season: "S27", expectedVersion: 5 });
  return { parent, child };
}

it("protects both routes and prevents a viewer, recorded name or spoofed grant from writing", async () => {
  expect((await call("")).status).toBe(401);
  expect((await call("member-local", revision(20,0))).status).toBe(401);
  expect((await call("outsider")).status).toBe(403);
  expect((await call("manager", revision(20,0), "10001")).status).toBe(413);
  expect((await call("manager", { ...revision(20,0), padding: "ø".repeat(5000) })).status).toBe(413);
  expect(await call("viewer")).toMatchObject({ status: 200, headers: { "Cache-Control": "no-store" }, result: { canManage: false, version: 0 } });
  // Every season has its car already.
  expect((await call("manager", { action: "create_build", build: spare, season: "S27", expectedVersion: 0 })).status).toBe(400);
  expect((await call("member", { ...revision(20,0), viewerId: owner.userId, editableSubsystemIds: [dashboard] })).status).toBe(403);
  expect((await call("viewer", revision(20,0))).status).toBe(403);
  expect((await call("owner", { ...revision(20,0), subsystemId: other })).status).toBe(403);
  expect((await call("manager", revision(20,0))).status).toBe(200);
  const { rows } = await db.query(`select relname from pg_class where relnamespace='project_management'::regnamespace
    and relkind='r' and relname like 'bom_%' and (not relrowsecurity or has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE'))`);
  expect(rows).toEqual([]);
});

it("keeps existing placements pinned after adding revision B, even in another project member's read", async () => {
  const { parent, child } = await buildTree();
  await services.save("owner", revision(22,6));
  const saved = await services.load("member");
  expect(saved.builds).toEqual([car, spare]);
  expect(saved.revisions).toContainEqual(revision(22,6).revision);
  expect(saved.placements).toEqual([parent, child]);
  expect(saved.subsystems.find(s => s.id === dashboard)?.owners).toContainEqual({ memberId: owner.userId, name: owner.name });
  expect((await call("member", { action: "remove_placement", season: "S27", expectedVersion: 7, id: child.id })).status).toBe(403);
});

it("checks both sides of a move and preserves the whole previous tree on invalid writes", async () => {
  const { parent, child } = await buildTree();
  const edit = (placement: object) => ({ action: "edit_placement", season: "S27", expectedVersion: 6, placement });
  for (const placement of [{ ...parent, parentId: child.id }, { ...parent, buildId: id(11) },
    { ...child, parentId: id(50) }, { ...parent, quantity: 0 }, { ...child, quantity: -2 }]) {
    expect((await call("manager", edit(placement))).status).toBe(400);
  }
  const moved = { ...parent, subsystemId: other };
  expect((await call("owner", edit(moved))).status).toBe(403);
  expect((await services.load("owner")).placements).toEqual([parent, child]);
  await services.save("manager", edit(moved));
  expect((await services.load("manager")).placements).toEqual([moved, { ...child, subsystemId: other }]);
  expect((await call("owner", { ...edit(parent), expectedVersion: 7 })).status).toBe(403);
  await services.save("manager", { action: "remove_placement", id: child.id, expectedVersion: 7, season: "S27" });
  expect((await services.load("manager")).placements).toEqual([moved]);
});

it("rejects duplicate submissions, revoked access, a closed season and stale season IDs", async () => {
  const results = await Promise.all([call("manager", revision(20,0)), call("manager", revision(21,0))]);
  expect(results.map(r => r.status).sort()).toEqual([200,409]);
  await db.query("update project_management.department_members set access_level='viewer' where member_id=$1", [owner.userId]);
  expect((await call("owner", revision(20,1))).status).toBe(403);
  await db.query('update neon_auth."user" set banned=true where id=$1', [owner.userId]);
  expect((await call("owner")).status).toBe(403);
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  expect((await call("manager", revision(22,1))).status).toBe(409);
  await db.exec(`update finance.settings set setting_value='"S28"' where setting_key='current_season'`);
  expect(await services.load("manager")).toMatchObject({ season: "S28", version: 0 });
  expect((await call("manager", revision(22,0))).status).toBe(409);
});

it("explains how to retain a subsystem referenced by the BOM", async () => {
  await buildTree();
  const catalog = createVehicleCatalogServices({ db, authenticate: async () => manager });
  const target = (await catalog.load("manager")).components.find(item => item.id === dashboard)!;
  await expect(catalog.save("manager", { action: "delete_component", id: dashboard, expectedRevision: target.revision }))
    .rejects.toMatchObject({ status: 400, message: "This subsystem has BOM placements. Archive it to keep those placements." });
  expect((await services.load("manager")).placements).toHaveLength(2);
});

it("links ordinary project tasks without touching work, with protected moves, deletes and revocation", async () => {
  const { parent, child } = await buildTree();
  const projectId = id(60), otherProject = id(61), taskId = id(62), milestoneId = id(63), otherMilestone = id(64);
  await db.query(`insert into project_management.projects(id,season,name,category,departments,lead_ids) values
    ($1,'S27','Assembly','production',array['Electronics'],array[$3::uuid]),
    ($2,'S27','Testing','production',array['Mechanical & Production'],array[$3::uuid])`, [projectId, otherProject, manager.userId]);
  await db.query(`insert into project_management.tasks(id,season,title,category,project_id,deadline,status,priority,kind) values
    ($1,'S27','Assembly ready','production',$2,'2027-01-12','todo','normal','milestone'),
    ($3,'S27','Testing ready','production',$4,'2027-02-02','todo','normal','milestone')`,
  [milestoneId, projectId, otherMilestone, otherProject]);
  await db.query(`insert into project_management.tasks(id,season,title,category,project_id,milestone_id,deadline,status,priority,kind)
    values($1,'S27','Fit connector','production',$2,$3,'2027-01-07','todo','normal','task')`, [taskId, projectId, milestoneId]);
  await db.query("insert into project_management.task_assignees(task_id,member_id) values($1,$2)", [taskId, member.userId]);
  const work = createProjectServices(deps);
  const before = await work.load("manager");
  const base = { season: "S27", expectedVersion: 6, expectedRevision: 1, expectedLinkVersion: 0, placementId: child.id };
  const link = { ...base, action: "link_task", taskId, expectedTaskRevision: 1 };
  await expect(links.save("manager", projectId, link)).rejects.toMatchObject({ status: 409 });
  await links.save("manager", projectId, { ...base, action: "link" });
  await links.save("manager", projectId, { ...base, action: "link", expectedLinkVersion: 1, placementId: parent.id });
  const change = { ...link, expectedLinkVersion: 2 };
  await expect(links.save("manager", projectId, { ...change, taskId: milestoneId })).rejects.toMatchObject({ status: 403 });
  await expect(links.save("manager", projectId, { ...change, taskId: "deal-follow-up:" + taskId })).rejects.toMatchObject({ status: 400 });
  await expect(links.save("manager", otherProject, change)).rejects.toMatchObject({ status: 403 });
  await expect(links.save("manager", projectId, { ...change, expectedTaskRevision: 2 })).rejects.toMatchObject({ status: 409 });
  await expect(links.save("member", projectId, change)).rejects.toMatchObject({ status: 403 });
  const query = { view: "bom-projects", projectId };
  expect(await call("manager", change, undefined, query)).toMatchObject({ status: 200, result: { linkVersion: 3 } });
  expect(await links.load("member")).toMatchObject({ viewerId: member.userId, projects: [{ id: projectId, tasks: [{
    id: taskId, revisions: [{ id: child.revisionId, partNumber: "C", revision: "A", drawingUrl: "https://example.com/drawing" }],
  }] }] });
  await expect(links.save("manager", projectId, change)).rejects.toMatchObject({ status: 409 });
  await links.save("manager", projectId, { ...change, expectedLinkVersion: 3, placementId: parent.id });
  expect(await links.load("member", projectId)).toMatchObject({ tasks: [{ id: taskId, canManage: false, placementIds: [parent.id, child.id] }] });
  expect(await links.load("member")).toMatchObject({ projects: [{ id: projectId, tasks: [{ id: taskId, title: "Fit connector", revisions: [{ id: child.revisionId }, { id: parent.revisionId }] }] }] });
  await expect(links.save("manager", projectId, { ...base, action: "unlink", expectedLinkVersion: 4 })).rejects.toMatchObject({ status: 409 });
  await expect(work.mutate("manager", { action: "delete_task", id: taskId, expectedRevision: 1 }))
    .rejects.toMatchObject({ status: 409, message: "Unlink the task's BOM placements before moving or deleting it." });
  await expect(db.query("update project_management.tasks set project_id=$1,milestone_id=$2 where id=$3",
    [otherProject,otherMilestone,taskId])).rejects.toMatchObject({ code: "23503", constraint: "bom_link_task" });
  await db.query("update project_management.projects set departments=array['Mechanical & Production'] where id=$1", [projectId]);
  await expect(links.load("member", projectId)).rejects.toMatchObject({ status: 403 });
  expect(await links.load("member")).toEqual({ season: "S27", viewerId: member.userId, version: expect.any(Number), supply: {}, projects: [] });
  await db.query("update project_management.projects set departments=array['Electronics'] where id=$1", [projectId]);
  await links.save("manager", projectId, { ...link, action: "unlink_task", expectedLinkVersion: 4 });
  await links.save("manager", projectId, { ...link, action: "unlink_task", expectedLinkVersion: 5, placementId: parent.id });
  expect(await work.load("manager")).toEqual(before);
  await links.save("manager", projectId, { ...base, action: "unlink", expectedLinkVersion: 6 });
  await work.mutate("manager", { action: "delete_task", id: taskId, expectedRevision: 1 });
});

it("links shared placements only under current project permissions, including the reverse index", async () => {
  const { child } = await buildTree();
  const before = await services.load("manager");
  const first = id(40), second = id(41), foreign = id(42);
  await db.query(`insert into project_management.projects(id,season,name,category,departments,lead_ids) values
    ($1,'S27','Panel','production',array['Electronics'],array[$4::uuid]),
    ($2,'S27','Fit check','production',array['Mechanical & Production'],array[$4::uuid]),
    ($3,'S28','Future','production',array['Electronics'],array[$4::uuid])`, [first, second, foreign, manager.userId]);
  const view = "bom-projects";
  const query = { view, projectId: first };
  const change = { action: "link", placementId: child.id, season: "S27", expectedVersion: before.version,
    expectedRevision: 1, expectedLinkVersion: 0 };
  expect((await call("", undefined, undefined, query)).status).toBe(401);
  expect((await call("outsider", undefined, undefined, { view })).status).toBe(403);
  expect((await call("owner", { ...change, canManage: true }, undefined, query)).status).toBe(403);
  expect((await call("manager", change, "10001", query)).status).toBe(413);
  expect((await call("manager", { ...change, padding: "x".repeat(10000) }, undefined, query)).status).toBe(413);
  expect((await call("manager", change, undefined, { view, projectId: foreign })).status).toBe(403);
  expect((await call("manager", change, undefined, { view, projectId: "bad" })).status).toBe(400);
  expect((await call("manager", { ...change, expectedVersion: 0 }, undefined, query)).status).toBe(409);
  expect((await call("manager", { ...change, expectedRevision: 2 }, undefined, query)).status).toBe(409);
  await db.query("update project_management.department_members set access_level='lead', is_lead=true where member_id=$1", [owner.userId]);
  expect(await call("owner", change, undefined, query)).toMatchObject({ status: 200,
    result: { canManage: true, placementIds: [child.id], linkVersion: 1, bom: { version: before.version } } });
  await expect(links.save("owner", first, change)).rejects.toMatchObject({ status: 409 });
  await expect(links.save("owner", second, change)).rejects.toMatchObject({ status: 403 });
  await links.save("manager", second, change);
  expect(await links.load("viewer", first)).toMatchObject({ canManage: false, placementIds: [child.id] });
  expect(await links.load("viewer")).toEqual({ season: "S27", viewerId: viewer.userId, version: expect.any(Number), supply: {}, projects: [{ id: first, name: "Panel", placementIds: [child.id], tasks: [] }] });
  expect(await links.load("manager")).toMatchObject({ projects: [{ id: second }, { id: first }] });
  await db.query(`insert into project_management.bom_supply
    (season_code,project_id,placement_id,id,quantity,revision_id,unit) values ('S27',$1,$2,$3,2,$4,$5)`,
    [second, child.id, id(201), child.revisionId, child.unit]);
  await db.query("insert into project_management.bom_receipts(id,allocation_id,quantity,recorded_by) values ($1,$2,1,$3)",
    [id(202), id(201), manager.userId]);
  expect(await services.load("manager")).toEqual(before);
  await expect(services.save("manager", { action: "remove_placement", id: child.id, season: "S27", expectedVersion: before.version }))
    .rejects.toMatchObject({ status: 409 });
  await expect(createProjectServices(deps).mutate("manager", { action: "delete_project", id: first, expectedRevision: 1 }))
    .rejects.toMatchObject({ status: 409, message: "Unlink this project's BOM placements first." });
  await db.query("update project_management.department_members set access_level='member', is_lead=false where member_id=$1", [owner.userId]);
  const unlink = { ...change, action: "unlink", expectedLinkVersion: 1 };
  await expect(links.save("owner", first, unlink)).rejects.toMatchObject({ status: 403 });
  await db.query("delete from project_management.department_members where member_id=$1", [owner.userId]);
  await expect(links.load("owner", first)).rejects.toMatchObject({ status: 403 });
  await links.save("manager", first, unlink);
  expect(await links.load("manager")).toMatchObject({ projects: [{ id: second, placementIds: [child.id] }] });
  expect(await links.load("member")).toEqual({ season: "S27", viewerId: member.userId, version: expect.any(Number), supply: { [child.id]: { committed: 2, received: 1, invalidated: false } }, projects: [] });
  expect(await services.load("manager")).toMatchObject({ version: before.version, placements: before.placements });
  await expect(links.save("manager", first, change)).rejects.toMatchObject({ status: 409 });
  await expect(db.query("insert into project_management.bom_project_links values('S27',$1,$2)", [foreign,child.id]))
    .rejects.toMatchObject({ code: "23503" });
});

it("requires authenticated current-season membership and Vehicle systems edit access to log runs", async () => {
  await db.query("insert into project_management.bom_builds(season_code,id,name) values('S27',$1,'S27 car')", [id(10)]);
  await db.exec("insert into project_management.bom_versions(season_code,version) values('S27',1)");
  const query = { view: "bom-testing", buildId: id(10) };
  const body = { action: "record", id: id(900), season: "S27", buildId: id(10),
    expectedVersion: 1, expectedCount: 0, expectedStock: 0, canManage: true,
    at: "2026-01-01T00:00:00.000Z", setup: "Dry", km: 12, result: "OK", feedback: "", fitted: [id(31)] };
  expect((await call("", undefined, undefined, query)).status).toBe(401);
  expect((await call("outsider", undefined, undefined, query)).status).toBe(403);
  expect((await call("manager", body, "10001", query)).status).toBe(413);
  expect(await call("viewer", undefined, undefined, query)).toMatchObject({ status: 200,
    headers: { "Cache-Control": "no-store" }, result: { canEdit: false, runs: [] } });
  expect((await call("viewer", body, undefined, query)).status).toBe(403);
  expect(await call("manager", { ...body, id: "bad" }, undefined, query)).toMatchObject({
    status: 400, result: { error: "Check the test details." },
  });
  expect((await call("manager", { ...body, season: "S28" }, undefined, query)).status).toBe(409);
  expect((await call("manager", body, undefined, query)).status).toBe(400);
  expect((await call("manager", undefined, undefined, { ...query, buildId: id(901) })).status).toBe(409);
  await db.exec("set role authenticated");
  try {
    await expect(db.query("select * from project_management.bom_test_events")).rejects.toMatchObject({ code: "42501" });
  } finally {
    await db.exec("reset role");
  }
});

const cost = createCostingService({
  db, transaction: run => db.transaction(run),
  authenticate: async token => users.find(user => user.name === token)!,
});
const settings = { event: "Autumn event", rules: "R1", scope: "Electronics", currency: "EUR" };
const newReport = { season: "S27", expectedVersion: 0, bomVersion: 6, action: "create", settings };
const line = {
  description: "Sponsored connector", amount: "1.25", unit: "g", rate: "5", currency: "NOK",
  conversion: "0.1", factor: "0.000002", evidence: "Workshop rate card, FX sheet and material factor table v2",
};
function reviewedChanges(expectedCatalogVersion: string) {
  const base = { season: "S27", bomVersion: 6, expectedCatalogVersion };
  return {
    freeze: { ...base, expectedVersion: 3, action: "freeze" },
    excludeAssembly: {
      ...base, expectedVersion: 1, action: "map", placementId: id(30),
      mapping: { included: false, reason: "Grouping only. Count the individual components." },
    },
    mapPart: {
      ...base, expectedVersion: 2, action: "map", placementId: id(31),
      mapping: { included: true, system: "LV", assembly: "Panel", classification: "make", lines: [line] },
    },
  };
}

it("restricts costing to managers, requires explicit scope and rejects incomplete lines or stale versions", async () => {
  await buildTree();
  await expect(cost("owner", id(10))).rejects.toMatchObject({ status: 403 });
  await expect(cost("member", id(10), id(40), newReport)).rejects.toMatchObject({ status: 403 });
  const request = (body: unknown) => cost("manager", id(10), id(40), body);
  await expect(request({ ...newReport, settings: { ...settings, scope: "" } })).rejects.toMatchObject({ status: 400 });
  const { excludeAssembly, mapPart, freeze } = reviewedChanges((await request(newReport)).report!.catalogVersion);
  await request(excludeAssembly);
  await expect(request(excludeAssembly)).rejects.toMatchObject({ status: 409 });
  await expect(request({ ...freeze, expectedVersion: 2 })).rejects.toMatchObject({ status: 400 });
  for (const patch of [{ evidence: "" }, { conversion: "0" }, { factor: "-1" }, { rate: "Infinity" }, { currency: "EUR" }]) {
    await expect(request({ ...mapPart, mapping: { ...mapPart.mapping, lines: [{ ...line, ...patch }] } })).rejects.toMatchObject({ status: 400 });
  }
  await expect(request({ ...mapPart, mapping: { ...mapPart.mapping, system: "" } })).rejects.toMatchObject({ status: 400 });
  await expect(request({ ...mapPart, placementId: id(99) })).rejects.toMatchObject({ status: 409 });
  await request(mapPart);
  // Two managers can review the same draft concurrently. A second save stays stale.
  await expect(request(mapPart)).rejects.toMatchObject({ status: 409 });
  await expect(cost("owner", id(10), id(40), freeze)).rejects.toMatchObject({ status: 403 });
  await expect(request({ ...freeze, bomVersion: 5 })).rejects.toMatchObject({ status: 409 });
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  await expect(request(freeze)).rejects.toMatchObject({ status: 409 });
  await expect(cost("manager", id(10), id(40))).resolves.toMatchObject({ report: { version: 3, frozenAt: null } });
});

it("preserves a sponsored part's cost, evidence and emissions across event and BOM changes", async () => {
  const { child } = await buildTree();
  const request = (n: number, body?: unknown) => cost("manager", id(10), id(n), body);
  const { excludeAssembly, mapPart, freeze } = reviewedChanges((await request(40, newReport)).report!.catalogVersion);
  await request(40,excludeAssembly);
  const reviewed = await request(40,mapPart);
  const { report } = await request(40, { ...freeze, expectedCatalogVersion: reviewed.report!.catalogVersion, cost: "0", frozenAt: "spoof", rows: [] });
  expect(report).toMatchObject({ cost: "3.75", kgCO2e: "0.000015", frozenAt: expect.stringMatching(/^\d{4}-/),
    rows: expect.arrayContaining([expect.objectContaining({ quantity: 6, design: expect.objectContaining({ source: "buy" }), mapping: mapPart.mapping })]) });
  await expect(request(40, { ...mapPart, expectedVersion: 4 })).rejects.toMatchObject({ status: 409 });
  await expect(db.exec("delete from project_management.bom_cost_reports")).rejects.toThrow(/Frozen cost report/);
  await expect(db.exec("update project_management.bom_cost_reports set document='{}'")).rejects.toThrow(/Frozen cost report/);
  const draft = await request(41, { ...newReport, settings: { ...settings, rules: "R2" } });
  const changes = reviewedChanges(draft.report!.catalogVersion);
  await request(41, changes.excludeAssembly);
  const second = await request(41, { ...changes.mapPart, mapping: { ...changes.mapPart.mapping, system: "Other", lines: [line, { ...line, rate: "10" }] } });
  expect(second.report).toMatchObject({ rules: "R2", cost: "11.25", kgCO2e: "0.00003" });
  await services.save("manager", { action: "remove_placement", id: child.id, season: "S27", expectedVersion: 6 });
  expect((await request(40)).report).toEqual(report);
  expect((await request(41)).report?.cost).toBe("0");
  expect((await cost("manager", id(11))).reports).toEqual([]);
  await expect(cost("manager", id(11), id(40))).rejects.toMatchObject({ status: 404 });
});

it("requires a new review before freezing renamed or reparented catalog paths", async () => {
  await buildTree();
  const request = (body?: unknown) => cost("manager", id(10), id(40), body);
  const { excludeAssembly, mapPart, freeze } = reviewedChanges((await request(newReport)).report!.catalogVersion);
  await request(excludeAssembly);
  const reviewed = (await request(mapPart)).report!;
  const before = (await services.load("manager")).subsystems.find(item => item.id === dashboard)!;
  const update = (name: string, systemId: string) => db.query(
    "update project_management.vehicle_components set name=$1, parent_id=$2 where id=$3", [name, systemId, dashboard]);
  const confirm = (expectedCatalogVersion: string) => request({ ...freeze, expectedCatalogVersion });
  try {
    await expect(request({ ...freeze, expectedCatalogVersion: undefined })).rejects.toMatchObject({ status: 409 });
    await update("Renamed dashboard", before.systemId);
    await expect(confirm(reviewed.catalogVersion)).rejects.toMatchObject({ status: 409 });
    const renamed = (await request()).report!;
    expect(renamed).toMatchObject({ frozenAt: null, version: 3, bomVersion: 6 });
    const parent = (await services.load("manager")).subsystems.find(item => item.id === other)!.systemId;
    await update("Renamed dashboard", parent);
    await expect(confirm(renamed.catalogVersion)).rejects.toMatchObject({ status: 409 });
    const moved = (await request()).report!;
    expect(moved).toMatchObject({ frozenAt: null, version: 3, bomVersion: 6 });
    const snapshot = (await confirm(moved.catalogVersion)).report!;
    expect(snapshot.frozenAt).toBeTruthy();
    expect(snapshot.rows.every(row => row.systemId === parent && row.subsystem.endsWith(" / Renamed dashboard"))).toBe(true);
  } finally {
    await update(before.name, before.systemId);
  }
});

it("rejects mapping retries against a changed catalog until the new path is reviewed", async () => {
  await buildTree();
  const request = (body?: unknown) => cost("manager", id(10), id(40), body);
  const first = (await request(newReport)).report!;
  const { excludeAssembly, mapPart } = reviewedChanges(first.catalogVersion);
  await expect(request({ ...excludeAssembly, expectedCatalogVersion: undefined })).rejects.toMatchObject({ status: 409 });
  await request(excludeAssembly);
  const before = (await services.load("manager")).subsystems.find(item => item.id === dashboard)!;
  const rename = (name: string) => db.query("update project_management.vehicle_components set name=$1 where id=$2", [name, dashboard]);
  try {
    await rename("Updated dashboard");
    await expect(request(mapPart)).rejects.toMatchObject({ status: 409 });
    await expect(request(mapPart)).rejects.toMatchObject({ status: 409 });
    const latest = (await request()).report!;
    expect(latest).toMatchObject({ version: 2, bomVersion: 6, cost: "0" });
    expect(latest.rows.find(row => row.placement.id === mapPart.placementId)?.mapping).toBeNull();
    const saved = (await request(reviewedChanges(latest.catalogVersion).mapPart)).report!;
    expect(saved).toMatchObject({ version: 3, bomVersion: 6, cost: "3.75" });
    expect(saved.rows.find(row => row.placement.id === mapPart.placementId)?.subsystem).toContain("Updated dashboard");
  } finally {
    await rename(before.name);
  }
});
