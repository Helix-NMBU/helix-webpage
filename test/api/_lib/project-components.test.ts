import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createBomServices } from "../../../api/_lib/bom-service.js";
import { createFinanceServices } from "../../../api/_lib/finance-service.js";
import { createLastYearService } from "../../../api/_lib/component-last-year-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import { assign as assignOwners, authenticate, createComponentDatabase, dependencies, frontHub, otherProject, panel, project, rearHub, retired, system, uprights, user, vehicleSystem, type Role } from "./component-database.js";
import type { ComponentItem, ProjectComponent, ProjectItem } from "../../../src/features/ProjectComponents/components.js";

let db: PGlite;
const deps = () => dependencies(db);
const assign = (subsystemId: string, people: Role[], pendingName?: string) => assignOwners(db, subsystemId, people, pendingName);
const service = () => createProjectComponentsService(deps());
const components = (role: Role, body?: unknown, target = project) => service().project(role, target, body);
const finance = () => createFinanceServices({ db, authenticate });
const budgetChange = (role: Role, body: Record<string, unknown>) => finance().mutate(role, { requestId: randomUUID(), ...body });
const create = (componentId: string, subsystemId = uprights) => ({ action: "createComponent", componentId, subsystemId });
const describeDesign = (description: string, link: string | null = null) => ({ action: "updateComponent", description, link });
const concept = (action: string, conceptId: string, rest: Record<string, unknown> = {}) => ({ action, conceptId, ...rest });
async function component(componentId: string): Promise<ProjectComponent> { return (await components("lead")).components.find(item => item.id === componentId)!; }
async function change(role: Role, componentId: string, body: Record<string, unknown>) {
  const current = await component(componentId);
  await components(role, { componentId, expectedRevision: current.revision, ...body });
  return component(componentId);
}
const item = (changes: Partial<ComponentItem> = {}): ComponentItem =>
  ({ id: randomUUID(), description: "Billet", quantity: 2, unitOre: "210000", source: "make", supplier: "", link: null, extra: false, ...changes });
const save = (...items: ComponentItem[]) => ({ action: "saveItems", items });
/** The items as they are read back before any of them is in the bill of materials. */
const stored = (...items: ComponentItem[]): ProjectItem[] => items.map(saved => ({ ...saved, supply: "unchecked", deliveryOn: null, revisionId: null, part: null }));
async function readyComponent(subsystemId: string, ...extras: ComponentItem[]) {
  const componentId = randomUUID();
  await components("owner", create(componentId, subsystemId));
  await change("owner", componentId, save(item(), item({ description: "Heat treatment", quantity: 1, unitOre: "225050", source: "buy" }), ...extras));
  return change("coOwner", componentId, { action: "setReady", ready: true });
}
const choice = ({ id: componentId, revision }: ProjectComponent) => ({ componentId, expectedRevision: revision, systemId: system, priority: "P2", extraPriority: "P4" });
const refused = (status: number) => ({ status });

beforeAll(async () => { db = await createComponentDatabase(); }, 60000);
afterAll(async () => { await db?.close(); });

