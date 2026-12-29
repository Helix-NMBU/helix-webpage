import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { UnsecuredJWT } from "jose";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createCvServices, type CvDatabase } from "../../../api/_lib/member-cv-service.js";

const userId = "10000000-0000-4000-8000-00000000000a";
const email = "member@helixnmbu.no";
const sub = "google-member";
const photo = "https://lh3.googleusercontent.com/a/photo=s96-c";
const storage = { putPdf: vi.fn(), remove: vi.fn(), presign: vi.fn() };
let pg: PGlite;

const idToken = (picture: unknown, exp: number | string = "1h") => new UnsecuredJWT({ picture }).setExpirationTime(exp).encode();
const verified = (picture: string | undefined, googleSub = sub) =>
  vi.fn(async () => ({ email, emailVerified: true, hd: "helixnmbu.no", googleSub, ...(picture ? { picture } : {}) }));
const signIn = (verifyGoogle = verified(photo), db: CvDatabase = pg) =>
  createCvServices({ db, storage, verifySession: async () => ({ userId }), verifyGoogle }).authenticate("session");
const storeToken = (token: string | null) => pg.query(`update neon_auth.account set "idToken"=$1`, [token]);
const savedPhoto = async () => (await pg.query<{ photo_url: string | null }>("select photo_url from identity.members")).rows[0]?.photo_url;

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`create schema neon_auth;
    create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,image text);
    create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"idToken" text,"createdAt" timestamptz default now());`);
  for (const name of ["001_member_cv", "002_member_helix_role", "003_admin_managed_member_names", "121_member_photo"])
    await pg.exec(readFileSync(new URL(`../../../db/migrations/${name}.sql`, import.meta.url), "utf8"));
  await pg.query(`insert into neon_auth."user" values($1,'Member',$2,true,false,null)`, [userId, email]);
  await pg.query(`insert into neon_auth.account("accountId","providerId","userId") values($1,'google',$2)`, [sub, userId]);
}, 30_000);
beforeEach(async () => {
  await pg.exec("delete from identity.members");
  await storeToken(idToken(photo));
  await signIn(verified(undefined));
});
afterAll(() => pg.close());

it("saves the photo on a member's first sign-in", async () => {
  await pg.exec("delete from identity.members");
  await signIn();
  expect(await savedPhoto()).toBe(photo);
});

it("fills in a missing photo, then leaves an unchanged one alone", async () => {
  expect(await savedPhoto()).toBeNull();
  expect(await signIn()).toMatchObject({ avatarUrl: photo });
  expect(await savedPhoto()).toBe(photo);
  const again = verified(photo);
  expect(await signIn(again)).toMatchObject({ avatarUrl: photo });
  expect(again).not.toHaveBeenCalled();
});

it("uses the login photo until a newer one is saved", async () => {
  expect(await signIn(verified(undefined))).not.toHaveProperty("avatarUrl");
  const login = "https://lh3.googleusercontent.com/a/login";
  await pg.query('update neon_auth."user" set image=$1', [login]);
  try {
    expect(await signIn(verified(undefined))).toMatchObject({ avatarUrl: login });
    expect(await signIn()).toMatchObject({ avatarUrl: photo });
  } finally {
    await pg.exec('update neon_auth."user" set image=null');
  }
});

it("replaces a changed photo and keeps the old one when Google sends none", async () => {
  await signIn();
  const next = "https://lh3.googleusercontent.com/a/next";
  await storeToken(idToken(next));
  await signIn(verified(next));
  expect(await savedPhoto()).toBe(next);
  await storeToken(idToken(undefined));
  await signIn(verified(undefined));
  expect(await savedPhoto()).toBe(next);
});

it.each([
  ["expired token", () => idToken(photo, 1)],
  ["unreadable token", () => "not-a-token"],
  ["missing token", () => null],
  ["address outside Google", () => idToken("https://example.invalid/a.png")],
  ["insecure address", () => idToken("http://lh3.googleusercontent.com/a/photo")],
])("skips verification for an %s", async (_, token) => {
  await storeToken(token());
  const verify = verified(photo);
  await signIn(verify);
  expect(verify).not.toHaveBeenCalled();
  expect(await savedPhoto()).toBeNull();
});

it("ignores a token that fails verification or belongs to another Google account", async () => {
  await createCvServices({ db: pg, storage, verifySession: async () => ({ userId }), verifyGoogle: async () => null }).authenticate("session");
  await signIn(verified(photo, "google-other"));
  expect(await savedPhoto()).toBeNull();
});

it("still signs in when the photo cannot be saved", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const db: CvDatabase = { query: async <T,>(sql: string, params?: unknown[]) => {
    if (sql.startsWith("update identity.members")) throw new Error("write failed");
    return pg.query<T>(sql, params);
  } };
  await expect(signIn(verified(photo), db)).resolves.toMatchObject({ email });
  expect(log).toHaveBeenCalledWith("Member photo sync failed.", { code: null });
  log.mockRestore();
});
