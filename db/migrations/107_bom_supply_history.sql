begin;

-- A delivery belongs to the project and placement even after the active work link ends.
alter table project_management.bom_supply
  drop constraint bom_supply_season_code_project_id_placement_id_fkey,
  add foreign key (season_code,project_id) references project_management.projects(season,id),
  add foreign key (season_code,placement_id) references project_management.bom_placements(season_code,id);

-- The project and supply services hold the same workspace lock. Never strand
-- an open reservation when deleting the link used to reach its editor.
create function project_management.check_supply_settled() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if exists (
    select 1 from project_management.bom_supply a
    where (a.season_code,a.project_id,a.placement_id)=(old.season_code,old.project_id,old.placement_id)
      and a.quantity > coalesce((select sum(r.quantity) from project_management.bom_receipts r where r.allocation_id=a.id),0)
  ) then
    raise exception 'Outstanding supply' using errcode='23503', constraint='bom_open_supply';
  end if;
  return old;
end;
$$;
revoke all on function project_management.check_supply_settled() from public;
create trigger bom_require_settled before delete on project_management.bom_project_links
  for each row execute function project_management.check_supply_settled();

-- Settled purchases retain their physical quantities without a live budget binding.
-- A voided purchase or a different design still invalidates them.
create or replace view project_management.bom_supply_status with (security_invoker=true) as
select a.*, (a.revision_id=b.revision_id and a.unit=b.unit and
  (a.line_id is null or (r.id is not null and (d.budget_item_id is not null or
    a.quantity=(select sum(x.quantity) from project_management.bom_receipts x where x.allocation_id=a.id))))) as valid
from project_management.bom_supply a
join project_management.bom_placements b on b.season_code=a.season_code and b.id=a.placement_id
left join project_management.bom_demand d on (a.season_code,a.project_id,a.placement_id,a.budget_item_id)=
  (d.season_code,d.project_id,d.placement_id,d.budget_item_id)
left join project_management.bom_registered_lines r on r.season_code=a.season_code
  and r.project_id=a.project_id and r.id=a.line_id and r.budget_item_id=a.budget_item_id;

commit;
