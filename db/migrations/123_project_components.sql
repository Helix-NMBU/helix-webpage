-- Subsystems from the vehicle catalog that a project designs and builds, with the parts and materials they need.
-- The catalog holds their names and who is responsible for them in each season.
-- A project Lead adds the total of each finished component to the project's budget draft.
-- The owners add its parts to the bill of materials, which follows each of them until it is done.
-- Requires 073_multiple_vehicle_subsystem_responsibilities.sql, 074_department_budget_packages.sql, 107_bom_supply_history.sql and 119_task_access.sql.
begin;

-- How far a part has come. It is separate from the design, so changing it does not raise the version of the bill of materials.
alter table project_management.bom_placements add column stage text not null default 'designed'
  check (stage in ('designed','ordered','in_production','done'));

create table project_management.project_components (
  id uuid primary key,
  project_id uuid not null references project_management.projects(id) on delete cascade,
  subsystem_id uuid not null,
  subsystem_kind text not null default 'subsystem' check (subsystem_kind='subsystem'),
  ready_at timestamptz,
  -- One budget entry for the component, and one for the items that are only bought if there is money left.
  budget_entry_id uuid unique references finance.project_budget_entries(id) on delete set null,
  extra_entry_id uuid unique references finance.project_budget_entries(id) on delete set null,
  revision integer not null default 1 check (revision > 0),
  created_by uuid references identity.members(id) on delete set null,
  -- Creation order. Timestamps can tie.
  position bigint generated always as identity,
  unique (project_id,subsystem_id),
  constraint project_components_subsystem foreign key (subsystem_id,subsystem_kind) references project_management.vehicle_components(id,kind)
);
create index project_components_subsystem on project_management.project_components(subsystem_id);
-- Items belong to a concept, so the owners can change concept without losing the other list.
create table project_management.project_component_concepts (
  id uuid primary key default gen_random_uuid(),
  component_id uuid not null references project_management.project_components(id) on delete cascade,
  description text not null default '' check (length(description) <= 4000),
  link text check (length(link) <= 2048 and link ~ '^https://[^[:space:]]+$'),
  chosen boolean not null default false
);
create index project_component_concepts_component on project_management.project_component_concepts(component_id);
create unique index project_component_concepts_chosen on project_management.project_component_concepts(component_id) where chosen;
create table project_management.project_component_items (
  id uuid primary key,
  concept_id uuid not null references project_management.project_component_concepts(id) on delete cascade,
  description text not null check (length(description) between 1 and 150 and description ~ '[^[:space:]]'),
  quantity integer not null check (quantity between 1 and 9999),
  -- Null until somebody knows the price. Zero means Helix gets it for free.
  unit_ore bigint check (unit_ore between 0 and 9999999999),
  source text not null check (source in ('make','buy')),
  supplier text not null default '' check (length(supplier) <= 120),
  link text check (length(link) <= 2048 and link ~ '^https://[^[:space:]]+$'),
  extra boolean not null default false,
  -- The revision stays when a part leaves the bill of materials, so the item gets the same part number back.
  revision_id uuid references project_management.bom_revisions(id),
  placement_id uuid unique references project_management.bom_placements(id) on delete set null,
  position bigint generated always as identity
);
create index project_component_items_revision on project_management.project_component_items(revision_id);
create index project_component_items_concept on project_management.project_component_items(concept_id);
alter table project_management.project_components enable row level security;
alter table project_management.project_component_concepts enable row level security;
alter table project_management.project_component_items enable row level security;
revoke all on project_management.project_components, project_management.project_component_concepts,
  project_management.project_component_items from public;

