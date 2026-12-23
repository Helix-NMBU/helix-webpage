begin;

-- Freeze the part and unit with each reservation. A sponsored commitment has
-- neither a purchase line nor a budget entry, but still needs a project link.
alter table project_management.bom_supply
  add column revision_id uuid,
  add column unit text,
  add column budget_item_id uuid references finance.project_budget_entries(budget_item_id);
update project_management.bom_supply a set revision_id=d.revision_id, unit=d.unit, budget_item_id=d.budget_item_id
from project_management.bom_demand d
where (a.season_code,a.project_id,a.placement_id)=(d.season_code,d.project_id,d.placement_id);
alter table project_management.bom_supply
  drop constraint bom_supply_season_code_project_id_placement_id_fkey,
  alter column line_id drop not null,
  alter column revision_id set not null,
  alter column unit set not null,
  add check ((line_id is null) = (budget_item_id is null)),
  add foreign key (season_code,project_id,placement_id)
    references project_management.bom_project_links(season_code,project_id,placement_id),
  add foreign key (season_code,revision_id) references project_management.bom_revisions(season_code,id);

-- The submission UUID is also the durable receipt ID. A retry can never
-- generate another receipt, even after later deliveries or a lost response.
create table project_management.bom_receipts (
  id uuid primary key,
  allocation_id uuid not null references project_management.bom_supply(id),
  quantity bigint not null check (quantity between 1 and 9007199254740991),
  received_at timestamptz not null default clock_timestamp(),
  recorded_by uuid not null references identity.members(id)
);
create index bom_receipt_allocation on project_management.bom_receipts(allocation_id);
alter table project_management.bom_receipts enable row level security;

-- Use the same eligibility checks for allocation, receipt and stock intake.
create view project_management.bom_approved_entries with (security_invoker=true) as
select s.code as season_code, e.id, e.project_id, e.public_ref || ' · ' || e.description as label,
  e.approved_version_id as approval
from finance.effective_budget_entries e join finance.seasons s on s.id=e.season_id
where (e.approved_version_id is not null or (e.source='legacy' and e.legacy_budget_status='approved'))
  and e.status<>'cancelled' and not e.protected;

create view project_management.bom_registered_lines with (security_invoker=true) as
select e.season_code, l.id, e.id as budget_item_id, e.project_id,
  l.public_ref || ' · ' || l.description as label, l.quantity
from project_management.bom_approved_entries e
join finance.purchase_lines l on l.budget_item_id=e.id and not l.unbudgeted
join finance.purchases p on l.purchase_id=p.id and p.status='registered'
join finance.seasons s on s.id=p.season_id and s.code=e.season_code
where (l.project_id is null or l.project_id=e.project_id) and (p.project_id is null or p.project_id=e.project_id);

create view project_management.bom_supply_status with (security_invoker=true) as
select a.*, (a.revision_id=b.revision_id and a.unit=b.unit and
  (a.line_id is null or (r.id is not null and d.budget_item_id is not null))) as valid
from project_management.bom_supply a
join project_management.bom_placements b on b.season_code=a.season_code and b.id=a.placement_id
left join project_management.bom_demand d on (a.season_code,a.project_id,a.placement_id,a.budget_item_id)=
  (d.season_code,d.project_id,d.placement_id,d.budget_item_id)
left join project_management.bom_registered_lines r on r.season_code=a.season_code
  and r.project_id=a.project_id and r.id=a.line_id and r.budget_item_id=a.budget_item_id;

-- Stock consumers must still check current season and engineering permissions.
create view project_management.bom_stock_receipts with (security_invoker=true) as
select r.id,a.season_code,a.placement_id,a.revision_id,r.quantity,a.unit,r.received_at
from project_management.bom_receipts r
join project_management.bom_supply_status a on a.id=r.allocation_id and a.valid;

revoke all on project_management.bom_receipts, project_management.bom_approved_entries,
  project_management.bom_registered_lines, project_management.bom_supply_status,
  project_management.bom_stock_receipts from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon','anonymous','authenticated') loop
    execute format('revoke all on project_management.bom_receipts, project_management.bom_approved_entries,
      project_management.bom_registered_lines, project_management.bom_supply_status,
      project_management.bom_stock_receipts from %I', browser_role);
  end loop;
end;
$$;
commit;
