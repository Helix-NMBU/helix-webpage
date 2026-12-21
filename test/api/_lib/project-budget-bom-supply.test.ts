import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestingService } from "../../../api/_lib/bom-testing-service.js";
import { createStockService } from "../../../api/_lib/bom-stock-service.js";
import { stockState } from "../../../src/features/Bom/stock/model.js";
import { createSupplyService } from "../../../api/_lib/bom-supply-service.js";
import type { BomDependencies } from "../../../api/_lib/bom-service.js";
import type { CvDatabase } from "../../../api/_lib/member-cv-service.js";
import { createPostgresTestPool } from "./postgres-test-pool.js";

const id = (n: number) => "52000000-0000-4000-8000-" + String(n).padStart(12, "0");
const project = id(10),
  other = id(11),
  first = id(12),
  second = id(13);
const lead = id(1),
  entryId = id(22),
  lineId = id(32);
let testing: ReturnType<typeof createTestingService>;
let inventory: ReturnType<typeof createStockService>;
let supply: ReturnType<typeof createSupplyService>;
let close: () => Promise<void>;
let exec: (sql: string) => Promise<unknown>;
let db: CvDatabase;

// The default isolated run exercises migrations and transaction rollback.
// With a loopback maintenance database, the split uses independent connections.
async function database(): Promise<BomDependencies["transaction"]> {
  const url = process.env.FINANCE_TEST_POSTGRES_URL;
  if (!url) {
    const local = new PGlite();
    db = local;
    exec = (sql) => local.exec(sql);
    close = () => local.close();
    return (run) => local.transaction(run);
  }
  const connection = new URL(url);
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(connection.hostname) ||
    connection.pathname !== "/postgres" ||
    connection.search
  )
    throw new Error("Use a loopback maintenance database.");
  const name = "helix_bom_supply_" + process.pid + "_" + Date.now();
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("create database " + name);
  connection.pathname = "/" + name;
  const resource = createPostgresTestPool({ connectionString: connection.toString() });
  const { pool } = resource;
  close = async () => {
    try {
      await resource.close();
      await admin.query("drop database " + name);
    } finally {
      await admin.end();
    }
  };
  exec = (sql) => pool.query(sql);
  db = { query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await pool.query(sql, params)).rows as T[] }) };
  return async (run) => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await run({
        query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await client.query(sql, params)).rows as T[] }),
      });
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  };
}

