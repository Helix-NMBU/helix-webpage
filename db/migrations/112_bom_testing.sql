begin;

-- A correction replaces the distance of its original run. Never rebuild its
-- fitted set from today's stock. Deleting a task leaves the issue in place.
create table project_management.bom_test_events (
  id uuid primary key,
  season_code text not null,
  build_id uuid not null,
  position integer not null check(position > 0),
  action text not null check(action in ('record','correct','report','resolve')),
  run_at timestamptz,
  setup text,
  result text,
  feedback text,
  metres bigint check(metres between 0 and 9007199254740991),
  fitted uuid[] check(cardinality(fitted)>0),
  run_id uuid,
  component_id uuid,
  description text,
  task_id uuid references project_management.tasks(id) on delete set null,
  issue_id uuid unique,
  recorded_by uuid not null references identity.members(id),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(season_code,build_id,id),
  unique(season_code,build_id,position),
  foreign key(season_code,build_id) references project_management.bom_builds(season_code,id),
  foreign key(season_code,build_id,run_id) references project_management.bom_test_events(season_code,build_id,id),
  foreign key(season_code,build_id,issue_id) references project_management.bom_test_events(season_code,build_id,id),
  foreign key(season_code,build_id,component_id) references project_management.bom_stock_movements(season_code,build_id,id),
  check((run_at is not null) = (action='record')),
  check((setup is not null) = (action='record')),
  check((result is not null) = (action='record')),
  check((feedback is not null) = (action='record')),
  check((fitted is not null) = (action='record')),
  check((metres is not null) = (action in ('record','correct'))),
  check((run_id is not null) = (action in ('correct','report'))),
  check((component_id is not null) = (action='report')),
  check((description is not null) = (action='report')),
  check(task_id is null or action='report'),
  check((issue_id is not null) = (action='resolve'))
);
create index bom_test_last_run on project_management.bom_test_events(season_code,build_id,run_at) where run_at is not null;
create index bom_test_task on project_management.bom_test_events(task_id) where task_id is not null;
alter table project_management.bom_test_events enable row level security;
revoke all on project_management.bom_test_events from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.bom_test_events from %I', browser_role);
  end loop;
end;
$$;
commit;