it("takes the name and owners from the vehicle catalog and offers what the member can add", async () => {
  const offered = async (role: Role) => (await components(role)).choices.map(choice => choice.name);
  expect((await components("owner")).choices).toEqual([["Front hub", frontHub], ["Rear hub", rearHub], ["Test uprights", uprights]].map(([name, value]) => ({ id: value, name, system: "Test gear" })));
  expect(await offered("colleague")).toEqual([]);
  // A Lead can add any active subsystem. The project's own vehicle system comes first.
  const all = (await components("lead")).choices;
  expect(all.slice(0, 4).map(choice => choice.name)).toEqual(["Front hub", "Panel", "Rear hub", "Test uprights"]);
  expect(new Set(all.map(choice => choice.system)).size).toBeGreaterThan(1);
  expect(all.map(choice => choice.id)).not.toContain(retired);

  const componentId = randomUUID();
  for (const [role, subsystem, status] of [["colleague", uprights, 400], ["owner", panel, 400], ["lead", retired, 400], ["lead", vehicleSystem, 400], ["viewer", uprights, 403], ["outsider", uprights, 403]] as const)
    await expect(components(role, create(componentId, subsystem))).rejects.toMatchObject(refused(status));
  await components("owner", create(componentId));
  await expect(components("coOwner", create(randomUUID()))).rejects.toMatchObject({ status: 409, message: "This subsystem is already in the project." });
  expect(await offered("owner")).toEqual(["Front hub", "Rear hub"]);
  expect(await component(componentId)).toEqual({ id: componentId, subsystemId: uprights, name: "Test uprights", description: "", link: null, readyAt: null, revision: 1, budget: null, items: [],
    concepts: [{ id: expect.any(String), name: "", description: "", link: null, chosen: true, reason: "", items: [] }],
    owners: [{ memberId: user("coOwner").userId, name: "coOwner" }, { memberId: user("owner").userId, name: "owner" }] });

  // A subsystem that is archived later keeps its component.
  await db.query("update project_management.vehicle_components set name='Lighter uprights',archived=true where id=$1", [uprights]);
  await assign(uprights, ["colleague"], "Without account");
  expect(await component(componentId)).toMatchObject({ name: "Lighter uprights", owners: [{ memberId: user("colleague").userId, name: "colleague" }, { memberId: null, name: "Without account" }] });
  expect(await service().mine("colleague")).toEqual([{ id: componentId, name: "Lighter uprights", projectId: project, projectName: "Suspension", readyAt: null, openFeedback: 0, parts: [], next: { kind: "lastYear" } }]);
  // Home and the page of the component name the same next step.
  await createLastYearService(dependencies(db))("colleague", componentId, { notes: "Too heavy", link: null, expectedRevision: 0 });
  expect((await service().mine("colleague"))[0].next).toMatchObject({ kind: "describe" });
  expect(await service().mine("owner")).toEqual([]);
  await expect(change("owner", componentId, save(item()))).rejects.toMatchObject(refused(403));
  await expect(db.query("delete from project_management.vehicle_components where id=$1", [uprights])).rejects.toMatchObject({ code: "23503", constraint: "project_components_subsystem" });
  await db.query("update project_management.vehicle_components set name='Test uprights',archived=false where id=$1", [uprights]);
  await assign(uprights, ["owner", "coOwner"]);
  await change("lead", componentId, { action: "deleteComponent" });
  expect(await offered("owner")).toContain("Test uprights");
});

it("gives every owner full control, and everyone else in the project read access", async () => {
  const componentId = randomUUID();
  await components("owner", create(componentId));
  expect(await change("coOwner", componentId, describeDesign("Lighter", "https://example.com/cad"))).toMatchObject({ description: "Lighter", link: "https://example.com/cad", revision: 2 });
  expect((await change("departmentLead", componentId, describeDesign("Lighter still"))).description).toBe("Lighter still");
  for (const role of ["colleague", "viewer"] as const) {
    expect((await components(role)).components).toHaveLength(1);
    for (const body of [describeDesign("Mine"), save(item()), { action: "setReady", ready: true }, { action: "deleteComponent" }])
      await expect(change(role, componentId, body)).rejects.toMatchObject(refused(403));
  }
  // Responsibility gives no access to a project that the member cannot open or only views.
  await assign(uprights, ["viewer", "outsider"]);
  for (const role of ["viewer", "outsider"] as const) await expect(change(role, componentId, save(item()))).rejects.toMatchObject(refused(403));
  await expect(components("outsider")).rejects.toMatchObject(refused(403));
  expect(await service().mine("outsider")).toEqual([]);
  await assign(uprights, ["owner", "coOwner"]);
  // A component cannot be reached through another project.
  await expect(components("lead", { action: "deleteComponent", componentId, expectedRevision: 3 }, otherProject)).rejects.toMatchObject(refused(404));
  await change("owner", componentId, { action: "deleteComponent" });
  expect((await components("lead")).components).toEqual([]);
});

