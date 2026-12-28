-- Links from projects and tasks to files in Google Drive. Drive keeps the files
-- and decides who can open them. Each project also names the folder its files live in.
-- Requires 119_task_access.sql.
begin;

create table project_management.drive_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references project_management.projects(id) on delete cascade,
  task_id uuid references project_management.tasks(id) on delete cascade,
  title text not null check (length(title) between 1 and 200 and title ~ '[^[:space:]]'),
  url text not null check (length(url) <= 2048 and url ~ '^https://(drive|docs)[.]google[.]com/[A-Za-z0-9_/?=&.#-]+$'),
  added_by uuid references identity.members(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Timestamps can tie.
  position bigint generated always as identity,
  constraint drive_files_owner check (num_nonnulls(project_id,task_id)=1),
  constraint drive_files_project_link unique (project_id,url),
  constraint drive_files_task_link unique (task_id,url)
);
create table project_management.project_drive_folders (
  project_id uuid primary key references project_management.projects(id) on delete cascade,
  url text not null check (length(url) <= 2048 and url ~ '^https://drive[.]google[.]com/drive/folders/[A-Za-z0-9_-]+([?]resourcekey=[A-Za-z0-9_-]+)?$'),
  updated_by uuid references identity.members(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table project_management.drive_files enable row level security;
alter table project_management.project_drive_folders enable row level security;
revoke all on project_management.drive_files, project_management.project_drive_folders from public;

-- The project whose files the member may read and change, or null without access.
-- Anyone who can open a project or task can keep its files in order, Viewers included.
create function project_management.drive_files_project(p_member uuid,p_sub text,p_email text,p_project uuid,p_task uuid)
returns uuid language sql stable security invoker set search_path=pg_catalog as $$
  select p.id from project_management.projects p
  where p.season=project_management.current_season()
    and num_nonnulls(p_project,p_task)=1
    and ((p.id=p_project and project_management.can_access_project(p_member,p.departments)) or p.id=(select t.project_id from project_management.tasks t
      where t.id=p_task and t.kind='task' and project_management.can_access_task(p_member,t.id)))
    and project_management.verified_task_member(p_member,p_sub,p_email);
$$;

create function project_management.read_drive_files(p_member uuid,p_sub text,p_email text,p_project uuid,p_task uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('projectId',owner.id,
    'folderUrl',(select f.url from project_management.project_drive_folders f where f.project_id=owner.id),
    'files',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,'url',d.url) order by d.position)
      from project_management.drive_files d where d.project_id=p_project or d.task_id=p_task),'[]'::jsonb))
  from (select project_management.drive_files_project(p_member,p_sub,p_email,p_project,p_task) as id) owner
  where owner.id is not null;
$$;

create function project_management.change_drive_files(p_member uuid,p_sub text,p_email text,p_project uuid,p_task uuid,p_change jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  owner uuid;
  folder text;
begin
  perform pg_advisory_xact_lock(72704,12);
  owner := project_management.drive_files_project(p_member,p_sub,p_email,p_project,p_task);
  if owner is null then raise exception 'drive_files_forbidden'; end if;
  if p_change->>'action'='attachFile' then
    insert into project_management.drive_files(project_id,task_id,title,url,added_by)
      values(p_project,p_task,btrim(p_change->>'title'),p_change->>'url',p_member);
  elsif p_change->>'action'='removeFile' then
    delete from project_management.drive_files
      where id=(p_change->>'fileId')::uuid and (project_id=p_project or task_id=p_task);
    if not found then raise exception 'drive_file_unavailable'; end if;
  elsif p_change->>'action'='setFolder' and p_project is not null then
    -- Two people can choose a folder at once. The second must see the first choice.
    select url into folder from project_management.project_drive_folders where project_id=owner;
    if folder is distinct from p_change->>'expectedUrl' then raise exception 'drive_folder_conflict'; end if;
    if p_change->>'url' is null then
      delete from project_management.project_drive_folders where project_id=owner;
    else
      insert into project_management.project_drive_folders(project_id,url,updated_by) values(owner,p_change->>'url',p_member)
        on conflict(project_id) do update set url=excluded.url,updated_by=excluded.updated_by,updated_at=now();
    end if;
  else
    raise exception 'drive_files_invalid';
  end if;
end;
$$;

revoke all on function project_management.drive_files_project(uuid,text,text,uuid,uuid),
  project_management.read_drive_files(uuid,text,text,uuid,uuid),
  project_management.change_drive_files(uuid,text,text,uuid,uuid,jsonb) from public;
commit;