beforeAll(async () => {
  const transaction = await database();
  await exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now(),"updatedAt" timestamptz default now());`);
  const path = new URL("../../../db/migrations/", import.meta.url);
  for (const filename of readdirSync(path)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name) && name < "108")
    .sort()) {
    await exec(readFileSync(new URL(filename, path), "utf8"));
  }
  await exec(readFileSync(new URL("111_bom_stock.sql", path), "utf8"));
  await exec(readFileSync(new URL("112_bom_testing.sql", path), "utf8"));
  await exec(readFileSync(new URL("114_bom_movement_history.sql", path), "utf8"));
  const user = (name: string) => ({
    name,
    userId: name === "lead" ? lead : id(2),
    googleSub: name,
    email: name + "@helixnmbu.no",
  });
  testing = createTestingService({ db, transaction, authenticate: async (token) => user(token) });
  inventory = createStockService({ db, transaction, authenticate: async (token) => user(token) });
  supply = createSupplyService({ db, transaction, authenticate: async (token) => user(token) });
  for (const { name, userId, email } of [user("lead"), user("member")]) {
    await db.query('insert into neon_auth."user"(id,email,"emailVerified",banned) values($1,$2,true,false)', [
      userId,
      email,
    ]);
    await db.query(`insert into neon_auth.account("accountId","providerId","userId") values($1,'google',$2)`, [
      name,
      userId,
    ]);
    await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$2)", [
      userId,
      name,
      email,
    ]);
    await db.query(
      `insert into project_management.department_members(department_id,member_id,access_level,is_lead)
      select id,$1,$2,$3 from project_management.departments where name='Electronics' and season='S27'`,
      [userId, name === "lead" ? "lead" : "member", name === "lead"],
    );
  }
  await exec(`
    insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id)
      values('${id(3)}','S27','Car','2026-08-01','2027-07-31','active','${lead}','${lead}');
    insert into finance.settings(setting_key,setting_value,description,updated_by_member_id)
      values ('current_season','"S27"','Season','${lead}');
    insert into project_management.projects(id,season,name,category,departments,lead_ids) values
      ('${project}','S27','Panel','production',array['Electronics'],array['${lead}'::uuid]),
      ('${other}','S27','Test','production',array['Electronics'],array['${lead}'::uuid]);
    insert into project_management.bom_builds values ('${id(14)}','S27','Car'),('${id(15)}','S27','Prototype');
    insert into project_management.bom_revisions values ('${id(16)}','S27','part','P1','A','Connector','buy',null);
    insert into project_management.bom_placements(id,season_code,build_id,subsystem_id,revision_id,quantity,unit)
      select v.id,'S27',v.build,c.id,'${id(16)}',6,'pcs' from project_management.vehicle_components c,
        (values ('${first}'::uuid,'${id(14)}'::uuid),('${second}','${id(15)}')) v(id,build) where c.code='LV-DASH';
    insert into project_management.bom_project_links(season_code,project_id,placement_id) values
      ('S27','${project}','${first}'),('S27','${project}','${second}'),('S27','${other}','${first}');
    insert into finance.systems(id,department_key,code,name) select '${id(20)}',department_key,'SYS-TST','Parts' from identity.departments where project_management.canonical_department(name)='Electronics' limit 1;
    insert into finance.budgets(id,season_id,public_ref,status,created_by_member_id,updated_by_member_id)
      values ('${id(21)}','${id(3)}','B-S27','draft','${lead}','${lead}');
    insert into finance.budget_items(id,budget_id,system_id,public_ref,description,category,planned_ore,priority,reuse_status,status,created_by_member_id,updated_by_member_id)
      values ('${entryId}','${id(21)}','${id(20)}','BI-S27-001','Plug','material',60000,'P2','new','active','${lead}','${lead}');
    insert into finance.project_budgets(id,season_id,project_id,responsible_department_id,created_by_member_id,updated_by_member_id)
      select '${id(23)}','${id(3)}','${project}',id,'${lead}','${lead}' from project_management.departments where name='Electronics' and season='S27';
    insert into finance.project_budget_entries(id,project_budget_id,budget_item_id,created_by_member_id)
      values ('${entryId}','${id(23)}','${entryId}','${lead}');
    insert into finance.project_budget_versions(id,project_budget_id,version_number,status,department_approved_by,department_approved_at,approved_by,approved_at,created_by_member_id)
      select v,'${id(23)}',n,'draft','${lead}',now(),'${lead}',now(),'${lead}' from (values ('${id(24)}'::uuid,1),('${id(25)}',2)) t(v,n);
    insert into finance.project_budget_version_entries(version_id,entry_id,system_id,description,category,planned_ore,ordinary_priority,reuse_status)
      select id,'${entryId}','${id(20)}','Approved plug','material',60000,'P2','new' from finance.project_budget_versions;
    update finance.project_budget_versions set status='approved';
    update finance.project_budgets set approved_version_id='${id(24)}';
    insert into finance.purchases(id,season_id,requester_member_id,public_ref,status,buyer_name,supplier_name,payment_method,purchase_date,justification,document_kind,project_id)
      values ('${id(31)}','${id(3)}','${lead}','2026-1001','registered','Buyer','Vendor','team_account',now(),'Dashboard plugs','receipt','${project}');
    insert into finance.purchase_lines(id,purchase_id,public_ref,system_id,budget_item_id,description,quantity,amount_ore) values
      ('${lineId}','${id(31)}','2026-1001-L1','${id(20)}','${entryId}','Batch A',5,50000),
      ('${id(33)}','${id(31)}','2026-1001-L2','${id(20)}','${entryId}','Batch B',2,10000);
    insert into finance.budget_items(id,budget_id,system_id,public_ref,description,category,planned_ore,priority,reuse_status,status,created_by_member_id,updated_by_member_id)
      values ('${id(42)}','${id(21)}','${id(20)}','BI-S27-002','Test plug','material',60000,'P2','new','active','${lead}','${lead}');
    insert into finance.project_budgets(id,season_id,project_id,responsible_department_id,created_by_member_id,updated_by_member_id)
      select '${id(43)}',season_id,'${other}',responsible_department_id,'${lead}','${lead}' from finance.project_budgets;
    insert into finance.project_budget_entries(id,project_budget_id,budget_item_id,created_by_member_id)
      values ('${id(42)}','${id(43)}','${id(42)}','${lead}');
    insert into finance.project_budget_versions(id,project_budget_id,version_number,status,department_approved_by,department_approved_at,approved_by,approved_at,created_by_member_id)
      values ('${id(44)}','${id(43)}',1,'draft','${lead}',now(),'${lead}',now(),'${lead}');
    insert into finance.project_budget_version_entries(version_id,entry_id,system_id,description,category,planned_ore,ordinary_priority,reuse_status)
      values ('${id(44)}','${id(42)}','${id(20)}','Test plug','material',60000,'P2','new');
    update finance.project_budget_versions set status='approved' where id='${id(44)}';
    update finance.project_budgets set approved_version_id='${id(44)}' where project_id='${other}';
    insert into finance.purchases(id,season_id,requester_member_id,public_ref,status,buyer_name,supplier_name,payment_method,purchase_date,justification,document_kind)
      values ('${id(45)}','${id(3)}','${lead}','2026-1002','registered','Buyer','Vendor','invoice',now(),'Test plugs','invoice');
    insert into finance.purchase_lines(id,purchase_id,project_id,public_ref,system_id,budget_item_id,description,quantity,amount_ore) values
      ('${id(46)}','${id(45)}','${other}','2026-1002-L1','${id(20)}','${id(42)}','Batch C',6,60000);
    insert into finance.allocations(line_id,budget_item_id,public_ref,amount_ore)
      select id,budget_item_id,public_ref||'-A1',amount_ore from finance.purchase_lines;
  `);
}, 60000);
afterAll(async () => close?.());

const totals = async () =>
  (
    await db.query(`select planned_ore,complete,finance.item_registered_actual_ore(id) as actual,
  (select sum(amount_ore) from finance.allocations) as allocated from finance.effective_budget_entries order by id`)
  ).rows;

it("enforces one shared placement quantity across two projects with different approved lines", async () => {
  const before = await totals();
  const reserve = async (projectId: string, budgetId: string, approval: string, line: string) => {
    const read = () => supply("lead", projectId, first);
    const target = { entryId: budgetId, approval };
    const linked = await supply("lead", projectId, first, {
      ...target,
      action: "bind",
      expected: (await read()).editor!.version,
    });
    const change = { ...target, action: "allocate", lineId: line, quantity: 4, expected: linked.editor!.version };
    const unrelated = line === lineId ? id(46) : lineId;
    await expect(supply("lead", projectId, first, { ...change, lineId: unrelated })).rejects.toMatchObject({
      status: 409,
    });
    return () => supply("lead", projectId, first, change);
  };
  const a = await reserve(project, entryId, id(24), lineId);
  const b = await reserve(other, id(42), id(44), id(46));
  const result = await Promise.allSettled([a(), b()]);
  expect(result.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  expect(result.find((row) => row.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  expect(await supply("member", other, first)).toEqual({
    revisionId: id(16),
    label: "P1 · A · Connector",
    required: 6,
    unit: "pcs",
    committed: 4,
    received: 0,
    outstanding: 6,
    invalidated: false,
    editor: null,
  });
  for (const projectId of [project, other]) {
    let view = await supply("lead", projectId, first);
    const allocation = view.editor!.allocations[0];
    if (allocation) {
      await expect(
        supply("lead", projectId, first, { action: "unbind", expected: view.editor!.version }),
      ).rejects.toMatchObject({ status: 409 });
      view = await supply("lead", projectId, first, {
        action: "release",
        id: allocation.id,
        expected: view.editor!.version,
      });
    }
    await supply("lead", projectId, first, { action: "unbind", expected: view.editor!.version });
  }
  expect(await totals()).toEqual(before);
});

it("reserves registered quantities across builds under the current approval and never writes Finance totals", async () => {
  const get = (placement: string) => supply("lead", project, placement);
  const before = await totals();
  const snapshot = await get(first);
  expect(snapshot.editor!.entries).toEqual([{ id: entryId, label: "BI-S27-001 · Approved plug", approval: id(24) }]);
  expect(await supply("member", project, first)).toEqual({
    revisionId: id(16),
    label: "P1 · A · Connector",
    required: 6,
    unit: "pcs",
    committed: 0,
    received: 0,
    outstanding: 6,
    invalidated: false,
    editor: null,
  });
  const bind = { action: "bind", entryId, approval: id(24), expected: snapshot.editor!.version };
  await expect(supply("member", project, first, bind)).rejects.toMatchObject({ status: 403 });
  await expect(supply("lead", other, second)).rejects.toMatchObject({ status: 403 });
  await expect(
    supply("lead", other, first, { ...bind, expected: (await supply("lead", other, first)).editor!.version }),
  ).rejects.toMatchObject({ status: 409 });
  await db.query("update finance.project_budgets set approved_version_id=$1 where project_id=$2", [id(25), project]);
  await expect(supply("lead", project, first, bind)).rejects.toMatchObject({ status: 409 });
  const approval = id(25);
  const reserve = async (placement: string) => {
    const view = await supply("lead", project, placement, {
      ...bind,
      approval,
      expected: (await get(placement)).editor!.version,
    });
    const change = { action: "allocate", entryId, lineId, approval, quantity: 3, expected: view.editor!.version };
    return () => supply("lead", project, placement, change);
  };
  const a = await reserve(first),
    b = await reserve(second);
  const results = await Promise.allSettled([a(), b()]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const [winner, loser] = results[0].status === "fulfilled" ? [first, second] : [second, first];
  const change = {
    action: "allocate",
    entryId,
    approval,
    lineId,
    quantity: 1,
    expected: (await get(loser)).editor!.version,
  };
  expect((await supply("lead", project, loser, change)).committed).toBe(1);
  // Three of the five units are reserved on one build and one on the other.
  // A partial receipt must survive adding the last available unit in place.
  const reserved = (await get(winner)).editor!;
  const allocation = reserved.allocations[0];
  const partial = await supply("lead", project, winner, {
    action: "receive", id: allocation.id, quantity: 1, receiptId: id(70), expected: reserved.version,
  });
  const increase = { ...change, expected: partial.editor!.version };
  await expect(supply("lead", project, winner, { ...increase, quantity: 2 })).rejects.toMatchObject({ status: 409 });
  const increased = await supply("lead", project, winner, increase);
  expect(increased.editor!.allocations).toEqual([{ ...partial.editor!.allocations[0], quantity: 4 }]);
  expect(increased.editor!.allocations[0]).toMatchObject({ id: allocation.id, receipts: [{ id: id(70), quantity: 1 }] });
  expect((await get(loser)).editor!.lines.find(l => l.id === lineId)?.available).toBe(0);
  await expect(supply("lead", project, winner, increase)).rejects.toMatchObject({ status: 409 });
  const batch = { ...change, lineId: id(33), quantity: 2, expected: increased.editor!.version };
  await expect(supply("lead", project, winner, { ...batch, quantity: -1 })).rejects.toMatchObject({ status: 400 });
  expect((await supply("lead", project, winner, batch)).committed).toBe(6);
  expect((await supply("member", other, first)).committed).toBe((await get(first)).committed);
  expect(await totals()).toEqual(before);
  await db.query("update finance.purchase_lines set description='Renamed line' where id=$1", [lineId]);
  const refreshed = await get(winner);
  expect(refreshed.editor!.lines.find((l) => l.id === lineId)?.label).toContain("Renamed line");
  expect(refreshed.editor!.allocations.find((a) => a.lineId === lineId)).toMatchObject({ quantity: 4, valid: true });
  // A changed design must allow the buyer to return just the unreceived balance.
  await db.query("update project_management.bom_placements set unit='sets' where id=$1", [winner]);
  const settle = { action: "release_remaining", id: allocation.id, expected: (await get(winner)).editor!.version };
  await expect(supply("member", project, winner, settle)).rejects.toMatchObject({ status: 403 });
  const settled = await supply("lead", project, winner, settle);
  expect(settled.editor!.allocations.find(a => a.id === allocation.id)).toMatchObject({
    quantity: 1, valid: false, receipts: [{ id: id(70), quantity: 1 }],
  });
  await expect(supply("lead", project, winner, settle)).rejects.toMatchObject({ status: 409 });
  const reallocate = { ...change, quantity: 3, expected: (await get(loser)).editor!.version };
  const attempts = await Promise.allSettled([1, 2].map(() => supply("lead", project, loser, reallocate)));
  expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
  await db.query("update project_management.bom_placements set unit='pcs' where id=$1", [winner]);
  expect((await get(winner)).editor!.lines.find(l => l.id === lineId)?.available).toBe(0);
  expect((await get(winner)).committed).toBe(3);
  await db.query(
    "update finance.purchases set status='voided',void_reason='Wrong parts',voided_at=now(),voided_by_member_id=$1 where id=$2",
    [lead, id(31)],
  );
  expect((await get(winner)).committed).toBe(0);
  await expect(
    supply("lead", project, loser, { ...batch, expected: (await get(loser)).editor!.version }),
  ).rejects.toMatchObject({ status: 409 });
});

it("counts split deliveries once across projects, independent of payment, and keeps invalidated history", async () => {
  const placement = id(51),
    donatedProject = id(52);
  await exec(`
    insert into project_management.projects(id,season,name,category,departments,lead_ids) values
      ('${donatedProject}','S27','Donations','production',array['Electronics'],array['${lead}'::uuid]);
    insert into project_management.bom_placements(id,season_code,build_id,subsystem_id,revision_id,quantity,unit)
      select '${placement}',season_code,build_id,subsystem_id,revision_id,6,'pcs' from project_management.bom_placements where id='${first}';
    insert into project_management.bom_project_links(season_code,project_id,placement_id) values
      ('S27','${donatedProject}','${placement}'),('S27','${other}','${placement}');
    insert into finance.invoice_obligations(purchase_id,paid,paid_on,paid_by_member_id,due_date)
      values ('${id(45)}',true,current_date,'${lead}',current_date+7);
    insert into finance.project_budget_completion(entry_id,complete,updated_by_member_id)
      values ('${id(42)}',true,'${lead}');
  `);
  const before = await totals();
  const donated = (change?: unknown) => supply("lead", donatedProject, placement, change);
  const buy = (change?: unknown) => supply("lead", other, placement, change);
  const initial = await donated();
  expect(initial.editor!.entries).toEqual([]);
  const sponsored = await donated({ action: "sponsor", quantity: 2, expected: initial.editor!.version });
  expect(sponsored).toMatchObject({ committed: 2, received: 0, outstanding: 6, editor: { binding: null } });
  const detach = () => db.query("delete from project_management.bom_project_links where project_id=$1 and placement_id=$2",
    [donatedProject, placement]);
  await expect(detach()).rejects.toMatchObject({ code: "23503" });
  const donation = {
    action: "receive",
    id: sponsored.editor!.allocations[0].id,
    receiptId: id(60),
    quantity: 2,
    expected: sponsored.editor!.version,
  };
  await expect(supply("member", donatedProject, placement, donation)).rejects.toMatchObject({ status: 403 });
  await expect(donated({ ...donation, quantity: -1 })).rejects.toMatchObject({ status: 400 });
  await expect(donated({ ...donation, quantity: 3 })).rejects.toMatchObject({ status: 400 });
  const retries = await Promise.all([donated(donation), donated(donation)]);
  for (const v of retries) expect(v).toMatchObject({ received: 2, outstanding: 4 });
  await expect(donated({ ...donation, quantity: 1 })).rejects.toMatchObject({ status: 409 });
  const target = { entryId: id(42), approval: id(44) };
  const linked = await buy({ action: "bind", ...target, expected: (await buy()).editor!.version });
  const purchased = await buy({
    action: "allocate",
    ...target,
    lineId: id(46),
    quantity: 4,
    expected: linked.editor!.version,
  });
  const delivery = {
    action: "receive",
    id: purchased.editor!.allocations[0].id,
    receiptId: id(61),
    quantity: 2,
    expected: purchased.editor!.version,
  };
  await expect(buy({ ...delivery, receiptId: id(60) })).rejects.toMatchObject({ status: 409 });
  const partial = await buy(delivery);
  const next = { ...delivery, receiptId: id(62), quantity: 1, expected: partial.editor!.version };
  await expect(buy({ ...next, quantity: 3 })).rejects.toMatchObject({ status: 400 });
  await buy(next);
  expect(await buy(delivery)).toMatchObject({ received: 5, outstanding: 1 });
  expect(await supply("member", donatedProject, placement)).toEqual({
    revisionId: id(16),
    label: "P1 · A · Connector",
    required: 6,
    unit: "pcs",
    committed: 6,
    received: 5,
    outstanding: 1,
    invalidated: false,
    editor: null,
  });
  await expect(
    buy({ action: "release", id: delivery.id, expected: (await buy()).editor!.version }),
  ).rejects.toMatchObject({ status: 409 });
  expect(await totals()).toEqual(before);
  expect((await db.query("select paid from finance.invoice_obligations")).rows).toEqual([{ paid: true }]);
  const stock = async () =>
    (await db.query("select id,revision_id,quantity::int from project_management.bom_stock_receipts where placement_id=$1 order by id", [placement])).rows;
  expect(await stock()).toEqual([2, 2, 1].map((quantity, n) => ({ id: id(60 + n), revision_id: id(16), quantity })));
  await db.query(
    "update finance.purchases set status='voided',void_reason='Wrong parts',voided_at=now(),voided_by_member_id=$1 where id=$2",
    [lead, id(45)],
  );
  await detach();
  await expect(donated()).rejects.toMatchObject({ status: 403 });
  expect(await stock()).toEqual([{ id: id(60), revision_id: id(16), quantity: 2 }]);
  await db.query("insert into project_management.bom_project_links(season_code,project_id,placement_id) values ('S27',$1,$2)",
    [donatedProject, placement]);
  const voided = await buy();
  expect(voided).toMatchObject({ invalidated: true, committed: 2, received: 2, outstanding: 4 });
  expect(voided.editor!.allocations[0].receipts.map((r) => r.quantity)).toEqual([2, 1]);
  await expect(buy({ ...next, receiptId: id(63), expected: voided.editor!.version })).rejects.toMatchObject({
    status: 409,
  });
  expect(await stock()).toEqual([{ id: id(60), revision_id: id(16), quantity: 2 }]);
  await db.query("update project_management.bom_placements set unit='sets' where id=$1", [placement]);
  expect(await stock()).toEqual([]);
  await expect(donated({ action: "sponsor", quantity: 1, expected: retries[0].editor!.version }))
    .rejects.toMatchObject({ status: 409 });
  expect((await db.query(`select count(*)::int as count from project_management.bom_receipts r
    join project_management.bom_supply a on a.id=r.allocation_id where a.placement_id=$1`, [placement])).rows).toEqual([{ count: 3 }]);
});

it("accepts a sponsored receipt once and serializes competing withdrawals under the engineering lock", async () => {
  const buildId = id(70), placementId = id(71), receiptId = id(72);
  await exec(`
    insert into project_management.bom_builds values ('${buildId}','S27','Stock car');
    insert into project_management.bom_revisions values ('${id(73)}','S27','part','HUB','A','Hub','make',null);
    insert into project_management.bom_placements(id,season_code,build_id,subsystem_id,revision_id,quantity,unit)
      select '${placementId}',season_code,'${buildId}',subsystem_id,'${id(73)}',1,'pcs'
      from project_management.bom_placements where id='${first}';
    insert into project_management.bom_placements(id,season_code,build_id,subsystem_id,revision_id,quantity,unit)
      select '${id(85)}',season_code,'${buildId}',subsystem_id,revision_id,1,'pcs'
      from project_management.bom_placements where id='${first}';
    insert into project_management.vehicle_subsystem_responsibilities(subsystem_id,season_code,member_id)
      select subsystem_id,'S27','${lead}' from project_management.bom_placements where id='${placementId}';
    insert into project_management.bom_project_links(season_code,project_id,placement_id)
      values ('S27','${project}','${placementId}');
    insert into project_management.bom_supply(id,season_code,project_id,placement_id,quantity,unit,revision_id)
      values ('${id(74)}','S27','${project}','${placementId}',5,'pcs','${id(73)}');
    insert into project_management.bom_receipts(id,allocation_id,quantity,recorded_by,received_at)
      values ('${receiptId}','${id(74)}',5,'${lead}','2026-01-01T00:00:00Z');
  `);
  const before = await totals();
  const base = { season: "S27", expectedVersion: 0, placementId, buildId, at: "2026-01-01T12:00:00.000Z" };
  const accept = { ...base, action: "accept", id: id(75), expectedCount: 0, receiptId, location: "Shelf A", quantity: 999 };
  expect((await inventory("member", buildId)).pending).toEqual([]);
  await expect(inventory("member", buildId, accept)).rejects.toMatchObject({ status: 403 });
  await expect(inventory("lead", buildId, { ...accept, placementId: first })).rejects.toMatchObject({ status: 409 });
  const save = (input: unknown) => inventory("lead", buildId, input);
  const accepted = await save(accept);
  expect(accepted.movements).toMatchObject([{ id: id(75), quantity: 5, receiptId }]);
  expect(accepted.pending).toEqual([]);
  await expect(save({ ...accept, id: id(76), expectedCount: 1 })).rejects.toMatchObject({ status: 409 });
  const consume = { ...base, action: "consume", expectedCount: 1, batchId: id(75), quantity: 3 };
  const results = await Promise.allSettled([save({ ...consume, id: id(77) }), save({ ...consume, id: id(78) })]);
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find(r => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  await expect(save({ ...consume, id: id(79), expectedCount: 2, quantity: 3 })).rejects.toMatchObject({ status: 400 });
  const register = { ...base, action: "register", batchId: id(75), id: id(80), expectedCount: 2, serial: "H1" };
  await save(register);
  await expect(save({ ...register, expectedCount: 3, id: id(81), serial: "h1" })).rejects.toMatchObject({ status: 400 });
  await save({ ...register, expectedCount: 3, id: id(81), serial: "H2" });
  const install = { ...base, action: "install", componentId: id(80), id: id(82), expectedCount: 4 };
  await expect(save({ ...install, at: "2026-02-30T12:00:00.000Z" })).rejects.toMatchObject({ status: 400 });
  await expect(save({ ...install, at: "2025-12-30T12:00:00.000Z" })).rejects.toMatchObject({ status: 400 });
  await expect(save({ ...install, placementId: id(85) })).rejects.toMatchObject({
    status: 400, message: "Choose a placement with the same revision and unit.",
  });
  await save(install);
  const swap = { ...install, id: id(83), expectedCount: 5, at: "2026-01-02T12:00:00.000Z" };
  await expect(save({ ...swap, componentId: id(81) })).rejects.toMatchObject({ status: 400 });
  await save({ ...swap, action: "remove" });
  await save({ ...swap, id: id(84), expectedCount: 6, componentId: id(81) });
  const { movements } = await inventory("lead", buildId);
  expect(movements[0]).toMatchObject({ subsystemId: expect.any(String), subsystemName: expect.any(String) });
  expect(stockState(movements, base.at).components.map(c => c.placementId)).toEqual([placementId, null]);
  expect(stockState(movements).components.map(c => c.placementId)).toEqual([null, placementId]);
  expect(await totals()).toEqual(before);
});

it("serializes run corrections, preserves the fitted set and protects follow-ups independently of resolution", async () => {
  const buildId = id(100), placementId = id(101), taskId = id(102), privateProject = id(103);
  await db.query(`insert into project_management.department_members(department_id,member_id,access_level,is_lead)
    select id,$1,'member',false from project_management.departments where name='Management' and season='S27'
    on conflict(department_id,member_id) do update set access_level='member',is_lead=false`, [lead]);
  await db.query("insert into project_management.bom_builds values ($1,'S27','Run car')", [buildId]);
  await db.query(`insert into project_management.bom_placements(id,season_code,build_id,subsystem_id,revision_id,quantity,unit)
    select $1,season_code,$2,subsystem_id,revision_id,1,'pcs' from project_management.bom_placements where id=$3`,
    [placementId, buildId, first]);
  await db.query(`insert into project_management.projects(id,season,name,category,departments,lead_ids)
    values ($1,'S27','Testing','production',array['Management'],array[$2::uuid])`, [privateProject, lead]);
  await db.query(`insert into project_management.tasks(id,season,title,category,project_id,deadline,status,priority,kind)
    values($1,'S27','Workshop review','production',$2,'2027-01-15','todo','normal','milestone')`, [id(104), privateProject]);
  await db.query(`insert into project_management.tasks(id,season,title,category,project_id,milestone_id,deadline,status,priority,kind)
    values($1,'S27','Restricted inspection','production',$2,$3,'2027-01-12','todo','normal','task')`,
    [taskId, privateProject, id(104)]);
  const at = "2026-01-01T12:00:00.000Z", swap = "2026-01-02T12:00:00.000Z";
  const base = { buildId, season: "S27", expectedVersion: 0 };
  const move = (count: number, details: object) => inventory("lead", buildId,
    { ...base, placementId, at, id: id(110 + count), expectedCount: count, ...details });
  await move(0, { action: "add", quantity: 2, location: "Pit" });
  await move(1, { action: "register", batchId: id(110), serial: "Run H1" });
  await move(2, { action: "register", batchId: id(110), serial: "Run H2" });
  await move(3, { action: "install", componentId: id(111) });
  const save = (details: object) => testing("lead", buildId, { ...base, expectedStock: 6, ...details });
  const record = { action: "record", id: id(120), expectedCount: 0, expectedStock: 4, at, km: 12,
    setup: "Dry", result: "Stopped", feedback: "Vibration", fitted: [id(112)] };
  expect((await save(record)).runs[0]).toMatchObject({ fitted: [id(111)], metres: 12000 });
  await expect(save(record)).rejects.toMatchObject({ status: 409 });
  await expect(move(4, { action: "remove", componentId: id(111) })).rejects.toMatchObject({ status: 400 });
  await move(4, { action: "remove", componentId: id(111), at: swap });
  await move(5, { action: "install", componentId: id(112), at: swap });
  const secondRun = { ...record, id: id(121), km: 5, at: swap, expectedCount: 1 };
  await expect(save(secondRun)).rejects.toMatchObject({ status: 409 });
  const both = await save({ ...secondRun, expectedStock: 6 });
  expect(both.components.map(c => c.metres)).toEqual([12000, 5000]);
  const change = { action: "correct", runId: id(120), expectedCount: 2, km: 10 };
  const attempts = await Promise.allSettled([save({ ...change, id: id(122) }), save({ ...change, id: id(123) })]);
  expect(attempts.filter(a => a.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find(a => a.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const report = { action: "report", runId: id(120), expectedCount: 3, id: id(124), componentId: id(111),
    description: "Check bearing", taskId, taskRevision: 1 };
  await expect(save({ ...report, componentId: id(112) })).rejects.toMatchObject({ status: 409 });
  await expect(save({ ...report, taskId: id(104) })).rejects.toMatchObject({ status: 409 });
  await expect(save({ ...report, taskRevision: 0 })).rejects.toMatchObject({ status: 409 });
  expect((await save(report)).issues[0]).toMatchObject({ taskId, resolved: false });
  await db.query("update project_management.tasks set status='done',completed_at=now() where id=$1", [taskId]);
  const restricted = await testing("member", buildId);
  expect(restricted.issues[0]).toMatchObject({ taskId: null, resolved: false });
  expect(JSON.stringify(restricted)).not.toContain(taskId);
  expect(JSON.stringify(restricted)).not.toContain("Restricted inspection");
  const resolve = { ...base, action: "resolve", issueId: id(124), id: id(125), expectedCount: 4, expectedStock: 6 };
  await expect(testing("member", buildId, resolve)).rejects.toMatchObject({ status: 403 });
  await save(resolve);
  const latest = await testing("lead", buildId);
  expect(latest.issues[0]).toMatchObject({ resolved: true, taskId });
  expect(latest.components.map(c => c.metres)).toEqual([10000, 5000]);
  expect(latest.runs.map(r => r.fitted)).toEqual([[id(112)], [id(111)]]);
});