it("saves several items at once, protects them from stale edits and locks the design once it is ready", async () => {
  const componentId = randomUUID();
  await components("owner", create(componentId));
  await expect(change("owner", componentId, { action: "setReady", ready: true })).rejects.toMatchObject(refused(400));
  const billet = item({ supplier: "Metal shop", link: "https://example.com/billet" }), bearing = item({ description: "Bearing", unitOre: null, source: "buy", extra: true });
  expect((await change("coOwner", componentId, save(billet, bearing))).items).toEqual(stored(billet, bearing));
  await expect(components("owner", { ...save(billet), componentId, expectedRevision: 1 })).rejects.toMatchObject(refused(409));
  // Every price has to be known before the budget can use the total.
  await expect(change("owner", componentId, { action: "setReady", ready: true })).rejects.toMatchObject({ status: 400, message: "Add the missing prices before finishing the design." });
  const priced = { ...bearing, unitOre: "0", quantity: 3 };
  expect((await change("owner", componentId, save(priced))).items).toEqual(stored(billet, priced));
  // A list that is too long is refused as a whole.
  await expect(change("owner", componentId, save(...Array.from({ length: 99 }, () => item())))).rejects.toMatchObject(refused(400));
  expect((await component(componentId)).items).toHaveLength(2);

  expect((await change("owner", componentId, { action: "setReady", ready: true })).readyAt).not.toBeNull();
  for (const body of [save(billet), { action: "removeItem", itemId: billet.id }, describeDesign("Other")])
    await expect(change("owner", componentId, body)).rejects.toMatchObject(refused(409));
  expect((await change("owner", componentId, { action: "setReady", ready: false })).readyAt).toBeNull();
  expect((await change("owner", componentId, { action: "removeItem", itemId: billet.id })).items).toEqual(stored(priced));
  await change("owner", componentId, { action: "deleteComponent" });
});

it("explores several concepts, and only the chosen one goes on", async () => {
  const componentId = randomUUID(), second = randomUUID();
  await components("owner", create(componentId));
  // A page from before concepts names none, and changes the only one.
  const billet = item();
  await change("owner", componentId, save(billet));
  const { concepts: [{ id: first }] } = await component(componentId);
  for (const role of ["colleague", "viewer"] as const) await expect(change(role, componentId, concept("addConcept", second, { name: "Welded" }))).rejects.toMatchObject(refused(403));
  await expect(change("owner", componentId, concept("addConcept", second, { name: " " }))).rejects.toMatchObject(refused(400));
  const undecided = await change("coOwner", componentId, concept("addConcept", second, { name: "Welded" }));
  expect(undecided).toMatchObject({ items: [], concepts: [{ id: first, name: "Concept 1", chosen: false, items: stored(billet) }, { id: second, name: "Welded", chosen: false, items: [] }] });
  const tube = item({ description: "Tube", source: "buy", unitOre: "5000" });
  await change("owner", componentId, { ...save(tube), conceptId: second });
  await change("owner", componentId, { ...describeDesign("Lighter"), conceptId: second, name: "Welded steel" });
  await expect(change("owner", componentId, save(item()))).rejects.toMatchObject({ status: 409, message: "Choose a concept first." });
  await expect(change("owner", componentId, { ...save(item()), conceptId: randomUUID() })).rejects.toMatchObject(refused(404));
  await expect(change("owner", componentId, { action: "setReady", ready: true })).rejects.toMatchObject({ status: 409, message: "Choose a concept first." });

  await expect(change("colleague", componentId, concept("chooseConcept", second, { reason: "Mine" }))).rejects.toMatchObject(refused(403));
  await expect(change("owner", componentId, concept("chooseConcept", second, { reason: "" }))).rejects.toMatchObject(refused(400));
  const decided = await change("owner", componentId, concept("chooseConcept", second, { reason: "Cheaper" }));
  expect(decided).toMatchObject({ description: "Lighter", items: stored(tube), concepts: [{ chosen: false }, { name: "Welded steel", chosen: true, reason: "Cheaper" }] });
  // The others stay as they were.
  for (const body of [{ ...save(billet), conceptId: first }, concept("removeConcept", first), concept("chooseConcept", first, { reason: "No" }), concept("addConcept", randomUUID(), { name: "Third" })])
    await expect(change("owner", componentId, body)).rejects.toMatchObject({ status: 409, message: "A concept is already chosen. Reopen the choice first." });
  await change("owner", componentId, { ...save({ ...tube, quantity: 3 }), conceptId: second });
  await change("owner", componentId, { action: "setReady", ready: true });
  for (const body of [{ action: "reopenChoice" }, concept("addConcept", randomUUID(), { name: "Third" })])
    await expect(change("owner", componentId, body)).rejects.toMatchObject({ status: 409, message: "The design is finished. Reopen it before changing it." });
  await change("owner", componentId, { action: "setReady", ready: false });
  expect((await change("lead", componentId, { action: "reopenChoice" })).concepts.map(item => item.chosen)).toEqual([false, false]);
  // One that is left needs no choice.
  expect((await change("owner", componentId, concept("removeConcept", second))).concepts).toEqual([expect.objectContaining({ id: first, chosen: true })]);
  await expect(change("owner", componentId, concept("removeConcept", first))).rejects.toMatchObject(refused(404));
  await change("owner", componentId, { action: "deleteComponent" });
});

