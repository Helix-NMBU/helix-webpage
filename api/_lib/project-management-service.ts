import { TimedPool } from "./timed-pool.js";
import type { PlannedStep } from "../../src/features/Schedule/plan.js";
import { withStepDeadlines } from "../../src/features/Schedule/deadlines.js";
import type { ProjectWorkspace } from "../../src/features/ProjectManagement/types.js";
import { neonCvServices, type CvDatabase, type WorkspaceIdentity } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";
import { withVerifyFullSsl } from "./pg-ssl.js";
import { parseProjectMutation } from "./project-management-validation.js";

export interface ProjectServices {
  load(token: string): Promise<ProjectWorkspace>;
  mutate(token: string, body: unknown): Promise<ProjectWorkspace>;
}

// A single statement reads one consistent snapshot and the current module grant. Access to a task follows from its
// project, as in can_access_task, so it is decided once for each project instead of once for each task and event.
const workspaceSql = `select project_management.is_department_manager(viewer.id) as "canManage", viewer.id as "viewerId", project_management.current_season() as season,
  '[]'::jsonb as "taskLeadCategories",
  (select jsonb_build_object('revision',s.revision,'phases',s.phases) from project_management.season_schedules s
    where s.season_code=project_management.current_season()) as "seasonSchedule",
  coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'season',d.season,'name',d.name,'revision',d.revision,
    'memberIds',coalesce((select jsonb_agg(dm.member_id order by dm.member_id) from project_management.department_members dm where dm.department_id=d.id),'[]'::jsonb),
    'viewerIds',coalesce((select jsonb_agg(dm.member_id) from project_management.department_members dm where dm.department_id=d.id and dm.access_level='viewer'),'[]'::jsonb),
    'leadIds',coalesce((select jsonb_agg(dm.member_id order by dm.member_id) from project_management.department_members dm where dm.department_id=d.id and dm.is_lead),'[]'::jsonb),'leadId',(select dm.member_id from project_management.department_members dm where dm.department_id=d.id and dm.is_lead order by dm.member_id limit 1)) order by lower(d.name),d.id)
    from project_management.departments d where d.season=project_management.current_season()),'[]'::jsonb) as departments,
  coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'season',p.season,'name',p.name,'description',p.description,
    'status',p.status,'priority',p.priority,'leadIds',p.lead_ids,'category',p.category,'departments',p.departments,
    'moduleKeys',project_management.project_module_keys(p.id,p.category),'createdAt',to_jsonb(p)->>'created_at','startDate',p.start_date,'deadline',p.deadline,'revision',p.revision) order by p.name,p.id)
    from project_management.projects p where p.season = project_management.current_season() and p.id=any(reach.projects)),'[]'::jsonb) as projects,
  coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'season',t.season,'title',t.title,'description',t.description,
    'category',t.category,'projectId',t.project_id,'milestoneId',t.milestone_id,'assigneeIds',coalesce((select jsonb_agg(ta.member_id order by ta.member_id) from project_management.task_assignees ta where ta.task_id=t.id),'[]'::jsonb),'deadline',t.deadline,'startDate',t.start_date,
    'status',t.status,'priority',t.priority,'kind',t.kind,'partnerName',t.partner_name,'blockedReason',t.blocked_reason,
    'revision',t.revision,'creatorId',to_jsonb(t)->>'creator_id','createdAt',t.created_at,'updatedAt',t.updated_at,'completedAt',t.completed_at,
    'historicalEstimate',(select jsonb_build_object('createdDate',h.created_date,'completedDate',h.completed_date,'recordedAt',h.recorded_at,'basis',h.basis) from project_management.task_history_estimates h where h.task_id=t.id order by h.id desc limit 1))
    || case when t.kind='task' then jsonb_build_object('taskType',coalesce(to_jsonb(t)->>'task_type','general')) else '{}'::jsonb end
    order by t.deadline nulls last,t.created_at,t.id) from project_management.tasks t where t.season = project_management.current_season() and (reach.everything or t.project_id=any(reach.projects))),'[]'::jsonb) as tasks,
  coalesce((select jsonb_agg(jsonb_build_object('taskId',e.task_id,'recordedAt',e.recorded_at,
    'category',e.category,'kind',e.kind,'status',e.status) order by e.recorded_at,e.event_id)
    from project_management.task_progress_events e where e.season = project_management.current_season() and (reach.everything or e.task_id in (select t.id from project_management.tasks t where t.season=project_management.current_season() and t.project_id=any(reach.projects)))),'[]'::jsonb) as "progressEvents",
  coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.full_name,'avatarUrl',coalesce(to_jsonb(m)->>'photo_url',to_jsonb(u)->>'image')) order by m.full_name,m.id)
    from identity.members m left join project_management.access eligible on m.id=eligible.member_id
    left join neon_auth."user" u on u.id = m.auth_user_id
    where (eligible.active or exists(select 1 from project_management.department_members dm where dm.member_id=m.id)) and ((m.auth_user_id is null and m.google_sub is null) or (u.banned is not true and u."emailVerified" is true and lower(u.email) = m.email
      and exists(select 1 from neon_auth.account linked where linked."userId" = u.id and linked."providerId" = 'google' and linked."accountId" = m.google_sub)))),'[]'::jsonb) as members,
  coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'componentId',s.component_id,'due',s.due,'status',s.status,'days',s.days,'waitsFor',s.waits_for,'startedOn',s.started_on,'suggested',s.suggested))
    from project_management.schedule_steps(project_management.current_season()) s),'[]'::jsonb) as steps
  from identity.members viewer left join project_management.access a on viewer.id=a.member_id
  join neon_auth."user" auth on auth.id = viewer.auth_user_id
  cross join lateral (select project_management.is_department_manager(viewer.id) as everything,
    array(select p.id from project_management.projects p where project_management.can_access_project(viewer.id,p.departments)) as projects) reach
  where viewer.id = $1::uuid and (a.active or project_management.is_department_manager(viewer.id) or exists(select 1 from project_management.department_members dm where dm.member_id=viewer.id)) and viewer.google_sub = $2 and viewer.email = $3
    and lower(auth.email) = viewer.email and auth."emailVerified" is true and auth.banned is not true
    and exists(select 1 from neon_auth.account linked where linked."userId" = auth.id and linked."providerId" = 'google' and linked."accountId" = viewer.google_sub)`;

