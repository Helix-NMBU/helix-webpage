begin;

-- One append per operation. An intake identifies its batch and a registration
-- identifies its physical component. Preserve both independently of later BOM edits.
create table project_management.bom_stock_movements (
  id uuid primary key,
  season_code text not null,
  build_id uuid not null,
  position integer not null check(position > 0),
  action text not null check(action in ('add','accept','consume','register','install','remove','retire')),
  occurred_at timestamptz not null,
  placement_id uuid not null,
  revision_id uuid not null,
  unit text not null,
  quantity bigint not null check(quantity between 1 and 9007199254740991),
  receipt_id uuid unique references project_management.bom_receipts(id),
  batch_id uuid,
  component_id uuid,
  serial text check(length(btrim(serial)) between 1 and 80),
  location text check(length(btrim(location)) between 1 and 80),
  recorded_by uuid not null references identity.members(id),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(season_code,build_id,id),
  unique(season_code,build_id,position),
  foreign key(season_code,build_id) references project_management.bom_builds(season_code,id),
  foreign key(season_code,placement_id) references project_management.bom_placements(season_code,id),
  foreign key(season_code,revision_id) references project_management.bom_revisions(season_code,id),
  foreign key(season_code,build_id,batch_id) references project_management.bom_stock_movements(season_code,build_id,id),
  foreign key(season_code,build_id,component_id) references project_management.bom_stock_movements(season_code,build_id,id),
  check((receipt_id is not null) = (action='accept')),
  check((location is not null) = (action in ('add','accept'))),
  check((batch_id is not null) = (action in ('consume','register'))),
  check((serial is not null) = (action='register')),
  check((component_id is not null) = (action in ('install','remove','retire'))),
  check(action in ('add','accept','consume') or quantity=1)
);
create unique index bom_component_serial on project_management.bom_stock_movements(season_code,lower(serial)) where serial is not null;
create index bom_stock_placement on project_management.bom_stock_movements(placement_id);

alter table project_management.bom_stock_movements enable row level security;
revoke all on project_management.bom_stock_movements from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.bom_stock_movements from %I', browser_role);
  end loop;
end;
$$;
commit;