it("refuses incomplete requests", async () => {
  const componentId = randomUUID(), target = { componentId, expectedRevision: 1 };
  await components("owner", create(componentId));
  for (const body of [null, {}, create("1"), create(randomUUID(), "1"), { ...target, ...describeDesign("", "javascript:alert(1)") },
    { ...target, ...save() }, { ...target, ...save(item({ quantity: 0 })) }, { ...target, ...save(item({ unitOre: "-1" })) }, { ...target, ...save(item({ link: "http://example.com" })) },
    { action: "addToBudget", components: [] }]) await expect(components("lead", body)).rejects.toMatchObject(refused(400));
  await change("owner", componentId, { action: "deleteComponent" });
});

it("lets only a project lead add finished components to an open budget, once", async () => {
  const front = await readyComponent(frontHub, item({ description: "Spare billet", quantity: 1, unitOre: "100000", extra: true })), rear = await readyComponent(rearHub);
  await expect(components("lead", { action: "addToBudget", components: [choice(front)] })).rejects.toMatchObject({ status: 409, message: "Create the project budget before adding subsystems." });
  const { rows: [{ id: department }] } = await db.query<{ id: string }>("select id from project_management.departments where name='Electronics' and season='S27'");
  const created = await budgetChange("lead", { action: "createProjectBudget", projectId: project, responsibleDepartmentId: department });
  const budget = () => finance().projectBudget("lead", created.id!);
  const remove = async (entryId: string) => budgetChange("lead", { action: "removeProjectBudgetEntry", projectBudgetId: created.id, expectedRevision: (await budget()).revision, entryId });
  for (const role of ["owner", "departmentLead", "head", "outsider"] as const)
    await expect(components(role, { action: "addToBudget", components: [choice(front)] })).rejects.toMatchObject(refused(403));

  // One refused component leaves the budget untouched.
  await expect(components("lead", { action: "addToBudget", components: [choice(front), { ...choice(rear), expectedRevision: 1 }] })).rejects.toMatchObject(refused(409));
  await expect(components("lead", { action: "addToBudget", components: [{ ...choice(front), systemId: randomUUID() }] })).rejects.toMatchObject(refused(400));
  expect((await budget()).pendingVersion!.entries).toEqual([]);

  // The component is one entry, and its possible extras are another with their own priority.
  await components("lead", { action: "addToBudget", components: [choice(front)] });
  await expect(components("lead", { action: "addToBudget", components: [choice(front)] })).rejects.toMatchObject(refused(409));
  const added = (await budget()).pendingVersion!;
  expect(added.entries.map(({ description, plannedNok, ordinaryPriority, systemId }) => ({ description, plannedNok, ordinaryPriority, systemId })).sort((a, b) => a.description.localeCompare(b.description))).toEqual([
    { description: "Front hub", plannedNok: "6450.50", ordinaryPriority: "P2", systemId: system },
    { description: "Front hub: possible extra", plannedNok: "1000.00", ordinaryPriority: "P4", systemId: system }]);
  expect((await component(front.id)).budget).toBe("draft");
  for (const body of [{ action: "setReady", ready: false }, { action: "deleteComponent" }])
    await expect(change("owner", front.id, body)).rejects.toMatchObject(refused(409));

  // The design goes back to its owners once both entries are removed from the budget.
  await remove(added.entries[0].entryId);
  expect((await component(front.id)).budget).toBe("draft");
  await remove(added.entries[1].entryId);
  expect((await component(front.id)).budget).toBeNull();
  await change("owner", front.id, { action: "setReady", ready: false });
  await change("owner", front.id, { action: "setReady", ready: true });
  await components("lead", { action: "addToBudget", components: [choice(await component(front.id))] });
  expect((await budget()).pendingVersion!.totalNok).toBe("7450.50");

  await budgetChange("lead", { action: "submitProjectBudget", projectBudgetId: created.id, expectedRevision: (await budget()).revision });
  expect((await component(front.id)).budget).toBe("review");
  await expect(components("lead", { action: "addToBudget", components: [choice(rear)] })).rejects.toMatchObject({ status: 409, message: "The budget is not open for editing." });

  const preview = await finance().departmentBudgetPreview("departmentLead", department);
  await budgetChange("departmentLead", { action: "sendDepartmentBudgetPackage", departmentId: department, previewToken: preview.previewToken });
  const { rows: [pack] } = await db.query<{ id: string; revision: number }>("select id,revision from finance.department_budget_packages where status='finance_pending'");
  await budgetChange("head", { action: "approveDepartmentBudgetPackage", packageId: pack.id, expectedRevision: pack.revision });
  expect((await component(front.id)).budget).toBe("approved");

  // A later component joins through a budget revision, without changing the approved entries.
  await expect(components("lead", { action: "addToBudget", components: [choice(rear)] })).rejects.toMatchObject(refused(409));
  await budgetChange("lead", { action: "requestProjectBudgetChanges", projectBudgetId: created.id, expectedRevision: (await budget()).revision, reason: "Rear hub" });
  await components("lead", { action: "addToBudget", components: [choice(rear)] });
  expect(await budget()).toMatchObject({ approvedTotalNok: "7450.50", pendingTotalNok: "13901.00" });
  expect([(await component(front.id)).budget, (await component(rear.id)).budget]).toEqual(["approved", "draft"]);
});

