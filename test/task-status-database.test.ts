import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProjectServices } from "../api/_lib/project-management-service.js";
import type { WorkspaceIdentity } from "../api/_lib/member-cv-service.js";
import { TASK_TYPES, type TaskInput, type TaskStatus } from "../src/features/ProjectManagement/types.js";
import { emptySchedule } from "./api/_lib/empty-schedule.js";
const id = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const identities: WorkspaceIdentity[] = ["Manager", "Lead", "Assignee", "Reader"].map(
  (name, index) => ({
    userId: id(index + 1),
    googleSub: `status-${index}`,
    email: `status-${index}@helixnmbu.no`,
    name,
  }),
);
const migration = (name: string) =>
  readFileSync(new URL(`../db/migrations/${name}.sql`, import.meta.url), "utf8");
let db: PGlite;
const service = (actor = 1) =>
  createProjectServices({ db, authenticate: async () => identities[actor] });
const input = (status: TaskStatus = "todo"): TaskInput => ({
  title: "Review assembly",
  description: "Review drawings",
  category: "production",
  projectId: id(100),
  milestoneId: id(101),
  kind: "task",
  assigneeIds: [id(3)],
  deadline: "2026-11-30",
  startDate: null,
  priority: "normal",
  status,
  blockedReason: "",
  partnerName: "",
});
async function create(number: number, status: TaskStatus = "todo") {
  return service().mutate("verified", {
    action: "save_task",
    id: id(number),
    expectedRevision: 0,
    task: input(status),
  });
}

