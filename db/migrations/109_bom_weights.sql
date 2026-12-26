begin;

-- The same design can be used by count or by length, with different masses per unit.
create table project_management.bom_weights (
  season_code text not null,
  build_id uuid not null,
  revision_id uuid not null,
  unit text not null check (length(btrim(unit)) between 1 and 16),
  target_mg bigint check (target_mg between 0 and 9007199254740991),
  measured_mg bigint check (measured_mg between 0 and 9007199254740991),
  version integer not null check (version > 0),
  primary key (build_id, revision_id, unit),
  foreign key (season_code, build_id) references project_management.bom_builds(season_code, id),
  foreign key (season_code, revision_id) references project_management.bom_revisions(season_code, id)
);
alter table project_management.bom_weights enable row level security;
revoke all on project_management.bom_weights from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on project_management.bom_weights from %I', browser_role);
  end loop;
end;
$$;

commit;
