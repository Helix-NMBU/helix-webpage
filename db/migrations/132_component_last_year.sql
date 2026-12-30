-- What a new owner of a component should know from last year: the design that was chosen the last time Helix has one,
-- and what the owners write down themselves, for seasons before components were in Helix.
-- Requires: 127 (concepts), 129 (feedback) and 131 (files).
begin;

create table project_management.component_last_year (
  component_id uuid primary key references project_management.project_components(id) on delete cascade,
  notes text not null default '' check (length(notes) <= 4000),
  link text check (length(link) <= 2048 and link ~ '^https://[^[:space:]]+$'),
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references identity.members(id) on delete set null
);
alter table project_management.component_last_year enable row level security;
revoke all on project_management.component_last_year from public;

-- The latest earlier season where the same subsystem got a chosen concept. A finished design counts before one that was left.
create function project_management.previous_component(p_component uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('season',p.season,'concept',n.name,'description',n.description,'reason',n.reason,
    'owners',coalesce((select jsonb_agg(coalesce(m.full_name,r.recorded_name) order by lower(coalesce(m.full_name,r.recorded_name)))
      from project_management.vehicle_subsystem_responsibilities r left join identity.members m on m.id=r.member_id
      where r.subsystem_id=t.subsystem_id and r.season_code=p.season),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'description',i.description,'quantity',i.quantity,'unitOre',i.unit_ore::text,
        'source',i.source,'supplier',i.supplier,'link',i.link,'extra',i.extra) order by i.position)
      from project_management.project_component_items i where i.concept_id=n.id),'[]'::jsonb),
    'files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'kind',f.kind,'title',f.title,'url',f.url) order by f.position)
      from project_management.component_files f where f.concept_id=n.id),'[]'::jsonb),
    'comments',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'body',f.body,'event',f.event,'answer',f.answer) order by f.position)
      from project_management.component_feedback f where f.component_id=t.id and (f.concept_id is null or f.concept_id=n.id)),'[]'::jsonb))
  from project_management.project_components current join project_management.projects now on now.id=current.project_id
  join project_management.project_components t on t.subsystem_id=current.subsystem_id
  join project_management.projects p on p.id=t.project_id and p.season<now.season
  join project_management.project_component_concepts n on n.component_id=t.id and n.chosen
  where current.id=p_component
  order by p.season desc,t.ready_at is null,t.position desc limit 1;
$$;

-- Open to everyone in the season, like the feedback. The owners and project Leads write the notes.
create function project_management.read_component_last_year(p_member uuid,p_sub text,p_email text,p_component uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('canEdit',a.level='manage' and not exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed'),
    'notes',coalesce(l.notes,''),'link',l.link,'revision',coalesce(l.revision,0),'previous',project_management.previous_component(p_component))
  from (select project_management.feedback_access(p_member,p_sub,p_email,p_component) as level) a
  left join project_management.component_last_year l on l.component_id=p_component
  where a.level is not null;
$$;

create function project_management.change_component_last_year(p_member uuid,p_sub text,p_email text,p_component uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  saved integer;
begin
  -- Serialize with changes to memberships, owners and components.
  perform pg_advisory_xact_lock(72704,12);
  if project_management.feedback_access(p_member,p_sub,p_email,p_component) is distinct from 'manage' then raise exception 'last_year_forbidden'; end if;
  if exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed') then raise exception 'last_year_closed'; end if;
  select revision into saved from project_management.component_last_year where component_id=p_component for update;
  if coalesce(saved,0) is distinct from (p_change->>'expectedRevision')::integer then raise exception 'last_year_conflict'; end if;
  insert into project_management.component_last_year(component_id,notes,link,updated_by) values(p_component,p_change->>'notes',p_change->>'link',p_member)
    on conflict(component_id) do update set notes=excluded.notes,link=excluded.link,updated_by=excluded.updated_by,revision=component_last_year.revision+1;
end;
$$;

revoke all on function project_management.previous_component(uuid),project_management.read_component_last_year(uuid,text,text,uuid),
  project_management.change_component_last_year(uuid,text,text,uuid,jsonb) from public;
commit;
