-- The files each concept needs, linked from Google Drive: CAD, drawings, production files and a design report.
-- They replace the single CAD link. They are kept apart from the locked design, because production files often come after it is finished.
-- Requires: 123 (project components) and 127 (concepts).
begin;

create table project_management.component_files (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references project_management.project_component_concepts(id) on delete cascade,
  kind text not null check (kind in ('cad','drawing','production','report')),
  title text not null check (length(title) between 1 and 200 and title ~ '[^[:space:]]'),
  url text not null check (length(url)<=2048 and url ~ '^https://[^[:space:]]+$'),
  -- Null for a CAD link from before this list.
  added_by uuid references identity.members(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Timestamps can tie.
  position bigint generated always as identity,
  constraint component_files_link unique (concept_id,url),
  -- Earlier CAD links can point anywhere. New ones are in Drive.
  check (added_by is null or url ~ '^https://(drive|docs)[.]google[.]com/[A-Za-z0-9_/?=&.#-]+$')
);
-- Rows of the list that do not apply.
create table project_management.component_files_not_needed (
  concept_id uuid not null references project_management.project_component_concepts(id) on delete cascade,
  kind text not null check (kind in ('cad','drawing','production','report')),
  marked_by uuid references identity.members(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (concept_id,kind)
);
alter table project_management.component_files enable row level security;
alter table project_management.component_files_not_needed enable row level security;
revoke all on project_management.component_files,project_management.component_files_not_needed from public;

-- Pages from before this list still save the single CAD link until they are reloaded. Remove this with the link column.
create function project_management.follow_component_link()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  delete from project_management.component_files where concept_id=new.id and kind='cad' and added_by is null and url=old.link;
  if new.link is not null then
    insert into project_management.component_files(concept_id,kind,title,url) values(new.id,'cad','CAD',new.link) on conflict do nothing;
    delete from project_management.component_files_not_needed where concept_id=new.id and kind='cad';
  end if;
  return null;
end;
$$;
create trigger project_component_link_files after update of link on project_management.project_component_concepts
  for each row when (new.link is distinct from old.link) execute function project_management.follow_component_link();
insert into project_management.component_files(concept_id,kind,title,url)
  select id,'cad','CAD',link from project_management.project_component_concepts where link is not null order by position;

-- Everyone who can open the project can open the files.
create function project_management.read_component_files(p_member uuid,p_sub text,p_email text,p_component uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object(
    'files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'conceptId',f.concept_id,'kind',f.kind,'title',f.title,'url',f.url) order by f.position)
      from project_management.component_files f join project_management.project_component_concepts n on n.id=f.concept_id where n.component_id=c.id),'[]'::jsonb),
    'notNeeded',coalesce((select jsonb_agg(jsonb_build_object('conceptId',x.concept_id,'kind',x.kind) order by x.concept_id,x.kind)
      from project_management.component_files_not_needed x join project_management.project_component_concepts n on n.id=x.concept_id where n.component_id=c.id),'[]'::jsonb))
  from project_management.project_components c
  where c.id=p_component and project_management.component_access(p_member,p_sub,p_email,c.project_id) is not null;
$$;

create function project_management.change_component_files(p_member uuid,p_sub text,p_email text,p_component uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_change->>'action';
  target uuid := (p_change->>'conceptId')::uuid;
  row_kind text := p_change->>'kind';
  access text;
  component project_management.project_components%rowtype;
  chosen boolean;
  decided boolean;
begin
  -- Serialize with changes to memberships, owners and components.
  perform pg_advisory_xact_lock(72704,12);
  select * into component from project_management.project_components where id=p_component;
  if found then access := project_management.component_access(p_member,p_sub,p_email,component.project_id); end if;
  if access is null or access='view' or access<>'manage' and not project_management.owns_component(p_member,component.project_id,component.subsystem_id)
    then raise exception 'component_files_forbidden'; end if;
  if exists(select 1 from finance.seasons s join project_management.projects p on p.season=s.code
    where p.id=component.project_id and s.status='closed') then raise exception 'component_files_season_closed'; end if;
  select n.chosen into chosen from project_management.project_component_concepts n where n.id=target and n.component_id=p_component;
  if not found then raise exception 'component_files_unavailable'; end if;
  -- The concepts that were not chosen are kept as they were. A finished design does not lock its files.
  select bool_or(n.chosen) into decided from project_management.project_component_concepts n where n.component_id=p_component;
  if decided and not chosen then raise exception 'component_files_concept_closed'; end if;

  if action='attachFile' then
    if (select count(*) from project_management.component_files where concept_id=target)>=100 then raise exception 'component_files_limit'; end if;
    insert into project_management.component_files(concept_id,kind,title,url,added_by)
      values(target,row_kind,btrim(p_change->>'title'),p_change->>'url',p_member);
    delete from project_management.component_files_not_needed where concept_id=target and kind=row_kind;
  elsif action='removeFile' then
    delete from project_management.component_files where id=(p_change->>'fileId')::uuid and concept_id=target;
    if not found then raise exception 'component_files_unavailable'; end if;
  elsif action='setNeeded' then
    if (p_change->>'needed')::boolean then
      delete from project_management.component_files_not_needed where concept_id=target and kind=row_kind;
    else
      -- Somebody may have added a file since the page was read.
      if exists(select 1 from project_management.component_files where concept_id=target and kind=row_kind) then raise exception 'component_files_present'; end if;
      insert into project_management.component_files_not_needed(concept_id,kind,marked_by) values(target,row_kind,p_member) on conflict do nothing;
    end if;
  else
    raise exception 'component_files_invalid';
  end if;
end;
$$;

revoke all on function project_management.follow_component_link(),project_management.read_component_files(uuid,text,text,uuid),
  project_management.change_component_files(uuid,text,text,uuid,jsonb) from public;
commit;
