import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createWorkspaceHandler } from "../../../api/_lib/workspace-handler.js";
import { createWorkspaceServices } from "../../../api/_lib/workspace-service.js";

const id = (n: number) => "70000000-0000-4000-8000-" + String(n).padStart(12, "0");
const db = new PGlite();
const people = ["reporter", "lead"].map((name, i) => ({
  name, userId: id(i + 1), googleSub: name, email: name + "@helixnmbu.no",
}));
const deps = {
  db, authenticate: async (token: string) => {
    const actor = people.find(p => p.name === token);
    if (!actor) throw new MemberCvError(403, "Member required.");
    return actor;
  },
};
const projects = createProjectServices(deps);
const handler = createWorkspaceHandler(() => createWorkspaceServices(deps));
const report = { action: "submit_member_feedback", submissionId: id(5), type: "bug", title: "  Inbox  ", description: "  Repro steps  " };

async function submit(changes = {}, token = "reporter") {
  let status = 0;
  let result: unknown;
  const response = {
    status(code: number) { status = code; return this; },
    json(data: unknown) { result = data; }, setHeader() {},
  };
  await handler({
    method: "POST", body: { ...report, ...changes }, headers: token ? { authorization: "Bearer " + token } : {},
  } as unknown as VercelRequest, response as unknown as VercelResponse);
  return { status, result };
}

// Keep isolated test transactions usable after a deliberately rejected SQL statement.
async function rejected<T>(run: () => Promise<T>) {
  await db.exec("savepoint attempt");
  try { return await run(); }
  finally { await db.exec("rollback to attempt"); }
}

