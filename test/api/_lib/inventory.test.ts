import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createBomServices } from "../../../api/_lib/bom-service.js";
import { createStockService } from "../../../api/_lib/bom-stock-service.js";
import { createInventoryService } from "../../../api/_lib/inventory-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import type { StockAction } from "../../../src/features/Bom/stock/model.js";
import type { ItemFields } from "../../../src/features/Inventory/inventory.js";
import { authenticate, createComponentDatabase, dependencies, project, uprights, user, type Role } from "./component-database.js";

let db: PGlite;
const inventory = (role: Role, body?: unknown) => createInventoryService(dependencies(db))(role, body);
const bolt = (changes: Partial<ItemFields> = {}): ItemFields & { id: string } =>
  ({ id: randomUUID(), kind: "fastener", name: "Bolt M6", details: "10.9", quantity: 180, unit: "pcs", location: "Drawer 4", season: null, ...changes });
const add = (...items: unknown[]) => ({ action: "addItems", items });
const save = (id: string, expectedRevision: number, fields: ItemFields) => ({ action: "saveItem", id, expectedRevision, fields });
const find = async (id: string) => (await inventory("viewer")).items.find(item => item.id === id);

beforeAll(async () => { db = await createComponentDatabase(); }, 60000);
afterAll(async () => { await db?.close(); });

it("lets members of the season keep the inventory, and viewers read it", async () => {
  const item = bolt({ quantity: 12.5, unit: "m" }), { id, ...fields } = item;
  const saved = await inventory("outsider", add(item));
  expect(saved).toMatchObject({ season: "S27", canEdit: true, items: [{ ...item, revision: 1, fitted: 0, updatedBy: "outsider" }] });
  // A repeated request adds nothing.
  expect((await inventory("outsider", add(item))).items).toHaveLength(1);
  expect(await inventory("viewer")).toMatchObject({ canEdit: false, items: [{ id }] });
  for (const body of [add(bolt()), save(id, 1, fields), { action: "removeItem", id, expectedRevision: 1 }]) await expect(inventory("viewer", body)).rejects.toMatchObject({ status: 403 });
  await db.query("delete from project_management.department_members where member_id=$1", [user("coOwner").userId]);
  await expect(inventory("coOwner")).rejects.toMatchObject({ status: 403 });

  await inventory("colleague", save(id, 1, { ...fields, location: "Drawer 5", quantity: 0 }));
  expect(await find(id)).toMatchObject({ location: "Drawer 5", quantity: 0, revision: 2, updatedBy: "colleague" });
  await expect(inventory("owner", save(id, 1, fields))).rejects.toMatchObject({ status: 409 });
  await inventory("owner", { action: "removeItem", id, expectedRevision: 2 });
  expect(await find(id)).toBeUndefined();
  await expect(inventory("owner", save(id, 2, fields))).rejects.toMatchObject({ status: 409 });
  expect((await inventory("owner", add(item))).items).toEqual([]);
});

it("refuses details that do not make sense", async () => {
  for (const wrong of [add(), add(null), add(bolt({ name: " " })), add(bolt({ quantity: -1 })), add(bolt({ quantity: 0.0001 })), add(bolt({ season: "2026" })), add(bolt({ unit: "" })), add({ ...bolt(), kind: "car" }), { action: "clear" }, null])
    await expect(inventory("owner", wrong)).rejects.toMatchObject({ status: 400 });
  expect((await inventory("owner")).items).toEqual([]);
});

it("shows stock from the bill of materials with its place, and hands it over when the season is over", async () => {
  const componentId = randomUUID();
  const components = (body: unknown) => createProjectComponentsService(dependencies(db)).project("owner", project, body);
  await components({ action: "createComponent", componentId, subsystemId: uprights });
  await components({ action: "saveItems", componentId, expectedRevision: 1, items: [{ id: randomUUID(), description: "Upright", quantity: 2, unitOre: "100", source: "make", supplier: "", link: null, extra: false }] });
  await components({ action: "setReady", componentId, expectedRevision: 2, ready: true });
  const { builds: [car], placements: [placement] } = await createBomServices({ ...dependencies(db), authenticate }).load("owner");
  const stock = createStockService(dependencies(db));
  const move = async (draft: StockAction) => {
    const { season, version, movements } = await stock("owner", car.id), id = randomUUID();
    await stock("owner", car.id, { ...draft, id, season, buildId: car.id, placementId: placement.id, expectedVersion: version, expectedCount: movements.length, at: new Date().toISOString() });
    return id;
  };
  const batchId = await move({ action: "add", location: "Shelf A", quantity: 5 });
  await move({ action: "consume", batchId, quantity: 1 });
  const first = await move({ action: "register", batchId, serial: "U1" }), second = await move({ action: "register", batchId, serial: "U2" });
  await move({ action: "install", componentId: first });
  await move({ action: "retire", componentId: second });
  await move({ action: "move", batchId, location: "Shelf B" });
  const item = (await find(batchId))!;
  // Five, less one used and one retired. One of them is on the car.
  expect(item).toMatchObject({ kind: "part", name: "Upright", quantity: 3, fitted: 1, location: "Shelf B", season: "S27", revision: 0 });
  const { kind, name, details, quantity, unit, location } = item;
  const change = save(batchId, 0, { kind, name, details, quantity, unit, location, season: "S27" });
  await expect(inventory("owner", change)).rejects.toMatchObject({ status: 409, message: "Change this under Deliveries and serial numbers." });
  expect((await inventory("owner", add({ ...bolt(), id: batchId }))).items).toHaveLength(1);

  const lead = user("head").userId;
  await db.exec(`update finance.seasons set status='closed' where code='S27';
    insert into finance.seasons(code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values('S28','Car','2027-08-01','2028-07-31','active','${lead}','${lead}');
    update finance.settings set setting_value='"S28"' where setting_key='current_season';
    insert into project_management.departments(id,season,name) values(gen_random_uuid(),'S28','Electronics') on conflict do nothing;
    insert into project_management.department_members(department_id,member_id,access_level,is_lead) select d.id,'${user("owner").userId}','member',false from project_management.departments d where d.name='Electronics' and d.season='S28';`);
  expect((await inventory("owner")).items).toMatchObject([{ id: batchId, season: "S27", quantity: 3 }]);
  await inventory("owner", { ...change, fields: { ...change.fields, location: "Archive", quantity: 2 } });
  expect((await inventory("owner")).items).toMatchObject([{ id: batchId, location: "Archive", quantity: 2, revision: 1 }]);
  await inventory("owner", { action: "removeItem", id: batchId, expectedRevision: 1 });
  expect((await inventory("owner")).items).toEqual([]);
});
