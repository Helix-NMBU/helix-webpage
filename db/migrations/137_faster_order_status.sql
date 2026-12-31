-- The order status of a part was planned again for every item, because each call of item_supply started a new call of
-- component_part, which reads the large view of purchases and deliveries. One schedule took several seconds. The two
-- functions keep their plan between calls now, and an item outside the bill of materials is answered at once.
-- They return the same as before.
-- Requires: 123 (project components) and 134 (order status of an item).
begin;

create or replace function project_management.component_part(p_placement uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
begin
  if p_placement is null then return null; end if;
  return (
    with recursive branch as (
      select parent_id,quantity::numeric as needed from project_management.bom_placements where id=p_placement
      union all
      select p.parent_id,b.needed*p.quantity from branch b join project_management.bom_placements p on p.id=b.parent_id
    )
    select jsonb_build_object('placementId',p.id,'buildId',p.build_id,'number',r.part_number,'revision',r.revision,'stage',p.stage,
      'required',(select needed from branch where parent_id is null),
      'committed',coalesce((select sum(s.quantity) from project_management.bom_supply_status s where s.placement_id=p.id and s.valid),0),
      'received',coalesce((select sum(d.quantity) from project_management.bom_supply_status s
        join project_management.bom_receipts d on d.allocation_id=s.id where s.placement_id=p.id and s.valid),0))
    from project_management.bom_placements p join project_management.bom_revisions r on r.id=p.revision_id where p.id=p_placement
  );
end;
$$;

create or replace function project_management.item_supply(p_item project_management.project_component_items)
returns text language plpgsql stable security invoker set search_path=pg_catalog as $$
declare part jsonb;
begin
  if p_item.source<>'buy' or p_item.placement_id is null then return p_item.supply; end if;
  part := project_management.component_part(p_item.placement_id);
  return case when part is null then p_item.supply
    when (part->>'received')::numeric>=(part->>'required')::numeric then 'have'
    when p_item.supply in ('unchecked','order') and (part->>'committed')::numeric>=(part->>'required')::numeric then 'ordered'
    else p_item.supply end;
end;
$$;

commit;
