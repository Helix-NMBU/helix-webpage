import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireFeatureEnabled } from "../../../api/_lib/feature-toggles.js";
import { createMemberAccessHandler } from "../../../api/_lib/member-access-handler.js";
import { createMemberAccessServices } from "../../../api/_lib/member-access-service.js";
import type { CvDatabase } from "../../../api/_lib/member-cv-service.js";

const adminId = "10000000-0000-4000-8000-000000000001";
const memberId = "20000000-0000-4000-8000-000000000001";
let pg: PGlite;
let db: CvDatabase;
let services: ReturnType<typeof createMemberAccessServices>;
let seededPlatformAdmin = false;

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec("create schema identity; create table identity.members (id uuid primary key, google_sub text not null, email text not null, full_name text);");
  for (const file of ["003_member_gmail", "094_member_calendar"]) {
    await pg.exec(readFileSync(new URL(`../../../db/migrations/${file}.sql`, import.meta.url), "utf8"));
  }
  await pg.exec("create schema project_management; create table project_management.access(member_id uuid primary key,active boolean default true); create schema partner_deals; create table partner_deals.space_access(member_id uuid primary key,pipeline boolean not null,agreements boolean not null);");
  await pg.exec(`
    create function partner_deals.capabilities(uuid, text, text) returns table (pipeline boolean, shared boolean)
      language sql as $$ select false, false $$;
    create function partner_deals.finance_reviewer(uuid, text, text) returns boolean
      language sql as $$ select false $$;
  `);
  await pg.query("insert into identity.members values ($1, 'henrik-google', 'henrik.engdal@helixnmbu.no', 'Henrik Engdal')", [adminId]);
  await pg.exec(readFileSync(new URL("../../../db/migrations/009_platform_access_and_managed_positions.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../db/migrations/100_feature_toggles.sql", import.meta.url), "utf8"));
  db = { query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await pg.query<T>(sql, params)).rows }) };
  seededPlatformAdmin = (await db.query<{ granted: boolean }>("select exists (select 1 from identity.member_roles where member_id = $1 and role_key = 'platform_administrator') as granted", [adminId])).rows[0]?.granted ?? false;
  services = createMemberAccessServices({
    db,
    authenticate: async (token) => token === "admin"
      ? { userId: adminId, googleSub: "admin-google", email: "admin@example.test", name: "Admin" }
      : { userId: memberId, googleSub: "member-google", email: "member@example.test", name: "Member" },
  });
}, 60_000);

beforeEach(async () => {
  await pg.exec("delete from identity.feature_toggles; delete from identity.member_roles; delete from identity.member_departments; delete from identity.members;");
  await db.query("insert into identity.members values ($1, 'admin-google', 'admin@example.test', 'Admin'), ($2, 'member-google', 'member@example.test', 'Member')", [adminId, memberId]);
  await db.query("insert into identity.member_roles values ($1, 'platform_administrator', now())", [adminId]);
});

afterAll(async () => { await pg.close(); });