beforeAll(async () => {
  await db.exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());`);
  const path = new URL("../../../db/migrations/", import.meta.url);
  for (const file of readdirSync(path).filter(file => /^\d{3}_[a-z0-9_]+\.sql$/.test(file)).sort()) {
    await db.exec(readFileSync(new URL(file, path), "utf8"));
  }
  for (const person of people) {
    await db.query('insert into neon_auth."user"(id,name,email,"emailVerified",banned) values($1,$2,$3,true,false)', [person.userId, person.name, person.email]);
    await db.query("insert into neon_auth.account(\"accountId\",\"providerId\",\"userId\") values($1,'google',$2)", [person.googleSub, person.userId]);
    await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)", [person.userId, person.googleSub, person.email, person.name]);
  }
  await db.exec(`
    insert into project_management.department_members(department_id,member_id,is_lead,access_level)
      select id,'${id(1)}',false,'member' from project_management.departments where name='Finance' and season='S27';
    insert into project_management.department_members(department_id,member_id,is_lead,access_level)
      select id,'${id(2)}',true,'lead' from project_management.departments where name='Software & Autonomous' and season='S27';
    insert into project_management.projects(id,season,name,category,departments,lead_ids) values
      ('${id(3)}','S27','Internal tools','operations',array['Software & Autonomous'],array['${id(2)}'::uuid]);
    insert into project_management.tasks(id,season,title,category,project_id,deadline,status,priority,kind)
      values('${id(4)}','S27','Pilot','operations','${id(3)}','2027-01-01','todo','normal','milestone');`);
}, 60000);
beforeEach(async () => {
  await db.exec("begin");
  vi.stubEnv("MEMBER_FEEDBACK_PROJECT_ID", id(3));
  vi.stubEnv("MEMBER_FEEDBACK_MILESTONE_ID", id(4));
});
afterEach(async () => { vi.unstubAllEnvs(); await db.exec("rollback"); });
afterAll(async () => { await db.close(); });

it("returns only a stable receipt and creates one ordinary backlog task visible to the receiving team", async () => {
  const success = { status: 200, result: { submissionId: id(5) } };
  expect(await Promise.all([submit(), submit()])).toEqual([success, success]);
  expect((await rejected(() => submit({ type: "feature_request" }))).status).toBe(409);
  expect((await submit({ submissionId: id(6), type: "feature_request" })).status).toBe(200);
  const view = await projects.load("lead");
  const tasks = view.tasks.filter(t => t.kind === "task");
  expect(tasks.map(t => t.title).sort()).toEqual(["[Bug] Inbox", "[Feature request] Inbox"]);
  for (const task of tasks) {
    expect(task).toMatchObject({ status: "backlog", projectId: id(3), milestoneId: id(4), creatorId: id(1),
      priority: "normal", assigneeIds: [], description: "Repro steps", deadline: null, startDate: null });
    expect(view.progressEvents.filter(e => e.taskId === task.id)).toEqual([expect.objectContaining({ status: "backlog" })]);
  }
  expect((await projects.load("reporter")).tasks).toHaveLength(0);
  const change = { action: "set_status", id: tasks[0].id, expectedRevision: 1, status: "todo", blockedReason: "" };
  await expect(rejected(() => projects.mutate("reporter", change))).rejects.toMatchObject({ status: 403 });
  await expect(rejected(() => projects.mutate("reporter", { action: "save_task", id: id(9), expectedRevision: 0, task: tasks[0] }))).rejects.toMatchObject({ status: 403 });
  await projects.mutate("lead", change);
  vi.stubEnv("MEMBER_FEEDBACK_PROJECT_ID", "");
  expect(await submit()).toEqual(success);
  await db.query('update neon_auth."user" set banned=true where id=$1', [id(1)]);
  expect((await submit()).status).toBe(403);
});

it.each(["bug", "feature_request"])("blocks %s submissions until feedback is re-enabled", async type => {
  await db.query("insert into identity.feature_toggles (feature_key, enabled) values ('feedback', false)");
  expect(await submit({ type })).toEqual({ status: 403, result: { error: "This feature is disabled." } });
  expect((await db.query("select * from project_management.feedback_receipts")).rows).toHaveLength(0);
  expect((await db.query("select id from project_management.tasks where project_id=$1 and kind='task'", [id(3)])).rows).toHaveLength(0);

  await db.query("update identity.feature_toggles set enabled=true where feature_key='feedback'");
  expect(await submit({ type })).toEqual({ status: 200, result: { submissionId: id(5) } });
});

it("rejects invalid reports and forged routing without writes", async () => {
  expect((await submit({}, "")).status).toBe(401);
  expect((await submit({}, "partner")).status).toBe(403);
  for (const changes of [{ projectId: id(3) }, { creatorId: id(2) }, { status: "done" }, { type: "other" },
    { submissionId: "broken" }, { title: " " }, { description: "" }, { title: "x".repeat(181) }, { description: "x".repeat(2001) }]) {
    expect((await submit(changes)).status).toBe(400);
  }
  expect((await db.query("select * from project_management.feedback_receipts")).rows).toHaveLength(0);
});

it("fails closed for missing and mismatched routing", async () => {
  vi.stubEnv("MEMBER_FEEDBACK_PROJECT_ID", "");
  expect(await rejected(() => submit())).toMatchObject({ status: 503, result: { code: "feedback_unavailable" } });
  vi.stubEnv("MEMBER_FEEDBACK_PROJECT_ID", id(8));
  expect((await rejected(() => submit())).status).toBe(503);
  vi.stubEnv("MEMBER_FEEDBACK_PROJECT_ID", id(3));
  await db.query("update project_management.projects set departments=array['Software & Autonomous','Finance'] where id=$1", [id(3)]);
  expect((await rejected(() => submit())).status).toBe(503);
  expect((await db.query("select * from project_management.feedback_receipts")).rows).toHaveLength(0);
});

it("rejects new submissions after closure and rollover, preserving earlier receipts", async () => {
  const success = await submit();
  expect(success.status).toBe(200);
  await db.query("update project_management.tasks set status='done', completed_at=now() where id=$1", [id(4)]);
  expect((await rejected(() => submit({ submissionId: id(7) }))).status).toBe(503);
  await db.query("update project_management.tasks set status='todo', completed_at=null where id=$1", [id(4)]);
  await db.query("insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season', to_jsonb('S28'::text),'Rollover',$1) on conflict(setting_key) do update set setting_value=excluded.setting_value", [id(2)]);
  expect((await rejected(() => submit({ submissionId: id(7) }))).status).toBe(503);
  expect(await submit()).toEqual(success);
});

it("rolls the receipt back with a rejected task and allows the same submission to retry", async () => {
  // Use independent transactions to observe the committed state after a failed write.
  await db.exec("rollback");
  await db.exec("alter table project_management.tasks add constraint simulate_failed_insert check (kind <> 'task') not valid");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect((await submit()).status).toBe(503);
    expect(log).toHaveBeenCalledWith("Workspace request failed.", { code: "23514" });
    expect((await db.query("select * from project_management.feedback_receipts")).rows).toHaveLength(0);
    expect((await db.query("select * from project_management.task_progress_events where kind='task'")).rows).toHaveLength(0);
  } finally {
    log.mockRestore();
    await db.exec("alter table project_management.tasks drop constraint simulate_failed_insert");
    await db.exec("begin");
  }
  expect((await submit()).status).toBe(200);
});
