-- The first steps of a component are a suggestion. They count in the dates of the schedule, but they are nobody's task until an
-- owner or a project Lead confirms the plan for their stage. Every step that exists already counts as confirmed.
-- Requires: 124 (component schedule) and 127 (component concepts).
begin;

alter table project_management.task_plans add column suggested boolean not null default false;

-- Who confirmed the plan for a stage, and when.
create table project_management.stage_confirmations (
  component_id uuid not null references project_management.project_components(id) on delete cascade,
  stage text not null check (stage in ('design','prepare','production','assembly')),
  confirmed_by uuid references identity.members(id) on delete set null,
  confirmed_at timestamptz not null default now(),
  primary key (component_id,stage)
);
alter table project_management.stage_confirmations enable row level security;
revoke all on project_management.stage_confirmations from public;

-- Lists of tasks leave these out.
create function project_management.is_suggested(p_task uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from project_management.task_plans p where p.task_id=p_task and p.suggested);
$$;

-- The same rows as before, and whether each step is only suggested.
drop function project_management.schedule_steps(text);
create function project_management.schedule_steps(p_season text)
returns table(id uuid,component_id uuid,due date,status text,days integer,machine text,waits_for jsonb,started_on date,suggested boolean)
language sql stable security invoker set search_path=pg_catalog as $$
  select t.id,c.id,m.deadline,t.status,coalesce(p.days,1),coalesce(p.machine,''),
    coalesce((select jsonb_agg(l.waits_for order by l.waits_for) from project_management.task_links l
      join project_management.tasks b on b.id=l.waits_for join project_management.project_components bc on bc.milestone_id=b.milestone_id
      where l.task_id=t.id),'[]'::jsonb),
    case when t.status='in_progress' then (select (max(e.recorded_at) at time zone 'Europe/Oslo')::date
      from project_management.task_progress_events e where e.task_id=t.id and e.status='in_progress') end,
    coalesce(p.suggested,false)
  from project_management.project_components c
  join project_management.tasks m on m.id=c.milestone_id
  join project_management.tasks t on t.milestone_id=m.id and t.kind='task'
  left join project_management.task_plans p on p.task_id=t.id
  where m.season=p_season;
$$;

-- Nobody works on a step before its plan is confirmed, whichever page changes it. stepRefusal in the member platform follows the same rule.
create function project_management.guard_suggested_step()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if project_management.is_suggested(new.id) then raise exception 'component_step_suggested'; end if;
  return new;
end;
$$;
create trigger project_task_suggested_guard before update of status on project_management.tasks
  for each row when (old.status is distinct from new.status and new.status in ('in_progress','blocked','done'))
  execute function project_management.guard_suggested_step();

revoke all on function project_management.is_suggested(uuid),project_management.schedule_steps(text),project_management.guard_suggested_step() from public;
commit;
