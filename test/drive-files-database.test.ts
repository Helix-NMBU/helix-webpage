import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDriveFilesService } from "../api/_lib/drive-files-service.js";
import { createProjectServices } from "../api/_lib/project-management-service.js";
import { createWorkspaceServices } from "../api/_lib/workspace-service.js";
import type { WorkspaceIdentity } from "../api/_lib/member-cv-service.js";
import { emptySchedule } from "./api/_lib/empty-schedule.js";

const id = (n: number) => `61000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MANAGER = 0, MEMBER = 1, VIEWER = 2, OUTSIDER = 3;
const people: WorkspaceIdentity[] = ["Manager", "Member", "Viewer", "Outsider"].map((name, index) => ({
  userId: id(index + 1), googleSub: `drive-${index}`, email: `drive-${index}@helixnmbu.no`, name,
}));
const migration = (name: string) => readFileSync(new URL(`../db/migrations/${name}.sql`, import.meta.url), "utf8");
let db: PGlite;
const deps = (actor: number) => ({ db, authenticate: async () => people[actor] });
const projects = (actor: number) => createProjectServices(deps(actor));
const files = (actor: number, target: { projectId?: unknown; taskId?: unknown }, body?: unknown) => createDriveFilesService(deps(actor))("verified", target, body);
const projectId = id(100), milestoneId = id(101), taskId = id(200);
const link = (name: string) => `https://drive.google.com/file/d/${name.padEnd(12, "0")}/view`;
const folder = (name: string) => `https://drive.google.com/drive/folders/${name.padEnd(12, "0")}`;
const attach = (title: string, url = link(title)) => ({ action: "attachFile", title, url });
const refused = { status: 403 };

