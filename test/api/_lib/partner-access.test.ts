import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPartnerAccessHandler } from "../../../api/_lib/partner-access.js";
import { createPartnerServices } from "../../../api/_lib/partner-service.js";
import { createSponsorAccess } from "../../../api/_lib/sponsor-access.js";
import type { PartnerAccount } from "../../../src/features/PartnerAccess/types.js";

const user = (number: number) => `10000000-0000-4000-8000-00000000000${number}`;
const ADMIN = user(1), DEVELOPER = user(2), MEMBER = user(3), CONTACT = user(4), SECOND = user(5);
const PROSPECT = "20000000-0000-4000-8000-000000000001";
let db: PGlite;
// Production requests are autocommit. Recover the test transaction after an expected SQL error.
const database = { async query<T>(sql: string, params?: unknown[]) {
  await db.exec("savepoint request");
  try {
    const result = await db.query<T>(sql, params);
    await db.exec("release savepoint request");
    return { rows: result.rows };
  } catch (error) {
    await db.exec("rollback to savepoint request; release savepoint request");
    throw error;
  }
} };
const portal = createPartnerServices({ db: database, storage: () => ({ presign: async () => "" }) });

async function call(body?: unknown, token = ADMIN, method = body ? "POST" : "GET") {
  const access = createSponsorAccess({ db: database, verifySession: async userId => ({ userId }) });
  let status = 0, data: unknown;
  const res = { setHeader() {}, status(code: number) { status = code; return this; }, json(value: unknown) { data = value; return this; } };
  await createPartnerAccessHandler({ db: database, access })({ method, headers: { authorization: `Bearer ${token}` }, body } as VercelRequest, res as unknown as VercelResponse);
  return { status, data: data as { partners: PartnerAccount[]; savedId?: string; error?: string } };
}
const day = async (offset: number) => (await db.query<{ day: string }>("select ((now() at time zone 'Europe/Oslo')::date + $1::integer)::text as day", [offset])).rows[0].day;
async function agreement(changes: Record<string, unknown> = {}) {
  return { operation: "partner", active: true, tier: "gold", startsOn: await day(-1), endsOn: await day(1), ...changes };
}
async function addPartner(changes: Record<string, unknown> = {}) {
  const result = await call(await agreement({ name: "Example Engineering", ...changes }));
  expect(result).toMatchObject({ status: 200 });
  return result.data.partners.find(item => item.id === result.data.savedId)!;
}
async function addContact(partner: PartnerAccount, email = "contact@example.test") {
  const result = await call({ operation: "contact", partnerId: partner.id, expectedRevision: partner.revision, name: "Kim", email, active: true });
  expect(result).toMatchObject({ status: 200 });
  return result.data.partners.find(item => item.id === partner.id)!;
}
const entitlements = async (userId = CONTACT) => (await portal.session(userId)).organizations.map(item => item.entitlements);
const mayRequestCode = async (email = "contact@example.test") => (await db.query<{ allowed: boolean }>("select partner.can_request_otp($1) as allowed", [email])).rows[0].allowed;