describe("platform feature toggles", () => {
  async function setToggle(token: string, key: unknown, enabled: unknown) {
    let status = 0;
    let body: unknown;
    const res = {
      setHeader() {},
      status(value: number) { status = value; return this; },
      json(value: unknown) { body = value; },
    };
    await createMemberAccessHandler(() => services)({
      method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {},
      body: { action: "set_feature_toggle", key, enabled },
    } as VercelRequest, res as unknown as VercelResponse);
    return { status, body };
  }

  it("shares independent overrides with every member and enforces changes on the next API request", async () => {
    expect((await services.self("member")).featureToggles).toMatchObject({ calendar: true, inbox: true, feedback: true });
    await requireFeatureEnabled("calendar", db);
    expect(await setToggle("admin", "calendar", false)).toEqual({ status: 200, body: { saved: true } });
    expect((await services.self("member")).featureToggles).toMatchObject({ calendar: false, inbox: true });
    await expect(requireFeatureEnabled("calendar", db)).rejects.toMatchObject({ status: 403 });
    await requireFeatureEnabled("inbox", db);
    await setToggle("admin", "inbox", false);
    await setToggle("admin", "calendar", true);
    await requireFeatureEnabled("calendar", db);
    await expect(requireFeatureEnabled("inbox", db)).rejects.toMatchObject({ status: 403 });
    expect(await setToggle("admin", "feedback", false)).toEqual({ status: 200, body: { saved: true } });
    expect((await services.self("member")).featureToggles).toMatchObject({ calendar: true, inbox: false, feedback: false });
    await expect(requireFeatureEnabled("feedback", db)).rejects.toMatchObject({ status: 403 });
    await setToggle("admin", "feedback", true);
    expect((await services.self("admin")).featureToggles).toMatchObject({ calendar: true, inbox: false, feedback: true });
    const { rows } = await db.query("select distinct updated_by_member_id from identity.feature_toggles");
    expect(rows).toEqual([{ updated_by_member_id: adminId }]);
  });

  it("rejects anonymous requests, non-admins, stale identities and malformed settings", async () => {
    expect((await setToggle("", "calendar", false)).status).toBe(401);
    await db.query("insert into identity.member_roles (member_id, role_key) values ($1, 'project_manager')", [memberId]);
    await db.query("insert into identity.role_feature_grants values ('project_manager', 'member_access.manage', 'global')");
    try {
      expect((await services.self("member")).features).toContain("member_access.manage");
      expect((await setToggle("member", "calendar", false)).status).toBe(403);
    } finally {
      await db.query("delete from identity.role_feature_grants where role_key = 'project_manager' and feature_key = 'member_access.manage'");
    }
    for (const [key, enabled] of [["unknown", false], ["__proto__", true], ["calendar", "false"], ["inbox", null]]) {
      expect((await setToggle("admin", key, enabled)).status).toBe(400);
    }
    await db.query("update identity.members set google_sub = 'changed' where id = $1", [adminId]);
    expect((await setToggle("admin", "calendar", false)).status).toBe(403);
    expect((await db.query("select * from identity.feature_toggles")).rows).toEqual([]);
  });

  it("does not fall back to an enabled default when the database fails", async () => {
    const unavailable = { query: async () => { throw new Error("Database unavailable"); } };
    await expect(requireFeatureEnabled("inbox", unavailable)).rejects.toThrow("Database unavailable");
  });
});

describe("workspace seasons", () => {
  beforeAll(() => pg.exec(`create schema if not exists finance;
    create table finance.seasons(code text primary key, start_date date not null, end_date date not null);
    create table finance.settings(setting_key text primary key, setting_value jsonb not null);
    insert into finance.seasons values ('S26','2025-08-01','2026-07-31'), ('S27','2026-08-01','2027-07-31'), ('S28','2027-08-01','2028-07-31');
    insert into finance.settings values ('current_season','"S27"');`));
  async function read(token: string) {
    let status = 0;
    let body: unknown;
    const res = { setHeader() {}, status(value: number) { status = value; return this; }, json(value: unknown) { body = value; } };
    await createMemberAccessHandler(() => services)({
      method: "GET", headers: token ? { authorization: `Bearer ${token}` } : {}, query: { action: "seasons" },
    } as unknown as VercelRequest, res as unknown as VercelResponse);
    return { status, body };
  }

  it("lists the seasons around the current one for platform administrators", async () => {
    expect(await read("admin")).toEqual({ status: 200, body: { seasons: [
      { code: "S28", startsOn: "2027-08-01", endsOn: "2028-07-31", state: "upcoming" },
      { code: "S27", startsOn: "2026-08-01", endsOn: "2027-07-31", state: "current" },
      { code: "S26", startsOn: "2025-08-01", endsOn: "2026-07-31", state: "earlier" },
    ] } });
  });

  it("refuses anonymous requests, other roles and a changed identity", async () => {
    expect((await read("")).status).toBe(401);
    await db.query("insert into identity.member_roles (member_id, role_key) values ($1, 'project_manager')", [memberId]);
    expect((await read("member")).status).toBe(403);
    await db.query("update identity.members set google_sub = 'changed' where id = $1", [adminId]);
    expect((await read("admin")).status).toBe(403);
  });
});

