-- Whether each part of a finished design has to be ordered, and when it arrives. Production is planned once every part is
-- in stock or has a confirmed delivery date. Every item that exists already starts as not checked. Stages that are already
-- confirmed stay confirmed.
-- Requires: 127 (component concepts) and 128 (suggested steps).
begin;

alter table project_management.project_component_items
  add column supply text not null default 'unchecked' check (supply in ('unchecked','order','ordered','have')),
  add column delivery_on date check (delivery_on between date '2000-01-01' and date '2100-12-31'),
  add constraint project_component_items_delivery check (delivery_on is null or supply='ordered');

create or replace function project_management.concept_items(p_concept uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'description',i.description,'quantity',i.quantity,'unitOre',i.unit_ore::text,
      'source',i.source,'supplier',i.supplier,'link',i.link,'extra',i.extra,'supply',i.supply,'deliveryOn',i.delivery_on,
      'revisionId',i.revision_id,'part',project_management.component_part(i.placement_id)) order by i.position),'[]'::jsonb)
  from project_management.project_component_items i where i.concept_id=p_concept;
$$;

-- Bought parts in the bill of materials follow what was ordered. It never takes a part back.
create function project_management.follow_item_supply(p_items uuid[])
returns void language sql security invoker set search_path=pg_catalog as $$
  update project_management.bom_placements p set stage=case i.supply when 'have' then 'done' else 'ordered' end
  from project_management.project_component_items i
  where i.id=any(p_items) and p.id=i.placement_id and i.source='buy'
    and (i.supply='have' and p.stage<>'done' or i.supply='ordered' and p.stage='designed');
$$;

create function project_management.set_item_supply(p_member uuid,p_sub text,p_email text,p_project uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  access text;
  component project_management.project_components%rowtype;
  item uuid := (p_change->>'itemId')::uuid;
begin
  -- The same lock and access as every other change to a component.
  perform pg_advisory_xact_lock(72704,12);
  access := project_management.component_access(p_member,p_sub,p_email,p_project);
  if access is null or access='view' then raise exception 'component_forbidden'; end if;
  if exists(select 1 from finance.seasons s join project_management.projects p on p.season=s.code
    where p.id=p_project and s.status='closed') then raise exception 'component_season_closed'; end if;
  select * into component from project_management.project_components where id=(p_change->>'componentId')::uuid and project_id=p_project for update;
  if not found then raise exception 'component_unavailable'; end if;
  if access<>'manage' and not project_management.owns_component(p_member,p_project,component.subsystem_id) then raise exception 'component_forbidden'; end if;
  if component.ready_at is null then raise exception 'component_not_ready'; end if;
  update project_management.project_component_items i set supply=p_change->>'supply',delivery_on=(p_change->>'deliveryOn')::date
    from project_management.project_component_concepts n where i.id=item and n.id=i.concept_id and n.component_id=component.id and n.chosen;
  if not found then raise exception 'component_unavailable'; end if;
  perform project_management.follow_item_supply(array[item]);
end;
$$;

revoke all on function project_management.concept_items(uuid),project_management.follow_item_supply(uuid[]),
  project_management.set_item_supply(uuid,text,text,uuid,jsonb) from public;
commit;
