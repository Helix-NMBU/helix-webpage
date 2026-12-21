import { randomUUID } from "node:crypto";
import { BomError } from "../../src/features/Bom/model.js";
import { projectLinkId } from "../../src/features/Bom/project-links.js";
import {
  demand,
  supplyView,
  validateChange,
  type SupplyMutation,
  type SupplyChange,
  type SupplyData,
} from "../../src/features/Bom/supply/model.js";
import { readBomProject } from "./bom-project-service.js";
import { lockBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

type SupplyKey = [season: string, projectId: string, placementId: string];

// Only project purchase authorities receive eligible references. For other
// projects on this placement return aggregate quantities and validity only.
async function readSupply(db: CvDatabase, actor: WorkspaceIdentity, key: SupplyKey) {
  const { rows } = await db.query<SupplyData>(
    `
    with access as materialized (
      select project_management.can_manage_bom_supply($4,$5,$6,$2) as allowed
    ), eligible as (
      select id,label,approval from project_management.bom_approved_entries
      where season_code=$1 and project_id=$2
    ), registered as (
      select id,budget_item_id as "entryId",label,quantity from project_management.bom_registered_lines
      where season_code=$1 and project_id=$2
    ), committed as (
      select a.id,a.project_id,a.line_id as "lineId",a.quantity,a.valid,a.revision_id as "revisionId",a.unit,
        coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'quantity',r.quantity,'receivedAt',r.received_at)
          order by r.received_at,r.id) from project_management.bom_receipts r where r.allocation_id=a.id),'[]') as receipts
      from project_management.bom_supply_status a
      where a.season_code=$1 and a.placement_id=$3
    )
    select allowed as "canManage",link.supply_version as version,
      (select jsonb_build_object('entryId',d.budget_item_id,'revisionId',d.revision_id,'unit',d.unit)
        from project_management.bom_demand d where allowed and d.season_code=$1 and d.project_id=$2 and d.placement_id=$3) as binding,
      coalesce((select jsonb_agg(e order by e.label) from eligible e
        where allowed),'[]') as entries,
      coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'entryId',r."entryId",'label',r.label,
        'available',greatest(0,least(9007199254740991, floor(r.quantity) -
          coalesce((select sum(quantity) from project_management.bom_supply where line_id=r.id),0)))) order by r.label)
        from registered r where allowed),'[]') as lines,
      coalesce((select jsonb_agg(to_jsonb(c)-'project_id' order by c.id) from committed c
        where c.project_id=$2),'[]') as allocations,
      coalesce((select sum(quantity) from committed where project_id<>$2 and valid),0)::float8 as "otherCommitted",
      coalesce((select sum(r.quantity) from committed c join project_management.bom_receipts r on r.allocation_id=c.id
        where c.project_id<>$2 and c.valid),0)::float8 as "otherReceived",
      exists(select 1 from committed where not valid) as invalidated
    from project_management.bom_project_links link cross join access
    where season_code=$1 and project_id=$2 and placement_id=$3`,
    [...key, actor.userId, actor.googleSub, actor.email],
  );
  if (!rows[0]) throw new BomError("Project or vehicle access is required.", 403);
  return rows[0];
}

async function persist(
  db: CvDatabase,
  key: SupplyKey,
  placement: { revisionId: string; unit: string },
  action: SupplyMutation,
  actorId: string,
) {
  switch (action.action) {
    case "bind":
      await db.query(
        `insert into project_management.bom_demand(season_code,project_id,placement_id,budget_item_id,revision_id,unit)
        values ($1,$2,$3,$4,$5,$6)`,
        [...key, action.entryId, placement.revisionId, placement.unit],
      );
      break;
    case "unbind":
      await db.query(
        "delete from project_management.bom_demand where season_code=$1 and project_id=$2 and placement_id=$3",
        key,
      );
      break;
    case "allocate":
    case "sponsor":
      await db.query(
        `insert into project_management.bom_supply(season_code,project_id,placement_id,id,line_id,quantity,budget_item_id,revision_id,unit)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          ...key,
          randomUUID(),
          action.action === "allocate" ? action.lineId : null,
          action.quantity,
          action.action === "allocate" ? action.entryId : null,
          placement.revisionId,
          placement.unit,
        ],
      );
      break;
    case "settle":
      await db.query(
        `update project_management.bom_supply set quantity=$5
          where season_code=$1 and project_id=$2 and placement_id=$3 and id=$4`,
        [...key, action.id, action.quantity],
      );
      break;
    case "increase":
      await db.query(
        `update project_management.bom_supply set quantity=quantity+$5
          where season_code=$1 and project_id=$2 and placement_id=$3 and id=$4`,
        [...key, action.id, action.quantity],
      );
      break;
    case "receive":
      await db.query(
        "insert into project_management.bom_receipts(id,allocation_id,quantity,recorded_by) values ($1,$2,$3,$4)",
        [action.receiptId, action.id, action.quantity, actorId],
      );
      break;
    case "release":
      await db.query(
        "delete from project_management.bom_supply where season_code=$1 and project_id=$2 and placement_id=$3 and id=$4",
        [...key, action.id],
      );
      break;
  }
  await db.query(
    `update project_management.bom_project_links set supply_version=supply_version+1
    where season_code=$1 and project_id=$2 and placement_id=$3`,
    key,
  );
}

export function createSupplyService(deps: BomDependencies) {
  return async (token: string, project: unknown, placement: unknown, body?: unknown) => {
    try {
      const actor = await deps.authenticate(token);
      const projectId = projectLinkId(project);
      const id = projectLinkId(placement);
      return await deps.transaction(async (db) => {
        if (body !== undefined) {
          // The shared lock serializes reservations across *all* builds and projects.
          // Finance's own lock also serializes with approvals, voids and role changes.
          await lockBomWorkspace(db, actor);
          await db.query("select finance.lock_project_purchase_scope($1,$2,$3,$4,null)", [
            actor.userId,
            actor.googleSub,
            actor.email,
            projectId,
          ]);
        }
        const scope = await readBomProject(db, actor, projectId);
        const row = demand(scope, id);
        const key: SupplyKey = [scope.bom.season, projectId, id];
        const read = async () => supplyView(scope, id, await readSupply(db, actor, key));
        const view = await read();
        if (body === undefined) return view;
        const change = validateChange(view, body as SupplyChange);
        if (!change) return view;
        await persist(db, key, row, change, actor.userId);
        return read();
      });
    } catch (error) {
      if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      if (code === "42501" || code === "P0002") throw new MemberCvError(403, "Project purchase access is required.");
      if (code === "23503" || code === "23505" || code === "40001")
        throw new MemberCvError(409, "Supply or approval changed. Reload before saving.");
      throw error;
    }
  };
}
