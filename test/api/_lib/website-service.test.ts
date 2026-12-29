import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createWebsiteServices, applicationSeason } from "../../../api/_lib/website-service.js";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";
import type { CvDatabase } from "../../../api/_lib/member-cv-service.js";
import type { ApplicationRow } from "../../../api/_lib/website-validation.js";
import { MAX_CV_BYTES, parseCv, websiteBody, isApplicationPath } from "../../../api/_lib/website-validation.js";
import type { WebsiteStorage } from "../../../api/_lib/website-storage.js";
import { createWebsiteMailer, websiteEmailMessage, type WebsiteEmailMessage } from "../../../api/_lib/website-email.js";

const member = "10000000-0000-4000-8000-000000000001";
const recruiterId = "20000000-0000-4000-8000-000000000001";
const positions = [{ id: "software", title: "Software Engineer", department: "Software" }, { id: "other", title: "Engineer", department: "Mechanical" }];
const pdf = Buffer.from("%PDF-1.7\nexample");
const input = { full_name: "Test Applicant", email: "applicant@example.test", phone: "+47 12345678", study_program: "Robotics", year_of_study: 3,
  motivation: "I want to build the car.", position_id: "software", interested_departments: ["Mechanical"], consent: true, cv_base64: pdf.toString("base64") };
let pg: PGlite;
let db: CvDatabase;
let existingStage: { stage: string; rejected_at: Date | null }[];
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec("create schema identity; create table identity.members (id uuid primary key, google_sub text, email text);");
  const migration = readFileSync(new URL("../../../db/migrations/005_website_applications.sql", import.meta.url), "utf8");
  await pg.exec(readFileSync(new URL("../../../db/migrations/009_platform_access_and_managed_positions.sql", import.meta.url), "utf8"));
  await pg.exec(migration);
  await pg.exec(migration); // idempotent without broadening permissions
  await pg.exec(readFileSync(new URL("../../../db/migrations/007_application_submission_limits.sql", import.meta.url), "utf8"));
  await pg.exec("insert into website.applications (season, full_name, email, phone, study_program, year_of_study, motivation, position_id, position_title, cv_path) values ('S26','Earlier','earlier@example.test','1','Robotics',1,'x','software','Software','x')");
  await pg.exec(readFileSync(new URL("../../../db/migrations/118_application_stages.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../db/migrations/122_reapply_after_rejection.sql", import.meta.url), "utf8"));
  await pg.exec(migration); // repeating 005 must not restore the stricter email rule
  existingStage = (await pg.query<{ stage: string; rejected_at: Date | null }>("select stage, rejected_at from website.applications")).rows;
  await pg.exec(`alter table identity.members add column full_name text default 'Test Recruiter', add column auth_user_id text;
    create schema neon_auth;
    create table neon_auth."user" (id text primary key, email text, "emailVerified" boolean, banned boolean, image text);
    create table neon_auth.account ("userId" text, "providerId" text, "accountId" text);
    insert into neon_auth."user" values ('auth-member','recruiter@helixnmbu.no',true,false,null);
    insert into neon_auth.account values ('auth-member','google','google-member');
    create schema project_management;
    create table project_management.departments (id uuid primary key, name text, season text);
    create table project_management.department_members (department_id uuid, member_id uuid references identity.members(id) on delete cascade, access_level text);
    create function project_management.current_season() returns text language sql as $$select 'S27'::text$$;
    insert into project_management.departments values ('30000000-0000-4000-8000-000000000001','Management','S27');
    create schema cv;
    create table cv.documents (member_id uuid references identity.members(id) on delete cascade, draft jsonb);
  `);
  db = { query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await pg.query<T>(sql, params)).rows }) };
}, 30000);
beforeEach(async () => {
  await pg.exec("truncate website.applications, website.recruiters, website.application_uploads, website.email_events, website.file_cleanup, website.application_submission_limits, website.positions, identity.members cascade");
  await db.query("insert into identity.members (id, google_sub, email, auth_user_id) values ($1, 'google-member', 'recruiter@helixnmbu.no', 'auth-member')", [member]);
  await pg.exec("update neon_auth.\"user\" set banned=false, image=null");
  await db.query("insert into project_management.department_members values ('30000000-0000-4000-8000-000000000001', $1, 'member')", [member]);
  for (const position of positions) await db.query("insert into website.positions (id, document, visible) values ($1, $2::jsonb, true)", [position.id, JSON.stringify(position)]);
});
afterAll(async () => { await pg.close(); });
function fixture(options: { uncertain?: boolean; uploadFails?: boolean; deleteFails?: boolean; mailFails?: boolean } = {}) {
  const calls: string[] = [];
  const traced: CvDatabase = { query: async <T>(sql: string, params?: unknown[]) => {
    calls.push(sql);
    if (sql.includes("with saved as") && options.uncertain) throw new Error("connection lost after possible commit");
    return db.query<T>(sql, params);
  } };
  const storage: WebsiteStorage = {
    put: vi.fn(async () => { if (options.uploadFails) throw new Error("timeout"); }),
    remove: vi.fn(async () => { if (options.deleteFails) throw new Error("unavailable"); }),
    download: vi.fn(async () => "https://storage.example.test/signed"),
  };
  const authenticate = vi.fn(async (token: string) => {
    if (token !== "member") throw new MemberCvError(401, "Invalid member session.");
    return { userId: member, googleSub: "google-member", email: "recruiter@helixnmbu.no", name: "Test Recruiter" };
  });
  const mail = vi.fn(async () => { if (options.mailFails) throw new Error("unavailable"); return "skipped" as const; });
  const service = createWebsiteServices({ db: traced, authenticate, storage: () => storage,
    mail, now: () => new Date("2026-10-26T12:00:00Z") });
  return { service, storage, mail, calls, authenticate };
}
async function allow() { await db.query("insert into identity.member_roles (member_id, role_key) values ($1, 'project_manager')", [member]); }
const rateLimitKey = "a".repeat(64);
function submit(f: ReturnType<typeof fixture>, body: Record<string, unknown> = input, key = rateLimitKey) {
  return f.service.submit(body, key);
}