describe("Drive files on projects and tasks", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec('create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now());');
    for (const name of ["001_member_cv", "002_member_helix_role", "009_platform_access_and_managed_positions", "009_project_management",
      "010_department_lead_tasks", "011_task_assignees", "012_project_milestones", "013_project_hierarchy", "014_milestone_field_updates",
      "015_project_departments", "016_fixed_departments", "017_workspace_directory", "020_project_start_dates", "021_project_creation_milestones",
      "018_department_homes", "019_department_settings_permissions", "025_workspace_space_access", "026_department_access_levels",
      "028_member_preferences", "032_estimated_task_history", "033_project_status"]) await db.exec(migration(name));
    await db.exec("create schema finance; create table finance.settings(setting_key text,setting_value jsonb); create table finance.seasons(code text primary key,start_date date,end_date date,status text);");
    for (const name of ["041_project_current_season", "083_season_schedules", "101_project_module_overrides", "088_task_creator", "108_task_types", "022_task_backlog_status", "119_task_access", "120_drive_files"])
      await db.exec(migration(name));
    await db.exec(emptySchedule);
    for (const person of people) {
      await db.query('insert into neon_auth."user" values($1,$2,$3,true,false)', [person.userId, person.name, person.email]);
      await db.query('insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)', [person.googleSub, person.userId]);
      await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [person.userId, person.googleSub, person.email, person.name]);
    }
    await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')", [people[MANAGER].userId]);
    for (const [actor, level, department] of [[MEMBER, "member", "Mechanical & Production"], [VIEWER, "viewer", "Mechanical & Production"], [OUTSIDER, "member", "Logistics"]] as const)
      await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,$2 from project_management.departments where name=$3", [people[actor].userId, level, department]);
    await projects(MANAGER).mutate("verified", { action: "save_project", id: projectId, expectedRevision: 0, project: { name: "Brakes", description: "", category: "production", departments: ["Mechanical & Production"], leadIds: [people[MEMBER].userId], deadline: null } });
    const task = { title: "Brake report", description: "", category: "production", projectId, deadline: "2026-12-01", startDate: null, priority: "normal", status: "todo", blockedReason: "", partnerName: "", assigneeIds: [] };
    await projects(MANAGER).mutate("verified", { action: "save_task", id: milestoneId, expectedRevision: 0, task: { ...task, kind: "milestone", milestoneId: null } });
    await projects(MANAGER).mutate("verified", { action: "save_task", id: taskId, expectedRevision: 0, task: { ...task, kind: "task", milestoneId } });
  }, 60000);
  afterAll(async () => { await db?.close(); });

  it("lets everyone who can open the project keep its files, and nobody else", async () => {
    for (const actor of [MANAGER, MEMBER, VIEWER, OUTSIDER]) {
      const directory = await createWorkspaceServices(deps(actor)).load("verified");
      expect(directory.projects.some(project => project.id === projectId)).toBe(actor !== OUTSIDER);
    }
    for (const actor of [MANAGER, MEMBER, VIEWER]) await files(actor, { projectId }, attach(`Report ${actor}`, link(`report${actor}`)));
    const saved = await files(VIEWER, { projectId });
    expect(saved).toMatchObject({ projectId, folderUrl: null });
    expect(saved.files.map(file => file.title)).toEqual(["Report 0", "Report 1", "Report 2"]);
    const remove = { action: "removeFile", fileId: saved.files[0].id };
    for (const body of [undefined, attach("No"), remove, { action: "setFolder", url: folder("no"), expectedUrl: null }])
      await expect(files(OUTSIDER, { projectId }, body)).rejects.toMatchObject(refused);
    // Anyone with access may also remove a link that somebody else added.
    expect((await files(VIEWER, { projectId }, remove)).files).toHaveLength(2);
    await expect(files(MEMBER, { projectId }, remove)).rejects.toMatchObject({ status: 404 });
  });

  it("follows access to the task for a task's files", async () => {
    for (const actor of [MANAGER, MEMBER, VIEWER]) await files(actor, { taskId }, attach(`Draft ${actor}`, link(`draft${actor}`)));
    const { files: attached } = await files(MEMBER, { taskId });
    expect(attached).toHaveLength(3);
    await expect(files(OUTSIDER, { taskId })).rejects.toMatchObject(refused);
    await expect(files(OUTSIDER, { taskId }, attach("No"))).rejects.toMatchObject(refused);
    await expect(files(OUTSIDER, { taskId }, { action: "removeFile", fileId: attached[0].id })).rejects.toMatchObject(refused);
    // A request for the project cannot remove a link that belongs to its task.
    await expect(files(MEMBER, { projectId }, { action: "removeFile", fileId: attached[0].id })).rejects.toMatchObject({ status: 404 });
    await expect(files(MANAGER, { taskId: milestoneId })).rejects.toMatchObject(refused);
  });

  it("shares one folder with the project's tasks and refuses to overwrite a newer choice", async () => {
    await files(MEMBER, { projectId }, { action: "setFolder", url: folder("brakes"), expectedUrl: null });
    expect((await files(VIEWER, { taskId })).folderUrl).toBe(folder("brakes"));
    await expect(files(MANAGER, { projectId }, { action: "setFolder", url: folder("other"), expectedUrl: null })).rejects.toMatchObject({ status: 409 });
    await files(MANAGER, { projectId }, { action: "setFolder", url: folder("moved"), expectedUrl: folder("brakes") });
    await expect(files(MEMBER, { taskId }, { action: "setFolder", url: null, expectedUrl: folder("moved") })).rejects.toThrow();
    expect((await files(MEMBER, { projectId }, { action: "setFolder", url: null, expectedUrl: folder("moved") })).folderUrl).toBeNull();
  });

  it("refuses duplicates, other websites and unknown requests without saving", async () => {
    const before = await files(MEMBER, { projectId });
    await expect(files(MEMBER, { projectId }, attach("Again", `${link("report1")}?usp=sharing`))).rejects.toMatchObject({ status: 409, message: "This file is already attached." });
    for (const body of [null, {}, attach("Site", "https://example.com/file"), attach(" "), attach("x".repeat(201), link("long")),
      { action: "removeFile", fileId: "1" }, { action: "setFolder", url: link("file"), expectedUrl: null }, { action: "setFolder", url: folder("a") }])
      await expect(files(MEMBER, { projectId }, body)).rejects.toMatchObject({ status: 400 });
    for (const target of [{}, { projectId, taskId }, { projectId: "1" }]) await expect(files(MEMBER, target)).rejects.toMatchObject({ status: 400 });
    // The database repeats the link rule for anything that bypasses the service.
    await expect(db.query("insert into project_management.drive_files(project_id,title,url) values($1,'x','javascript:alert(1)')", [projectId])).rejects.toThrow("check constraint");
    expect(await files(MEMBER, { projectId })).toEqual(before);
  });

  it("refuses an identity that is no longer verified", async () => {
    await db.query('update neon_auth."user" set banned=true where id=$1', [people[VIEWER].userId]);
    await expect(files(VIEWER, { projectId })).rejects.toMatchObject(refused);
    await expect(files(VIEWER, { projectId }, attach("No"))).rejects.toMatchObject(refused);
  });

  it("removes the links when their task or project is deleted", async () => {
    await projects(MANAGER).mutate("verified", { action: "delete_task", id: taskId, expectedRevision: 1 });
    const count = async () => (await db.query<{ n: number }>("select count(*)::int as n from project_management.drive_files")).rows[0].n;
    expect(await count()).toBe(2);
    await files(MEMBER, { projectId }, { action: "setFolder", url: folder("last"), expectedUrl: null });
    await projects(MANAGER).mutate("verified", { action: "delete_project", id: projectId, expectedRevision: 1 });
    expect(await count()).toBe(0);
  });
});
