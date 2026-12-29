-- Schedule for the components of a project. A planned component has a milestone, whose deadline is its finish date,
-- and the tasks in that milestone are its steps. This adds how long each step takes, what it waits for and which shared
-- machine it needs. Dates are calculated when they are read, so nothing here goes out of date.
-- Requires: 119 (task access) and 123 (project components).
begin;

alter table project_management.project_components
  add column milestone_id uuid unique references project_management.tasks(id) on delete set null;

create table project_management.task_plans (
  task_id uuid primary key references project_management.tasks(id) on delete cascade,
  days integer not null default 1 check (days between 1 and 260),
  machine text not null default '' check (length(machine)<=60 and machine=btrim(machine))
);
create table project_management.task_links (
  task_id uuid not null references project_management.tasks(id) on delete cascade,
  waits_for uuid not null references project_management.tasks(id) on delete cascade,
  primary key (task_id,waits_for),
  check (task_id<>waits_for)
);
create index task_links_waits_for on project_management.task_links(waits_for);
alter table project_management.task_plans enable row level security;
alter table project_management.task_links enable row level security;
revoke all on project_management.task_plans,project_management.task_links from public;

-- Every step of the season with its finish date. The schedule and the task deadlines are calculated from the same rows.
create function project_management.schedule_steps(p_season text)
returns table(id uuid,component_id uuid,due date,status text,days integer,machine text,waits_for jsonb,started_on date)
language sql stable security invoker set search_path=pg_catalog as $$
  select t.id,c.id,m.deadline,t.status,coalesce(p.days,1),coalesce(p.machine,''),
    coalesce((select jsonb_agg(l.waits_for order by l.waits_for) from project_management.task_links l
      join project_management.tasks b on b.id=l.waits_for join project_management.project_components bc on bc.milestone_id=b.milestone_id
      where l.task_id=t.id),'[]'::jsonb),
    case when t.status='in_progress' then (select (max(e.recorded_at) at time zone 'Europe/Oslo')::date
      from project_management.task_progress_events e where e.task_id=t.id and e.status='in_progress') end
  from project_management.project_components c
  join project_management.tasks m on m.id=c.milestone_id
  join project_management.tasks t on t.milestone_id=m.id and t.kind='task'
  left join project_management.task_plans p on p.task_id=t.id
  where m.season=p_season;
$$;

-- Progress on the steps moves the parts in the bill of materials on, never back. Bought parts follow procurement, and
-- made parts follow manufacturing and inspection. partStagesFrom in the member platform follows the same rules.
create function project_management.advance_component_parts()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare
  target uuid;
  buying text;
  making text;
begin
  if new.milestone_id is null or new.task_type is null or new.task_type not in ('procurement','manufacturing','inspection') then return null; end if;
  select id into target from project_management.project_components where milestone_id=new.milestone_id;
  if not found then return null; end if;
  select case when bool_and(status='done') then 'done' when bool_or(status in ('in_progress','done')) then 'ordered' end into buying
    from project_management.tasks where milestone_id=new.milestone_id and kind='task' and status<>'cancelled' and task_type='procurement';
  -- Inspection alone does not start the parts.
  select case when not coalesce(bool_or(status in ('in_progress','done')) filter (where task_type='manufacturing'),false) then null
      when bool_and(status='done') then 'done' else 'in_production' end into making
    from project_management.tasks where milestone_id=new.milestone_id and kind='task' and status<>'cancelled' and task_type in ('manufacturing','inspection');
  update project_management.bom_placements p set stage=reached.stage
    from project_management.project_component_items i
    join project_management.project_component_concepts n on n.id=i.concept_id and n.component_id=target and n.chosen
    cross join lateral (select case when i.source='buy' then buying else making end as stage) reached
    where p.id=i.placement_id and reached.stage is not null
      and array_position(array['designed','ordered','in_production','done'],p.stage)<array_position(array['designed','ordered','in_production','done'],reached.stage);
  return null;
end;
$$;
create trigger project_task_parts_advance after update of status on project_management.tasks
  for each row when (old.status is distinct from new.status) execute function project_management.advance_component_parts();

revoke all on function project_management.schedule_steps(text),project_management.advance_component_parts() from public;
commit;
