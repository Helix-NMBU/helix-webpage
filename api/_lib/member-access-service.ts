import { createCvServices, memberDatabase, type CvDatabase, type WorkspaceIdentity } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";

import { isFeatureToggleKey, resolveFeatureToggles, type FeatureToggles } from "../../src/features/MemberPlatform/feature-toggles.js";
import { WORKSPACE_SPACES, type SponsorPageAccess, type WorkspaceSpace } from "../../src/features/Workspace/access.js";
import type { WorkspaceSeason } from "../../src/features/MemberPlatform/workspace-seasons.js";
import { parseMemberChange } from "./workspace-service.js";

export type AccessRole = { key: string; label: string };
export interface MemberAccessServices {
  self(token: string): Promise<{ memberId: string; email: string; name: string; departmentId: string | null; roles: AccessRole[]; features: string[]; featureToggles: FeatureToggles; sponsorPages: SponsorPageAccess; appConnections: { gmail: boolean; calendar: boolean } }>;
  setFeatureToggle(token: string, key: unknown, enabled: unknown): Promise<{ saved: true }>;
  seasons(token: string): Promise<{ seasons: WorkspaceSeason[] }>;
  members(token: string): Promise<{ departments: { id: string; name: string }[]; roles: AccessRole[]; members: { id: string; email: string; name: string; departmentId: string | null; roleKeys: string[]; spaceKeys: WorkspaceSpace[] }[] }>;
  saveWorkspace(token: string, body: unknown): Promise<{ saved: true }>;
  save(token: string, memberId: string, departmentId: string | null, roleKeys: string[]): Promise<{ saved: true }>;
}

