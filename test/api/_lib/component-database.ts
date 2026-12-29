import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { CvDatabase, WorkspaceIdentity } from "../../../api/_lib/member-cv-service.js";

export const id = (n: number) => `63000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const roles = ["lead", "owner", "coOwner", "colleague", "viewer", "outsider", "head", "departmentLead"] as const;
export type Role = typeof roles[number];
export const user = (role: Role): WorkspaceIdentity => ({
  userId: id(roles.indexOf(role) + 1), googleSub: `components-${role}`, email: `components-${role.toLowerCase()}@helixnmbu.no`, name: role,
});
export const project = id(100), otherProject = id(101), system = id(201);
const season = id(200);
export const vehicleSystem = id(300), uprights = id(301), frontHub = id(302), rearHub = id(303), retired = id(304), panel = id(305);
export const authenticate = async (token: string) => user(token as Role);
export const dependencies = (db: PGlite) => ({ db, authenticate, transaction: <T>(run: (transaction: CvDatabase) => Promise<T>) => db.transaction(run) });

/** Replaces the people responsible for a subsystem, as Management does in Vehicle systems. */
export async function assign(db: PGlite, subsystemId: string, people: Role[], pendingName?: string) {
  await db.query("delete from project_management.vehicle_subsystem_responsibilities where subsystem_id=$1", [subsystemId]);
  for (const role of people)
    await db.query("insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,member_id) values($1,'S27',$2)", [subsystemId, user(role).userId]);
  if (pendingName) await db.query("insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,recorded_name) values($1,'S27',$2)", [subsystemId, pendingName]);
}

/** A database with every migration, one production project and four subsystems with two owners each. */
export async function createComponentDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());`);
  const folder = new URL("../../../db/migrations/", import.meta.url);
  for (const file of readdirSync(folder).filter(name => /^\d{3}_.+\.sql$/.test(name)).sort()) {
    try { await db.exec(readFileSync(new URL(file, folder), "utf8")); }
    catch (error) { throw new Error(`${file}: ${error instanceof Error ? error.message : error}`); }
  }
  for (const role of roles) {
    const { userId, googleSub, email, name } = user(role);
    await db.query('insert into neon_auth."user"(id,name,email,"emailVerified",banned) values($1,$2,$3,true,false)', [userId, name, email]);
    await db.query(`insert into neon_auth.account("accountId","providerId","userId") values($1,'google',$2)`, [googleSub, userId]);
    await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [userId, googleSub, email, name]);
  }
  for (const [role, department, level] of [["lead", "Electronics", "member"], ["owner", "Electronics", "member"], ["coOwner", "Electronics", "member"],
    ["colleague", "Electronics", "member"], ["viewer", "Electronics", "viewer"], ["outsider", "Logistics", "member"], ["departmentLead", "Electronics", "lead"]] as const)
    await db.query(`insert into project_management.department_members(department_id,member_id,access_level,is_lead)
      select id,$1,$2,$3 from project_management.departments where name=$4 and season='S27'`, [user(role).userId, level, level === "lead", department]);
  const head = user("head").userId;
  await db.exec(`
    insert into identity.member_roles(member_id,role_key) values('${head}','financials');
    insert into finance.member_grants(member_id,profile,active,operator_member_id,reason) values('${head}','head_of_finance',true,'${user("departmentLead").userId}','Test');
    insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id)
      values('${season}','S27','Car','2026-08-01','2027-07-31','active','${head}','${head}');
    insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','"S27"','Season','${head}')
      on conflict(setting_key) do update set setting_value=excluded.setting_value;
    insert into project_management.projects(id,season,name,category,departments,lead_ids) values
      ('${project}','S27','Suspension','production',array['Electronics'],array['${user("lead").userId}'::uuid]),
      ('${otherProject}','S27','Panel','production',array['Electronics'],array['${user("lead").userId}'::uuid]);
    insert into finance.systems(id,department_key,code,name)
      select '${system}',department_key,'SYS-TST','Parts' from identity.departments where project_management.canonical_department(name)='Electronics' limit 1;
    insert into project_management.vehicle_components(id,kind,parent_id,code,name,archived) values
      ('${vehicleSystem}','system',null,'TST','Test gear',false),('${uprights}','subsystem','${vehicleSystem}','TST-UP','Test uprights',false),
      ('${frontHub}','subsystem','${vehicleSystem}','TST-FH','Front hub',false),('${rearHub}','subsystem','${vehicleSystem}','TST-RH','Rear hub',false),
      ('${retired}','subsystem','${vehicleSystem}','TST-OLD','Old hub',true),('${panel}','subsystem','${vehicleSystem}','TST-PA','Panel',false);
    insert into project_management.project_vehicle_components(project_id,component_id) values('${project}','${vehicleSystem}');`);
  for (const subsystem of [uprights, frontHub, rearHub, retired]) await assign(db, subsystem, ["owner", "coOwner"]);
  return db;
}
