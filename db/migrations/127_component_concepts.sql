-- Several concepts for one component, of which the owners or a project Lead choose one.
-- A component always has at least one concept. With several, none is chosen until somebody decides, and until then only design
-- work can start. Existing components keep their single concept, which stays chosen.
-- Requires: 123 (project components), 124 (component schedule) and 126 (preparation task type).
begin;

alter table project_management.project_component_concepts
  add column name text not null default '' check (length(name)<=80 and name=btrim(name)),
  -- Why it was chosen.
  add column reason text not null default '' check (length(reason)<=1000),
  -- The step where somebody explores it.
  add column task_id uuid unique references project_management.tasks(id) on delete set null,
  add column position bigint generated always as identity;
-- The step where the choice is made.
alter table project_management.project_components
  add column choice_task_id uuid unique references project_management.tasks(id) on delete set null;

create function project_management.concept_items(p_concept uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'description',i.description,'quantity',i.quantity,'unitOre',i.unit_ore::text,
      'source',i.source,'supplier',i.supplier,'link',i.link,'extra',i.extra,
      'revisionId',i.revision_id,'part',project_management.component_part(i.placement_id)) order by i.position),'[]'::jsonb)
  from project_management.project_component_items i where i.concept_id=p_concept;
$$;

create or replace function project_management.read_project_components(p_member uuid,p_sub text,p_email text,p_project uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('projectId',p_project,'viewerId',p_member,'access',access.level,
    'closed',exists(select 1 from finance.seasons s where s.code=access.season and s.status='closed'),
    'managesCatalog',project_management.can_manage_vehicle_catalog(p_member,p_sub,p_email),
    'builds',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name) order by lower(b.name),b.id)
      from project_management.bom_builds b where b.season_code=access.season),'[]'::jsonb),
    'choices',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'system',c.system)
      order by c.distance=2,lower(c.system),c.system,c.distance,lower(c.name),c.id)
      from project_management.component_choices(p_member,p_project,access.level) c),'[]'::jsonb),
    'components',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'subsystemId',c.id,'name',c.name,'readyAt',t.ready_at,'revision',t.revision,
        'description',coalesce(n.description,''),'link',n.link,'budget',project_management.component_budget_stage(t.id),
        'owners',coalesce((select jsonb_agg(jsonb_build_object('memberId',r.member_id,'name',coalesce(m.full_name,r.recorded_name))
          order by lower(coalesce(m.full_name,r.recorded_name)),r.member_id) from project_management.vehicle_subsystem_responsibilities r
          left join identity.members m on m.id=r.member_id where r.subsystem_id=t.subsystem_id and r.season_code=access.season),'[]'::jsonb),
        'items',project_management.concept_items(n.id),
        'concepts',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'description',o.description,'link',o.link,'chosen',o.chosen,'reason',o.reason,
          'items',project_management.concept_items(o.id)) order by o.position),'[]'::jsonb) from project_management.project_component_concepts o where o.component_id=t.id)) order by t.position)
      from project_management.project_components t join project_management.vehicle_components c on c.id=t.subsystem_id
      left join project_management.project_component_concepts n on n.component_id=t.id and n.chosen
      where t.project_id=p_project),'[]'::jsonb))
  from (select project_management.component_access(p_member,p_sub,p_email,p_project) as level,
    (select season from project_management.projects where id=p_project) as season) access
  where access.level is not null;
$$;