export function projectError(error: unknown): never {
  if (error instanceof MemberCvError) throw error;
  const message = error instanceof Error ? error.message : "";
  if (message.includes("invoice_completion_required")) throw new MemberCvError(409, "Open the invoice task and record both the invoice sent date and payment received date before marking it done.");
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (code === "23503" && error && typeof error === "object" && "constraint" in error && error.constraint === "bom_link_task") {
    throw new MemberCvError(409, "Unlink the task's BOM placements before moving or deleting it.");
  }
  if (code === "23503" && error && typeof error === "object" && "constraint" in error && error.constraint === "bom_link_project") {
    throw new MemberCvError(409, "Unlink this project's BOM placements first.");
  }
  if (message.includes("project_p0_obligation_history")) throw new MemberCvError(409, "This project has active P0 purchase obligations and retained financial history. Keep it for reference.");
  if (message.includes("project_financial_history_assignment")) throw new MemberCvError(409, "This project has financial history. Keep its season, responsible department and the departments used by its budget. Create a new project if the work belongs to another season or department.");
  if (message.includes("project_department_exists")) throw new MemberCvError(400, "A department with this name already exists.");
  if (message.includes("project_department_name")) throw new MemberCvError(400, "Department names cannot be changed after creation.");
  if (message.includes("project_department_member")) throw new MemberCvError(400, "Choose active platform members and a Lead who belongs to the department.");
  if (message.includes("project_task_lead_required")) throw new MemberCvError(403, "Only Leads for this project or department can edit or assign tasks. Members can add tasks for themselves.");
  if (message.includes("project_forbidden")) throw new MemberCvError(403, "Project management access is required. Contact your project manager.");
  if (message.includes("project_not_found")) throw new MemberCvError(404, "This task or project is no longer available.");
  if (message.includes("season_schedule_conflict")) throw new MemberCvError(409, "The season schedule changed or is closed. Reload Season Overview before saving.");
  if (message.includes("season_schedule_invalid")) throw new MemberCvError(400, "Keep phase dates within the season and start testing at Car Unveiling.");
  if (message.includes("project_conflict") || code === "23505") throw new MemberCvError(409, "This task or project changed. Reload the workspace before saving again.");
  if (message.includes("projects_require_lead")) throw new MemberCvError(400, "Assign at least one project Lead before saving.");
  if (message.includes("component_plan_locked")) throw new MemberCvError(409, "This belongs to the plan of a subsystem. Change it on the page of the subsystem.");
  if (message.includes("component_step_suggested")) throw new MemberCvError(409, "Confirm the plan for this stage first.");
  if (message.includes("component_choice_open")) throw new MemberCvError(409, "Choose the concept on the page of the subsystem.");
  if (message.includes("component_concept_undecided")) throw new MemberCvError(409, "Choose a concept before starting this.");
  if (message.includes("project_invalid_reference") || code === "23503") throw new MemberCvError(400, "Choose an eligible assignee and a milestone in the same project and area. Place milestones in a project before assigning tasks. Linked milestones cannot be moved or converted while their tasks would become invalid.");
  if (message.includes("project_invalid_hierarchy")) throw new MemberCvError(400, "Place milestones in a project and tasks in a milestone before saving.");
  if (message.includes("project_invalid") || ["23514", "22007", "22008", "22P02", "23502"].includes(code)) throw new MemberCvError(400, "Check the task or project fields and try again.");
  throw new MemberCvError(503, "Could not complete the project management request. Your input has been kept. Try again.");
}

