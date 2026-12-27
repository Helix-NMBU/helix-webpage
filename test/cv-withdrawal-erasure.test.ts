import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { emptyCv } from "../src/features/MemberCV/model.js";

const migration = (name: string) => readFileSync(new URL(`../db/migrations/${name}`, import.meta.url), "utf8");
const ids = ["1", "2"].map(n => `10000000-0000-4000-8000-00000000000${n}`);
const data = (name: string) => JSON.stringify({
  ...emptyCv(name, "private@example.no"), phone: "12345678", fieldOfStudy: "Robotics", graduationYear: "2027",
  education: [{ id: "nmbu", institution: "NMBU", degree: "Master", startDate: "2024", endDate: "2027", description: "" }],
});
const sharing = JSON.stringify({ cv: false, email: true, phone: true });

it("erases data left by earlier withdrawals and by later ones, but keeps drafts and published CVs", async () => {
  const db = new PGlite();
  const commit = (id: string, action: string, revision: number) =>
    db.query("select cv.commit_member_cv($1,$2,$3,$4::jsonb,$5::jsonb,null)", [id, action, revision, action === "publish" ? data(id) : null, sharing]);
  const state = async (id: string) => (await db.query(
    `select d.visible, d.full_name, d.contact_email, d.phone, d.field_of_study, d.share_email,
       (select count(*)::int from cv.publications p where p.member_id = d.member_id and p.snapshot is not null) as copies,
       (select draft->>'fullName' from cv.documents where member_id = d.member_id) as draft
     from cv.directory_entries d where d.member_id = $1`, [id])).rows[0];
  const erased = (id: string) => ({ visible: false, full_name: null, contact_email: null, phone: null, field_of_study: null, share_email: false, copies: 0, draft: id });
  try {
    await db.exec(`create schema neon_auth;
      create table neon_auth."user"(id uuid primary key, name text, email text, "emailVerified" boolean, banned boolean, "createdAt" timestamptz default now(), "updatedAt" timestamptz default now());
      create table neon_auth.account(id uuid primary key default gen_random_uuid(), "accountId" text, "providerId" text, "userId" uuid references neon_auth."user"(id), "idToken" text, "createdAt" timestamptz default now(), "updatedAt" timestamptz default now());`);
    // Rebuild the schema as it was before withdrawal erased anything.
    const current = migration("001_member_cv.sql");
    const earlier = current
      .replace(/alter table cv\.(publications|directory_entries) alter column \w+ drop not null;/g, "")
      .replace(/    update cv\.publications set snapshot = null, path = null where member_id = p_member_id;\n/, "")
      .replace(/      full_name = null, contact_email = null, phone = null, linkedin = null,\n.*\n.*updated_at = now\(\)/, "      contact_email = null, phone = null, cv_path = null, updated_at = now()");
    expect(earlier).not.toBe(current);
    await db.exec(earlier);
    for (const id of ids) {
      await db.query(`insert into neon_auth."user"(id,name,email,"emailVerified",banned) values($1::uuid,$1::uuid::text,$1::uuid||'@helixnmbu.no',true,false)`, [id]);
      await db.query("insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1::uuid,$1::uuid,$1::uuid::text,$1::uuid||'@helixnmbu.no',$1::uuid::text)", [id]);
      await db.query("insert into cv.documents(member_id,draft,sharing) values($1,$2::jsonb,$3::jsonb)", [id, data(id), sharing]);
      await commit(id, "publish", 0);
    }
    const [withdrawn, published] = ids;
    await commit(withdrawn, "withdraw", 1);
    expect(await state(withdrawn)).toMatchObject({ visible: false, full_name: withdrawn, copies: 1 });
    const before = await state(published);

    for (let run = 0; run < 2; run++) await db.exec(migration("116_cv_withdrawal_erasure.sql"));
    expect(await state(withdrawn)).toEqual(erased(withdrawn));
    expect(await state(published)).toEqual(before);
    expect(before).toMatchObject({ visible: true, copies: 1, contact_email: "private@example.no" });

    await commit(published, "withdraw", 1);
    expect(await state(published)).toEqual(erased(published));
    await commit(withdrawn, "publish", 2);
    expect(await state(withdrawn)).toMatchObject({ visible: true, full_name: withdrawn, copies: 1 });
    expect((await db.query("select has_function_privilege('public','cv.commit_member_cv(uuid,text,integer,jsonb,jsonb,text)','execute') as allowed")).rows[0]).toEqual({ allowed: false });
  } finally { await db.close(); }
}, 30_000);

it("installs the same function as 001", () => {
  const body = (sql: string) => /create or replace function cv\.commit_member_cv\([\s\S]*?\nend\n\$\$;/.exec(sql)?.[0];
  expect(body(migration("116_cv_withdrawal_erasure.sql"))).toBe(body(migration("001_member_cv.sql")));
});