create or replace function project_management.change_project_component(p_member uuid,p_sub text,p_email text,p_project uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_change->>'action';
  target uuid := (p_change->>'componentId')::uuid;
  access text;
  component project_management.project_components%rowtype;
  concept project_management.project_component_concepts%rowtype;
  subsystem uuid := (p_change->>'subsystemId')::uuid;
  item jsonb;
  concepts integer;
  decided boolean;
begin
  -- Serialize with changes to projects, memberships and the vehicle catalog.
  perform pg_advisory_xact_lock(72704,12);
  access := project_management.component_access(p_member,p_sub,p_email,p_project);
  if access is null or access='view' then raise exception 'component_forbidden'; end if;
  if exists(select 1 from finance.seasons s join project_management.projects p on p.season=s.code
    where p.id=p_project and s.status='closed') then raise exception 'component_season_closed'; end if;

  if action<>'createComponent' then
    select * into component from project_management.project_components where id=target and project_id=p_project for update;
    if not found then raise exception 'component_unavailable'; end if;
    select count(*),bool_or(chosen) into concepts,decided from project_management.project_component_concepts where component_id=target;
    -- A page from before concepts names none of them, and means the chosen one.
    select * into concept from project_management.project_component_concepts where component_id=target
      and case when p_change->>'conceptId' is null then chosen else id=(p_change->>'conceptId')::uuid end;
    if access<>'manage' and not project_management.owns_component(p_member,p_project,component.subsystem_id) then raise exception 'component_forbidden'; end if;
    -- A status is one value, so the last change counts.
    if action<>'setStage' and component.revision<>(p_change->>'expectedRevision')::integer then raise exception 'component_conflict'; end if;
  end if;

  if action in ('updateComponent','saveItems','removeItem','addConcept','removeConcept','chooseConcept','reopenChoice') then
    if component.ready_at is not null then raise exception 'component_ready'; end if;
    if p_change->>'conceptId' is null and not decided and action<>'reopenChoice' then raise exception 'component_concept_undecided'; end if;
    if concept.id is null and action not in ('addConcept','reopenChoice') then raise exception 'component_unavailable'; end if;
    -- The concepts that were not chosen are kept as they were.
    if concepts>1 and decided and action<>'reopenChoice' and (action in ('addConcept','removeConcept','chooseConcept') or not concept.chosen)
      then raise exception 'component_concept_closed'; end if;
  end if;

  if action='createComponent' then
    if exists(select 1 from project_management.project_components where project_id=p_project and subsystem_id=subsystem) then raise exception 'component_exists'; end if;
    if not exists(select 1 from project_management.component_choices(p_member,p_project,access) c where c.id=subsystem) then raise exception 'component_subsystem'; end if;
    insert into project_management.project_components(id,project_id,subsystem_id,created_by) values(target,p_project,subsystem,p_member);
    insert into project_management.project_component_concepts(component_id,chosen) values(target,true);
  elsif action='updateComponent' then
    update project_management.project_component_concepts set description=btrim(p_change->>'description'),link=p_change->>'link',
      name=coalesce(nullif(p_change->>'name',''),name) where id=concept.id;
  elsif action='addConcept' then
    if concepts>=10 then raise exception 'component_limit'; end if;
    update project_management.project_component_concepts set chosen=false,name=case when name='' then 'Concept 1' else name end where component_id=target;
    insert into project_management.project_component_concepts(id,component_id,name) values((p_change->>'conceptId')::uuid,target,p_change->>'name');
  elsif action='removeConcept' then
    if concepts<2 then raise exception 'component_unavailable'; end if;
    delete from project_management.project_component_concepts where id=concept.id;
    -- One concept leaves nothing to choose between.
    if concepts=2 then update project_management.project_component_concepts set chosen=true where component_id=target; end if;
  elsif action='chooseConcept' then
    if concepts<2 then raise exception 'component_unavailable'; end if;
    update project_management.project_component_concepts set chosen=true,reason=btrim(p_change->>'reason') where id=concept.id;
  elsif action='reopenChoice' then
    if concepts<2 or not decided then raise exception 'component_unavailable'; end if;
    update project_management.project_component_concepts set chosen=false where component_id=target;
  elsif action in ('saveItems','removeItem') then
    if action='removeItem' then
      delete from project_management.project_component_items where id=(p_change->>'itemId')::uuid and concept_id=concept.id;
      if not found then raise exception 'component_unavailable'; end if;
    end if;
    for item in select value from jsonb_array_elements(coalesce(p_change->'items','[]'::jsonb)) loop
      update project_management.project_component_items set description=btrim(item->>'description'),quantity=(item->>'quantity')::integer,
        unit_ore=(item->>'unitOre')::bigint,source=item->>'source',supplier=btrim(item->>'supplier'),link=item->>'link',extra=(item->>'extra')::boolean
        where id=(item->>'id')::uuid and concept_id=concept.id;
      if not found then
        insert into project_management.project_component_items(id,concept_id,description,quantity,unit_ore,source,supplier,link,extra)
          values((item->>'id')::uuid,concept.id,btrim(item->>'description'),(item->>'quantity')::integer,(item->>'unitOre')::bigint,
            item->>'source',btrim(item->>'supplier'),item->>'link',(item->>'extra')::boolean);
      end if;
    end loop;
    if (select count(*) from project_management.project_component_items where concept_id=concept.id)>100 then raise exception 'component_limit'; end if;
  elsif action='setStage' then
    update project_management.bom_placements set stage=p_change->>'stage' where id=(select placement_id from project_management.project_component_items
      where id=(p_change->>'itemId')::uuid and concept_id=concept.id);
    if not found then raise exception 'component_unavailable'; end if;
    return;
  elsif action in ('setReady','deleteComponent') then
    if project_management.component_in_bom(target) then raise exception 'component_in_bom'; end if;
    if project_management.component_budget_stage(target) is not null then raise exception 'component_in_budget'; end if;
    if action='deleteComponent' then
      delete from project_management.project_components where id=target;
      -- Its steps go with it, unless somebody has started or linked them.
      delete from project_management.tasks t where t.milestone_id=component.milestone_id and t.kind='task' and t.status in ('backlog','todo')
        and exists(select 1 from project_management.task_plans p where p.task_id=t.id)
        and not exists(select 1 from project_management.bom_task_links l where l.task_id=t.id);
      delete from project_management.tasks m where m.id=component.milestone_id and not exists(select 1 from project_management.tasks t where t.milestone_id=m.id);
      return;
    end if;
    if (p_change->>'ready')::boolean then
      if not decided then raise exception 'component_concept_undecided'; end if;
      if not exists(select 1 from project_management.project_component_items where concept_id=concept.id) then raise exception 'component_items_required'; end if;
      if exists(select 1 from project_management.project_component_items where concept_id=concept.id and unit_ore is null) then raise exception 'component_prices_required'; end if;
    end if;
    update project_management.project_components set ready_at=case when (p_change->>'ready')::boolean then coalesce(ready_at,now()) end where id=target;
  else
    raise exception 'component_invalid';
  end if;
  if action<>'createComponent' then
    update project_management.project_components set revision=revision+1 where id=target;
  end if;
end;
$$;

-- Whichever page changes a task, nothing is ordered or made for a component before its concept is chosen, and the choice is made
-- on the component. Work that had already started can still be finished. stepRefusal in the member platform follows the same rules.
create function project_management.guard_component_concept()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare
  choice uuid;
begin
  if new.kind<>'task' or new.milestone_id is null or new.status not in ('in_progress','done') then return new; end if;
  select c.choice_task_id into choice from project_management.project_components c where c.milestone_id=new.milestone_id
    and not exists(select 1 from project_management.project_component_concepts n where n.component_id=c.id and n.chosen);
  if not found then return new; end if;
  if new.id=choice then
    if new.status='done' then raise exception 'component_choice_open'; end if;
    return new;
  end if;
  if new.task_type in ('design','design-review') then return new; end if;
  if tg_op='UPDATE' then
    if old.status in ('in_progress','done') and old.milestone_id is not distinct from new.milestone_id and old.task_type is not distinct from new.task_type then return new; end if;
  end if;
  raise exception 'component_concept_undecided';
end;
$$;
create trigger project_task_concept_guard before insert or update of status,task_type,milestone_id on project_management.tasks
  for each row execute function project_management.guard_component_concept();

revoke all on function project_management.concept_items(uuid),project_management.guard_component_concept() from public;
commit;