it("puts the parts in the car when the design is finished, and follows them until they are done", async () => {
  await assign(panel, ["owner", "coOwner"]);
  const bom = createBomServices(deps());
  // Every season has its car from the start.
  const { builds: [car], version } = await bom.load("owner");
  expect(car.name).toBe("S27 car");
  const parts = async (componentId: string) => (await component(componentId)).items.map(({ description, part }) => part && [description, part.number, part.revision, part.stage]);
  const placed = async () => (await bom.load("owner")).placements.filter(placement => placement.subsystemId === panel);
  const { id: componentId, items: [billet, treatment, spare] } = await readyComponent(panel, item({ description: "Spare", source: "buy", extra: true }));
  expect(await parts(componentId)).toEqual([["Billet", "TST-PA-001", "A", "designed"], ["Heat treatment", "TST-PA-002", "A", "designed"], null]);
  expect(await placed()).toHaveLength(2);
  expect((await bom.load("owner")).version).toBe(version + 1);

  // A possible extra joins when somebody decides to get it.
  const supply = (itemId: string, value: string) => ({ action: "setSupply", componentId, itemId, supply: value });
  for (const role of ["colleague", "viewer", "outsider"] as const) await expect(components(role, supply(spare.id, "order"))).rejects.toMatchObject(refused(403));
  await components("lead", supply(spare.id, "ordered"));
  expect((await parts(componentId))[2]).toEqual(["Spare", "TST-PA-003", "A", "ordered"]);
  const placements = (await component(componentId)).items.map(({ part }) => part!.placementId);
  expect((await placed()).map(placement => placement.id).sort()).toEqual([...placements].sort());
  expect((await db.query("select placement_id from project_management.bom_project_links where project_id=$1 and placement_id=any($2::uuid[])", [project, placements])).rows).toHaveLength(3);

  // A bought part has one order status, wherever it is changed.
  const onBom = (index: number, stage: string) => ({ action: "set_stage", id: placements[index], stage, season: "S27", expectedVersion: 0 });
  await expect(bom.save("lead", onBom(1, "done"))).rejects.toMatchObject(refused(403));
  await bom.save("owner", onBom(1, "done"));
  expect((await component(componentId)).items[1].supply).toBe("have");
  await components("owner", supply(treatment.id, "order"));
  expect((await bom.load("owner")).stages[placements[1]]).toBeUndefined();
  const stage = (itemId: string, value: string) => ({ action: "setStage", componentId, itemId, stage: value });
  await expect(components("colleague", stage(billet.id, "done"))).rejects.toMatchObject(refused(403));
  await expect(components("owner", stage(billet.id, "lost"))).rejects.toMatchObject(refused(400));
  await components("lead", stage(billet.id, "in_production"));
  expect((await component(componentId)).items[0]).toMatchObject({ supply: "unchecked", part: { stage: "in_production" } });
  expect((await service().mine("owner")).find(entry => entry.id === componentId)!.parts.map(part => part.stage).sort()).toEqual(["designed", "in_production", "ordered"]);
  await expect(change("owner", componentId, { action: "deleteComponent" })).rejects.toMatchObject(refused(409));

  // A registered purchase proves that a part is ordered, and keeps it in the car.
  await db.query(`insert into project_management.bom_supply(season_code,project_id,placement_id,id,quantity,revision_id,unit)
    select 'S27',$1,id,$3,quantity,revision_id,unit from project_management.bom_placements where id=$2`, [project, placements[1], randomUUID()]);
  expect((await component(componentId)).items[1]).toMatchObject({ supply: "ordered", part: { required: 1, committed: 1, received: 0 } });
  await expect(change("owner", componentId, { action: "setReady", ready: false })).rejects.toMatchObject(refused(409));
  expect(await parts(componentId)).not.toContain(null);
  await db.query("delete from project_management.bom_supply where placement_id=$1", [placements[1]]);

  // The parts leave the car while the design is open, and come back with their numbers and order status.
  await expect(change("colleague", componentId, { action: "setReady", ready: false })).rejects.toMatchObject(refused(403));
  expect(await placed()).toHaveLength(3);
  await change("owner", componentId, { action: "setReady", ready: false });
  expect(await parts(componentId)).toEqual([null, null, null]);
  expect(await placed()).toEqual([]);
  await change("owner", componentId, save({ ...billet, description: "Lighter billet" }));
  await change("owner", componentId, { action: "setReady", ready: true });
  expect(await parts(componentId)).toEqual([["Lighter billet", "TST-PA-001", "B", "designed"], ["Heat treatment", "TST-PA-002", "A", "designed"], ["Spare", "TST-PA-003", "A", "ordered"]]);
});

