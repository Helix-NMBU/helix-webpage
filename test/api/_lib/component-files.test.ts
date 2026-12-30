import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createComponentFilesService } from "../../../api/_lib/component-files-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import { assign, createComponentDatabase, dependencies, frontHub, project, uprights, type Role } from "./component-database.js";

let db: PGlite, componentId: string, conceptId: string;
const files = (role: Role, body?: unknown, id = componentId) => createComponentFilesService(dependencies(db))(role, id, body);
const components = (role: Role, body?: unknown) => createProjectComponentsService(dependencies(db)).project(role, project, body);
const link = (name: string) => `https://drive.google.com/file/d/${name.padEnd(12, "0")}/view`;
const attach = (title: string, rest: Record<string, unknown> = {}) => ({ action: "attachFile", conceptId, kind: "cad", title, url: link(title), ...rest });
const needed = (value: boolean, kind = "drawing") => ({ action: "setNeeded", conceptId, kind, needed: value });
const refused = (status: number) => ({ status });
const component = async () => (await components("lead")).components.find(item => item.id === componentId)!;
const change = async (body: Record<string, unknown>) => { await components("owner", { componentId, expectedRevision: (await component()).revision, ...body }); return component(); };

beforeAll(async () => { db = await createComponentDatabase(); }, 60000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("delete from project_management.project_components");
  componentId = randomUUID();
  await components("owner", { action: "createComponent", componentId, subsystemId: uprights });
  conceptId = (await component()).concepts[0].id;
});

it("is changed by owners and project leads, and read by everyone in the project", async () => {
  expect((await files("owner", attach("Upright", { url: `${link("Upright")}?usp=sharing` }))).files).toEqual([{ id: expect.any(String), conceptId, kind: "cad", title: "Upright", url: link("Upright") }]);
  for (const role of ["coOwner", "lead", "departmentLead"] as const) await files(role, attach(role));
  const { files: saved } = await files("viewer");
  expect(saved.map(file => file.title)).toEqual(["Upright", "coOwner", "lead", "departmentLead"]);
  const remove = { action: "removeFile", conceptId, fileId: saved[0].id };
  for (const role of ["colleague", "viewer", "outsider"] as const)
    for (const body of [attach("No"), remove, needed(false)]) await expect(files(role, body)).rejects.toMatchObject(refused(403));
  await expect(files("outsider")).rejects.toMatchObject(refused(403));
  // Responsibility alone gives no access to a project the member only views or cannot open.
  await assign(db, uprights, ["viewer", "outsider"]);
  try { for (const role of ["viewer", "outsider", "owner"] as const) await expect(files(role, attach("No"))).rejects.toMatchObject(refused(403)); }
  finally { await assign(db, uprights, ["owner", "coOwner"]); }
  expect((await files("lead", remove)).files).toHaveLength(3);
  await expect(files("owner", remove)).rejects.toMatchObject(refused(404));
  expect((await db.query("select 1 from project_management.component_files where added_by is null")).rows).toEqual([]);
});

it("keeps not needed and files apart", async () => {
  expect((await files("owner", needed(false))).notNeeded).toEqual([{ conceptId, kind: "drawing" }]);
  await files("coOwner", needed(false));
  expect((await files("owner", needed(true))).notNeeded).toEqual([]);
  await files("owner", needed(false));
  expect(await files("owner", attach("Drawing", { kind: "drawing" }))).toMatchObject({ files: [{ kind: "drawing" }], notNeeded: [] });
  await expect(files("owner", needed(false))).rejects.toMatchObject(refused(409));
});

