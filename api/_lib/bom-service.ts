import { applyBomChange, BomError, parseBomChange } from "../../src/features/Bom/model.js";
import { checkInstalledComponents } from "../../src/features/Bom/stock/model.js";
import { readStockMovements } from "./bom-stock-storage.js";
import type { BomChange, BomWorkspace } from "../../src/features/Bom/types.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

export interface BomDependencies {
  db: CvDatabase;
  authenticate(token: string): Promise<WorkspaceIdentity>;
  transaction<T>(run: (db: CvDatabase) => Promise<T>): Promise<T>;
}

export const bomWorkspaceSql = `
  with season as (
    select code, status, project_management.can_manage_vehicle_catalog($1::uuid,$2,$3) as manager
    from finance.seasons where code = project_management.current_season()
      and project_management.verified_vehicle_catalog_member($1::uuid,$2,$3)
  ), eligible as (
    select m.* from season s cross join lateral project_management.vehicle_responsibility_members(s.code) m
  )
  select s.code as season, s.status = 'closed' as closed, coalesce(v.version,0) as version,
    $1::uuid as "viewerId", s.manager as "canManage",
    array(select r.subsystem_id from project_management.vehicle_subsystem_responsibilities r
      join eligible e on e.id = r.member_id where r.season_code = s.code and r.member_id = $1::uuid
      order by r.subsystem_id) as "editableSubsystemIds",
    coalesce((select jsonb_agg(e order by lower(e.name),e.id) from eligible e),'[]') as members,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'code', c.code, 'systemId', p.id, 'systemName', p.name,
      'archived', c.archived or p.archived,
      'owners', coalesce((select jsonb_agg(jsonb_build_object(
        'memberId', r.member_id, 'name', coalesce(m.full_name,r.recorded_name))
        order by coalesce(m.full_name,r.recorded_name),r.member_id)
        from project_management.vehicle_subsystem_responsibilities r
        left join identity.members m on m.id = r.member_id
        where r.season_code = s.code and r.subsystem_id = c.id),'[]')
      ) order by lower(p.name), lower(c.name), c.id)
      from project_management.vehicle_components c
      join project_management.vehicle_components p on p.id = c.parent_id),'[]') as subsystems,
    coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name) order by lower(b.name),b.id)
      from project_management.bom_builds b where b.season_code = s.code),'[]') as builds,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'partNumber', r.part_number, 'revision', r.revision,
      'name', r.name, 'source', r.source, 'drawingUrl', r.drawing_url)
      order by lower(r.part_number),lower(r.revision),r.id)
      from project_management.bom_revisions r where r.season_code = s.code),'[]') as revisions,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'buildId', p.build_id, 'subsystemId', p.subsystem_id, 'parentId', p.parent_id,
      'revisionId', p.revision_id, 'quantity', p.quantity, 'unit', p.unit, 'ownerId', p.owner_id)
      order by p.id)
      from project_management.bom_placements p where p.season_code = s.code),'[]') as placements,
    coalesce((select jsonb_object_agg(p.id, p.stage) from project_management.bom_placements p
      where p.season_code = s.code and p.stage <> 'designed'),'{}') as stages
  from season s left join project_management.bom_versions v on v.season_code = s.code
  where s.manager or exists (
    select 1 from project_management.department_members dm join project_management.departments d on d.id = dm.department_id
    where dm.member_id = $1::uuid and d.season = s.code
  )`;

export async function readBomWorkspace(db: CvDatabase, identity: WorkspaceIdentity) {
  const { rows } = await db.query<BomWorkspace>(bomWorkspaceSql, [identity.userId, identity.googleSub, identity.email]);
  if (!rows[0]) throw new MemberCvError(403, "Current season membership is required.");
  return rows[0];
}

