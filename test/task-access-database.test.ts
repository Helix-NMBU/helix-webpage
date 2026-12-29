import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProjectServices } from "../api/_lib/project-management-service.js";
import { createTaskCommentsService } from "../api/_lib/task-comments-service.js";
import type { WorkspaceIdentity } from "../api/_lib/member-cv-service.js";
import type { TaskInput } from "../src/features/ProjectManagement/types.js";
import { emptySchedule } from "./api/_lib/empty-schedule.js";

const id = (n: number) => `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MANAGER = 0, DEPARTMENT_LEAD = 1, PROJECT_LEAD = 2, MEMBER = 3, VIEWER = 4, OUTSIDER = 5;
const people: WorkspaceIdentity[] = ["Manager", "Department lead", "Project lead", "Member", "Viewer", "Outsider"].map((name, index) => ({
  userId: id(index + 1), googleSub: `access-${index}`, email: `access-${index}@helixnmbu.no`, name,
}));
const migration = (name: string) => readFileSync(new URL(`../db/migrations/${name}.sql`, import.meta.url), "utf8");
let db: PGlite;
const as = (actor: number) => createProjectServices({ db, authenticate: async () => people[actor] });
const comments = (actor: number) => createTaskCommentsService({ db, authenticate: async () => people[actor] });
const LED = id(100), LED_MILESTONE = id(101), OTHER = id(110), OTHER_MILESTONE = id(111);
const task = (overrides: Partial<TaskInput> = {}): TaskInput => ({
  title: "Machine bracket", description: "First version", category: "production", projectId: LED, milestoneId: LED_MILESTONE,
  kind: "task", assigneeIds: [people[MEMBER].userId], deadline: null, startDate: null, priority: "normal", status: "todo",
  blockedReason: "", partnerName: "", ...overrides,
});
const save = (actor: number, taskId: number, input = task(), expectedRevision = 0) =>
  as(actor).mutate("verified", { action: "save_task", id: id(taskId), expectedRevision, task: input });
const project = (name: string, lead: number) => ({ name, description: "", category: "production", departments: ["Mechanical & Production"], leadIds: [people[lead].userId], deadline: null });
const refused = { status: 403 };

describe("task access for project Leads and Members", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec('create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now());');
    for (const name of ["001_member_cv", "002_member_helix_role", "009_platform_access_and_managed_positions", "009_project_management",
      "010_department_lead_tasks", "011_task_assignees", "012_project_milestones", "013_project_hierarchy", "014_milestone_field_updates",
      "015_project_departments", "016_fixed_departments", "017_workspace_directory", "020_project_start_dates", "021_project_creation_milestones",
      "018_department_homes", "019_department_settings_permissions", "025_workspace_space_access", "026_department_access_levels",
      "032_estimated_task_history", "033_project_status"]) await db.exec(migration(name));
    await db.exec("create schema finance; create table finance.settings(setting_key text,setting_value jsonb); create table finance.seasons(code text primary key,start_date date,end_date date,status text);");
    for (const name of ["041_project_current_season", "083_season_schedules", "101_project_module_overrides", "088_task_creator", "108_task_types", "022_task_backlog_status", "119_task_access"])
      await db.exec(migration(name));
    await db.exec(emptySchedule);
    for (const person of people) {
      await db.query('insert into neon_auth."user" values($1,$2,$3,true,false)', [person.userId, person.name, person.email]);
      await db.query('insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)', [person.googleSub, person.userId]);
      await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [person.userId, person.googleSub, person.email, person.name]);
    }
    await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')", [people[MANAGER].userId]);
    for (const [actor, level, department] of [[DEPARTMENT_LEAD, "lead", "Mechanical & Production"], [PROJECT_LEAD, "member", "Mechanical & Production"],
      [MEMBER, "member", "Mechanical & Production"], [VIEWER, "viewer", "Mechanical & Production"], [OUTSIDER, "member", "Logistics"]] as const)
      await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,$2 from project_management.departments where name=$3", [people[actor].userId, level, department]);
    await as(MANAGER).mutate("verified", { action: "save_project", id: LED, expectedRevision: 0, project: project("Suspension", PROJECT_LEAD) });
    await as(MANAGER).mutate("verified", { action: "save_project", id: OTHER, expectedRevision: 0, project: project("Chassis", DEPARTMENT_LEAD) });
    for (const [milestone, parent] of [[LED_MILESTONE, LED], [OTHER_MILESTONE, OTHER]])
      await as(MANAGER).mutate("verified", { action: "save_task", id: milestone, expectedRevision: 0, task: task({ kind: "milestone", projectId: parent, milestoneId: null, deadline: "2026-12-01", assigneeIds: [] }) });
  }, 60000);
  afterAll(async () => { await db?.close(); });

  it("lets a project Lead create, assign, edit, plan and delete work only in the project they lead", async () => {
    await save(PROJECT_LEAD, 200);
    await save(PROJECT_LEAD, 200, task({ title: "Machine bracket v2", priority: "high" }), 1);
    const saved = (await as(PROJECT_LEAD).load("verified")).tasks.find(item => item.id === id(200));
    expect(saved).toMatchObject({ title: "Machine bracket v2", assigneeIds: [people[MEMBER].userId], revision: 2 });
    await as(PROJECT_LEAD).mutate("verified", { action: "update_milestone", id: LED_MILESTONE, expectedRevision: 1, changes: { deadline: "2026-12-05" } });
    await as(PROJECT_LEAD).mutate("verified", { action: "delete_task", id: id(200), expectedRevision: 2 });

    const elsewhere = { projectId: OTHER, milestoneId: OTHER_MILESTONE };
    await expect(save(PROJECT_LEAD, 201, task(elsewhere))).rejects.toMatchObject(refused);
    await save(DEPARTMENT_LEAD, 201, task(elsewhere));
    // Neither edit another project's task, nor pull it into their own project.
    for (const input of [task(elsewhere), task()]) await expect(save(PROJECT_LEAD, 201, input, 1)).rejects.toMatchObject(refused);
    await expect(as(PROJECT_LEAD).mutate("verified", { action: "delete_task", id: id(201), expectedRevision: 1 })).rejects.toMatchObject(refused);
  });

  it("keeps project settings, project deletion and the shared access helper with department Leads", async () => {
    await expect(as(PROJECT_LEAD).mutate("verified", { action: "save_project", id: LED, expectedRevision: 1, project: { ...project("Renamed", PROJECT_LEAD) } })).rejects.toMatchObject(refused);
    await expect(as(PROJECT_LEAD).mutate("verified", { action: "delete_project", id: LED, expectedRevision: 1 })).rejects.toMatchObject(refused);
    // Invoice progress and BOM links use this helper.
    const { rows } = await db.query<{ allowed: boolean }>("select project_management.can_access_task($1,$2,true) as allowed", [people[PROJECT_LEAD].userId, LED_MILESTONE]);
    expect(rows[0].allowed).toBe(false);
  });

  it("removes a project Lead's control when they lose the project or their department", async () => {
    await save(PROJECT_LEAD, 210);
    await db.query("update project_management.projects set lead_ids=array[$1::uuid] where id=$2", [people[DEPARTMENT_LEAD].userId, LED]);
    await expect(save(PROJECT_LEAD, 210, task({ title: "Changed" }), 1)).rejects.toMatchObject(refused);
    await db.query("update project_management.projects set lead_ids=array[$1::uuid] where id=$2", [people[OUTSIDER].userId, LED]);
    await expect(save(OUTSIDER, 211)).rejects.toMatchObject(refused);
    await db.query("update project_management.projects set lead_ids=array[$1::uuid] where id=$2", [people[VIEWER].userId, LED]);
    await expect(save(VIEWER, 211)).rejects.toMatchObject(refused);
    await db.query("update project_management.projects set lead_ids=array[$1::uuid] where id=$2", [people[PROJECT_LEAD].userId, LED]);
  });

  it("lets a Member add a task for themselves, but not for others or as a milestone", async () => {
    await save(MEMBER, 220);
    expect((await as(MEMBER).load("verified")).tasks.find(item => item.id === id(220))).toMatchObject({ creatorId: people[MEMBER].userId, revision: 1 });
    const mine = people[MEMBER].userId, theirs = people[PROJECT_LEAD].userId;
    for (const input of [task({ assigneeIds: [theirs] }), task({ assigneeIds: [mine, theirs] }), task({ assigneeIds: [] }),
      task({ kind: "milestone", milestoneId: null, deadline: "2026-12-01" })])
      await expect(save(MEMBER, 221, input)).rejects.toMatchObject(refused);
    // Creating a task does not grant full editing of it.
    await expect(save(MEMBER, 220, task({ title: "Renamed" }), 1)).rejects.toMatchObject(refused);
    await expect(as(MEMBER).mutate("verified", { action: "delete_task", id: id(220), expectedRevision: 1 })).rejects.toMatchObject(refused);
    await expect(save(VIEWER, 222, task({ assigneeIds: [people[VIEWER].userId] }))).rejects.toMatchObject(refused);
    await expect(save(OUTSIDER, 223, task({ assigneeIds: [people[OUTSIDER].userId] }))).rejects.toMatchObject(refused);
  });

  it("lets an assignee edit the description with the status, and keeps it for older clients", async () => {
    await save(DEPARTMENT_LEAD, 230);
    const change = { action: "set_status", id: id(230), status: "in_progress", blockedReason: "" };
    await as(MEMBER).mutate("verified", { ...change, expectedRevision: 1, description: "Use 6082 aluminium" });
    const after = await as(MEMBER).mutate("verified", { ...change, expectedRevision: 2, status: "done" });
    expect(after.tasks.find(item => item.id === id(230))).toMatchObject({ description: "Use 6082 aluminium", status: "done", title: "Machine bracket" });
    await expect(as(VIEWER).mutate("verified", { ...change, expectedRevision: 3, description: "No" })).rejects.toMatchObject(refused);
    await expect(as(MEMBER).mutate("verified", { ...change, expectedRevision: 3, description: "x".repeat(2001) })).rejects.toMatchObject({ status: 400 });
    await expect(as(MEMBER).mutate("verified", { ...change, expectedRevision: 1, description: "Stale" })).rejects.toMatchObject({ status: 409 });
  });

  it("shares comments with everyone who can open the task, while Viewers only read", async () => {
    await save(DEPARTMENT_LEAD, 240);
    const post = (actor: number, body: unknown) => comments(actor)("verified", id(240), { action: "postComment", body });
    const { id: commentId } = await post(MEMBER, "  The drawing is missing a hole.  ") as { id: string };
    await post(PROJECT_LEAD, "Fixed in revision B.");
    await post(MANAGER, "Thanks.");
    expect(await comments(VIEWER)("verified", id(240))).toMatchObject([
      { authorId: people[MEMBER].userId, body: "The drawing is missing a hole." }, { body: "Fixed in revision B." }, { body: "Thanks." }]);
    await expect(post(VIEWER, "Hello")).rejects.toMatchObject(refused);
    await expect(post(OUTSIDER, "Hello")).rejects.toMatchObject(refused);
    await expect(comments(OUTSIDER)("verified", id(240))).rejects.toMatchObject(refused);
    for (const body of ["  ", "x".repeat(4001), 5]) await expect(post(MEMBER, body)).rejects.toMatchObject({ status: 400 });
    const remove = (actor: number) => comments(actor)("verified", id(240), { action: "deleteComment", commentId });
    await expect(remove(DEPARTMENT_LEAD)).rejects.toMatchObject({ status: 404 });
    await remove(MEMBER);
    expect(await comments(MEMBER)("verified", id(240))).toHaveLength(2);
    expect((await as(MEMBER).load("verified")).tasks.find(item => item.id === id(240))?.revision).toBe(1);
    await as(DEPARTMENT_LEAD).mutate("verified", { action: "delete_task", id: id(240), expectedRevision: 1 });
    expect((await db.query("select 1 from project_management.task_comments where task_id=$1", [id(240)])).rows).toHaveLength(0);
  });
});
