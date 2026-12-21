begin;

-- Task links must stay in the same project and season, even during a bulk move.
alter table project_management.tasks
  add constraint bom_task_identity unique (season, project_id, id, kind);

create table project_management.bom_task_links (
  season_code text not null,
  project_id uuid not null,
  task_id uuid not null,
  placement_id uuid not null,
  task_kind text not null default 'task' check (task_kind = 'task'),
  primary key (season_code, project_id, task_id, placement_id),
  constraint bom_link_task foreign key (season_code, project_id, task_id, task_kind)
    references project_management.tasks(season, project_id, id, kind),
  constraint bom_link_project_placement foreign key (season_code, project_id, placement_id)
    references project_management.bom_project_links(season_code, project_id, placement_id)
);
create index bom_link_task_placement on project_management.bom_task_links(season_code, project_id, placement_id);
alter table project_management.bom_task_links enable row level security;
revoke all on project_management.bom_task_links from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on project_management.bom_task_links from %I', browser_role);
  end loop;
end;
$$;

commit;
