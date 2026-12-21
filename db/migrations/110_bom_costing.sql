begin;

-- A report owns the complete event calculation. Only its build identity is a
-- live reference. The frozen record must survive replacement of any placement.
create table project_management.bom_cost_reports (
  id uuid primary key,
  season_code text not null,
  build_id uuid not null,
  document jsonb not null,
  foreign key (season_code,build_id) references project_management.bom_builds(season_code,id),
  check (document ?& array['id','season','build','version','rows','frozenAt']
    and document->>'id'=id::text and document->>'season'=season_code
    and document#>>'{build,id}'=build_id::text and jsonb_typeof(document->'rows')='array')
);
create index bom_reports_by_build on project_management.bom_cost_reports(season_code,build_id);
alter table project_management.bom_cost_reports enable row level security;

create function project_management.protect_frozen_cost_report() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if old.document->>'frozenAt' is not null then raise exception 'Frozen cost report'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create trigger protect_frozen_cost_report before update or delete on project_management.bom_cost_reports
for each row execute function project_management.protect_frozen_cost_report();
revoke all on project_management.bom_cost_reports from public;
revoke all on function project_management.protect_frozen_cost_report() from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.bom_cost_reports from %I', browser_role);
    execute format('revoke all on function project_management.protect_frozen_cost_report() from %I', browser_role);
  end loop;
end;
$$;
commit;
