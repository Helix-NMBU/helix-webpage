import type { VercelRequest, VercelResponse } from "@vercel/node";
import { active, fields, id, input, name } from "./sponsor-admin.js";
import { normalizeSponsorEmail, requireAdmin, sponsorBearer, SponsorError, type SponsorAccess, type SponsorDatabase } from "./sponsor-access.js";
import { PARTNER_TIERS, type PartnerAccessList, type PartnerAccount, type PartnerTier } from "../../src/features/PartnerAccess/types.js";

function day(value: unknown): string | null {
  if (value === null) return null;
  const parsed = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new SponsorError(400, "Enter valid agreement dates.");
  return value as string;
}
function revision(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new SponsorError(400, "Reload the partner before saving.");
  return value as number;
}
function tier(value: unknown): PartnerTier | null {
  if (value === null) return null;
  if (!PARTNER_TIERS.includes(value as PartnerTier)) throw new SponsorError(400, "Choose an agreement tier.");
  return value as PartnerTier;
}

// Companies without portal access stay out of this list. They can be pipeline
// prospects, which a request administrator may not be allowed to see.
const LIST = `select o.id, o.name, o.agreement_tier as tier, o.access_revision as revision,
    o.active and o.revoked_at is null as active,
    o.agreement_starts_on::text as "startsOn", o.agreement_ends_on::text as "endsOn",
    case when not o.active or o.revoked_at is not null then 'off'
      when partner.agreement_is_current(o.agreement_starts_on, o.agreement_ends_on) then 'active'
      when partner.agreement_is_current(o.agreement_starts_on, null) then 'ended'
      else 'scheduled' end as state,
    coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.contact_name, 'email', m.invited_email,
        'active', m.status = 'active' and m.revoked_at is null and m.approved_at <= now() and m.starts_at <= now()
          and (m.expires_at is null or m.expires_at > now()),
        'expiresAt', m.expires_at
      ) order by m.invited_email) from partner.memberships m where m.organization_id = o.id), '[]'::jsonb) as contacts
  from partner.organizations o
  where o.active or o.agreement_tier is not null
    or exists (select 1 from partner.memberships m where m.organization_id = o.id)
  order by lower(o.name), o.id`;

const failures: Record<string, [number, string]> = {
  "42501": [403, "Administrator access is required."],
  P0002: [404, "This partner or contact no longer exists. Reload the list."],
  "40001": [409, "This partner changed since you opened it. Reload it before saving again."],
  "21000": [409, "Several companies have this name. Rename the duplicate under Companies first."],
  "22023": [400, "Check the details and try again."],
  "23514": [400, "Check the details and try again."],
};

export function createPartnerAccessHandler({ db, access }: { db: SponsorDatabase; access: SponsorAccess }) {
  const list = async (): Promise<PartnerAccessList> => ({ partners: (await db.query<PartnerAccount>(LIST)).rows });
  return async (req: VercelRequest, res: VercelResponse) => {
    if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
    let operation: unknown;
    try {
      const context = await access.authenticate(sponsorBearer(req.headers.authorization));
      requireAdmin(context);
      if (req.method === "GET") return res.status(200).json(await list());
      const body = input(req.body);
      operation = body.operation;
      let savedId: string;
      if (operation === "partner") {
        fields(body, ["operation", "id", "expectedRevision", "name", "active", "tier", "startsOn", "endsOn"]);
        const creating = body.id === undefined;
        if (!creating && body.name !== undefined) throw new SponsorError(400, "Change the partner name under Companies.");
        const starts = day(body.startsOn), ends = day(body.endsOn), level = tier(body.tier), enabled = active(body.active);
        if (enabled && !level) throw new SponsorError(400, "Choose an agreement tier.");
        if (enabled && !(starts && ends)) throw new SponsorError(400, "Enter the first and last day of the agreement.");
        if (starts && ends && ends < starts) throw new SponsorError(400, "The agreement must end on or after the first day.");
        const { rows } = await db.query<{ id: string }>(
          "select partner.save_access_organization($1::uuid, $2::uuid, $3::integer, $4, $5::boolean, $6, $7::date, $8::date) as id",
          [context.authUserId, creating ? null : id(body.id), creating ? null : revision(body.expectedRevision), creating ? name(body.name) : null, enabled, level, starts, ends],
        );
        savedId = rows[0].id;
      } else if (operation === "contact") {
        fields(body, ["operation", "id", "partnerId", "expectedRevision", "name", "email", "active"]);
        savedId = id(body.partnerId);
        await db.query("select partner.save_access_contact($1::uuid, $2::uuid, $3::integer, $4::uuid, $5, $6, $7::boolean)", [
          context.authUserId, savedId, revision(body.expectedRevision), body.id === undefined ? null : id(body.id),
          name(body.name, true), normalizeSponsorEmail(body.email), active(body.active),
        ]);
      } else throw new SponsorError(400, "Choose a supported change.");
      return res.status(200).json({ ...await list(), savedId });
    } catch (error) {
      if (error instanceof SponsorError) return res.status(error.status).json({ error: error.message });
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code === "23505") return res.status(409).json({
        error: operation === "contact" ? "This partner already has a contact with that email. Edit the existing contact." : "This partner is already in the list. Edit the existing partner.",
      });
      const [status, message] = failures[code] ?? [503, req.method === "GET" ? "Could not load partner access. Try again." : "Could not save partner access. Reload the list before trying again."];
      return res.status(status).json({ error: message });
    }
  };
}