describe("website access and submission against PostgreSQL", () => {
  it("saves catalog drafts atomically, publishes them and retains applications after deletion", async () => {
    await allow(); const f = fixture();
    const details = { contactMemberId: member, title: "Controls Engineer", department: "Software & Autonomous", applyUrl: "",
      contact: { name: "Recruiter", email: "recruiter@example.test" }, about: "Build controls.\nTest on the car.", tasks: ["Build"], achieve: ["Learn"] };
    const draft = await f.service.savePosition("member", details);
    expect(draft.visible).toBe(false);
    expect(await f.service.positions()).not.toContainEqual(expect.objectContaining({ id: draft.id }));
    await expect(submit(f, { ...input, position_id: draft.id })).rejects.toMatchObject({ status: 400 });
    const published = await f.service.savePosition("member", { ...draft, visible: true });
    expect(await f.service.positions()).toContainEqual(expect.objectContaining({ id: published.id, about: details.about }));
    const { id } = await submit(f, { ...input, position_id: published.id, position_title: "Forged title" });
    expect((await f.service.list("member", 0)).applications).toContainEqual(expect.objectContaining({ id, position_title: details.title }));
    await f.service.setPositionVisibility("member", published.id, false);
    await expect(submit(f, { ...input, position_id: published.id, email: "second@example.test" })).rejects.toMatchObject({ status: 400 });
    await f.service.deletePosition("member", published.id);
    expect(await f.service.read("member", id)).toMatchObject({ position_id: published.id, position_title: details.title });
    await expect(f.service.file("member", id, "cv")).resolves.toMatchObject({ expiresIn: 120 });
    await expect(f.service.savePosition("member", published)).rejects.toMatchObject({ status: 404 });
  });
  it("denies ungranted edits and ignores manually supplied application and contact links", async () => {
    const f = fixture(); const details = { contactMemberId: member, title: "Engineer", department: "Finance", contact: { name: "Recruiter", email: "recruiter@example.test" }, about: "Build", tasks: [], achieve: [] };
    await expect(f.service.savePosition("member", details)).rejects.toMatchObject({ status: 403 });
    await expect(f.service.managedPositions("member")).rejects.toMatchObject({ status: 403 });
    await allow();
    for (const applyUrl of ["javascript:alert(1)", "//example.test", "/\\example.test"]) expect((await f.service.savePosition("member", { ...details, applyUrl })).applyUrl).toBe("");
    await expect(f.service.savePosition("member", { ...details, visible: "true" })).rejects.toMatchObject({ status: 400 });
    expect((await f.service.savePosition("member", { ...details, contact: { name: "Forged", email: "forged@example.test", linkedin: "javascript:alert(1)" } })).contact).toEqual({ name: "Test Recruiter", email: "recruiter@helixnmbu.no" });
  });
  it("offers only current Management members and protects contact choices with recruitment access", async () => {
    const f = fixture();
    await expect(f.service.contactMembers("member")).rejects.toMatchObject({ status: 403 });
    await allow();
    await db.query("insert into identity.members (id,email,full_name) values ($1,'viewer@example.test','Management Viewer')", [recruiterId]);
    await db.query("insert into project_management.department_members values ('30000000-0000-4000-8000-000000000001',$1,'viewer')", [recruiterId]);
    expect(await f.service.contactMembers("member")).toEqual([{ id: member, name: "Test Recruiter", email: "recruiter@helixnmbu.no" }]);
    await db.query("update project_management.department_members set access_level='lead' where member_id=$1", [recruiterId]);
    expect(await f.service.contactMembers("member")).toContainEqual(expect.objectContaining({ id: recruiterId, name: "Management Viewer" }));
    await pg.exec("update project_management.departments set season='S26'");
    expect(await f.service.contactMembers("member")).toEqual([]);
    await pg.exec("update project_management.departments set season='S27'");
  });
  it("resolves linked contact profiles on read without exposing the member ID or private CV fields", async () => {
    await allow(); const f = fixture();
    await db.query("insert into cv.documents values ($1,$2::jsonb)", [member, JSON.stringify({ contactEmail: "private@example.test", phone: "private", links: [{ url: "https://linkedin.com.attacker.test/in/fake" }, { url: "https://www.linkedin.com/in/recruiter" }] })]);
    await pg.exec("update neon_auth.\"user\" set image='https://images.example.test/avatar.png'");
    expect(await f.service.contactMembers("member")).toEqual([{ id: member, name: "Test Recruiter", email: "recruiter@helixnmbu.no", linkedin: "https://www.linkedin.com/in/recruiter", avatarUrl: "https://images.example.test/avatar.png" }]);
    const position = await f.service.savePosition("member", { title: "R&D Engineer", department: "Mechanical & Production", contactMemberId: member, about: "Investigate concepts.", tasks: [], achieve: [], visible: true });
    expect(position.contactMemberId).toBe(member);
    await db.query("update identity.members set full_name='Updated Recruiter' where id=$1", [member]);
    await db.query("update cv.documents set draft=$2::jsonb where member_id=$1", [member, JSON.stringify({ links: [{ url: "https://www.linkedin.com/in/updated" }] })]);
    const published = (await f.service.positions()).find(item => item.id === position.id)!;
    expect(published).toMatchObject({ applyUrl: "", contact: { name: "Updated Recruiter", email: "recruiter@helixnmbu.no", linkedin: "https://www.linkedin.com/in/updated" } });
    expect(published).not.toHaveProperty("contactMemberId");
    expect(JSON.stringify(published)).not.toContain("private@example.test");
    expect((await f.service.managedPositions("member")).find(item => item.id === position.id)?.contactMemberId).toBe(member);
  });
  it("requires a valid current Management contact when saving a position", async () => {
    await allow(); const f = fixture();
    const inputPosition = { title: "Engineer", department: "Finance", about: "Build.", tasks: [], achieve: [], contact: { name: "Forged", email: "forged@example.test" } };
    for (const contactMemberId of [undefined, "invalid", recruiterId]) await expect(f.service.savePosition("member", { ...inputPosition, contactMemberId })).rejects.toMatchObject({ status: 400 });
    const saved = await f.service.savePosition("member", { ...inputPosition, contactMemberId: member });
    await db.query("delete from project_management.department_members where member_id=$1", [member]);
    await expect(f.service.savePosition("member", saved)).rejects.toMatchObject({ status: 400 });
  });
  it("denies every protected operation to a member without recruitment access", async () => {
    const f = fixture();
    const id = "30000000-0000-4000-8000-000000000001";
    const operations = [() => f.service.session("member"), () => f.service.list("member", 0), () => f.service.read("member", id),
      () => f.service.file("member", id, "cv"), () => f.service.remove("member", id), () => f.service.reject("member", id, "new"), () => f.service.setStage("member", id, "offer", "new"), () => f.service.confirmation("member", id)];
    for (const run of operations) await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(f.calls.every(sql => sql.includes("member_has_feature"))).toBe(true);
    expect(f.storage.download).not.toHaveBeenCalled();
    expect(f.storage.remove).not.toHaveBeenCalled(); expect(f.mail).not.toHaveBeenCalled();
  });
  it("does not grant recruitment access based on an email address alone", async () => {
    const f = fixture();
    f.authenticate.mockResolvedValueOnce({ userId: member, googleSub: "admin-google", email: "henrik.engdal@helixnmbu.no", name: "Admin" });
    await expect(f.service.session("member")).rejects.toMatchObject({ status: 403 });
    expect((await db.query("select * from website.recruiters")).rows).toEqual([]);
  });
  it("creates positions hidden, then publishes and permanently deletes them", async () => {
    const f = fixture();
    const inputPosition = {
      contactMemberId: member, title: "Finance Lead", department: "Finance", applyUrl: "https://apply.example.test/finance",
      contact: { name: "Recruiter", email: "recruiter@example.test" }, about: "Build the finance function.",
      tasks: ["Plan the budget"], achieve: ["Lead finance"],
    };
    await expect(f.service.createPosition("member", { position: inputPosition })).rejects.toMatchObject({ status: 403 });
    await allow();
    const created = await f.service.createPosition("member", { position: inputPosition });
    expect(created).toMatchObject({ id: "finance-lead", visible: false, title: "Finance Lead" });
    expect((await f.service.positions()).some((position) => position.id === created.id)).toBe(false);
    await expect(f.service.createPosition("member", { position: inputPosition })).rejects.toMatchObject({ status: 409 });
    await f.service.updatePosition("member", created.id, { position: { ...inputPosition, title: "Finance Director" } });
    await f.service.setPositionVisibility("member", created.id, true);
    expect((await f.service.positions()).some((position) => position.id === created.id)).toBe(true);
    await f.service.deletePosition("member", created.id);
    expect((await f.service.positions()).some((position) => position.id === created.id)).toBe(false);
  });
  it("keeps application position snapshots after the posting is deleted", async () => {
    await allow();
    const f = fixture();
    const submitted = await submit(f);
    await f.service.deletePosition("member", "software");
    const row = (await db.query<ApplicationRow>("select * from website.applications where id = $1", [submitted.id])).rows[0];
    expect(row).toMatchObject({ position_id: "software", position_title: "Software Engineer" });
    expect((await f.service.positions()).some((position) => position.id === "software")).toBe(false);
  });
  it("requires member authentication even when the recruiter allowlist is populated", async () => {
    await allow(); const f = fixture();
    await expect(f.service.list("forged", 0)).rejects.toMatchObject({ status: 401 });
    expect(f.calls).toEqual([]);
  });
  it("saves all application fields, uses server IDs/title/season and keeps files private", async () => {
    const f = fixture();
    const saved = await submit(f, { ...input, id: recruiterId, season: "S99", position_title: "Forged", cv_path: "another-member/cv.pdf" });
    const row = (await db.query<ApplicationRow>("select * from website.applications")).rows[0];
    expect(row).toMatchObject({ id: saved.id, season: "S27", full_name: input.full_name, email: input.email, phone: input.phone,
      study_program: "Robotics", study_program_other: null, year_of_study: 3, motivation: input.motivation, position_id: "software",
      position_title: "Software Engineer", interested_departments: ["Mechanical"], consent: true, photo_path: null });
    expect(row.id).not.toBe(recruiterId); expect(row.cv_path).toBe(`S27/${row.id}/cv.pdf`);
    expect(f.storage.put).toHaveBeenCalledWith(row.cv_path, pdf);
    expect((await db.query("select * from website.application_uploads")).rows).toEqual([]);
    expect(saved.emailStatus).toBe("skipped");
  });
  it("rejects direct malformed submissions before writing database or storage", async () => {
    const f = fixture();
    for (const change of [{ consent: false }, { position_id: "missing" }, { motivation: "a".repeat(251) }, { year_of_study: 6 },
      { year_of_study: "3" }, { interested_departments: ["Invented"] }, { cv_base64: Buffer.from("fake PDF").toString("base64") },
      { cv_base64: "a".repeat(4 * Math.ceil(MAX_CV_BYTES / 3) + 4) }, { email: "invalid" }, { website: "bot" }]) {
      await expect(submit(f, { ...input, ...change })).rejects.toMatchObject({ status: 400 });
    }
    expect(f.calls).toHaveLength(10);
    expect(f.calls.every(sql => sql.startsWith("select document from website.positions where visible = true"))).toBe(true);
    expect(f.storage.put).not.toHaveBeenCalled();
  });
  it("enforces case-insensitive email/season uniqueness and only removes the new conflicting file", async () => {
    const f = fixture(); await submit(f);
    const first = (await db.query<ApplicationRow>("select * from website.applications")).rows[0];
    await expect(submit(f, { ...input, email: input.email.toUpperCase() })).rejects.toMatchObject({ status: 409 });
    expect((await db.query("select * from website.applications")).rows).toHaveLength(1);
    expect(f.storage.remove).toHaveBeenCalledOnce();
    expect(f.storage.remove).not.toHaveBeenCalledWith(first.cv_path);
  });
  it("tracks uncertain uploads and database outcomes without deleting potentially committed files", async () => {
    for (const option of [{ uncertain: true }, { uploadFails: true }]) {
      const f = fixture(option);
      await expect(submit(f)).rejects.toMatchObject({ status: 503 });
      expect(f.storage.remove).not.toHaveBeenCalled();
    }
    expect((await db.query("select * from website.application_uploads")).rows).toHaveLength(2);
  });
  it("keeps a successful submission when optional email fails", async () => {
    const f = fixture({ mailFails: true });
    await expect(submit(f)).resolves.toMatchObject({ emailStatus: "pending" });
    expect((await db.query("select * from website.applications")).rows).toHaveLength(1);
  });
  it("limits valid public submissions to ten per source network each hour before storing extra files", async () => {
    const f = fixture();
    for (let index = 0; index < 10; index += 1) {
      await submit(f, { ...input, email: `applicant${index}@example.test` });
    }
    await expect(submit(f, { ...input, email: "eleventh@example.test" })).rejects.toMatchObject({ status: 429 });
    expect(f.storage.put).toHaveBeenCalledTimes(10);
    expect((await db.query("select * from website.applications")).rows).toHaveLength(10);
  });
  it("rechecks platform role revocation for listing, file access and rejection", async () => {
    await allow(); const f = fixture(); const { id } = await submit(f);
    await expect(f.service.file("member", id, "cv")).resolves.toMatchObject({ expiresIn: 120 });
    await db.query("delete from identity.member_roles where member_id = $1 and role_key = 'project_manager'", [member]);
    await expect(f.service.list("member", 0)).rejects.toMatchObject({ status: 403 });
    await expect(f.service.file("member", id, "cv")).rejects.toMatchObject({ status: 403 });
    await expect(f.service.remove("member", id)).rejects.toMatchObject({ status: 403 });
    await expect(f.service.reject("member", id, "new")).rejects.toMatchObject({ status: 403 });
    await expect(f.service.setStage("member", id, "offer", "new")).rejects.toMatchObject({ status: 403 });
    expect(f.storage.download).toHaveBeenCalledOnce(); expect(f.storage.remove).not.toHaveBeenCalled();
  });
  it("refuses a row pointing at another application's files", async () => {
    await allow(); const f = fixture(); const { id } = await submit(f);
    await db.query("update website.applications set cv_path = $1", [`S27/${recruiterId}/cv.pdf`]);
    await expect(f.service.file("member", id, "cv")).rejects.toMatchObject({ status: 403 });
    await expect(f.service.remove("member", id)).rejects.toMatchObject({ status: 409 });
    expect(f.storage.download).not.toHaveBeenCalled(); expect(f.storage.remove).not.toHaveBeenCalled();
    expect(f.mail).toHaveBeenCalledOnce(); // confirmation only
  });
  it("atomically queues deletion and retains retryable cleanup on S3 failure", async () => {
    await allow(); const f = fixture({ deleteFails: true }); const { id } = await submit(f);
    await expect(f.service.remove("member", id)).resolves.toEqual({ emailStatus: "skipped", cleanupPending: true });
    expect((await db.query("select * from website.applications")).rows).toEqual([]);
    expect((await db.query("select * from website.file_cleanup")).rows).toHaveLength(1);
    await expect(f.service.file("member", id, "cv")).rejects.toMatchObject({ status: 404 });
  });
  it("preserves the application and file if rejection email cannot be confirmed", async () => {
    await allow(); const f = fixture({ mailFails: true }); const { id } = await submit(f);
    await expect(f.service.reject("member", id, "new")).rejects.toThrow("unavailable");
    expect((await db.query("select stage, rejected_at from website.applications")).rows).toEqual([{ stage: "new", rejected_at: null }]);
    expect(f.storage.remove).not.toHaveBeenCalled();
  });
  it("starts existing and new applications in New, whatever the applicant sends", async () => {
    await allow(); const f = fixture(); await submit(f, { ...input, stage: "accepted" });
    expect(existingStage).toEqual([{ stage: "new", rejected_at: null }]);
    expect((await f.service.list("member", 0)).applications).toMatchObject([{ stage: "new", rejected_at: null }]);
  });
  it("moves an application only from the stage the recruiter saw, without email", async () => {
    await allow(); const f = fixture(); const { id } = await submit(f); f.mail.mockClear();
    await expect(f.service.setStage("member", id, "interview", "new")).resolves.toMatchObject({ application: { id, stage: "interview" } });
    await expect(f.service.setStage("member", id, "offer", "new")).rejects.toMatchObject({ status: 409 });
    await expect(f.service.setStage("member", id, "interview", "new")).resolves.toMatchObject({ application: { stage: "interview" } });
    for (const stage of ["hired", undefined, "rejected"]) await expect(f.service.setStage("member", id, stage, "interview")).rejects.toMatchObject({ status: 400 });
    await expect(f.service.setStage("member", recruiterId, "offer", "new")).rejects.toMatchObject({ status: 404 });
    await expect(f.service.setStage("member", id, "new", "interview")).resolves.toMatchObject({ application: { stage: "new" } });
    expect(f.mail).not.toHaveBeenCalled();
  });
  it("keeps a rejected application and its files, and emails only for a current request", async () => {
    await allow(); const f = fixture(); const { id } = await submit(f); f.mail.mockClear();
    await expect(f.service.reject("member", id, "offer")).rejects.toMatchObject({ status: 409 });
    expect(f.mail).not.toHaveBeenCalled();
    const { application } = await f.service.reject("member", id, "new");
    expect(application).toMatchObject({ id, stage: "rejected" }); expect(application.rejected_at).toBeTruthy();
    await f.service.reject("member", id, "new"); // a repeated request
    expect(f.mail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id }), "rejection");
    await expect(f.service.file("member", id, "cv")).resolves.toMatchObject({ expiresIn: 120 });
    expect(f.storage.remove).not.toHaveBeenCalled();
    await expect(f.service.setStage("member", id, "reviewing", "rejected")).resolves.toMatchObject({ application: { stage: "reviewing", rejected_at: null } });
  });
  it("lets a rejected applicant apply again, with one active application per season", async () => {
    await allow(); const f = fixture(); const { id: rejected } = await submit(f);
    await f.service.reject("member", rejected, "new");
    const { id: newer } = await submit(f, { ...input, email: input.email.toUpperCase() });
    await expect(submit(f)).rejects.toMatchObject({ status: 409 });
    await expect(f.service.setStage("member", rejected, "reviewing", "rejected")).rejects.toMatchObject({ status: 409, message: expect.stringContaining("applied again") });
    await expect(f.service.read("member", rejected)).resolves.toMatchObject({ stage: "rejected", rejected_at: expect.any(Date) });
    await expect(f.service.read("member", newer)).resolves.toMatchObject({ stage: "new" });
    // Once the newer application is rejected too, either one can be reopened.
    await f.service.reject("member", newer, "new");
    await expect(f.service.setStage("member", rejected, "reviewing", "rejected")).resolves.toMatchObject({ application: { stage: "reviewing" } });
  });
  it("accepts a rejection from a tab opened before stages existed", async () => {
    await allow(); const f = fixture(); const { id } = await submit(f);
    await expect(f.service.reject("member", id)).resolves.toMatchObject({ application: { stage: "rejected" }, cleanupPending: false });
  });
  it("erases rejected applications and files after 60 days and nothing else", async () => {
    await allow(); const f = fixture(); const ids: string[] = [];
    for (const name of ["expired", "recent", "old-accepted"]) ids.push((await submit(f, { ...input, email: `${name}@example.test` })).id);
    const [expired, recent, accepted] = ids;
    await f.service.reject("member", expired, "new"); await f.service.reject("member", recent, "new");
    await f.service.setStage("member", accepted, "accepted", "new");
    await db.query("update website.applications set created_at = now() - interval '300 days'");
    await db.query("update website.applications set rejected_at = now() - interval '60 days 1 minute' where id = $1", [expired]);
    await db.query("update website.applications set rejected_at = now() - interval '59 days 23 hours' where id = $1", [recent]);
    // Recruiters lose access at the deadline, even before the scheduled run.
    await expect(f.service.read("member", expired)).rejects.toMatchObject({ status: 404 });
    await expect(f.service.file("member", expired, "cv")).rejects.toMatchObject({ status: 404 });
    await expect(f.service.setStage("member", expired, "new", "rejected")).rejects.toMatchObject({ status: 404 });
    expect((await f.service.list("member", 0)).applications.map(row => row.id).sort()).toEqual([recent, accepted].sort());
    await expect(f.service.eraseExpired()).resolves.toEqual({ erased: 1, pendingFiles: 0 });
    expect(f.storage.remove).toHaveBeenCalledExactlyOnceWith(`S27/${expired}/cv.pdf`);
    expect((await db.query<{ id: string }>("select id from website.applications")).rows.map(row => row.id).sort()).toEqual([recent, accepted].sort());
    await expect(f.service.eraseExpired()).resolves.toEqual({ erased: 0, pendingFiles: 0 });
  });
  it("retries files that storage failed to delete, and never one still in use", async () => {
    await allow(); const failing = fixture({ deleteFails: true }); const { id } = await submit(failing);
    await failing.service.reject("member", id, "new");
    await db.query("update website.applications set rejected_at = now() - interval '61 days'");
    await expect(failing.service.eraseExpired()).resolves.toEqual({ erased: 1, pendingFiles: 1 });
    const working = fixture();
    await expect(working.service.eraseExpired()).resolves.toEqual({ erased: 0, pendingFiles: 0 });
    expect(working.storage.remove).toHaveBeenCalledExactlyOnceWith(`S27/${id}/cv.pdf`);
    const kept = await submit(working); working.storage.remove = vi.fn();
    await db.query("insert into website.file_cleanup (path) values ($1)", [`S27/${kept.id}/cv.pdf`]);
    await expect(working.service.eraseExpired()).resolves.toEqual({ erased: 0, pendingFiles: 1 });
    expect(working.storage.remove).not.toHaveBeenCalled();
  });
  it("denies Data API/browser roles, including roles with an inherited table grant", async () => {
    await pg.exec("create role authenticated; grant usage on schema website to authenticated; grant select on website.applications to authenticated; set role authenticated");
    expect((await db.query("select * from website.applications")).rows).toEqual([]);
    await expect(db.query("select * from website.recruiters")).rejects.toMatchObject({ code: "42501" });
    await pg.exec("reset role");
  });
});