describe("partner access administration", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      create role authenticated; create role anon;
      create schema neon_auth;
      create table neon_auth."user" (id uuid primary key, name text not null, email text not null, "emailVerified" boolean not null, banned boolean);
      insert into neon_auth."user" values
        ('${ADMIN}', 'Admin', 'admin@helixnmbu.no', true, false), ('${DEVELOPER}', 'Developer', 'developer@helixnmbu.no', true, false),
        ('${MEMBER}', 'Member', 'member@helixnmbu.no', true, false),
        ('${CONTACT}', 'Kim', 'contact@example.test', true, false), ('${SECOND}', 'Sam', 'second@example.test', true, false);
    `);
    for (const name of ["003_sponsor_portal.sql", "004_partner_portal.sql", "004_sponsor_requests.sql", "008_partner_agreement_terms.sql", "009_partner_engagement_requests.sql"]) {
      await db.exec(readFileSync(new URL(`../../../db/migrations/${name}`, import.meta.url), "utf8"));
    }
    // A partner approved with SQL before this migration keeps its access.
    await db.exec(`
      insert into partner.organizations (name, active, agreement_tier) values ('Earlier partner', true, 'silver');
      insert into partner.memberships (organization_id, invited_email, status, approved_at)
        select id, 'second@example.test', 'active', now() from partner.organizations;
      insert into partner.organizations (id, name) values ('${PROSPECT}', 'Quiet Prospect');
      insert into sponsor.staff (email, role) values ('admin@helixnmbu.no', 'admin'), ('developer@helixnmbu.no', 'developer');
    `);
    await db.exec(readFileSync(new URL("../../../db/migrations/115_partner_access.sql", import.meta.url), "utf8"));
  });
  beforeEach(async () => { await db.exec("begin"); });
  afterEach(async () => { await db.exec("rollback"); });
  afterAll(async () => { await db?.close(); });

  it("denies members, developers, partner contacts and revoked administrators, including direct writes", async () => {
    const partner = await addContact(await addPartner());
    for (const token of [MEMBER, DEVELOPER, CONTACT]) {
      expect((await call(undefined, token)).status).toBe(403);
      expect((await call(await agreement({ id: partner.id, expectedRevision: partner.revision }), token)).status).toBe(403);
      await expect(database.query("select partner.save_access_contact($1, $2, $3, null, '', 'x@example.test', true)", [token, partner.id, partner.revision])).rejects.toThrow("Administrator access");
    }
    await db.exec("update sponsor.staff set active = false where role = 'admin'");
    expect((await call()).status).toBe(403);
    await expect(database.query("select partner.lock_access_administrator($1)", [ADMIN])).rejects.toThrow("Administrator access");
  });

  it("gives a new contact the pages in the tier and leaves other partners alone", async () => {
    expect(await mayRequestCode()).toBe(false);
    const partner = await addContact(await addPartner({ tier: "bronze" }));
    expect(partner).toMatchObject({ name: "Example Engineering", state: "active", tier: "bronze", contacts: [{ name: "Kim", email: "contact@example.test", active: true, expiresAt: null }] });
    expect(await mayRequestCode()).toBe(true);
    expect(await entitlements()).toEqual([{ directory: false, requests: true }]);
    expect((await call(await agreement({ id: partner.id, expectedRevision: partner.revision }))).status).toBe(200);
    expect(await entitlements()).toEqual([{ directory: true, requests: true }]);
    expect(await entitlements(SECOND)).toEqual([{ directory: true, requests: true }]);
  });

  it("applies the agreement dates to every contact and includes both days", async () => {
    let partner = await addContact(await addContact(await addPartner()), "second@example.test");
    const change = async (startsOn: number, endsOn: number) => {
      const result = await call(await agreement({ id: partner.id, expectedRevision: partner.revision, startsOn: await day(startsOn), endsOn: await day(endsOn) }));
      partner = result.data.partners.find(item => item.id === partner.id)!;
      return partner.state;
    };
    expect(await change(0, 0)).toBe("active");
    expect(await entitlements()).toHaveLength(1);
    expect(await change(-5, -1)).toBe("ended");
    await expect(portal.session(CONTACT)).rejects.toMatchObject({ status: 403 });
    expect(await mayRequestCode()).toBe(false);
    expect(await entitlements(SECOND)).toHaveLength(1); // Only the earlier partner remains.
    expect(await change(1, 5)).toBe("scheduled");
    await expect(portal.session(CONTACT)).rejects.toMatchObject({ status: 403 });
  });

  it("removes access for the whole partner or one contact, and restores it", async () => {
    let partner = await addContact(await addPartner());
    const save = async (body: Record<string, unknown>) => {
      const result = await call({ expectedRevision: partner.revision, ...body });
      expect(result.status).toBe(200);
      partner = result.data.partners.find(item => item.id === partner.id)!;
    };
    await save(await agreement({ id: partner.id, active: false }));
    expect(partner.state).toBe("off");
    await expect(portal.session(CONTACT)).rejects.toMatchObject({ status: 403 });
    await save(await agreement({ id: partner.id }));
    expect(await entitlements()).toHaveLength(1);

    const contact = { operation: "contact", partnerId: partner.id, id: partner.contacts[0].id, name: "Kim", email: "contact@example.test" };
    await save({ ...contact, active: false });
    expect(partner.contacts[0].active).toBe(false);
    await expect(portal.session(CONTACT)).rejects.toMatchObject({ status: 403 });
    await db.query("update partner.memberships set expires_at = now() - interval '1 day' where id = $1", [contact.id]);
    await save({ ...contact, active: true });
    expect(partner.contacts[0]).toMatchObject({ active: true, expiresAt: null });
    expect(await entitlements()).toHaveLength(1);
  });

  it("moves access to a changed email instead of keeping the old account", async () => {
    const partner = await addContact(await addPartner());
    await db.query("update partner.memberships set auth_user_id = $1 where id = $2", [CONTACT, partner.contacts[0].id]);
    await db.exec("update partner.memberships set status = 'revoked', revoked_at = now() where invited_email = 'second@example.test'");
    expect((await call({ operation: "contact", partnerId: partner.id, id: partner.contacts[0].id, expectedRevision: partner.revision, name: "Sam", email: " Second@Example.test ", active: true })).status).toBe(200);
    await expect(portal.session(CONTACT)).rejects.toMatchObject({ status: 403 });
    expect(await entitlements(SECOND)).toHaveLength(1);
  });

  it("keeps a contact's earlier end date when only the name changes", async () => {
    const partner = await addContact(await addPartner());
    await db.query("update partner.memberships set expires_at = now() + interval '3 days' where id = $1", [partner.contacts[0].id]);
    const result = await call({ operation: "contact", partnerId: partner.id, id: partner.contacts[0].id, expectedRevision: partner.revision, name: "New name", email: "contact@example.test", active: true });
    expect(result.data.partners.find(item => item.id === partner.id)!.contacts[0]).toMatchObject({ name: "New name", active: true, expiresAt: expect.any(String) });
  });

  it("hides companies without access and reuses one when its name is entered", async () => {
    expect(JSON.stringify((await call()).data)).not.toContain("Quiet Prospect");
    const partner = await addPartner({ name: " quiet prospect " });
    expect(partner).toMatchObject({ id: PROSPECT, name: "Quiet Prospect" });
    expect((await call(await agreement({ name: "Quiet Prospect" }))).data.error).toContain("already in the list");
    await db.exec("insert into partner.organizations (name) values ('Twin'), ('twin')");
    expect(await call(await agreement({ name: "Twin" }))).toMatchObject({ status: 409, data: { error: expect.stringContaining("Several companies") } });
  });

  it("rejects stale changes, duplicate contacts and a contact from another partner without saving", async () => {
    const partner = await addContact(await addPartner());
    const other = await addPartner({ name: "Other" });
    expect((await call(await agreement({ id: partner.id, expectedRevision: partner.revision - 1, tier: "main" }))).status).toBe(409);
    const contact = { operation: "contact", partnerId: partner.id, expectedRevision: partner.revision, name: "", email: "CONTACT@example.test", active: true };
    expect(await call(contact)).toMatchObject({ status: 409, data: { error: expect.stringContaining("already has a contact") } });
    expect((await call({ ...contact, partnerId: other.id, expectedRevision: other.revision, id: partner.contacts[0].id })).status).toBe(404);
    expect((await call()).data.partners.find(item => item.id === partner.id)).toEqual(partner);
  });

  it.each([
    { tier: null }, { tier: "diamond" }, { startsOn: null }, { endsOn: null }, { endsOn: "2027-02-30" }, { startsOn: "2027-02-02", endsOn: "2027-02-01" },
    { name: " " }, { name: 5 }, { active: "yes" }, { owner: "me" },
  ])("rejects an invalid partner %j", async change => {
    expect((await call(await agreement({ name: "Example", ...change }))).status).toBe(400);
    expect((await call()).data.partners.map(item => item.name)).toEqual(["Earlier partner"]);
  });

  it("records who made each change", async () => {
    const partner = await addContact(await addPartner());
    const { rows } = await db.query<Record<string, unknown>>("select actor_email, membership_id, before, after from partner.access_audit where organization_id = $1 order by id", [partner.id]);
    expect(rows).toMatchObject([
      { actor_email: "admin@helixnmbu.no", membership_id: null, before: { active: false, tier: null }, after: { active: true, tier: "gold" } },
      { actor_email: "admin@helixnmbu.no", membership_id: partner.contacts[0].id, before: null, after: { email: "contact@example.test", status: "active" } },
    ]);
  });

  it.each(["anon", "authenticated"])("keeps the new records and functions away from %s", async role => {
    const { rows } = await db.query(`select has_table_privilege($1, 'partner.access_audit', 'SELECT,INSERT') as audit,
      has_function_privilege($1, 'partner.save_access_contact(uuid, uuid, integer, uuid, text, text, boolean)', 'EXECUTE') as contact,
      has_function_privilege($1, 'partner.save_access_organization(uuid, uuid, integer, text, boolean, text, date, date)', 'EXECUTE') as partner`, [role]);
    expect(rows[0]).toEqual({ audit: false, contact: false, partner: false });
  });
});