describe("member role and feature access", () => {
  it("seeds the requested platform administrator when their Neon member row exists", () => {
    expect(seededPlatformAdmin).toBe(true);
  });

  it("returns the assigned roles and resolved feature set", async () => {
    await db.query("insert into identity.member_departments (member_id, department_key) values ($1, 'electrical')", [memberId]);
    await db.query("insert into identity.member_roles (member_id, role_key) values ($1, 'team_member')", [memberId]);
    await expect(services.self("member")).resolves.toMatchObject({
      email: "member@example.test", departmentId: "electrical", roles: [{ key: "team_member", label: "Team Member" }], features: ["team.electrical"],
      sponsorPages: { pipeline: false, directory: false, agreements: false, financeReviews: false, requests: false },
    });
  });

  it("shows partner requests only to an active administrator bound to the same account", async () => {
    const requests = async (token = "member") => (await services.self(token)).sponsorPages.requests;
    // The platform administrator role does not manage partner requests by itself.
    expect(await requests("admin")).toBe(false);
    await pg.exec(`
      alter table identity.members add column auth_user_id uuid;
      create schema neon_auth; create table neon_auth."user"(id uuid primary key);
    `);
    try {
      await pg.exec(readFileSync(new URL("../../../db/migrations/003_sponsor_portal.sql", import.meta.url), "utf8"));
      expect(await requests("admin")).toBe(false);
      const [own, other] = ["30000000-0000-4000-8000-000000000001", "30000000-0000-4000-8000-000000000002"];
      await pg.query('insert into neon_auth."user" values ($1), ($2)', [own, other]);
      await pg.query("update identity.members set auth_user_id = $1 where id = $2", [own, memberId]);
      await pg.exec("insert into sponsor.staff(email, role) values ('member@example.test', 'developer')");
      expect(await requests()).toBe(false);
      await pg.exec("update sponsor.staff set role = 'admin'");
      expect(await requests()).toBe(true);
      expect(await requests("admin")).toBe(false);
      await pg.query("update sponsor.staff set auth_user_id = $1", [own]);
      expect(await requests()).toBe(true);
      await pg.query("update sponsor.staff set auth_user_id = $1", [other]);
      expect(await requests()).toBe(false);
      await pg.query("update sponsor.staff set auth_user_id = $1, active = false", [own]);
      expect(await requests()).toBe(false);
    } finally {
      await pg.exec("drop schema if exists sponsor cascade; drop schema neon_auth cascade; alter table identity.members drop column auth_user_id");
    }
  });

  it("reports only the current member's connection booleans, without credentials", async () => {
    await db.query("insert into identity.gmail_connections (member_id, gmail_email, refresh_token_ciphertext, granted_scope) values ($1, 'member@example.test', 'private-token', 'mail')", [memberId]);
    await db.query("insert into identity.calendar_connections (member_id, gmail_email, refresh_token_ciphertext, granted_scope) values ($1, 'admin@example.test', 'private-token', 'calendar')", [adminId]);
    const member = await services.self("member");
    expect(member.appConnections).toEqual({ gmail: true, calendar: false });
    expect(JSON.stringify(member)).not.toContain("private-token");
    expect((await services.self("admin")).appConnections).toEqual({ gmail: false, calendar: true });
    await db.query("update identity.calendar_connections set gmail_email = 'old@example.test' where member_id = $1", [adminId]);
    expect((await services.self("admin")).appConnections.calendar).toBe(false);
  });

  it("limits the member directory and role writes to platform administrators", async () => {
    await expect(services.members("member")).rejects.toMatchObject({ status: 403 });
    await expect(services.save("member", memberId, "finance", ["project_manager"])).rejects.toMatchObject({ status: 403 });
    await expect(services.save("admin", adminId, null, [])).rejects.toMatchObject({ status: 400, message: "The last Platform administrator cannot be removed" });
    await expect(services.save("admin", adminId, null, ["platform_administrator", "project_manager"])).resolves.toEqual({ saved: true });
    const directory = await services.members("admin");
    expect(directory.departments).toHaveLength(6);
    expect(directory.roles.map((role) => role.key)).toEqual(["project_manager", "department_lead", "team_member", "platform_administrator"]);
  });

  it("saves multiple roles and resolves department-specific access", async () => {
    await services.save("admin", memberId, "software-autonomous", ["team_member", "project_manager"]);
    await expect(services.self("member")).resolves.toMatchObject({
      departmentId: "software-autonomous",
      roles: [{ key: "project_manager", label: "Project Manager" }, { key: "team_member", label: "Team Member" }],
      features: ["team.software-autonomous", "recruitment.manage"],
    });
  });

  it("allows an administrator to assign Financials alongside the other roles", async () => {
    await db.query("insert into identity.platform_roles (role_key, label, sort_order) values ('financials', 'Financials', 5) on conflict do nothing");
    try {
      await services.save("admin", memberId, "finance", ["team_member", "project_manager", "department_lead", "platform_administrator", "financials"]);
      const directory = await services.members("admin");
      expect(directory.roles).toContainEqual({ key: "financials", label: "Financials" });
      expect(directory.members.find((member) => member.id === memberId)?.roleKeys).toContain("financials");
    } finally {
      await db.query("delete from identity.member_roles where role_key = 'financials'");
      await db.query("delete from identity.platform_roles where role_key = 'financials'");
    }
  });
});
