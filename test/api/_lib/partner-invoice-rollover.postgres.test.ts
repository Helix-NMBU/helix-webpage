import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresTestPool } from "./postgres-test-pool.js";

const url = process.env.FINANCE_TEST_POSTGRES_URL;
const database = `helix_rollover_${randomUUID().replaceAll("-", "")}`;
const lead = randomUUID(), successor = randomUUID(), deal = randomUUID(), contribution = randomUUID();
const run = "select partner_deals.materialize_invoices_on($1::date) as result";

describe.skipIf(!url)("partner invoice rollover on PostgreSQL", () => {
  let admin: pg.Client, pool: pg.Pool, close: () => Promise<void>;

  beforeAll(async () => {
    const connection = new URL(url!);
    if (!["127.0.0.1", "localhost", "[::1]"].includes(connection.hostname) || connection.pathname !== "/postgres") {
      throw new Error("Requires a loopback PostgreSQL maintenance connection.");
    }
    admin = new pg.Client({ connectionString: connection.href });
    await admin.connect();
    await admin.query(`create database ${database}`);
    connection.pathname = `/${database}`;
    ({ pool, close } = createPostgresTestPool({ connectionString: connection.href, max: 3 }));
    await pool.query(`
      create schema neon_auth;
      create table neon_auth."user"(id uuid primary key, name text, email text, "emailVerified" boolean, banned boolean);
      create table neon_auth.account(id uuid primary key default gen_random_uuid(), "accountId" text,
        "providerId" text, "userId" uuid references neon_auth."user"(id), "createdAt" timestamptz default now(), "idToken" text);
    `);
    const directory = new URL("../../../db/migrations/", import.meta.url);
    for (const file of readdirSync(directory).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort()) {
      await pool.query(readFileSync(new URL(file, directory), "utf8"));
    }
    await pool.query(`
      insert into neon_auth."user" values ('${lead}', 'Lead', 'rollover-fixture@helixnmbu.no', true, false);
      insert into neon_auth.account ("accountId", "providerId", "userId") values ('lead', 'google', '${lead}');
      insert into identity.members(id,auth_user_id,google_sub,email,full_name)
        values ('${lead}', '${lead}', 'lead', 'rollover-fixture@helixnmbu.no', 'Lead');
      insert into neon_auth."user" values ('${successor}', 'Next lead', 'successor-fixture@helixnmbu.no', true, false);
      insert into neon_auth.account ("accountId", "providerId", "userId") values ('next', 'google', '${successor}');
      insert into identity.members(id,auth_user_id,google_sub,email,full_name)
        values ('${successor}', '${successor}', 'next', 'successor-fixture@helixnmbu.no', 'Next lead');
      insert into finance.seasons(code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values
        ('S27','S27','2026-08-01','2027-07-31','active','${lead}','${lead}'),
        ('S28','S28','2027-08-01','2028-07-31','planning','${lead}','${lead}');
      insert into finance.settings(setting_key,setting_value,description,updated_by_member_id)
        values ('current_season','"S27"','Current season','${lead}');
      insert into partner.organizations(id,name) values ('${deal}','Rollover partner');
      insert into partner_deals.space_access(member_id,pipeline,agreements) values ('${lead}',true,true);
      insert into project_management.department_members(department_id,member_id,access_level)
        select id,'${lead}','lead' from project_management.departments
        where season='S27' and name in ('Finance','Business & Marketing');
      insert into partner_deals.deals(id,organization_id,title,stage,created_by_member_id,updated_by_member_id)
        values ('${deal}','${deal}','Two seasons','proposal','${lead}','${lead}');
      insert into partner_deals.deliverables(deal_id,title) values ('${deal}','Publish logo');
      insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date)
        select '${deal}',id,'cash',25000,'2026-11-01' from finance.seasons where code='S27';
      insert into partner_deals.contributions(id,deal_id,season_id,kind,amount_ore,invoice_date)
        select '${contribution}','${deal}',id,'cash',50000,'2027-11-01' from finance.seasons where code='S28';
    `);
  }, 60_000);

  afterAll(async () => {
    try {
      await close?.();
      await admin?.query(`drop database if exists ${database}`);
    } finally { await admin?.end(); }
  });

  it("does not promote a deliverable owner when Marketing has no project lead", async () => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(`update project_management.department_members dm set access_level='member'
        from project_management.departments d where d.id=dm.department_id
        and d.season='S27' and d.name='Business & Marketing'`);
      await client.query("update partner_deals.deliverables set owner_member_id=$1 where deal_id=$2", [lead, deal]);
      await expect(client.query("select partner_deals.confirm_won($1,'lead','rollover-fixture@helixnmbu.no',$2,0)",
        [lead, deal])).rejects.toThrow("deal_marketing_lead_missing");
    } finally {
      await client.query("rollback");
      client.release();
    }
    expect((await pool.query("select stage from partner_deals.deals where id=$1", [deal])).rows[0].stage).toBe("proposal");
    expect((await pool.query("select 1 from partner_deals.funding_links")).rowCount).toBe(0);
  });

  it.each([true, false])("routes amended deliverables with a signed-in Marketing lead = %s", async (signedIn) => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const pending = randomUUID();
      await client.query(`insert into identity.members(id,email,full_name,verified_at)
        values ($1,'pending-lead@helixnmbu.no','Pending lead',null)`, [pending]);
      await client.query(`insert into project_management.department_members(department_id,member_id,access_level)
        select id,$1,'lead' from project_management.departments where season='S27' and name in ('Business & Marketing','Finance')`, [pending]);
      if (!signedIn) {
        await client.query(`update project_management.department_members dm set access_level='member'
          from project_management.departments d where d.id=dm.department_id and dm.member_id=$1
          and d.season='S27' and d.name='Business & Marketing'`, [lead]);
      }
      const amended = randomUUID();
      await client.query("insert into partner.organizations(id,name) values ($1,'Amended partner')", [amended]);
      await client.query(`insert into partner_deals.deals(id,organization_id,title,stage,won_at,won_by_member_id,created_by_member_id,updated_by_member_id)
        values ($1,$1,'New terms','won',now(),$2,$2,$2)`, [amended, lead]);
      const season = (await client.query("select id from finance.seasons where code='S27'")).rows[0].id;
      const terms = {
        title: "New terms", contactName: "", contactEmail: "", startsOn: null, endsOn: null, agreementLink: "",
        cashChanges: [], inKindChanges: [], deliverableChanges: [],
        newCash: [{ id: randomUUID(), seasonId: season, amountOre: "32000", invoiceDate: "2027-03-01" }],
        newDeliverables: [{ id: randomUUID(), title: "Sponsor event", description: "", dueDate: "2027-04-01" }],
      };
      const { rows } = await client.query(`select partner_deals.record_agreement_change(
        $1,'lead','rollover-fixture@helixnmbu.no',$2,0,'amendment','New agreement',$3) as id`, [lead, amended, terms]);
      await client.query(`select partner_deals.resolve_agreement_change(
        $1,'lead','rollover-fixture@helixnmbu.no',$2,'Reviewed',false)`, [lead, rows[0].id]);
      const tasks = await client.query(`select l.kind, p.lead_ids from partner_deals.task_links l
        join project_management.tasks t on t.id=l.task_id
        join project_management.projects p on p.id=t.project_id where l.deal_id=$1 order by l.kind`, [amended]);
      expect(tasks.rows).toEqual([{ kind: "invoice", lead_ids: [lead] }, { kind: "marketing", lead_ids: [signedIn ? lead : pending] }]);
    } finally {
      await client.query("rollback");
      client.release();
    }
  });

  it("waits for the season and lead, then commits one invoice across rollback, concurrent catch-up and retry", async () => {
    const confirm = () => pool.query("select partner_deals.confirm_won($1,'lead','rollover-fixture@helixnmbu.no',$2,0)", [lead, deal]);
    await confirm();
    await confirm();
    const originalTasks = async () => (await pool.query(`
      select l.kind, t.id, p.lead_ids from partner_deals.task_links l
      join project_management.tasks t on t.id=l.task_id
      join project_management.projects p on p.id=t.project_id
      where l.deal_id=$1 and t.season='S27' order by l.kind`, [deal])).rows;
    const original = await originalTasks();
    expect(original).toMatchObject([{ kind: "invoice", lead_ids: [lead] }, { kind: "marketing", lead_ids: [signedIn ? lead : pending] }]);
    expect((await pool.query("select l.contribution_id from partner_deals.funding_links l join partner_deals.contributions c on c.id=l.contribution_id where c.deal_id=$1", [deal])).rows).toHaveLength(2);

    const result = async (day: string) => (await pool.query(run, [day])).rows[0].result;
    expect(await result("2027-07-31")).toMatchObject({ created: 0, failed: 0 });
    await pool.query(`
      update finance.seasons set status='closed' where code='S27';
      update finance.seasons set status='active' where code='S28';
      update finance.settings set setting_value='"S28"' where setting_key='current_season';
      insert into project_management.departments(id,season,name) values (gen_random_uuid(),'S28','Finance');
    `);
    await expect(result("2027-08-01")).rejects.toThrow("deal_invoice_finance_lead_missing");
    await pool.query(`insert into project_management.department_members(department_id,member_id,access_level)
      select id,$1,'lead' from project_management.departments where season='S28' and name='Finance'`, [successor]);

    const first = await pool.connect();
    const second = await pool.connect();
    try {
      await first.query("begin");
      expect((await first.query(run, ["2027-08-02"])).rows[0].result).toMatchObject({ created: 1, failed: 0 });
      await first.query("rollback");
      await first.query("begin");
      expect((await first.query(run, ["2027-08-03"])).rows[0].result).toMatchObject({ created: 1, failed: 0 });
      const { pid } = (await second.query("select pg_backend_pid() as pid")).rows[0];
      const concurrent = second.query(run, ["2027-08-03"]);
      // Confirm overlap before committing so a sequential retry cannot pass as a race.
      await expect.poll(async () => (await pool.query(
        "select cardinality(pg_blocking_pids($1)) as blockers", [pid],
      )).rows[0].blockers).toBe(1);
      await first.query("commit");
      expect((await concurrent).rows[0].result).toMatchObject({ created: 0, failed: 0 });
    } finally {
      if (first.getTransactionStatus() !== "I") await first.query("rollback");
      first.release();
      second.release();
    }
    expect(await result("2027-08-04")).toMatchObject({ created: 0, failed: 0 });
    expect(await originalTasks()).toEqual(original);
    const invoices = await pool.query(`select t.season, t.deadline::text, t.description, p.lead_ids from project_management.tasks t
      join project_management.projects p on p.id=t.project_id
      join partner_deals.task_links l on l.task_id=t.id where l.contribution_id=$1 and l.kind='invoice'`, [contribution]);
    // The legacy forecast date must not become a deadline when Finance gets the task.
    expect(invoices.rows).toEqual([{ season: "S28", lead_ids: [successor], deadline: null, description: expect.stringContaining("500.00 NOK") }]);
  });
});
