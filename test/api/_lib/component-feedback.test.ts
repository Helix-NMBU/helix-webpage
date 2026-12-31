import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createComponentFeedbackService } from "../../../api/_lib/component-feedback-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import { createScheduleService } from "../../../api/_lib/schedule-service.js";
import { createComponentDatabase, dependencies, project, uprights, user, type Role } from "./component-database.js";
import type { ComponentChange } from "../../../src/features/ProjectComponents/components.js";

let db: PGlite, componentId: string;
const feedback = (role: Role, body?: unknown, id = componentId) => createComponentFeedbackService(dependencies(db))(role, id, body);
const components = (role: Role, body?: unknown) => createProjectComponentsService(dependencies(db)).project(role, project, body);
const post = (body: string, conceptId: string | null = null) => ({ action: "post", body, conceptId });
const refused = (status: number) => ({ status });
async function change(body: Record<string, unknown>) {
  const { revision } = (await components("owner")).components.find(item => item.id === componentId)!;
  return (await components("owner", { ...body, componentId, expectedRevision: revision } as ComponentChange)).components.find(item => item.id === componentId)!;
}
const season = (concept: string, design: string) => db.query(`insert into project_management.season_schedules(season_code,phases,updated_by) values('S27',$1::jsonb,$2)
  on conflict(season_code) do update set phases=excluded.phases`, [JSON.stringify([["recruitment", null], ["draft-concept", null], ["concept", concept], ["design", design], ["construction", null], ["test", null]]
  .map(([id, endDate]) => ({ id, status: "planned", startDate: null, endDate, note: "" }))), user("departmentLead").userId]);

beforeAll(async () => { db = await createComponentDatabase(); }, 60000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("delete from project_management.project_components; delete from project_management.season_schedules;");
  componentId = randomUUID();
  await components("owner", { action: "createComponent", componentId, subsystemId: uprights });
});

it("lets every member of the season comment, also outside the project", async () => {
  await feedback("outsider", post("  Check the clearance  "));
  const seen = await feedback("viewer");
  expect(seen).toMatchObject({ viewerId: user("viewer").userId, access: "view" });
  expect(seen.comments).toEqual([{ id: expect.any(String), conceptId: null, production: false, authorId: user("outsider").userId, authorName: "outsider", body: "Check the clearance", event: null, createdAt: expect.any(String), resolved: null }]);
  for (const [role, access] of [["lead", "manage"], ["owner", "manage"], ["departmentLead", "manage"], ["colleague", "comment"], ["outsider", "comment"]] as const)
    expect([role, (await feedback(role)).access]).toEqual([role, access]);
  await expect(feedback("viewer", post("No"))).rejects.toMatchObject(refused(403));
  // Not a member of any department this season.
  await expect(feedback("head")).rejects.toMatchObject(refused(403));
  await expect(feedback("head", post("No"))).rejects.toMatchObject(refused(403));
  await expect(feedback("owner", undefined, randomUUID())).rejects.toMatchObject(refused(403));
  await expect(feedback("owner", undefined, "x")).rejects.toMatchObject(refused(400));
  await expect(feedback("owner", post(" "))).rejects.toMatchObject(refused(400));
  await expect(feedback("owner", post("Other concept", randomUUID()))).rejects.toMatchObject(refused(409));
});

it("is checked off by an owner or project lead, and keeps the answer", async () => {
  const { comments: [{ id: commentId }] } = await feedback("colleague", post("Thicker flange"));
  const open = async () => [(await createProjectComponentsService(dependencies(db)).mine("owner"))[0].openFeedback, (await createScheduleService(dependencies(db))("outsider")).components[0].openFeedback];
  expect(await open()).toEqual([1, 1]);
  const resolve = { action: "resolve", commentId, answer: " Increased to 4 mm " };
  for (const role of ["colleague", "outsider"] as const) await expect(feedback(role, resolve)).rejects.toMatchObject(refused(403));
  expect((await feedback("coOwner", resolve)).comments[0].resolved).toEqual({ at: expect.any(String), name: "coOwner", answer: "Increased to 4 mm" });
  expect(await open()).toEqual([0, 0]);
  await expect(feedback("lead", { ...resolve, answer: "Other" })).rejects.toMatchObject(refused(409));
  await expect(feedback("colleague", { action: "delete", commentId })).rejects.toMatchObject(refused(409));
  await expect(feedback("colleague", { action: "reopen", commentId })).rejects.toMatchObject(refused(403));
  expect((await feedback("lead", { action: "reopen", commentId })).comments[0].resolved).toBeNull();
  await expect(feedback("owner", { action: "delete", commentId })).rejects.toMatchObject(refused(403));
  expect((await feedback("colleague", { action: "delete", commentId })).comments).toEqual([]);
  await expect(feedback("owner", { action: "reopen", commentId })).rejects.toMatchObject(refused(404));
});

it("keeps comments on production apart from the design", async () => {
  const { concepts: [{ id: conceptId }] } = (await components("owner")).components[0];
  await feedback("colleague", post("Too heavy", conceptId));
  const { comments } = await feedback("outsider", { ...post("Use a slower feed"), production: true });
  expect(comments.map(({ production, conceptId: about }) => [production, about])).toEqual([[false, conceptId], [true, null]]);
  await expect(feedback("viewer", { ...post("No"), production: true })).rejects.toMatchObject(refused(403));
  await expect(feedback("owner", { ...post("Both", conceptId), production: true })).rejects.toMatchObject(refused(400));
  expect((await feedback("owner", { action: "resolve", commentId: comments[1].id, answer: "Done" })).comments[1]).toMatchObject({ production: true, resolved: { answer: "Done" } });
});

it("labels comments from the day of an event, and lets the label be changed", async () => {
  const { rows: [{ today }] } = await db.query<{ today: string }>("select ((now() at time zone 'Europe/Oslo')::date)::text as today");
  await season(today, "2020-01-01");
  await feedback("colleague", post("At the concept event"));
  await season("2020-01-01", today);
  const { comments } = await feedback("outsider", post("At the design event"));
  expect(comments.map(comment => comment.event)).toEqual(["concept", "design"]);
  const label = (role: Role, event: string | null) => feedback(role, { action: "setEvent", commentId: comments[0].id, event });
  await expect(label("outsider", null)).rejects.toMatchObject(refused(403));
  expect((await label("colleague", null)).comments[0].event).toBeNull();
  expect((await label("owner", "design")).comments[0].event).toBe("design");
  await expect(label("owner", "lunch")).rejects.toMatchObject(refused(400));
});

it("stays with its concept, and closes with the season", async () => {
  const conceptId = randomUUID();
  const { concepts: [first] } = await change({ action: "addConcept", conceptId, name: "Steel" });
  await feedback("colleague", post("Too heavy", conceptId));
  expect((await feedback("colleague", post("Good", first.id))).comments.map(comment => comment.conceptId)).toEqual([conceptId, first.id]);
  await change({ action: "removeConcept", conceptId });
  expect((await feedback("owner")).comments.map(comment => comment.conceptId)).toEqual([null, first.id]);
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  try {
    expect(await feedback("owner")).toMatchObject({ access: "view", comments: [{ body: "Too heavy" }, { body: "Good" }] });
    await expect(feedback("owner", post("Late"))).rejects.toMatchObject(refused(409));
  } finally { await db.exec("update finance.seasons set status='active' where code='S27'"); }
});