async function persist(db: CvDatabase, change: BomChange, before: BomWorkspace, after: BomWorkspace) {
  const season = before.season;
  switch (change.action) {
    case "create_build":
      await db.query("insert into project_management.bom_builds(season_code,id,name) values ($1,$2,$3)",
        [season, change.build.id, change.build.name]);
      break;
    case "add_revision": {
      const r = change.revision;
      await db.query(`insert into project_management.bom_revisions
        (season_code,id,kind,part_number,revision,name,source,drawing_url) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [season, r.id, r.kind, r.partNumber, r.revision, r.name, r.source, r.drawingUrl]);
      break;
    }
    case "place_revision": {
      const p = change.placement;
      await db.query(`insert into project_management.bom_placements
        (season_code,id,build_id,subsystem_id,parent_id,revision_id,quantity,unit,owner_id)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [season, p.id, p.buildId, p.subsystemId, p.parentId, p.revisionId, p.quantity, p.unit, p.ownerId]);
      break;
    }
    case "edit_placement": {
      // The validated move can also change the subsystem of every descendant.
      const original = new Map(before.placements.map(p => [p.id, p.subsystemId]));
      const changed = after.placements.filter(p => p.id === change.placement.id || p.subsystemId !== original.get(p.id));
      await db.query(`update project_management.bom_placements p
        set subsystem_id = c."subsystemId", parent_id = c."parentId", revision_id = c."revisionId",
          quantity = c.quantity, unit = c.unit, owner_id = c."ownerId"
        from jsonb_to_recordset($2::jsonb) as c(id uuid,"subsystemId" uuid,"parentId" uuid,"revisionId" uuid,
          quantity integer,unit text,"ownerId" uuid)
        where p.season_code = $1 and p.id = c.id`, [season, JSON.stringify(changed)]);
      break;
    }
    case "remove_placement":
      await db.query("delete from project_management.bom_placements where season_code=$1 and id=$2", [season, change.id]);
      break;
    case "set_stage":
      await db.query("update project_management.bom_placements set stage=$3 where season_code=$1 and id=$2", [season, change.id, change.stage]);
      return;
  }
  await saveBomVersion(db, after);
}

export async function saveBomVersion(db: CvDatabase, { season, version }: BomWorkspace) {
  await db.query(`insert into project_management.bom_versions(season_code,version) values ($1,$2)
    on conflict (season_code) do update set version=excluded.version`, [season, version]);
}

export async function lockBomWorkspace(db: CvDatabase, identity: WorkspaceIdentity) {
  // Serialize with Vehicle systems and responsibility changes before reading the version and the tree.
  await db.query("select pg_advisory_xact_lock(72704,12)");
  await db.query("select 1 from finance.settings where setting_key='current_season' for share");
  await db.query("select 1 from finance.seasons where code=project_management.current_season() for share");
  await db.query("select 1 from project_management.department_members where member_id=$1 for share", [identity.userId]);
  await db.query("select 1 from identity.member_roles where member_id=$1 for share", [identity.userId]);
}

async function save(db: CvDatabase, identity: WorkspaceIdentity, change: BomChange) {
  await lockBomWorkspace(db, identity);
  const before = await readBomWorkspace(db, identity);
  const after = applyBomChange(before, change);
  if (change.action === "edit_placement") {
    const { buildId } = change.placement;
    checkInstalledComponents(after, buildId, await readStockMovements(db, before.season, buildId));
  }
  await persist(db, change, before, after);
  return after;
}

export function createBomServices(deps: BomDependencies) {
  return {
    async load(token: string) { return readBomWorkspace(deps.db, await deps.authenticate(token)); },
    async save(token: string, body: unknown) {
      try {
        const identity = await deps.authenticate(token);
        const change = parseBomChange(body);
        return await deps.transaction(db => save(db, identity, change));
      } catch (error) {
        if (error instanceof MemberCvError) throw error;
        if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
        const code = error && typeof error === "object" && "code" in error ? error.code : null;
        if (code === "23503") throw new MemberCvError(409, "This item has linked records. Check its references before saving.");
        if (code === "23505") throw new MemberCvError(409, "The bill of materials changed. Reload it before saving.");
        throw new MemberCvError(503, "Could not update the bill of materials. Please try again.");
      }
    },
  };
}
