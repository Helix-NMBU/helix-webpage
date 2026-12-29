import { memberDatabase, type CvDatabase } from "./member-cv-service.js";
import type { CalendarPerson } from "../../src/features/MemberPlatform/calendar-person.js";

// Same visibility as the member directory, limited to the people on the requested events.
const peopleSql = `select m.id, m.email, m.full_name as name, coalesce(to_jsonb(m)->>'photo_url',to_jsonb(u)->>'image') as "avatarUrl", m.helix_role as "helixRole"
  from identity.members m left join neon_auth."user" u on u.id=m.auth_user_id
  where m.email=any($1::text[]) and ((m.auth_user_id is null and m.google_sub is null) or
    (u."emailVerified" is true and u.banned is not true and lower(u.email)=m.email
     and exists(select 1 from neon_auth.account a where a."userId"=u.id and a."providerId"='google' and a."accountId"=m.google_sub)))`;

export type CalendarPeople = Record<string, CalendarPerson>;

export async function calendarPeople(emails: string[], db: CvDatabase = memberDatabase()): Promise<CalendarPeople> {
  const { rows } = await db.query<CalendarPerson & { email: string }>(peopleSql, [emails]);
  return Object.fromEntries(rows.map(({ email, ...person }) => [email, person]));
}
