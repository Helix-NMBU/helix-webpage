begin;

-- Keep physical reservations separate from monetary finance.allocations.
alter table project_management.bom_project_links add column supply_version integer not null default 0;
create table project_management.bom_demand (
  season_code text not null,
  project_id uuid not null,
  placement_id uuid not null,
  budget_item_id uuid not null references finance.project_budget_entries(budget_item_id),
  revision_id uuid not null,
  unit text not null,
  primary key (season_code,project_id,placement_id),
  foreign key (season_code,project_id,placement_id)
    references project_management.bom_project_links(season_code,project_id,placement_id),
  foreign key (season_code,revision_id) references project_management.bom_revisions(season_code,id)
);

create table project_management.bom_supply (
  id uuid primary key,
  season_code text not null,
  project_id uuid not null,
  placement_id uuid not null,
  line_id uuid not null references finance.purchase_lines(id),
  quantity bigint not null check (quantity between 1 and 9007199254740991),
  foreign key (season_code,project_id,placement_id)
    references project_management.bom_demand(season_code,project_id,placement_id),
  unique(line_id,placement_id)
);
create index bom_supply_demand on project_management.bom_supply(season_code,placement_id,project_id);

-- A BOM reader may have no Finance access. Preserve the existing purchase
-- capability check without turning a denied Finance read into a project error.
create function project_management.can_manage_bom_supply(actor uuid, sub text, email text, project uuid)
returns boolean language plpgsql stable security invoker set search_path=pg_catalog as $$
declare scope jsonb;
begin
  scope := finance.project_budget_scope(actor,sub,email,project);
  return scope->>'responsibleDepartmentId' is not null and (scope->'capabilities'->>'canRegisterPurchase')::boolean;
exception when insufficient_privilege then return false;
end;
$$;

alter table project_management.bom_demand enable row level security;
alter table project_management.bom_supply enable row level security;
revoke all on project_management.bom_demand, project_management.bom_supply from public;
revoke all on function project_management.can_manage_bom_supply(uuid,text,text,uuid) from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.bom_demand, project_management.bom_supply from %I', browser_role);
    execute format('revoke all on function project_management.can_manage_bom_supply(uuid,text,text,uuid) from %I', browser_role);
  end loop;
end;
$$;
commit;
