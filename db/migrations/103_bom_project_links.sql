begin;

-- Keep work associations independent of the engineering version and of project fields.
alter table project_management.projects
  add constraint projects_season_id unique (season, id);

create table project_management.bom_project_versions (
  season_code text not null,
  project_id uuid not null,
  version integer not null check (version > 0),
  primary key (season_code, project_id),
  foreign key (season_code, project_id) references project_management.projects(season, id) on delete cascade
);

create table project_management.bom_project_links (
  season_code text not null,
  project_id uuid not null,
  placement_id uuid not null,
  primary key (season_code, project_id, placement_id),
  constraint bom_link_project foreign key (season_code, project_id)
    references project_management.projects(season, id),
  constraint bom_link_placement foreign key (season_code, placement_id)
    references project_management.bom_placements(season_code, id)
);
create index bom_link_reverse on project_management.bom_project_links(season_code, placement_id);

alter table project_management.bom_project_versions enable row level security;
alter table project_management.bom_project_links enable row level security;
revoke all on project_management.bom_project_versions, project_management.bom_project_links from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on project_management.bom_project_versions, project_management.bom_project_links from %I', browser_role);
  end loop;
end;
$$;

commit;