describe("task workflow persistence", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(
      'create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now());',
    );
    for (const name of [
      "001_member_cv",
      "002_member_helix_role",
      "009_platform_access_and_managed_positions",
      "009_project_management",
      "010_department_lead_tasks",
      "011_task_assignees",
      "012_project_milestones",
      "013_project_hierarchy",
      "014_milestone_field_updates",
      "015_project_departments",
      "016_fixed_departments",
      "017_workspace_directory",
      "020_project_start_dates",
      "021_project_creation_milestones",
      "018_department_homes",
      "019_department_settings_permissions",
      "025_workspace_space_access",
      "026_department_access_levels",
      "032_estimated_task_history",
      "033_project_status",
    ])
      await db.exec(migration(name));
    await db.exec("create schema finance; create table finance.settings(setting_key text,setting_value jsonb); create table finance.seasons(code text primary key,start_date date,end_date date,status text);");
    await db.exec(readFileSync(new URL("../db/migrations/041_project_current_season.sql", import.meta.url), "utf8"));
    await db.exec(readFileSync(new URL("../db/migrations/083_season_schedules.sql", import.meta.url), "utf8"));
    await db.exec(readFileSync(new URL("../db/migrations/101_project_module_overrides.sql", import.meta.url), "utf8"));
    await db.exec(emptySchedule);
    for (const [index, person] of identities.entries()) {
      await db.query('insert into neon_auth."user" values($1,$2,$3,true,false)', [
        person.userId,
        person.name,
        person.email,
      ]);
      await db.query(
        'insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)',
        [person.googleSub, person.userId],
      );
      await db.query(
        "insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)",
        [person.userId, person.googleSub, person.email, person.name],
      );
      await db.query(
        "insert into project_management.access(member_id,active,can_manage,task_lead_categories) values($1,true,$2,$3)",
        [person.userId, index === 0, index === 1 ? ["production"] : []],
      );
    }
    await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')",[id(1)]);
    await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where name='Mechanical & Production'",[id(2)]);
    await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'member' from project_management.departments where name='Mechanical & Production'",[id(3)]);
    await service(0).mutate("verified", {
      action: "save_project",
      id: id(100),
      expectedRevision: 0,
      project: {
        name: "Workflow project",
        description: "",
        category: "production",
        departments: ["Mechanical & Production"],
        leadIds: [identities[0].userId],
        deadline: "2026-11-30",
      },
    });
    await service().mutate("verified", {
      action: "save_task",
      id: id(101),
      expectedRevision: 0,
      task: { ...input(), kind: "milestone", milestoneId: null, title: "Assembly ready" },
    });
    await create(102, "cancelled");
    await db.exec(migration("088_task_creator"));
    await db.exec(migration("108_task_types"));
    await db.exec(migration("022_task_backlog_status"));
    await db.exec(migration("126_preparation_task_type"));
  }, 60000);
  afterAll(async () => {
    await db?.close();
  });
  it("reads legacy tasks as General and preserves every classification through old clients", async () => {
    const before = await service().load("verified");
    expect(before.tasks.find(task => task.id === id(102))?.taskType).toBe("general");
    expect(before.tasks.find(task => task.id === id(101))).not.toHaveProperty("taskType");
    const save = { action: "save_task", id: id(301), expectedRevision: 0 };
    let version = 0;
    for (const taskType of ["manufacturing", ...TASK_TYPES]) {
      const state = await service().mutate("verified", {
        ...save, expectedRevision: version++, task: { ...input("blocked"), blockedReason: "Waiting for stock", taskType },
      });
      expect(state.tasks.find(task => task.id === save.id)).toMatchObject({
        taskType, revision: version, creatorId: id(2), status: "blocked", blockedReason: "Waiting for stock",
      });
    }
    await service().mutate("verified", { ...save, expectedRevision: version++, task: input() });
    await db.exec(migration("108_task_types"));
    expect((await service(2).load("verified")).tasks.find(task => task.id === save.id)).toMatchObject({
      revision: version, taskType: "repair", status: "todo",
    });
  });
  it("rejects unauthorized classification, invalid types and typed milestones without affecting the status path", async () => {
    const save = { action: "save_task", id: id(302), task: { ...input(), taskType: "manufacturing" } };
    await service().mutate("verified", { ...save, expectedRevision: 0 });
    const change = { ...save, expectedRevision: 1, task: { ...input(), taskType: "design" } };
    for (const actor of [2, 3]) await expect(service(actor).mutate("verified", change)).rejects.toMatchObject({ status: 403 });
    for (const task of [
      { ...change.task, taskType: "admin" }, { ...change.task, taskType: null },
      { ...change.task, kind: "milestone", milestoneId: null }, { ...change.task, followUpDealId: id(202) },
    ]) await expect(service().mutate("verified", { ...change, task })).rejects.toMatchObject({ status: 400 });
    const status = { action: "set_status", id: save.id, expectedRevision: 1, status: "blocked", blockedReason: "Missing drawing" };
    await expect(service(2).mutate("verified", { ...status, taskType: "repair" })).rejects.toMatchObject({ status: 400 });
    await expect(service(2).mutate("verified", { ...status, task: change.task })).rejects.toMatchObject({ status: 400 });
    await service(2).mutate("verified", status);
    await expect(service().mutate("verified", change)).rejects.toMatchObject({ status: 409 });
    expect((await service().load("verified")).tasks.find(task => task.id === save.id)).toMatchObject({
      taskType: "manufacturing", revision: 2, blockedReason: "Missing drawing",
    });
    await expect(db.query("update project_management.tasks set task_type='admin' where id=$1", [save.id])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update project_management.tasks set task_type='design' where id=$1", [id(101)])).rejects.toMatchObject({ code: "23514" });
  });
  it("persists all five statuses through an assigned member and records completion transitions", async () => {
    let workspace = await create(200, "backlog");
    expect(workspace.tasks.find((t) => t.id === id(200))?.status).toBe("backlog");
    for (const [index, status] of (
      ["todo", "in_progress", "done", "blocked", "backlog"] as const
    ).entries()) {
      workspace = await service(2).mutate("verified", {
        action: "set_status",
        id: id(200),
        expectedRevision: index + 1,
        status,
        blockedReason: status === "blocked" ? "Waiting for approval" : "",
      });
      const task = workspace.tasks.find((t) => t.id === id(200))!;
      expect(task.status).toBe(status);
      expect(task.revision).toBe(index + 2);
      expect(Boolean(task.completedAt)).toBe(status === "done");
    }
    expect(
      workspace.progressEvents.filter((e) => e.taskId === id(200)).map((e) => e.status),
    ).toEqual(["backlog", "todo", "in_progress", "done", "blocked", "backlog"]);
  });
  it("retains authorization, stale-revision checks and required blocked reasons", async () => {
    await create(201, "backlog");
    const change = {
      action: "set_status",
      id: id(201),
      expectedRevision: 1,
      status: "done",
      blockedReason: "",
    };
    await expect(service(3).mutate("verified", change)).rejects.toMatchObject({ status: 403 });
    await expect(
      service(2).mutate("verified", { ...change, expectedRevision: 99 }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      service(2).mutate("verified", { ...change, status: "blocked" }),
    ).rejects.toMatchObject({ status: 400 });
    const managed = await service(0).mutate("verified", {
      action: "save_task", id: id(202), expectedRevision: 0, task: input("backlog"),
    });
    expect(managed.tasks.some(task => task.id === id(202))).toBe(true);
    expect((await service().load("verified")).tasks.find((t) => t.id === id(201))).toMatchObject({
      status: "backlog",
      revision: 1,
    });
  });
  it("preserves legacy cancelled records and observed history when reapplied", async () => {
    const before = await service().load("verified");
    await db.exec(migration("022_task_backlog_status"));
    const after = await service().load("verified");
    expect(after.tasks).toEqual(before.tasks);
    expect(after.progressEvents).toEqual(before.progressEvents);
    expect(after.tasks.find((t) => t.id === id(102))?.status).toBe("cancelled");
    await expect(
      db.query("update project_management.tasks set status='in_review' where id=$1", [id(200)]),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
