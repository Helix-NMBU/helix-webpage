import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createBomWeightServices } from "../../../api/_lib/bom-weight-service.js";
import { createBomServices, type BomDependencies } from "../../../api/_lib/bom-service.js";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";

const db = new PGlite();
const id = (n: number) => "13000000-0000-4000-8000-" + String(n).padStart(12, "0");
const users = ["manager", "owner", "member", "viewer", "outsider"].map((name, i) => ({
  userId: id(i + 1), googleSub: name, email: name + "@helixnmbu.no", name,
}));
const [manager, owner, member] = users;
const dependencies: BomDependencies = {
  db, transaction: run => db.transaction(run),
  async authenticate(token) {
    const user = users.find(u => u.name === token);
    if (!user) throw new MemberCvError(401, "Log in to continue.");
    return user;
  },
};
const services = createBomServices(dependencies);
const weights = createBomWeightServices(dependencies);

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
  await db.exec(`truncate project_management.bom_weights, project_management.bom_placements, project_management.bom_builds,
    project_management.bom_revisions, project_management.bom_versions cascade;
    update finance.seasons set status='active' where code='S27';
    update finance.settings set setting_value='"S27"' where setting_key='current_season';
    update neon_auth."user" set banned=false;`);
  await db.query("update project_management.department_members set access_level='member' where member_id=$1", [owner.userId]);
});
afterAll(() => db.close());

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

const change = { season: "S27", expectedBomVersion: 6, expectedVersion: 0, revisionId: id(21), unit: "pcs",
  targetMg: 9000, measuredMg: 10000 };

it("shares measurements within one build and unit only, rejects stale saves and keeps cleared records versioned", async () => {
  const { child } = await buildTree();
  await weights.save("owner", id(10), change);
  expect((await weights.load("viewer", id(10))).records).toMatchObject([{ measuredMg: 10000, targetMg: 9000, version: 1 }]);
  await expect(weights.save("manager", id(10), change)).rejects.toMatchObject({ status: 409 });
  await services.save("manager", { action: "place_revision", placement: { ...child, id: id(32), buildId: id(11), parentId: null },
    season: "S27", expectedVersion: 6 });
  expect((await weights.load("viewer", id(11))).records).toEqual([]);
  await expect(weights.save("owner", id(10), { ...change, expectedVersion: 1 })).rejects.toMatchObject({ status: 409 });
  const current = { ...change, expectedBomVersion: 7, expectedVersion: 1 };
  await expect(weights.save("owner", id(10), { ...current, unit: "m", expectedVersion: 0 })).rejects.toMatchObject({ status: 403 });
  const zero = await weights.save("manager", id(10), { ...current, measuredMg: 0 });
  expect(zero.records[0].measuredMg).toBe(0);
  await weights.save("owner", id(10), { ...current, expectedVersion: 2, measuredMg: null, targetMg: null });
  expect((await weights.load("member", id(10))).records).toMatchObject([{ measuredMg: null, targetMg: null, version: 3 }]);
});

it("checks every reference and reauthorizes membership, closed seasons, and stale references", async () => {
  const { child } = await buildTree();
  await expect(weights.load("outsider", id(10))).rejects.toMatchObject({ status: 403 });
  await expect(weights.save("viewer", id(10), { ...change, canManage: true })).rejects.toMatchObject({ status: 403 });
  await expect(weights.save("member", id(10), change)).rejects.toMatchObject({ status: 403 });
  await expect(weights.save("owner", id(10), { ...change, season: "S28" })).rejects.toMatchObject({ status: 409 });
  await expect(weights.save("owner", id(11), change)).rejects.toMatchObject({ status: 403 });
  await services.save("manager", { action: "place_revision", placement: { ...child, id: id(32), subsystemId: other, parentId: null },
    season: "S27", expectedVersion: 6 });
  const shared = { ...change, expectedBomVersion: 7 };
  await expect(weights.save("owner", id(10), shared)).rejects.toMatchObject({ status: 403 });
  await weights.save("manager", id(10), shared);
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  await expect(weights.save("manager", id(10), { ...shared, expectedVersion: 1 })).rejects.toMatchObject({ status: 403 });
});

it("denies browser SQL access and rejects malformed masses atomically", async () => {
  await buildTree();
  const grants = await db.query("select relrowsecurity, has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') as granted from pg_class where oid='project_management.bom_weights'::regclass");
  expect(grants.rows).toEqual([{ relrowsecurity: true, granted: false }]);
  for (const measuredMg of [-1, 0.5, "0", Number.MAX_SAFE_INTEGER + 1, undefined]) {
    await expect(weights.save("manager", id(10), { ...change, measuredMg })).rejects.toMatchObject({ status: 400 });
  }
  expect((await weights.load("manager", id(10))).records).toEqual([]);
});