export function createMemberAccessServices(deps: { db: CvDatabase; authenticate: (token: string) => Promise<WorkspaceIdentity> }): MemberAccessServices {
  const { db } = deps;
  async function identityAndId(token: string) {
    const identity = await deps.authenticate(token);
    const { rows } = await db.query<{ id: string }>(`select id from identity.members where id = $1::uuid and google_sub = $2 and lower(email) = lower($3)`, [identity.userId, identity.googleSub, identity.email]);
    if (!rows[0]) throw new MemberCvError(403, "Your Google identity no longer matches this profile.");
    return { identity, memberId: rows[0].id };
  }
  async function managesPartnerRequests(memberId: string, email: string) {
    try {
      const { rows } = await db.query<{ allowed: boolean }>(`select exists(
        select 1 from sponsor.staff s join identity.members m on m.id = $1::uuid
        where s.email = lower($2) and s.active and s.role = 'admin'
          and (s.auth_user_id is null or s.auth_user_id = m.auth_user_id)) as allowed`, [memberId, email]);
      return rows[0]?.allowed === true;
    } catch (error) {
      // A database without the sponsor schema has no request administrators.
      if (error && typeof error === "object" && "code" in error && error.code === "42P01") return false;
      throw error;
    }
  }
  async function requireAdmin(memberId: string) {
    const { rows } = await db.query<{ allowed: boolean }>("select identity.member_has_feature($1::uuid, 'member_access.manage') as allowed", [memberId]);
    if (!rows[0]?.allowed) throw new MemberCvError(403, "Platform administrator access is required.");
  }
  return {
    async self(token) {
      const { identity, memberId } = await identityAndId(token);
      // Home badges need only these two flags. Each integration still checks its own credentials.
      const { rows } = await db.query<{ department_id: string | null; roles: AccessRole[]; features: string[]; feature_toggles: unknown; sponsor_pages: Omit<SponsorPageAccess, "requests">; gmail_connected: boolean; calendar_connected: boolean }>(`select md.department_key as department_id,
        exists(select 1 from identity.gmail_connections g where g.member_id = m.id) as gmail_connected,
        exists(select 1 from identity.calendar_connections c where c.member_id = m.id and c.gmail_email = $3) as calendar_connected,
        (select jsonb_object_agg(feature_key, enabled) from identity.feature_toggles) as feature_toggles,
        coalesce((select jsonb_agg(jsonb_build_object('key', r.role_key, 'label', r.label) order by r.sort_order) from identity.member_roles mr join identity.platform_roles r using (role_key) where mr.member_id = m.id), '[]'::jsonb) as roles,
        coalesce((select array_agg(f.feature_key order by pf.sort_order) from identity.member_features(m.id) f join identity.platform_features pf on pf.feature_key = f.feature_key), array[]::text[]) as features,
        jsonb_build_object(
          'pipeline', coalesce(sponsor.pipeline, false),
          'directory', coalesce(sponsor.pipeline, false) and to_regprocedure('partner_deals.save_contact_details(uuid,text,text,uuid,uuid,integer,text,text,text,text)') is not null,
          'agreements', coalesce(sponsor.shared, false),
          'financeReviews', coalesce(partner_deals.finance_reviewer(m.id, $2, $3), false)
        ) as sponsor_pages
        from identity.members m
        left join identity.member_departments md on md.member_id = m.id
        left join lateral partner_deals.capabilities(m.id, $2, $3) sponsor on true
        where m.id = $1::uuid`, [memberId, identity.googleSub, identity.email]);
      const row = rows[0];
      if (!row) throw new MemberCvError(404, "Member not found.");
      return {
        memberId, email: identity.email, name: identity.name, departmentId: row.department_id,
        roles: row.roles, features: row.features, sponsorPages: { ...row.sponsor_pages, requests: await managesPartnerRequests(memberId, identity.email) },
        featureToggles: resolveFeatureToggles(row.feature_toggles),
        appConnections: { gmail: row.gmail_connected, calendar: row.calendar_connected },
      };
    },
    async setFeatureToggle(token, key, enabled) {
      const { memberId } = await identityAndId(token);
      if (!isFeatureToggleKey(key) || typeof enabled !== "boolean") throw new MemberCvError(400, "Choose a valid feature and setting.");
      // Check the actual platform role in the write itself, independently of access grants.
      const { rows } = await db.query(`
        insert into identity.feature_toggles (feature_key, enabled, updated_by_member_id)
        select $2, $3, member_id from identity.member_roles
        where member_id = $1::uuid and role_key = 'platform_administrator'
        on conflict (feature_key) do update set enabled = excluded.enabled,
          updated_by_member_id = excluded.updated_by_member_id, updated_at = now()
        returning feature_key`, [memberId, key, enabled]);
      if (!rows.length) throw new MemberCvError(403, "Platform administrator access is required.");
      return { saved: true };
    },
    async seasons(token) {
      const { memberId } = await identityAndId(token);
      // The actual platform role, independently of access grants, like the feature toggles.
      const { rows: [admin] } = await db.query("select 1 from identity.member_roles where member_id = $1::uuid and role_key = 'platform_administrator'", [memberId]);
      if (!admin) throw new MemberCvError(403, "Platform administrator access is required.");
      const { rows } = await db.query<WorkspaceSeason>(`
        with current as (
          select s.code, s.start_date from finance.settings st join finance.seasons s on s.code = st.setting_value #>> '{}'
          where st.setting_key = 'current_season'
        )
        select s.code, s.start_date::text as "startsOn", s.end_date::text as "endsOn",
          case when s.code = c.code then 'current' when s.start_date > coalesce(c.start_date, current_date) then 'upcoming' else 'earlier' end as state
        from finance.seasons s left join current c on true order by s.start_date desc, s.code desc`);
      return { seasons: rows };
    },
    async members(token) {
      const { memberId } = await identityAndId(token);
      await requireAdmin(memberId);
      const [departmentRows, roleRows, memberRows] = await Promise.all([
        db.query<{ id: string; name: string }>("select department_key as id, name from identity.departments order by sort_order, name, department_key"),
        db.query<AccessRole>("select role_key as key, label from identity.platform_roles order by sort_order"),
        db.query<{ id: string; email: string; name: string; department_id: string | null; role_keys: string[]; space_keys: WorkspaceSpace[] }>(`select m.id, lower(m.email) as email, coalesce(nullif(m.full_name, ''), m.email) as name, md.department_key as department_id,
          coalesce((select array_agg(mr.role_key order by r.sort_order) from identity.member_roles mr join identity.platform_roles r using (role_key) where mr.member_id = m.id), array[]::text[]) as role_keys
           , array_remove(array[
            case when exists(select 1 from project_management.access where member_id=m.id and active) then 'season-overview' end,
            case when identity.member_has_feature(m.id,'recruitment.manage') then 'recruiting' end,
            case when exists(select 1 from identity.member_roles where member_id=m.id and role_key='financials') then 'financials' end,
            case when exists(select 1 from partner_deals.space_access where member_id=m.id and pipeline) then 'pipeline' end,
            case when exists(select 1 from partner_deals.space_access where member_id=m.id and agreements) then 'partner-agreements' end
          ], null) as space_keys
          from identity.members m left join identity.member_departments md on md.member_id = m.id order by lower(m.email)`),
      ]);
      return { departments: departmentRows.rows, roles: roleRows.rows, members: memberRows.rows.map(({ role_keys, department_id, space_keys, ...m }) => ({ ...m, departmentId: department_id, roleKeys: role_keys, spaceKeys: space_keys })) };
    },
    async saveWorkspace(token, body) {
      const { identity, memberId: actorId } = await identityAndId(token);
      await requireAdmin(actorId);
      if (!body || typeof body !== "object") throw new MemberCvError(400, "Check the member access details.");
      const input = body as Record<string, unknown>;
      const change = parseMemberChange({ action: "save_member", id: input.memberId, expectedRevision: input.expectedRevision, name: "Access update", helixRole: null, departments: input.departments });
      const spaces = input.spaceKeys;
      if (!Array.isArray(spaces) || spaces.length > WORKSPACE_SPACES.length || new Set(spaces).size !== spaces.length || spaces.some(key => !WORKSPACE_SPACES.some(space => space.key === key)) || (spaces.includes("pipeline") && !spaces.includes("partner-agreements"))) throw new MemberCvError(400, "Choose valid spaces.");
      try {
        await db.query("select identity.save_workspace_access($1::uuid,$2,$3,$4::jsonb)", [actorId, identity.googleSub, identity.email, JSON.stringify({ memberId: change.id, expectedRevision: change.expectedRevision, departments: change.departments, spaceKeys: spaces, partnerSpacesConfigured: input.partnerSpacesConfigured === true })]);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/forbidden/.test(message)) throw new MemberCvError(403, "Platform administrator access is required.");
        if (/not_found/.test(message)) throw new MemberCvError(404, "This member is no longer available.");
        if (/lead_conflict/.test(message)) throw new MemberCvError(409, "This department already has a Lead. Remove their Lead assignment first.");
        if (/conflict/.test(message)) throw new MemberCvError(409, "This record changed. Reload Members before saving again.");
        if (/invalid/.test(message)) throw new MemberCvError(400, "Check the member access details.");
        throw error;
      }
      return { saved: true };
    },
    async save(token, memberId, departmentId, roleKeys) {
      const { memberId: actorId } = await identityAndId(token);
      await requireAdmin(actorId);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(memberId)) throw new MemberCvError(400, "A valid member ID is required.");
      if (departmentId !== null && (typeof departmentId !== "string" || departmentId.length > 80)) throw new MemberCvError(400, "Choose a valid department.");
      if (!Array.isArray(roleKeys) || roleKeys.length > 5 || roleKeys.some(key => typeof key !== "string") || new Set(roleKeys).size !== roleKeys.length) throw new MemberCvError(400, "Choose valid platform roles.");
      try { await db.query("select identity.save_member_access($1::uuid, $2::text, $3::text[])", [memberId, departmentId, roleKeys]); }
      catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/Member not found/i.test(message)) throw new MemberCvError(404, "Member not found.");
        if (/Invalid|department is required|last Platform administrator/i.test(message)) throw new MemberCvError(400, message);
        throw error;
      }
      return { saved: true };
    },
  };
}

export function neonMemberAccessServices(): MemberAccessServices {
  const db = memberDatabase();
  const cv = createCvServices({ db, storage: { putPdf: async () => { throw new Error("Not used"); }, remove: async () => {}, presign: async () => { throw new Error("Not used"); } } });
  return createMemberAccessServices({ db, authenticate: token => cv.authenticate(token) });
}