-- 'manage' for Leads, 'member' for people who work in the project, 'view' for Viewers. Null means no access.
create function project_management.component_access(p_member uuid,p_sub text,p_email text,p_project uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select case when project_management.can_manage_project_work(p_member,p.id) then 'manage'
    when project_management.is_project_member(p_member,p.id) then 'member' else 'view' end
  from project_management.projects p
  where p.id=p_project and p.season=project_management.current_season()
    and project_management.can_access_project(p_member,p.departments)
    and project_management.verified_task_member(p_member,p_sub,p_email);
$$;

-- Where an entry stands in the budget. Null when it was never added, or when a project Lead removed it again.
create function project_management.budget_entry_stage(p_entry uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select case
    when exists(select 1 from finance.project_budget_version_entries a
      where a.version_id=b.approved_version_id and a.entry_id=p_entry and not a.removed and a.status<>'cancelled') then 'approved'
    when v.status='draft' then 'draft' else 'review' end
  from finance.project_budget_entries e
  join finance.project_budgets b on b.id=e.project_budget_id
  join finance.project_budget_versions v on v.id=coalesce(b.pending_version_id,b.approved_version_id)
  join finance.project_budget_version_entries current on current.version_id=v.id and current.entry_id=e.id
  where e.id=p_entry and not current.removed and current.status<>'cancelled';
$$;

-- The component stays in the budget until both of its entries are gone.
create function project_management.component_budget_stage(p_component uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(project_management.budget_entry_stage(budget_entry_id),project_management.budget_entry_stage(extra_entry_id))
  from project_management.project_components where id=p_component;
$$;

-- Whether the member is responsible for the subsystem in the project's season.
create function project_management.owns_component(p_member uuid,p_project uuid,p_subsystem uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from project_management.vehicle_subsystem_responsibilities r join project_management.projects p on p.season=r.season_code
    where p.id=p_project and r.subsystem_id=p_subsystem and r.member_id=p_member);
$$;

-- Subsystems the member can add to the project. A Lead can add any of them, and others what they are responsible for.
-- The distance is 0 for the subsystem linked to the project, 1 for the rest of its system and 2 for other systems.
create function project_management.component_choices(p_member uuid,p_project uuid,p_access text)
returns table(id uuid,name text,system text,distance integer) language sql stable security invoker set search_path=pg_catalog as $$
  select c.id,c.name,s.name,case when c.id=linked.id then 0 when s.id in (linked.id,linked.parent_id) then 1 else 2 end
  from project_management.vehicle_components c join project_management.vehicle_components s on s.id=c.parent_id
  left join project_management.project_vehicle_components v on v.project_id=p_project
  left join project_management.vehicle_components linked on linked.id=v.component_id
  where not c.archived and not s.archived
    and (p_access='manage' or p_access='member' and project_management.owns_component(p_member,p_project,c.id))
    and not exists(select 1 from project_management.project_components t where t.project_id=p_project and t.subsystem_id=c.id);
$$;

-- How many the build needs, and how many are ordered and received. Null when the item is not in the bill of materials.
create function project_management.component_part(p_placement uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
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
  from project_management.bom_placements p join project_management.bom_revisions r on r.id=p.revision_id where p.id=p_placement;
$$;

create function project_management.component_in_bom(p_component uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from project_management.project_component_items i join project_management.project_component_concepts n on n.id=i.concept_id
    where n.component_id=p_component and i.placement_id is not null);
$$;

create function project_management.read_project_components(p_member uuid,p_sub text,p_email text,p_project uuid)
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
        'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'description',i.description,'quantity',i.quantity,'unitOre',i.unit_ore::text,
          'source',i.source,'supplier',i.supplier,'link',i.link,'extra',i.extra,
          'revisionId',i.revision_id,'part',project_management.component_part(i.placement_id)) order by i.position)
          from project_management.project_component_items i where i.concept_id=n.id),'[]'::jsonb)) order by t.position)
      from project_management.project_components t join project_management.vehicle_components c on c.id=t.subsystem_id
      left join project_management.project_component_concepts n on n.component_id=t.id and n.chosen
      where t.project_id=p_project),'[]'::jsonb))
  from (select project_management.component_access(p_member,p_sub,p_email,p_project) as level,
    (select season from project_management.projects where id=p_project) as season) access
  where access.level is not null;
$$;

create function project_management.read_member_components(p_member uuid,p_sub text,p_email text)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',c.name,'projectId',p.id,'projectName',p.name,'readyAt',t.ready_at,
      'parts',coalesce((select jsonb_agg(project_management.component_part(i.placement_id)) from project_management.project_component_items i
        join project_management.project_component_concepts n on n.id=i.concept_id
        where n.component_id=t.id and n.chosen and i.placement_id is not null),'[]'::jsonb))
      order by t.ready_at is not null,p.name,t.position),'[]'::jsonb)
  from project_management.project_components t join project_management.vehicle_components c on c.id=t.subsystem_id
  join project_management.projects p on p.id=t.project_id
  where project_management.owns_component(p_member,p.id,t.subsystem_id) and p.season=project_management.current_season()
    and project_management.can_access_project(p_member,p.departments)
    and project_management.verified_task_member(p_member,p_sub,p_email);
$$;

