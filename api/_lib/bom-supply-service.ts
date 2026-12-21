import { randomUUID } from "node:crypto";
import { BomError } from "../../src/features/Bom/model.js";
import { projectLinkId } from "../../src/features/Bom/project-links.js";
import {
  demand,
  supplyView,
  validateChange,
  type SupplyAction,
  type SupplyChange,
  type SupplyData,
} from "../../src/features/Bom/supply/model.js";
import { readBomProject } from "./bom-project-service.js";
import { lockBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

// Only project purchase authorities receive eligible references. For other
// projects on this placement only the valid, committed quantity is relevant.
async function readSupply(db: CvDatabase, actor: WorkspaceIdentity, key: string[]) {
  const { rows } = await db.query<SupplyData>(
    `
    with access as materialized (
      select project_management.can_manage_bom_supply($4,$5,$6,$2) as allowed
    ), eligible as (
      select e.id,e.project_id,e.public_ref || ' · ' || e.description as label,e.approved_version_id as approval
      from finance.effective_budget_entries e join finance.seasons s on s.id=e.season_id and s.code=$1
      where (e.approved_version_id is not null or (e.source='legacy' and e.legacy_budget_status='approved'))
        and e.status<>'cancelled' and not e.protected and e.project_id in (
          select project_id from project_management.bom_project_links where season_code=$1 and placement_id=$3)
    ), registered as (
      select l.id,e.id as "entryId",e.project_id,l.public_ref || ' · ' || l.description as label,l.quantity
      from eligible e join finance.purchase_lines l on l.budget_item_id=e.id and not l.unbudgeted
      join finance.purchases p on l.purchase_id=p.id and p.status='registered'
      join finance.seasons s on s.id=p.season_id and s.code=$1
      where (l.project_id is null or l.project_id=e.project_id) and (p.project_id is null or p.project_id=e.project_id)
    ), committed as (
      select a.id,a.project_id,a.line_id as "lineId",a.quantity,
        (r.id is not null and d.revision_id=b.revision_id and d.unit=b.unit) as valid
      from project_management.bom_supply a
      join project_management.bom_demand d using(season_code,project_id,placement_id)
      join project_management.bom_placements b on b.season_code=a.season_code and b.id=a.placement_id
      left join registered r on r.id=a.line_id and r."entryId"=d.budget_item_id and r.project_id=a.project_id
      where a.season_code=$1 and a.placement_id=$3
    )
    select allowed as "canManage",link.supply_version as version,
      (select jsonb_build_object('entryId',d.budget_item_id,'revisionId',d.revision_id,'unit',d.unit)
        from project_management.bom_demand d where allowed and d.season_code=$1 and d.project_id=$2 and d.placement_id=$3) as binding,
      coalesce((select jsonb_agg(to_jsonb(e)-'project_id' order by e.label) from eligible e
        where allowed and e.project_id=$2),'[]') as entries,
      coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'entryId',r."entryId",'label',r.label,
        'available',greatest(0,least(9007199254740991, floor(r.quantity) -
          coalesce((select sum(quantity) from project_management.bom_supply where line_id=r.id),0)))) order by r.label)
        from registered r where allowed and r.project_id=$2),'[]') as lines,
      coalesce((select jsonb_agg(to_jsonb(c)-'project_id' order by c.id) from committed c
        where c.project_id=$2),'[]') as allocations,
      coalesce((select sum(quantity) from committed where project_id<>$2 and valid),0)::float8 as "otherCommitted"
    from project_management.bom_project_links link cross join access
    where season_code=$1 and project_id=$2 and placement_id=$3`,
    [...key, actor.userId, actor.googleSub, actor.email],
  );
  if (!rows[0]) throw new BomError("Project or vehicle access is required.", 403);
  return rows[0];
}

async function persist(
  db: CvDatabase,
  key: string[],
  placement: { revisionId: string; unit: string },
  action: SupplyAction,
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
      await db.query(
        `insert into project_management.bom_supply(season_code,project_id,placement_id,id,line_id,quantity)
        values ($1,$2,$3,$4,$5,$6)`,
        [...key, randomUUID(), action.lineId, action.quantity],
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
        const key = [scope.bom.season, projectId, id];
        const read = async () => supplyView(scope, id, await readSupply(db, actor, key));
        const view = await read();
        if (body === undefined) return view;
        const change = validateChange(view, body as SupplyChange);
        await persist(db, key, row, change);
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
