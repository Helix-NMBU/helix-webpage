-- Everything Helix owns, across seasons: car parts, materials, bolts and tools, each with a place. Stock that came through
-- the bill of materials stays in its ledger and is read from there, so nobody writes it down twice.
-- Requires: 068 (vehicle catalog access), 111 (stock ledger) and 114 (movement history).
begin;

create table project_management.inventory_items (
  id uuid primary key,
  kind text not null check (kind in ('part','material','fastener','tool')),
  name text not null check (length(btrim(name)) between 1 and 160),
  details text not null default '' check (length(details) <= 300),
  quantity numeric(12,3) not null check (quantity >= 0),
  unit text not null check (length(btrim(unit)) between 1 and 20),
  location text not null default '' check (length(location) <= 80),
  -- Not a reference, because parts are kept from seasons before Helix had them.
  season_code text check (season_code ~ '^S[0-9]{2}$'),
  -- A removed item keeps its row, so stock from an earlier season does not come back.
  removed boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references identity.members(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);
alter table project_management.inventory_items enable row level security;

-- Everyone in the season can search. Viewers of a department only read.
create function project_management.inventory_access(p_member uuid,p_sub text,p_email text)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select case when not project_management.verified_vehicle_catalog_member(p_member,p_sub,p_email) then null
    when project_management.can_manage_vehicle_catalog(p_member,p_sub,p_email) then 'edit'
    else (select case when bool_or(dm.access_level in ('member','lead')) then 'edit' when count(*)>0 then 'read' end
      from project_management.department_members dm join project_management.departments d on d.id=dm.department_id
      where dm.member_id=p_member and d.season=project_management.current_season()) end;
$$;

-- Stock can be moved to another place without leaving the ledger.
alter table project_management.bom_stock_movements
  drop constraint bom_stock_movements_action_check,
  drop constraint bom_stock_movements_check1,
  drop constraint bom_stock_movements_check2,
  add constraint bom_stock_movements_action_check check(action in ('add','accept','move','consume','register','install','remove','retire')),
  add constraint bom_stock_movements_location_action check((location is not null) = (action in ('add','accept','move'))),
  add constraint bom_stock_movements_batch_action check((batch_id is not null) = (action in ('consume','register','move')));

-- What is left of every batch in every season. A unit with a serial number counts until it is retired, also on a car.
create view project_management.inventory_stock with (security_invoker=true) as
select b.id,b.season_code,b.unit,r.name,r.part_number||' · '||r.revision as details,
  coalesce((select m.location from project_management.bom_stock_movements m where m.batch_id=b.id and m.action='move' order by m.position desc limit 1),b.location) as location,
  b.quantity-coalesce(used.quantity,0)+coalesce(units.kept,0) as quantity,coalesce(units.fitted,0) as fitted
from project_management.bom_stock_movements b
join project_management.bom_revisions r on r.season_code=b.season_code and r.id=b.revision_id
left join lateral (select sum(m.quantity) as quantity from project_management.bom_stock_movements m where m.batch_id=b.id and m.action in ('consume','register')) used on true
left join lateral (
  select count(*) filter (where last.action is distinct from 'retire') as kept,count(*) filter (where last.action='install') as fitted
  from project_management.bom_stock_movements u
  left join lateral (select m.action from project_management.bom_stock_movements m where m.component_id=u.id order by m.position desc limit 1) last on true
  where u.batch_id=b.id and u.action='register'
) units on true
where b.action in ('add','accept');

revoke all on project_management.inventory_items,project_management.inventory_stock from public;
revoke all on function project_management.inventory_access(uuid,text,text) from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.inventory_items,project_management.inventory_stock from %I',browser_role);
  end loop;
end;
$$;
commit;
