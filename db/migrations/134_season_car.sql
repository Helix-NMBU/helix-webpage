-- Helix builds one car each season, so every season has it from the start and nobody creates it. The parts of a subsystem
-- join the car when its design is finished, and a bought part has one order status wherever it is changed.
-- Requires: 102 (bill of materials), 124 (component schedule) and 133 (order status).
begin;

create function project_management.add_season_car()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  insert into project_management.bom_builds(season_code,id,name) values(new.code,gen_random_uuid(),new.code||' car');
  return null;
end;
$$;
create trigger season_car after insert on finance.seasons for each row execute function project_management.add_season_car();
insert into project_management.bom_builds(season_code,id,name)
  select s.code,gen_random_uuid(),s.code||' car' from finance.seasons s
  where not exists(select 1 from project_management.bom_builds b where b.season_code=s.code);

-- Purchases and deliveries that cover the whole quantity count without anybody repeating them on the part.
create function project_management.item_supply(p_item project_management.project_component_items)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select case when p_item.source<>'buy' or part.value is null then p_item.supply
    when (part.value->>'received')::numeric>=(part.value->>'required')::numeric then 'have'
    when p_item.supply in ('unchecked','order') and (part.value->>'committed')::numeric>=(part.value->>'required')::numeric then 'ordered'
    else p_item.supply end
  from (select project_management.component_part(p_item.placement_id) as value) part;
$$;

create or replace function project_management.concept_items(p_concept uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'description',i.description,'quantity',i.quantity,'unitOre',i.unit_ore::text,
      'source',i.source,'supplier',i.supplier,'link',i.link,'extra',i.extra,'supply',s.supply,'deliveryOn',case when s.supply='ordered' then i.delivery_on end,
      'revisionId',i.revision_id,'part',project_management.component_part(i.placement_id)) order by i.position),'[]'::jsonb)
  from project_management.project_component_items i cross join lateral project_management.item_supply(i) s(supply) where i.concept_id=p_concept;
$$;

-- The status of a bought part and the order status of its item are the same thing, so each one follows the other.
create or replace function project_management.follow_item_supply(p_items uuid[])
returns void language sql security invoker set search_path=pg_catalog as $$
  update project_management.bom_placements p set stage=s.stage
  from project_management.project_component_items i
  cross join lateral (select case i.supply when 'have' then 'done' when 'ordered' then 'ordered' else 'designed' end as stage) s
  where i.id=any(p_items) and p.id=i.placement_id and i.source='buy' and p.stage<>s.stage;
$$;
create function project_management.follow_part_stage()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  update project_management.project_component_items i set supply=s.supply,delivery_on=case when s.supply='ordered' then i.delivery_on end
  from (select case new.stage when 'done' then 'have' when 'designed' then 'order' else 'ordered' end as supply) s
  where i.placement_id=new.id and i.source='buy' and i.supply<>s.supply and not (new.stage='designed' and i.supply='unchecked');
  return null;
end;
$$;
create trigger bom_placement_item_supply after update of stage on project_management.bom_placements
  for each row when (old.stage is distinct from new.stage) execute function project_management.follow_part_stage();

-- Getting the parts no longer marks every bought part as ordered when it starts, because each one has its own order status.
create or replace function project_management.advance_component_parts()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare
  target uuid;
  buying text;
  making text;
begin
  if new.milestone_id is null or new.task_type is null or new.task_type not in ('procurement','manufacturing','inspection') then return null; end if;
  select id into target from project_management.project_components where milestone_id=new.milestone_id;
  if not found then return null; end if;
  select case when bool_and(status='done') then 'done' end into buying
    from project_management.tasks where milestone_id=new.milestone_id and kind='task' and status<>'cancelled' and task_type='procurement';
  -- Inspection alone does not start the parts.
  select case when not coalesce(bool_or(status in ('in_progress','done')) filter (where task_type='manufacturing'),false) then null
      when bool_and(status='done') then 'done' else 'in_production' end into making
    from project_management.tasks where milestone_id=new.milestone_id and kind='task' and status<>'cancelled' and task_type in ('manufacturing','inspection');
  update project_management.bom_placements p set stage=reached.stage
    from project_management.project_component_items i
    join project_management.project_component_concepts n on n.id=i.concept_id and n.component_id=target and n.chosen
    cross join lateral (select case when i.source='buy' then buying else making end as stage) reached
    where p.id=i.placement_id and reached.stage is not null
      and array_position(array['designed','ordered','in_production','done'],p.stage)<array_position(array['designed','ordered','in_production','done'],reached.stage);
  return null;
end;
$$;

revoke all on function project_management.add_season_car(),project_management.item_supply(project_management.project_component_items),
  project_management.follow_part_stage() from public;
commit;