it("refuses repeated links, other websites and unknown requests without saving", async () => {
  await files("owner", attach("Upright"));
  await expect(files("owner", attach("Again", { kind: "report", url: link("Upright") }))).rejects.toMatchObject({ status: 409, message: "This file is already attached." });
  for (const body of [null, {}, attach(" "), attach("x".repeat(201), { url: link("long") }), attach("Site", { url: "https://example.com/cad" }), attach("Kind", { kind: "photo" }),
    attach("Concept", { conceptId: "1" }), { action: "removeFile", conceptId, fileId: "1" }, { ...needed(true), needed: "no" }]) await expect(files("owner", body)).rejects.toMatchObject(refused(400));
  await expect(files("owner", attach("Other"), randomUUID())).rejects.toMatchObject(refused(403));
  await expect(files("owner", undefined, "x")).rejects.toMatchObject(refused(400));
  // A concept of another component is out of reach.
  const other = randomUUID();
  await components("owner", { action: "createComponent", componentId: other, subsystemId: frontHub });
  await expect(files("owner", attach("Wrong"), other)).rejects.toMatchObject(refused(404));
  expect((await files("owner")).files).toHaveLength(1);
});

it("stays open when the design is finished, and changes nothing else", async () => {
  await change({ action: "saveItems", conceptId, items: [{ id: randomUUID(), description: "Billet", quantity: 1, unitOre: "100", source: "make", supplier: "", link: null, extra: false }] });
  const finished = await change({ action: "setReady", ready: true });
  const [file] = (await files("owner", attach("Late"))).files;
  await files("owner", { action: "removeFile", conceptId, fileId: file.id });
  await files("owner", needed(false));
  expect(await component()).toEqual(finished);
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  try {
    expect((await files("owner")).notNeeded).toHaveLength(1);
    await expect(files("owner", attach("Closed"))).rejects.toMatchObject(refused(409));
  } finally { await db.exec("update finance.seasons set status='active' where code='S27'"); }
});

it("follows its concept, and leaves the ones that were not chosen as they were", async () => {
  await files("owner", attach("First"));
  const second = randomUUID();
  await change({ action: "addConcept", conceptId: second, name: "Steel" });
  await files("owner", attach("First", { conceptId: second }));
  await change({ action: "chooseConcept", conceptId: second, reason: "Cheaper" });
  await expect(files("owner", attach("Old"))).rejects.toMatchObject(refused(409));
  expect((await files("owner", attach("New", { conceptId: second }))).files).toHaveLength(3);
  await change({ action: "reopenChoice" });
  await change({ action: "removeConcept", conceptId: second });
  expect((await files("owner")).files.map(file => file.conceptId)).toEqual([conceptId]);
});

it("takes over the CAD links, also from pages that have not been reloaded", async () => {
  const describeDesign = (cad: string | null, description = "") => change({ action: "updateComponent", conceptId, name: "", description, link: cad });
  const shown = async () => (await files("viewer")).files.map(({ kind, title, url }) => [kind, title, url]);
  await db.exec("alter table project_management.project_component_concepts disable trigger project_component_link_files");
  await describeDesign("https://example.com/cad?a=1%20b");
  await db.exec("alter table project_management.project_component_concepts enable trigger project_component_link_files");
  expect(await shown()).toEqual([]);
  // The statement that the migration runs on existing data.
  const [copy] = readFileSync(new URL("../../../db/migrations/131_component_files.sql", import.meta.url), "utf8").match(/^insert into project_management\.component_files[^;]+;/m)!;
  await db.exec(copy);
  expect(await shown()).toEqual([["cad", "CAD", "https://example.com/cad?a=1%20b"]]);

  await describeDesign("https://example.com/newer");
  expect(await shown()).toEqual([["cad", "CAD", "https://example.com/newer"]]);
  // A page with the list sends the link back unchanged, which must not bring back a file that was removed.
  await files("owner", { action: "removeFile", conceptId, fileId: (await files("owner")).files[0].id });
  await describeDesign("https://example.com/newer", "Lighter");
  expect(await shown()).toEqual([]);
  await files("owner", needed(false, "cad"));
  await describeDesign("https://example.com/last");
  expect(await files("owner")).toMatchObject({ files: [{ url: "https://example.com/last" }], notNeeded: [] });
  await describeDesign(null);
  expect(await shown()).toEqual([]);
});
