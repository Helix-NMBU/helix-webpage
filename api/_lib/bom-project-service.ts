import { BomError } from "../../src/features/Bom/model.js";
import { changeProjectLinks, projectLinkId, type BomProjectIndex, type BomProjectScope } from "../../src/features/Bom/project-links.js";
import { bomWorkspaceSql, lockBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

// Pipeline reminders are synthesized in My tasks and never enter this task table.
function taskLinksSql(linkedOnly: boolean) {
  // Resolve one drawing per exact revision in the same snapshot as the authorized task links.
  const drawings = `coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'partNumber', r.part_number, 'revision', r.revision, 'name', r.name,
        'kind', r.kind, 'source', r.source, 'drawingUrl', r.drawing_url) order by r.part_number,r.revision,r.id)
      from project_management.bom_revisions r
      where r.season_code=t.season and r.id in (
        select x.revision_id from project_management.bom_placements x
        where x.season_code=t.season and x.id=any(task_placements.ids)
      )), '[]')`;
  return `coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'placementIds', task_placements.ids
      ${linkedOnly ? `, 'revisions', ${drawings}` : ", 'revision', t.revision, 'canManage', project_management.can_access_task(b.\"viewerId\",t.id,true)"}
    ) order by lower(t.title),t.id)
    from project_management.tasks t
    cross join lateral (
      select array(select x.placement_id from project_management.bom_task_links x
        where x.season_code=t.season and x.project_id=t.project_id and x.task_id=t.id order by x.placement_id) as ids
    ) task_placements
    where t.season=p.season and t.project_id=p.id and t.kind='task' and not project_management.is_suggested(t.id)
      and project_management.can_access_task(b."viewerId",t.id)
      ${linkedOnly ? "and cardinality(task_placements.ids)>0" : ""}),'[]')`;
}

// Read both sides in one snapshot. No project names or counts are computed
// until both the verified BOM membership and the project's visibility match.
export async function readBomProject(db: CvDatabase, actor: WorkspaceIdentity, projectId: string) {
  const { rows } = await db.query<BomProjectScope>(`
    select to_jsonb(b) as bom, p.id as "projectId", p.revision, coalesce(v.version,0) as "linkVersion",
      project_management.can_access_project(b."viewerId",p.departments,true) as "canManage",
      ${taskLinksSql(false)} as tasks,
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
    select b.season, b."viewerId", b.version,
      coalesce((select jsonb_object_agg(q.placement_id, jsonb_build_object(
        'committed',q.committed,'received',q.received,'invalidated',q.invalidated))
        from (select a.placement_id, bool_or(not a.valid) as invalidated,
          sum(case when a.valid then a.quantity else 0 end) as committed,
          sum(case when a.valid then coalesce((select sum(r.quantity)
            from project_management.bom_receipts r where r.allocation_id=a.id),0) else 0 end) as received
          from project_management.bom_supply_status a where a.season_code=b.season
          group by a.placement_id) q),'{}') as supply,
      coalesce((select jsonb_agg(linked order by linked.name, linked.id)
      from (select p.id,p.name,${taskLinksSql(true)} as tasks,array_agg(l.placement_id order by l.placement_id) as "placementIds"
        from project_management.bom_project_links l
        join project_management.projects p on p.id=l.project_id and p.season=l.season_code
        where l.season_code=b.season and project_management.can_access_project(b."viewerId",p.departments)
        group by p.id) linked),'[]') as projects
    from (${bomWorkspaceSql}) b`, [actor.userId, actor.googleSub, actor.email]);
  if (!rows[0]) throw new MemberCvError(403, "Current season membership is required.");
  return rows[0];
}

export async function withErrors<T>(run: () => Promise<T>) {
  try { return await run(); }
  catch (error) {
    if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    if (code === "23503" && error && typeof error === "object" && "constraint" in error && error.constraint === "bom_link_project_placement") {
      throw new MemberCvError(409, "Unlink this placement from its tasks first.");
    }
    if (code === "23503" && error && typeof error === "object" && "constraint" in error &&
        ["bom_open_supply", "bom_demand_season_code_project_id_placement_id_fkey"].includes(String(error.constraint))) {
      throw new MemberCvError(409, "Settle outstanding supply and unlink the budget entry first.");
    }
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
        if (input && typeof input === "object" && "taskId" in input) {
          await db.query("select id from project_management.tasks where project_id=$1 and id=$2 for share", [id, projectLinkId(input.taskId)]);
        }
        const scope = await readBomProject(db, actor, id);
        const change = changeProjectLinks(scope, input);
        const params = [scope.bom.season, id, change.placementId];
        if (change.taskId) {
          await db.query(change.adding
            ? "insert into project_management.bom_task_links(season_code,project_id,placement_id,task_id) values ($1,$2,$3,$4)"
            : "delete from project_management.bom_task_links where season_code=$1 and project_id=$2 and placement_id=$3 and task_id=$4",
          [...params, change.taskId]);
        } else {
          await db.query(change.adding
            ? "insert into project_management.bom_project_links(season_code,project_id,placement_id) values ($1,$2,$3)"
            : "delete from project_management.bom_project_links where season_code=$1 and project_id=$2 and placement_id=$3", params);
        }
        await db.query(`insert into project_management.bom_project_versions(season_code,project_id,version)
          values($1,$2,$3) on conflict(season_code,project_id) do update set version=excluded.version`,
        [scope.bom.season, id, change.next.linkVersion]);
        return change.next;
      }));
    },
  };
}
