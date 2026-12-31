import { randomUUID } from "node:crypto";
import {
  applyScheduleChange, finishDesign, followConcepts, parseScheduleChange, ScheduleError, usualSteps, type Schedule, type ScheduleChange, type ScheduledComponent, type Step, type StepFields,
} from "../../src/features/Schedule/schedule.js";
import { withErrors } from "./bom-project-service.js";
import { lockBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { projectError } from "./project-management-service.js";

// Everyone who can open the bill of materials sees the schedule of the whole car. Task descriptions and comments stay
// with the people who can open the project.
const scheduleSql = `
  with season as (
    select code,status from finance.seasons where code=project_management.current_season()
      and project_management.verified_vehicle_catalog_member($1::uuid,$2,$3)
      and (project_management.can_manage_vehicle_catalog($1::uuid,$2,$3) or exists(select 1 from project_management.department_members dm
        join project_management.departments d on d.id=dm.department_id where dm.member_id=$1::uuid and d.season=code))
  ), scope as (
    select p.*,project_management.component_access($1::uuid,$2,$3,p.id) as level from season s join project_management.projects p on p.season=s.code
    where exists(select 1 from project_management.project_components c where c.project_id=p.id)
  )
  select s.code as season,$1::uuid as "viewerId",s.status='closed' as closed,
    (select phase->>'endDate' from project_management.season_schedules c cross join jsonb_array_elements(c.phases) phase
      where c.season_code=s.code and phase->>'id'='construction') as "seasonEnd",
    coalesce((select jsonb_agg(m order by lower(m.name),m.id) from project_management.vehicle_responsibility_members(s.code) m),'[]') as members,
    coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'access',p.level,'deadline',p.deadline,'memberIds',
        coalesce((select jsonb_agg(distinct dm.member_id) from project_management.departments d
          join project_management.department_members dm on dm.department_id=d.id and dm.access_level in ('member','lead')
          where d.season=p.season and d.name=any(p.departments)),'[]')) order by lower(p.name),p.id) from scope p),'[]') as projects,
    coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'projectId',c.project_id,'subsystemId',c.subsystem_id,'name',v.name,'system',parent.name,'readyAt',c.ready_at,'due',m.deadline,
        'openFeedback',project_management.open_feedback(c.id),
        'owners',coalesce((select jsonb_agg(jsonb_build_object('memberId',r.member_id,'name',coalesce(i.full_name,r.recorded_name)) order by lower(coalesce(i.full_name,r.recorded_name)),r.member_id)
          from project_management.vehicle_subsystem_responsibilities r left join identity.members i on i.id=r.member_id
          where r.subsystem_id=c.subsystem_id and r.season_code=s.code),'[]'),
        'sources',coalesce((select jsonb_agg(distinct i.source) from project_management.project_component_items i
          join project_management.project_component_concepts n on n.id=i.concept_id where n.component_id=c.id and n.chosen),'[]'),
        'supplies',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',case when i.placement_id is not null then i.description end,'quantity',i.quantity,'source',i.source,
            'supply',o.supply,'deliveryOn',case when o.supply='ordered' then i.delivery_on end,'extra',i.extra) order by i.position) from project_management.project_component_items i
          cross join lateral project_management.item_supply(i) o(supply) join project_management.project_component_concepts n on n.id=i.concept_id where n.component_id=c.id and n.chosen),'[]'),
        'confirmations',(select coalesce(jsonb_agg(jsonb_build_object('stage',f.stage,'name',i.full_name,'at',f.confirmed_at)),'[]')
          from project_management.stage_confirmations f left join identity.members i on i.id=f.confirmed_by where f.component_id=c.id),
        'choiceStepId',c.choice_task_id,'concepts',(select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'name',n.name,'chosen',n.chosen,'stepId',n.task_id) order by n.position),'[]')
          from project_management.project_component_concepts n where n.component_id=c.id)) order by lower(v.name),c.id)
      from project_management.project_components c join scope p on p.id=c.project_id
      join project_management.vehicle_components v on v.id=c.subsystem_id left join project_management.vehicle_components parent on parent.id=v.parent_id
      left join project_management.tasks m on m.id=c.milestone_id),'[]') as components,
    coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'componentId',x.component_id,'title',t.title,'type',coalesce(t.task_type,'general'),'status',t.status,
        'days',x.days,'machine',x.machine,'waitsFor',x.waits_for,'startedOn',x.started_on,'suggested',x.suggested,'revision',t.revision,
        'assigneeIds',coalesce((select jsonb_agg(a.member_id order by a.member_id) from project_management.task_assignees a where a.task_id=t.id),'[]')) order by t.created_at,t.id)
      from project_management.schedule_steps(s.code) x join project_management.tasks t on t.id=x.id),'[]') as steps
  from season s`;

/** Undefined for somebody outside the current season. */
export async function findSchedule(db: CvDatabase, actor: WorkspaceIdentity): Promise<Schedule | undefined> {
  return (await db.query<Schedule>(scheduleSql, [actor.userId, actor.googleSub, actor.email])).rows[0];
}
async function read(db: CvDatabase, actor: WorkspaceIdentity): Promise<Schedule> {
  const schedule = await findSchedule(db, actor);
  if (!schedule) throw new MemberCvError(403, "Current season membership is required.");
  return schedule;
}

async function saveAssignees(db: CvDatabase, id: string, assigneeIds: string[]) {
  await db.query("delete from project_management.task_assignees where task_id=$1", [id]);
  await db.query("insert into project_management.task_assignees(task_id,member_id) select $1,unnest($2::uuid[])", [id, assigneeIds]);
}
async function savePlan(db: CvDatabase, { id, days, machine, suggested }: Pick<Step, "id" | "days" | "machine" | "suggested">) {
  await db.query(`insert into project_management.task_plans(task_id,days,machine,suggested) values($1,$2,$3,$4)
    on conflict(task_id) do update set days=excluded.days,machine=excluded.machine,suggested=excluded.suggested`, [id, days, machine, suggested]);
}
async function saveLinks(db: CvDatabase, steps: Pick<Step, "id" | "waitsFor">[]) {
  for (const { id, waitsFor } of steps) {
    await db.query("delete from project_management.task_links where task_id=$1", [id]);
    await db.query("insert into project_management.task_links(task_id,waits_for) select $1,unnest($2::uuid[])", [id, waitsFor]);
  }
}
const removeStep = (db: CvDatabase, id: string) => db.query("delete from project_management.tasks where id=$1", [id]);
const saveStatus = (db: CvDatabase, id: string, status: Step["status"]) => db.query(`update project_management.tasks set status=$2,blocked_reason='',
  completed_at=case when $2='done' then coalesce(completed_at,now()) end,revision=revision+1,updated_at=now() where id=$1`, [id, status]);
/** Steps are ordinary tasks in the component's milestone. */
async function addStep(db: CvDatabase, actor: WorkspaceIdentity, component: ScheduledComponent, step: Pick<Step, "id" | "suggested" | keyof StepFields>) {
  // Each step gets its own time, which keeps them in order.
  await db.query(`insert into project_management.tasks(id,season,creator_id,title,description,category,project_id,milestone_id,task_type,status,priority,kind,partner_name,blocked_reason,created_at)
    select $1,p.season,$2,$3,'',p.category,p.id,c.milestone_id,$4,'todo','normal','task','','',clock_timestamp()
    from project_management.project_components c join project_management.projects p on p.id=c.project_id where c.id=$5`,
    [step.id, actor.userId, step.title, step.type, component.id]);
  await saveAssignees(db, step.id, step.assigneeIds);
  await savePlan(db, step);
  await saveLinks(db, [step]);
}

async function plan(db: CvDatabase, actor: WorkspaceIdentity, schedule: Schedule, { id, projectId, name, due }: ScheduledComponent) {
  const component = schedule.components.find(item => item.id === id)!;
  // A milestone that somebody already made for this component keeps its date and tasks.
  const [existing] = (await db.query<{ id: string; steps: number }>(`select m.id,(select count(*)::integer from project_management.tasks t where t.milestone_id=m.id) as steps
    from project_management.tasks m where m.project_id=$1 and m.kind='milestone' and lower(m.title)=lower($2) and m.status not in ('done','cancelled')
      and not exists(select 1 from project_management.project_components c where c.milestone_id=m.id) order by m.created_at,m.id limit 1`, [projectId, name])).rows;
  const milestoneId = existing?.id ?? randomUUID();
  if (!existing) await db.query(`insert into project_management.tasks(id,season,creator_id,title,description,category,project_id,deadline,status,priority,kind,partner_name,blocked_reason)
    select $1,season,$2,$3,'',category,id,$4::date,'todo','normal','milestone','','' from project_management.projects where id=$5`, [milestoneId, actor.userId, name, due, projectId]);
  await db.query("update project_management.project_components set milestone_id=$1 where id=$2", [milestoneId, id]);
  if (existing?.steps) return;
  const memberIds = schedule.projects.find(project => project.id === projectId)!.memberIds;
  for (const step of usualSteps(component, memberIds, randomUUID)) await addStep(db, actor, component, step);
}

async function persist(db: CvDatabase, actor: WorkspaceIdentity, change: ScheduleChange, before: Schedule, after: Schedule) {
  const component = "componentId" in change ? after.components.find(item => item.id === change.componentId)! : undefined;
  const step = "id" in change ? after.steps.find(item => item.id === change.id) : undefined;
  switch (change.action) {
    case "planComponent": return plan(db, actor, before, component!);
    case "setDue":
      await db.query(`update project_management.tasks set deadline=$1::date,revision=revision+1,updated_at=now()
        where id=(select milestone_id from project_management.project_components where id=$2)`, [change.due, change.componentId]);
      return;
    case "confirmStage": {
      const { componentId, stage } = change, earlier = new Set(before.steps);
      const confirmed = after.steps.filter(item => !earlier.has(item)).map(item => item.id);
      await db.query("update project_management.task_plans set suggested=false where task_id=any($1::uuid[])", [confirmed]);
      await db.query("update project_management.tasks set revision=revision+1,updated_at=now() where id=any($1::uuid[])", [confirmed]);
      await db.query(`insert into project_management.stage_confirmations(component_id,stage,confirmed_by) values($1,$2,$3)
        on conflict(component_id,stage) do update set confirmed_by=excluded.confirmed_by,confirmed_at=now()`, [componentId, stage, actor.userId]);
      return;
    }
    case "addStep":
      await addStep(db, actor, component!, step!);
      await saveLinks(db, after.steps.filter(item => item !== step && !before.steps.includes(item)));
      return;
    case "saveStep":
      await db.query("update project_management.tasks set title=$2,task_type=$3,revision=revision+1,updated_at=now() where id=$1", [change.id, step!.title, step!.type]);
      await saveAssignees(db, change.id, step!.assigneeIds);
      await savePlan(db, step!);
      await saveLinks(db, [step!]);
      return;
    case "setStatus":
      await saveStatus(db, change.id, change.status);
      return;
    case "removeStep":
      await removeStep(db, change.id);
      await saveLinks(db, after.steps.filter(item => !before.steps.includes(item)));
  }
}

/** Saves the steps that follow from a change to the component itself. */
async function saveSteps(db: CvDatabase, actor: WorkspaceIdentity, component: ScheduledComponent, before: Step[], after: Step[]) {
  const earlier = new Map(before.map(step => [step.id, step])), kept = new Set(after.map(step => step.id));
  for (const step of after) {
    const old = earlier.get(step.id);
    if (!old) { await addStep(db, actor, component, step); continue; }
    if (old.title !== step.title) await db.query("update project_management.tasks set title=$2,revision=revision+1,updated_at=now() where id=$1", [step.id, step.title]);
    // First, because work on a suggested step is refused.
    if (old.suggested !== step.suggested) await db.query("update project_management.task_plans set suggested=$2 where task_id=$1", [step.id, step.suggested]);
    if (old.status !== step.status) await saveStatus(db, step.id, step.status);
  }
  for (const step of before) if (!kept.has(step.id)) await removeStep(db, step.id);
  // Links come last, because they can lead to steps that were just added.
  await saveLinks(db, after.filter(step => earlier.get(step.id)?.waitsFor !== step.waitsFor));
}
async function saveConceptSteps(db: CvDatabase, actor: WorkspaceIdentity, schedule: Schedule, component: ScheduledComponent, before?: ScheduledComponent) {
  const { steps, concepts, choiceStepId } = followConcepts(schedule, component.id, before, randomUUID);
  await saveSteps(db, actor, component, schedule.steps, steps);
  for (const { id, stepId } of concepts) await db.query("update project_management.project_component_concepts set task_id=$2 where id=$1 and task_id is distinct from $2", [id, stepId]);
  await db.query("update project_management.project_components set choice_task_id=$2 where id=$1 and choice_task_id is distinct from $2", [component.id, choiceStepId]);
}

async function change(db: CvDatabase, actor: WorkspaceIdentity, input: ScheduleChange) {
  const before = await read(db, actor);
  await persist(db, actor, input, before, applyScheduleChange(before, input));
  if (input.action !== "planComponent") return;
  const schedule = await read(db, actor);
  await saveConceptSteps(db, actor, schedule, schedule.components.find(item => item.id === input.componentId)!);
}
/** Runs a change to the component itself, and brings its steps in line: a new component gets a plan, and the steps follow its concepts and its design. */
export async function withComponentSteps(db: CvDatabase, actor: WorkspaceIdentity, componentId: string, run: () => Promise<unknown>) {
  const componentIn = (schedule?: Schedule) => schedule?.components.find(item => item.id === componentId);
  const before = componentIn(await findSchedule(db, actor));
  await run();
  const schedule = await findSchedule(db, actor);
  const component = componentIn(schedule);
  if (!schedule || !component) return;
  if (!component.due) {
    const target = schedule.projects.find(project => project.id === component.projectId)?.deadline ?? schedule.seasonEnd;
    if (target) await change(db, actor, { action: "planComponent", componentId });
  } else if (component.readyAt) await saveSteps(db, actor, component, schedule.steps, finishDesign(schedule, componentId));
  else await saveConceptSteps(db, actor, schedule, component, before);
}

function fail(error: unknown): never {
  if (error instanceof ScheduleError) throw new MemberCvError(error.status, error.message);
  return projectError(error);
}
export function createScheduleService(deps: BomDependencies) {
  /** Reads the schedule, after applying one change when a body is given. */
  return async (token: string, body?: unknown): Promise<Schedule> => {
    try {
      const actor = await deps.authenticate(token);
      if (body === undefined) return await read(deps.db, actor);
      const input = parseScheduleChange(body);
      return await withErrors(() => deps.transaction(async db => {
        await lockBomWorkspace(db, actor);
        await change(db, actor, input);
        return read(db, actor);
      }));
    } catch (error) { return fail(error); }
  };
}
