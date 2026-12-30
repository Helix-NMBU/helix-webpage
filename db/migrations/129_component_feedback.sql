-- Feedback on a component, from presentations such as the Concept Event or from any member at any time.
-- The owners check a comment off when it is handled. It is kept with their answer, so the reasons behind a design stay available.
-- Requires: 083 (season schedules), 119 (task access), 123 (project components) and 127 (concepts).
begin;

create table project_management.component_feedback (
  id uuid primary key default gen_random_uuid(),
  component_id uuid not null references project_management.project_components(id) on delete cascade,
  -- Null when it is about the whole component, or when its concept was removed.
  concept_id uuid references project_management.project_component_concepts(id) on delete set null,
  author_id uuid not null references identity.members(id) on delete restrict,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  -- Where it was given. Null outside an event.
  event text check (event in ('concept','design')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references identity.members(id) on delete set null,
  answer text not null default '' check (length(answer)<=1000 and answer=btrim(answer)),
  -- Posting order. Timestamps can tie.
  position bigint generated always as identity,
  check (resolved_at is not null or resolved_by is null and answer='')
);
create index component_feedback_thread on project_management.component_feedback(component_id,position);
create index component_feedback_concept on project_management.component_feedback(concept_id);
alter table project_management.component_feedback enable row level security;
revoke all on project_management.component_feedback from public;

create function project_management.open_feedback(p_component uuid)
returns integer language sql stable security invoker set search_path=pg_catalog as $$
  select count(*)::integer from project_management.component_feedback where component_id=p_component and resolved_at is null;
$$;

-- Everyone in the season sees the schedule of the whole car, and reads and gives feedback on any component in it.
-- 'manage' for its owners and project Leads, 'comment' for other members and 'view' for Viewers. Null means no access.
create function project_management.feedback_access(p_member uuid,p_sub text,p_email text,p_component uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $$
  select case
    when a.level='manage' or a.level='member' and project_management.owns_component(p_member,p.id,c.subsystem_id) then 'manage'
    when project_management.can_manage_vehicle_catalog(p_member,p_sub,p_email) or m.writes then 'comment'
    when m.writes is not null then 'view' end
  from project_management.project_components c join project_management.projects p on p.id=c.project_id
  cross join lateral (select project_management.component_access(p_member,p_sub,p_email,p.id) as level) a
  cross join lateral (select bool_or(dm.access_level in ('member','lead')) as writes from project_management.department_members dm
    join project_management.departments d on d.id=dm.department_id where dm.member_id=p_member and d.season=p.season) m
  where c.id=p_component and p.season=project_management.current_season()
    and project_management.verified_task_member(p_member,p_sub,p_email);
$$;

create function project_management.read_component_feedback(p_member uuid,p_sub text,p_email text,p_component uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('viewerId',p_member,'access',case when s.closed then 'view' else s.level end,
    'comments',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'conceptId',f.concept_id,'authorId',f.author_id,'authorName',a.full_name,'body',f.body,
        'event',f.event,'createdAt',f.created_at,'resolved',case when f.resolved_at is not null then
          jsonb_build_object('at',f.resolved_at,'name',r.full_name,'answer',f.answer) end) order by f.position)
      from project_management.component_feedback f join identity.members a on a.id=f.author_id
      left join identity.members r on r.id=f.resolved_by where f.component_id=p_component),'[]'::jsonb))
  from (select project_management.feedback_access(p_member,p_sub,p_email,p_component) as level,
    exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed') as closed) s
  where s.level is not null;
$$;

create function project_management.change_component_feedback(p_member uuid,p_sub text,p_email text,p_component uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_change->>'action';
  access text;
  concept uuid := (p_change->>'conceptId')::uuid;
  comment project_management.component_feedback%rowtype;
begin
  -- Serialize with changes to memberships, owners and components.
  perform pg_advisory_xact_lock(72704,12);
  access := project_management.feedback_access(p_member,p_sub,p_email,p_component);
  if access is null or access='view' then raise exception 'feedback_forbidden'; end if;
  if exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed') then raise exception 'feedback_season_closed'; end if;

  if action='post' then
    if concept is not null and not exists(select 1 from project_management.project_component_concepts where id=concept and component_id=p_component)
      then raise exception 'feedback_concept'; end if;
    -- A comment written on the day of an event belongs to it. The label can be changed afterwards.
    insert into project_management.component_feedback(component_id,concept_id,author_id,body,event)
      values(p_component,concept,p_member,btrim(p_change->>'body'),(select phase->>'id' from project_management.season_schedules s
        cross join jsonb_array_elements(s.phases) phase where s.season_code=project_management.current_season() and phase->>'id' in ('concept','design')
          and phase->>'endDate'=((now() at time zone 'Europe/Oslo')::date)::text order by phase->>'id' limit 1));
    return;
  end if;

  select * into comment from project_management.component_feedback where id=(p_change->>'commentId')::uuid and component_id=p_component for update;
  if not found then raise exception 'feedback_unavailable'; end if;
  if action='setEvent' then
    if access<>'manage' and comment.author_id<>p_member then raise exception 'feedback_forbidden'; end if;
    update project_management.component_feedback set event=p_change->>'event' where id=comment.id;
  elsif action='resolve' then
    if access<>'manage' then raise exception 'feedback_forbidden'; end if;
    -- Two owners can check off the same comment. The first answer stays.
    if comment.resolved_at is not null then raise exception 'feedback_resolved'; end if;
    update project_management.component_feedback set resolved_at=now(),resolved_by=p_member,answer=btrim(p_change->>'answer') where id=comment.id;
  elsif action='reopen' then
    if access<>'manage' then raise exception 'feedback_forbidden'; end if;
    update project_management.component_feedback set resolved_at=null,resolved_by=null,answer='' where id=comment.id;
  elsif action='delete' then
    if comment.author_id<>p_member then raise exception 'feedback_forbidden'; end if;
    if comment.resolved_at is not null then raise exception 'feedback_resolved'; end if;
    delete from project_management.component_feedback where id=comment.id;
  else
    raise exception 'feedback_invalid';
  end if;
end;
$$;

create or replace function project_management.read_member_components(p_member uuid,p_sub text,p_email text)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',c.name,'projectId',p.id,'projectName',p.name,'readyAt',t.ready_at,
      'openFeedback',project_management.open_feedback(t.id),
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

revoke all on function project_management.open_feedback(uuid),project_management.feedback_access(uuid,text,text,uuid),
  project_management.read_component_feedback(uuid,text,text,uuid),project_management.change_component_feedback(uuid,text,text,uuid,jsonb) from public;
commit;