it("gives the same order status as before the functions kept their plan", async () => {
  // The definitions from before migration 137, under their own names.
  for (const [file, name] of [["123_project_components", "component_part"], ["134_season_car", "item_supply"]]) {
    const source = readFileSync(new URL(`../../../db/migrations/${file}.sql`, import.meta.url), "utf8");
    const start = source.indexOf(`create function project_management.${name}(`);
    await db.exec(source.slice(start, source.indexOf("\n$$;", start) + 4).replace(/(?<=project_management\.)(?=component_part\(|item_supply\()/g, "earlier_"));
  }
  const concept = randomUUID(), numbers = Array.from({ length: 48 }, (_, index) => index);
  await db.exec("begin");
  try {
    await db.query("insert into project_management.project_component_concepts(id,component_id) select $1,id from project_management.project_components limit 1", [concept]);
    for (const n of numbers) {
      const [item, revision, placement, supply] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()], placed = n % 6 > 0;
      if (placed) {
        await db.query("insert into project_management.bom_revisions(season_code,id,kind,part_number,revision,name,source) values('S27',$1,'part',$2,'A','Part','buy')", [revision, `SAME-${n}`]);
        await db.query(`insert into project_management.bom_placements(season_code,id,build_id,subsystem_id,revision_id,quantity,unit)
          select 'S27',$1,id,$2,$3,4,'pcs' from project_management.bom_builds where season_code='S27'`, [placement, uprights, revision]);
      }
      // Nothing, part of it, all of it, and an order for another unit that does not count.
      if (n % 6 > 1) await db.query("insert into project_management.bom_project_links(season_code,project_id,placement_id) values('S27',$1,$2)", [project, placement]);
      if (n % 6 > 1) await db.query("insert into project_management.bom_supply(season_code,project_id,placement_id,id,quantity,revision_id,unit) values('S27',$1,$2,$3,$4,$5,$6)",
        [project, placement, supply, n % 6 === 2 ? 2 : 4, revision, n % 6 === 5 ? "m" : "pcs"]);
      if (n % 6 > 3) await db.query("insert into project_management.bom_receipts(id,allocation_id,quantity,recorded_by) values($1,$2,4,$3)", [randomUUID(), supply, user("lead").userId]);
      await db.query(`insert into project_management.project_component_items(id,concept_id,description,quantity,source,supply,revision_id,placement_id) values($1,$2,'Part',4,$3,$4,$5,$6)`,
        [item, concept, n >= 24 ? "make" : "buy", ["unchecked", "order", "ordered", "have"][Math.floor(n / 6) % 4], placed ? revision : null, placed ? placement : null]);
    }
    const { rows } = await db.query<{ same: boolean; supply: string; committed: number | null; received: number | null }>(`select now.supply,(now.part->>'committed')::integer as committed,(now.part->>'received')::integer as received,
        now.supply is not distinct from project_management.earlier_item_supply(i) and now.part is not distinct from project_management.earlier_component_part(i.placement_id) as same
      from project_management.project_component_items i cross join lateral (select project_management.item_supply(i) as supply,project_management.component_part(i.placement_id) as part) now where i.concept_id=$1`, [concept]);
    expect(rows).toHaveLength(numbers.length);
    expect(rows.filter(row => !row.same)).toEqual([]);
    expect(new Set(rows.map(row => row.supply))).toEqual(new Set(["unchecked", "order", "ordered", "have"]));
    expect(new Set(rows.map(row => [row.committed, row.received].join("/")))).toEqual(new Set(["/", "0/0", "2/0", "4/0", "4/4"]));
    // An SQL function plans its whole body again for every item, which took seconds for one schedule.
    expect((await db.query("select distinct l.lanname from pg_proc p join pg_language l on l.oid=p.prolang where p.proname in ('component_part','item_supply')")).rows).toEqual([{ lanname: "plpgsql" }]);
  } finally { await db.exec("rollback"); }
});

it("stops changes in a closed season and for a banned account", async () => {
  await db.query('update neon_auth."user" set banned=true where id=$1', [user("colleague").userId]);
  await expect(components("colleague")).rejects.toMatchObject(refused(403));
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  expect((await components("owner")).closed).toBe(true);
  await expect(components("owner", create(randomUUID()))).rejects.toMatchObject({ status: 409, message: "This season is closed." });
});
