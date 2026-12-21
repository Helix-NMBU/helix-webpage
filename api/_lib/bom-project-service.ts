import { BomError } from "../../src/features/Bom/model.js";
import { changeProjectLinks, projectLinkId, type BomProjectIndex, type BomProjectScope } from "../../src/features/Bom/project-links.js";
import { bomWorkspaceSql, lockBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

// Read both sides in one snapshot. No project names or counts are computed
// until both the verified BOM membership and the project's visibility match.
export async function readBomProject(db: CvDatabase, actor: WorkspaceIdentity, projectId: string) {
  const { rows } = await db.query<BomProjectScope>(`
    select to_jsonb(b) as bom, p.id as "projectId", p.revision, coalesce(v.version,0) as "linkVersion",
      project_management.can_access_project(b."viewerId",p.departments,true) as "canManage",
      array(select l.placement_id from project_management.bom_project_links l
        where l.season_code=b.season and l.project_id=p.id order by l.placement_id) as "placementIds"
    from (${bomWorkspaceSql}) b
    join project_management.projects p on p.season=b.season and p.id=$4::uuid
    left join project_management.bom_project_versions v on v.season_code=b.season and v.project_id=p.id
    where project_management.can_access_project(b."viewerId",p.departments)`,
    [actor.userId, actor.googleSub, actor.email, projectLinkId(projectId)]);
  if (!rows[0]) throw new MemberCvError(403, "Project or vehicle access is required.");
  return rows[0];
}

async function readIndex(db: CvDatabase, actor: WorkspaceIdentity) {
  const { rows } = await db.query<BomProjectIndex>(`
    select b.season, coalesce((select jsonb_agg(linked order by linked.name, linked.id)
      from (select p.id,p.name,array_agg(l.placement_id order by l.placement_id) as "placementIds"
        from project_management.bom_project_links l
        join project_management.projects p on p.id=l.project_id and p.season=l.season_code
        where l.season_code=b.season and project_management.can_access_project(b."viewerId",p.departments)
        group by p.id) linked),'[]') as projects
    from (${bomWorkspaceSql}) b`, [actor.userId, actor.googleSub, actor.email]);
  if (!rows[0]) throw new MemberCvError(403, "Current season membership is required.");
  return rows[0];
}

async function withErrors<T>(run: () => Promise<T>) {
  try { return await run(); }
  catch (error) {
    if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    if (code === "23503") throw new MemberCvError(409, "This item has linked records. Check its references before saving.");
    if (code === "23505") throw new MemberCvError(409, "The project or placement changed. Reload before saving.");
    throw error;
  }
}

export function createBomProjectServices(deps: BomDependencies) {
  return {
    async load(token: string, projectId?: unknown) {
      const actor = await deps.authenticate(token);
      if (projectId === undefined) return readIndex(deps.db, actor);
      return withErrors(() => readBomProject(deps.db, actor, projectLinkId(projectId)));
    },
    async save(token: string, projectId: unknown, input: unknown) {
      const actor = await deps.authenticate(token);
      return withErrors(() => deps.transaction(async db => {
        await lockBomWorkspace(db, actor);
        const id = projectLinkId(projectId);
        await db.query("select id from project_management.projects where id=$1 for update", [id]);
        const scope = await readBomProject(db, actor, id);
        const change = changeProjectLinks(scope, input);
        await db.query(change.action === "link"
          ? "insert into project_management.bom_project_links(season_code,project_id,placement_id) values ($1,$2,$3)"
          : "delete from project_management.bom_project_links where season_code=$1 and project_id=$2 and placement_id=$3",
        [scope.bom.season, id, change.placementId]);
        await db.query(`insert into project_management.bom_project_versions(season_code,project_id,version)
          values($1,$2,$3) on conflict(season_code,project_id) do update set version=excluded.version`,
        [scope.bom.season, id, change.linkVersion]);
        return { ...scope, linkVersion: change.linkVersion, placementIds: change.placementIds };
      }));
    },
  };
}