create function project_management.change_project_component(p_member uuid,p_sub text,p_email text,p_project uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_change->>'action';
  target uuid := (p_change->>'componentId')::uuid;
  access text;
  component project_management.project_components%rowtype;
  concept project_management.project_component_concepts%rowtype;
  subsystem uuid := (p_change->>'subsystemId')::uuid;
  item jsonb;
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
    select * into concept from project_management.project_component_concepts where component_id=target and chosen;
    if access<>'manage' and not project_management.owns_component(p_member,p_project,component.subsystem_id) then raise exception 'component_forbidden'; end if;
    -- A status is one value, so the last change counts.
    if action<>'setStage' and component.revision<>(p_change->>'expectedRevision')::integer then raise exception 'component_conflict'; end if;
  end if;

  if action='createComponent' then
    if exists(select 1 from project_management.project_components where project_id=p_project and subsystem_id=subsystem) then raise exception 'component_exists'; end if;
    if not exists(select 1 from project_management.component_choices(p_member,p_project,access) c where c.id=subsystem) then raise exception 'component_subsystem'; end if;
    insert into project_management.project_components(id,project_id,subsystem_id,created_by) values(target,p_project,subsystem,p_member);
    insert into project_management.project_component_concepts(component_id,chosen) values(target,true);
  elsif action='updateComponent' then
    if component.ready_at is not null then raise exception 'component_ready'; end if;
    update project_management.project_component_concepts set description=btrim(p_change->>'description'),link=p_change->>'link' where id=concept.id;
  elsif action in ('saveItems','removeItem') then
    if component.ready_at is not null then raise exception 'component_ready'; end if;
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
      return;
    end if;
    if (p_change->>'ready')::boolean then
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

-- Adds one entry per finished component to the budget draft, and one more for its possible extras. Finance's own routine
-- checks the project Lead, saves every entry and keeps the audit history. One failure leaves everything unchanged.
create function project_management.add_components_to_budget(p_member uuid,p_sub text,p_email text,p_project uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  budget finance.project_budgets%rowtype;
  component project_management.project_components%rowtype;
  label text;
  cost record;
  choice jsonb;
  body jsonb;
  known uuid[];
  created uuid;
  next_revision integer;
begin
  perform pg_advisory_xact_lock(72704,12);
  if project_management.component_access(p_member,p_sub,p_email,p_project) is null
    or not (finance.project_budget_scope(p_member,p_sub,p_email,p_project)->'capabilities'->>'canDraft')::boolean then
    raise exception 'component_forbidden';
  end if;
  select b.* into budget from finance.project_budgets b join finance.seasons s on s.id=b.season_id
    where b.project_id=p_project and s.code=project_management.current_season() for update of b;
  if not found then raise exception 'component_budget_missing'; end if;
  if not exists(select 1 from finance.project_budget_versions where id=budget.pending_version_id and status='draft') then
    raise exception 'component_budget_closed';
  end if;
  next_revision := budget.revision;
  for choice in select value from jsonb_array_elements(p_change->'components') loop
    select * into component from project_management.project_components where id=(choice->>'componentId')::uuid and project_id=p_project for update;
    if not found then raise exception 'component_unavailable'; end if;
    -- A repeated request finds the component already added and stops here.
    if component.revision<>(choice->>'expectedRevision')::integer or component.ready_at is null
      or project_management.component_budget_stage(component.id) is not null then raise exception 'component_conflict'; end if;
    select name into label from project_management.vehicle_components where id=component.subsystem_id;
    update project_management.project_components set budget_entry_id=null,extra_entry_id=null,revision=revision+1 where id=component.id;
    for cost in select i.extra,sum(i.unit_ore*i.quantity)::bigint as total from project_management.project_component_items i
      join project_management.project_component_concepts n on n.id=i.concept_id
      where n.component_id=component.id and n.chosen group by i.extra order by i.extra loop
      body := jsonb_build_object('action','saveProjectBudgetEntry','projectBudgetId',budget.id,'expectedRevision',next_revision,
        'entry',jsonb_build_object('systemId',choice->>'systemId','category','material',
          'ordinaryPriority',choice->>(case when cost.extra then 'extraPriority' else 'priority' end),
          'description',label||case when cost.extra then ': possible extra' else '' end,
          'plannedOre',cost.total::text,'reuseStatus','new','status','planned'));
      select coalesce(array_agg(id),'{}') into known from finance.project_budget_entries where project_budget_id=budget.id;
      next_revision := (finance.mutate_project_budget(p_member,p_sub,p_email,gen_random_uuid(),
        encode(sha256(convert_to(body::text,'UTF8')),'hex'),body)->>'revision')::integer;
      select id into strict created from finance.project_budget_entries where project_budget_id=budget.id and id<>all(known);
      update project_management.project_components set budget_entry_id=case when cost.extra then budget_entry_id else created end,
        extra_entry_id=case when cost.extra then created else extra_entry_id end where id=component.id;
    end loop;
  end loop;
end;
$$;

revoke all on function project_management.component_access(uuid,text,text,uuid),project_management.budget_entry_stage(uuid),
  project_management.component_budget_stage(uuid),project_management.owns_component(uuid,uuid,uuid),
  project_management.component_choices(uuid,uuid,text),project_management.component_part(uuid),project_management.component_in_bom(uuid),
  project_management.read_project_components(uuid,text,text,uuid),
  project_management.read_member_components(uuid,text,text),project_management.change_project_component(uuid,text,text,uuid,jsonb),
  project_management.add_components_to_budget(uuid,text,text,uuid,jsonb) from public;
commit;
