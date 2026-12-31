-- Comments on how a component is made, beside those on its concepts and design.
-- Requires: 129 (component feedback).
begin;

alter table project_management.component_feedback add column production boolean not null default false,
  add constraint component_feedback_production check (not production or concept_id is null);

create or replace function project_management.read_component_feedback(p_member uuid,p_sub text,p_email text,p_component uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('viewerId',p_member,'access',case when s.closed then 'view' else s.level end,
    'comments',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'conceptId',f.concept_id,'production',f.production,'authorId',f.author_id,'authorName',a.full_name,'body',f.body,
        'event',f.event,'createdAt',f.created_at,'resolved',case when f.resolved_at is not null then
          jsonb_build_object('at',f.resolved_at,'name',r.full_name,'answer',f.answer) end) order by f.position)
      from project_management.component_feedback f join identity.members a on a.id=f.author_id
      left join identity.members r on r.id=f.resolved_by where f.component_id=p_component),'[]'::jsonb))
  from (select project_management.feedback_access(p_member,p_sub,p_email,p_component) as level,
    exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed') as closed) s
  where s.level is not null;
$$;

create or replace function project_management.change_component_feedback(p_member uuid,p_sub text,p_email text,p_component uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_change->>'action';
  access text;
  concept uuid := (p_change->>'conceptId')::uuid;
  production boolean := coalesce((p_change->>'production')::boolean,false);
  comment project_management.component_feedback%rowtype;
begin
  -- Serialize with changes to memberships, owners and components.
  perform pg_advisory_xact_lock(72704,12);
  access := project_management.feedback_access(p_member,p_sub,p_email,p_component);
  if access is null or access='view' then raise exception 'feedback_forbidden'; end if;
  if exists(select 1 from finance.seasons where code=project_management.current_season() and status='closed') then raise exception 'feedback_season_closed'; end if;

  if action='post' then
    if production and concept is not null then raise exception 'feedback_invalid'; end if;
    if concept is not null and not exists(select 1 from project_management.project_component_concepts where id=concept and component_id=p_component)
      then raise exception 'feedback_concept'; end if;
    -- A comment written on the day of an event belongs to it. The label can be changed afterwards.
    insert into project_management.component_feedback(component_id,concept_id,production,author_id,body,event)
      values(p_component,concept,production,p_member,btrim(p_change->>'body'),(select phase->>'id' from project_management.season_schedules s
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

commit;