export function createProjectServices(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }): ProjectServices {
  async function read(identity: WorkspaceIdentity): Promise<ProjectWorkspace> {
    const [row] = (await deps.db.query<ProjectWorkspace & { steps: (PlannedStep & { due: string; suggested: boolean })[] }>(workspaceSql, [identity.userId, identity.googleSub, identity.email])).rows;
    if (!row) throw new MemberCvError(403, "Project management access is required. Contact your project manager.");
    const { steps, ...workspace } = row;
    return withStepDeadlines(workspace, steps);
  }
  return {
    async load(token) {
      try { return await read(await deps.authenticate(token)); }
      catch (error) { return projectError(error); }
    },
    async mutate(token, body) {
      try {
        const identity = await deps.authenticate(token);
        const change = parseProjectMutation(body);
        await deps.db.query(change.action === "save_season_schedule" ? "select project_management.save_season_schedule($1::uuid,$2,$3,$4::jsonb)" : change.action === "estimate_history" ? "select project_management.estimate_task_history($1::uuid,$2,$3,$4::jsonb)" : change.action === "save_department" ? "select project_management.save_department($1::uuid,$2,$3,$4::jsonb)" : change.action === "save_project" && change.milestones !== undefined ? "select project_management.create_project_with_milestones($1::uuid,$2,$3,$4::jsonb)" : "select project_management.mutate($1::uuid,$2,$3,$4::jsonb)", [identity.userId, identity.googleSub, identity.email, JSON.stringify(change)]);
        return await read(identity);
      } catch (error) { return projectError(error); }
    },
  };
}

let pool: TimedPool | undefined;
function projectPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new MemberCvError(503, "Project management is not configured.");
  pool ??= new TimedPool({ connectionString: withVerifyFullSsl(connectionString), max: 1 });
  return pool;
}

export async function inProjectTransaction<T>(run: (db: CvDatabase) => Promise<T>): Promise<T> {
  const client = await projectPool().connect();
  let discard = false;
  try {
    await client.query("begin");
    const result = await run({
      async query<R>(sql: string, params?: unknown[]) { return { rows: (await client.query(sql, params)).rows as R[] }; },
    });
    await client.query("commit");
    return result;
  } catch (error) {
    try { await client.query("rollback"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

export function neonProjectDependencies(): Parameters<typeof createProjectServices>[0] {
  const dbPool = projectPool();
  return {
    db: { async query<T>(sql: string, params?: unknown[]) { return { rows: (await dbPool.query(sql, params)).rows as T[] }; } },
    authenticate: token => neonCvServices().authenticate(token),
  };
}

export function neonProjectServices(): ProjectServices {
  return createProjectServices(neonProjectDependencies());
}
