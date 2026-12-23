begin;

-- A season-wide version protects the shared revision library as well as every build.
create table project_management.bom_versions (
  season_code text primary key references finance.seasons(code),
  version integer not null check (version > 0)
);

create table project_management.bom_builds (
  id uuid primary key,
  season_code text not null references finance.seasons(code),
  name text not null check (length(btrim(name)) between 1 and 120),
  unique (season_code, id)
);
create unique index bom_build_name on project_management.bom_builds(season_code, lower(name));

create table project_management.bom_revisions (
  id uuid primary key,
  season_code text not null references finance.seasons(code),
  kind text not null check (kind in ('part', 'assembly')),
  part_number text not null check (length(btrim(part_number)) between 1 and 64),
  revision text not null check (length(btrim(revision)) between 1 and 32),
  name text not null check (length(btrim(name)) between 1 and 120),
  source text not null check (source in ('make', 'buy')),
  drawing_url text check (length(drawing_url) <= 2048 and drawing_url ~* '^https://'),
  unique (season_code, id)
);
create unique index bom_part_revision on project_management.bom_revisions(season_code, lower(part_number), lower(revision));

create table project_management.bom_placements (
  id uuid primary key,
  season_code text not null,
  build_id uuid not null,
  subsystem_id uuid not null,
  subsystem_kind text not null default 'subsystem' check (subsystem_kind = 'subsystem'),
  parent_id uuid check (parent_id <> id),
  revision_id uuid not null,
  quantity integer not null check (quantity > 0),
  unit text not null check (length(btrim(unit)) between 1 and 16),
  owner_id uuid references identity.members(id) on delete set null,
  unique (season_code, id),
  unique (build_id, subsystem_id, id),
  foreign key (season_code, build_id) references project_management.bom_builds(season_code, id),
  foreign key (season_code, revision_id) references project_management.bom_revisions(season_code, id),
  foreign key (subsystem_id, subsystem_kind) references project_management.vehicle_components(id, kind),
  -- A subtree moves in one statement, so every child must end up under its parent's subsystem.
  foreign key (build_id, subsystem_id, parent_id) references project_management.bom_placements(build_id, subsystem_id, id)
);
create index bom_parent on project_management.bom_placements(parent_id);
create index bom_subsystem on project_management.bom_placements(subsystem_id);
create index bom_revision on project_management.bom_placements(revision_id);

alter table project_management.bom_versions enable row level security;
alter table project_management.bom_builds enable row level security;
alter table project_management.bom_revisions enable row level security;
alter table project_management.bom_placements enable row level security;

revoke all on project_management.bom_versions, project_management.bom_builds,
  project_management.bom_revisions, project_management.bom_placements from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on project_management.bom_versions, project_management.bom_builds,
      project_management.bom_revisions, project_management.bom_placements from %I', browser_role);
  end loop;
end;
$$;

commit;