describe("bounded uploads and date rules", () => {
  it("accepts exactly 500 KiB and rejects the next byte or malformed encoding", () => {
    const bytes = Buffer.alloc(MAX_CV_BYTES, 65); bytes.set(Buffer.from("%PDF-"));
    expect(parseCv(bytes.toString("base64"))).toHaveLength(MAX_CV_BYTES);
    expect(() => parseCv(Buffer.concat([bytes, Buffer.from("x")]).toString("base64"))).toThrow();
    expect(() => parseCv("%%%not-base64")).toThrow();
    expect(() => websiteBody("x".repeat(768 * 1024 + 1))).toThrow();
    expect(() => websiteBody("{" )).toThrow();
  });
  it("rolls the season at July midnight in Oslo regardless of server timezone", () => {
    expect(applicationSeason(new Date("2026-06-30T21:59:59Z"))).toBe("S26");
    expect(applicationSeason(new Date("2026-06-30T22:00:00Z"))).toBe("S27");
    expect(isApplicationPath({ season: "S27", id: recruiterId }, `S27/${recruiterId}/../cv.pdf`)).toBe(false);
  });
});

describe("optional email", () => {
  it("records skipped email without any provider key or local allowlist match", async () => {
    const f = fixture(); const { id } = await submit(f);
    const row = (await db.query<ApplicationRow>("select * from website.applications where id = $1", [id])).rows[0];
    const send = vi.fn();
    for (const env of [{},
      { HELIX_ENVIRONMENT: "local", WEBSITE_EMAIL_ENABLED: "true", RESEND_API_KEY: "test-key", WEBSITE_EMAIL_TEST_RECIPIENTS: "someone-else@example.test" },
      { HELIX_ENVIRONMENT: "production", RESEND_API_KEY: "test-key" },
      { HELIX_ENVIRONMENT: "local", WEBSITE_EMAIL_ENABLED: "true", RESEND_API_KEY: "test-key", WEBSITE_EMAIL_TEST_RECIPIENTS: input.email },
    ]) {
      await expect(createWebsiteMailer(db, env, send)(row, "confirmation")).resolves.toBe("skipped");
    }
    expect(send).not.toHaveBeenCalled();
    expect((await db.query("select status from website.email_events")).rows).toEqual([{ status: "skipped" }]);
  });
  it("sends to the stored local test recipient at most once and never to caller-supplied recipients", async () => {
    const f = fixture(); const { id } = await submit(f);
    const row = (await db.query<ApplicationRow>("select * from website.applications where id = $1", [id])).rows[0];
    const send = vi.fn(async (_message: WebsiteEmailMessage, _key: string) => undefined);
    const mail = createWebsiteMailer(db, { HELIX_ENVIRONMENT: "local", WEBSITE_EMAIL_ENABLED: "true", RESEND_API_KEY: "test-key", WEBSITE_EMAIL_TEST_RECIPIENTS: input.email }, send);
    await expect(mail(row, "rejection")).resolves.toBe("sent");
    await expect(mail(row, "rejection")).resolves.toBe("sent");
    expect(send).toHaveBeenCalledOnce(); expect(send.mock.calls[0]?.[0]).toMatchObject({ to: input.email });
    expect(websiteEmailMessage(row, "confirmation", "no-reply@helixnmbu.no")).toEqual({
      from: "Helix NMBU <no-reply@helixnmbu.no>", to: input.email,
      template: { id: "takk-for-din-sknad", variables: { POSITION: "Software Engineer" } },
    });
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      from: "Helix NMBU Recruitment <no-reply@helixnmbu.no>",
      subject: "Your application to Helix NMBU — Software Engineer",
      text: expect.stringContaining("After careful consideration, we've decided to move forward with other candidates this time."),
      html: expect.stringContaining("<strong>Software Engineer</strong>"),
    });
  });
});
