import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLastYearService } from "../../../api/_lib/component-last-year-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import { createComponentDatabase, dependencies, frontHub, id, project, uprights, user, type Role } from "./component-database.js";

let db: PGlite, componentId: string;
const lastYear = (role: Role, body?: unknown, component = componentId) => createLastYearService(dependencies(db))(role, component, body);
const notes = (text: string, expectedRevision: number, link: string | null = null) => ({ notes: text, link, expectedRevision });
const refused = (status: number) => ({ status });
const earlier = { S25: id(125), S26: id(126), spare: id(127) };

/** A component from an earlier season with one chosen concept, unless `chosen` is false. */
async function past(season: string, projectId: string, description: string, { ready = true, chosen = true, subsystem = uprights } = {}) {
  const component = randomUUID(), concept = randomUUID();
  await db.query("insert into project_management.project_components(id,project_id,subsystem_id,ready_at) values($1,$2,$3,$4)", [component, projectId, subsystem, ready ? "2026-01-10" : null]);
  await db.query("insert into project_management.project_component_concepts(id,component_id,name,description,chosen,reason) values($1,$2,$3,$4,$5,'Lightest')", [concept, component, `${season} concept`, description, chosen]);
  return { component, concept };
}

beforeAll(async () => {
  db = await createComponentDatabase();
  const head = user("head").userId;
  await db.exec(`insert into finance.seasons(code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values
      ('S25','Older car','2024-08-01','2025-07-31','closed','${head}','${head}'),('S26','Old car','2025-08-01','2026-07-31','closed','${head}','${head}');
    insert into project_management.projects(id,season,name,category,departments,lead_ids) values ('${earlier.S25}','S25','Suspension','production',array['Electronics'],array['${user("lead").userId}'::uuid]),
      ('${earlier.S26}','S26','Suspension','production',array['Electronics'],array['${user("lead").userId}'::uuid]),('${earlier.spare}','S26','Spare','production',array['Electronics'],array['${user("lead").userId}'::uuid]);
    insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,member_id) values('${uprights}','S26','${user("colleague").userId}');`);
}, 60000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("delete from project_management.project_components");
  componentId = randomUUID();
  await createProjectComponentsService(dependencies(db)).project("owner", project, { action: "createComponent", componentId, subsystemId: uprights });
});

it("lets the owners and project leads write notes that everyone in the season reads", async () => {
  expect(await lastYear("owner")).toEqual({ canEdit: true, notes: "", link: null, revision: 0, previous: null });
  expect(await lastYear("owner", notes("  Too heavy  ", 0, "https://example.com/report"))).toMatchObject({ notes: "Too heavy", link: "https://example.com/report", revision: 1 });
  expect(await lastYear("lead", notes("Too heavy, but stiff", 1))).toMatchObject({ link: null, revision: 2 });
  for (const role of ["colleague", "outsider", "viewer"] as const) {
    expect([role, await lastYear(role)]).toMatchObject([role, { canEdit: false, notes: "Too heavy, but stiff" }]);
    await expect(lastYear(role, notes("No", 2))).rejects.toMatchObject(refused(403));
  }
  // Not a member of any department this season.
  await expect(lastYear("head")).rejects.toMatchObject(refused(403));
  // A co-owner with an older page does not overwrite the newer text.
  await expect(lastYear("coOwner", notes("Old page", 1))).rejects.toMatchObject(refused(409));
  await expect(lastYear("coOwner", notes("Old page", 0))).rejects.toMatchObject(refused(409));
  await expect(lastYear("owner", notes("x", 2, "http://example.com"))).rejects.toMatchObject(refused(400));
  await expect(lastYear("owner", notes("x".repeat(4001), 2))).rejects.toMatchObject(refused(400));
  await expect(lastYear("owner", undefined, randomUUID())).rejects.toMatchObject(refused(403));
  expect((await lastYear("owner")).notes).toBe("Too heavy, but stiff");
});

it("shows the design that was chosen in the latest earlier season", async () => {
  await past("S25", earlier.S25, "Two years ago");
  await past("S26", earlier.S26, "Another part", { subsystem: frontHub });
  expect((await lastYear("owner")).previous).toMatchObject({ season: "S25", owners: [] });
  // Nobody decided on this one.
  await past("S26", earlier.S26, "Undecided", { chosen: false });
  expect((await lastYear("owner")).previous?.season).toBe("S25");
  await db.exec(`delete from project_management.project_components where project_id='${earlier.S26}'`);

  const { component, concept } = await past("S26", earlier.S26, "Milled");
  await past("S26", earlier.spare, "Left unfinished", { ready: false });
  const rejected = randomUUID(), author = user("colleague").userId;
  await db.query("insert into project_management.project_component_concepts(id,component_id,name) values($1,$2,'Welded')", [rejected, component]);
  await db.query(`insert into project_management.project_component_items(id,concept_id,description,quantity,unit_ore,source,supplier) values
    (gen_random_uuid(),$1,'Billet',2,185000,'make','Metal shop'),(gen_random_uuid(),$2,'Tube',1,null,'buy','')`, [concept, rejected]);
  await db.query(`insert into project_management.component_feedback(component_id,concept_id,author_id,body,event,resolved_at,answer) values
    ($1,$2,$4,'Add drainage','design',now(),'Two holes'),($1,null,$4,'Order early',null,null,''),($1,$3,$4,'Welds crack',null,null,'')`, [component, concept, rejected, author]);
  await db.query(`insert into project_management.component_files(concept_id,kind,title,url,added_by) values
    ($1,'drawing','Upright.pdf','https://drive.google.com/file/d/upright-drawing/view',$3),($2,'cad','Welded','https://drive.google.com/file/d/welded-frame/view',$3)`, [concept, rejected, author]);
  expect((await lastYear("viewer")).previous).toEqual({
    season: "S26", concept: "S26 concept", description: "Milled", reason: "Lightest", owners: ["colleague"],
    items: [{ id: expect.any(String), description: "Billet", quantity: 2, unitOre: "185000", source: "make", supplier: "Metal shop", link: null, extra: false }],
    files: [{ id: expect.any(String), kind: "drawing", title: "Upright.pdf", url: "https://drive.google.com/file/d/upright-drawing/view" }],
    comments: [{ id: expect.any(String), body: "Add drainage", event: "design", answer: "Two holes" }, { id: expect.any(String), body: "Order early", event: null, answer: "" }],
  });
  // A component from an earlier season is only read through the current one.
  await expect(lastYear("lead", undefined, component)).rejects.toMatchObject(refused(403));
});

it("closes with the season", async () => {
  await lastYear("owner", notes("Kept", 0));
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  try {
    expect(await lastYear("owner")).toMatchObject({ canEdit: false, notes: "Kept" });
    await expect(lastYear("owner", notes("Late", 1))).rejects.toMatchObject(refused(409));
  } finally { await db.exec("update finance.seasons set status='active' where code='S27'"); }
});
