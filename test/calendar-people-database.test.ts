import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { calendarPeople } from "../api/_lib/calendar-people.js";

const id = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const photo = "https://example.invalid/photo.png";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean,image text);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now());`,
  );
  for (const name of ["001_member_cv", "002_member_helix_role"])
    await db.exec(readFileSync(new URL(`../db/migrations/${name}.sql`, import.meta.url), "utf8"));
  for (const [n, name, banned] of [[1, "member", false], [2, "banned", true], [3, "uninvited", false]] as const) {
    const email = `${name}@helixnmbu.no`;
    await db.query(`insert into neon_auth."user" values($1,$2,$3,true,$4,$5)`, [id(n), name, email, banned, photo]);
    await db.query(`insert into neon_auth.account("accountId","providerId","userId") values($1,'google',$2)`, [`google-${n}`, id(n)]);
    await db.query(
      `insert into identity.members(id,auth_user_id,google_sub,email,full_name,helix_role) values($1,$1,$2,$3,$4,'Engineer')`,
      [id(n), `google-${n}`, email, name],
    );
  }
}, 30_000);
afterAll(() => db.close());

it("prefers the photo from the latest sign-in and works before the photo migration", async () => {
  const avatar = async () => (await calendarPeople(["member@helixnmbu.no"], db))["member@helixnmbu.no"].avatarUrl;
  expect(await avatar()).toBe(photo);
  const migration = readFileSync(new URL("../db/migrations/121_member_photo.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.exec(migration);
  expect(await avatar()).toBe(photo);
  const latest = "https://lh3.googleusercontent.com/a/new";
  await db.query("update identity.members set photo_url=$1 where id=$2", [latest, id(1)]);
  expect(await avatar()).toBe(latest);
  await db.query("update identity.members set photo_url=null");
  await expect(db.query("update identity.members set photo_url='http://example.invalid/a'")).rejects.toThrow("members_photo_url_check");
});

it("returns photos and roles only for active members who were asked for", async () => {
  await expect(
    calendarPeople(["member@helixnmbu.no", "banned@helixnmbu.no", "guest@example.invalid"], db),
  ).resolves.toEqual({
    "member@helixnmbu.no": { id: id(1), name: "member", avatarUrl: photo, helixRole: "Engineer" },
  });
});
