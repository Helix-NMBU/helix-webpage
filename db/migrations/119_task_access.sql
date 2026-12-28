-- Project Leads run the work in their own projects. Department Members add work
-- for themselves, describe the tasks they are assigned and comment on tasks.
begin;

-- Viewers stay read-only everywhere.
create function project_management.is_project_member(actor uuid,target uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from project_management.projects p
    join project_management.departments d on d.name=any(p.departments) and d.season=p.season
    join project_management.department_members dm on dm.department_id=d.id and dm.member_id=actor
    where p.id=target and p.season=project_management.current_season() and dm.access_level in ('member','lead'));
$$;

-- Kept apart from can_access_project and can_access_task, which also guard project
-- settings, BOM links and invoice progress. A project Lead gains none of those.
create function project_management.can_manage_project_work(actor uuid,target uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from project_management.projects p
    where p.id=target and p.season=project_management.current_season()
      and (project_management.can_access_project(actor,p.departments,true)
        or (actor=any(p.lead_ids) and project_management.is_project_member(actor,p.id))));
$$;

create function project_management.can_manage_task(actor uuid,target uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select project_management.can_access_task(actor,target,true) or exists(
    select 1 from project_management.tasks t
    where t.id=target and t.season=project_management.current_season()
      and project_management.can_manage_project_work(actor,t.project_id));
$$;

create function project_management.can_add_own_task(actor uuid,task jsonb)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(task->>'kind'='task' and task->'assigneeIds'=jsonb_build_array(actor)
    and project_management.is_project_member(actor,(task->>'projectId')::uuid),false);
$$;

-- Like 088 and 108, extend the installed functions in place, keeping their identity
-- checks, locks, revision checks and grants.
do $migration$
declare
  definition text := pg_get_functiondef('project_management.mutate(uuid,text,text,jsonb)'::regprocedure);
  estimate text := pg_get_functiondef('project_management.estimate_task_history(uuid,text,text,jsonb)'::regprocedure);
  old_check text := 'project_management.can_access_task(p_member_id,target,true)';
  new_check text := 'project_management.can_manage_task(p_member_id,target)';
  old_save text := 'if not manager and not exists(select 1 from project_management.projects p where p.id=(data->>''projectId'')::uuid and project_management.can_access_project(p_member_id,p.departments,true)) then';
  new_save text := 'if not manager and not project_management.can_manage_project_work(p_member_id,(data->>''projectId'')::uuid)
      and not (expected = 0 and project_management.can_add_own_task(p_member_id,data)) then';
  old_status text := 'update project_management.tasks set status = p_change->>''status'', blocked_reason = p_change->>''blockedReason'',';
  new_status text := old_status || '
      description = case when p_change ? ''description'' then p_change->>''description'' else task_row.description end,';
begin
  if position(old_check in definition) = 0 or position(old_save in definition) = 0
    or position(old_status in definition) = 0 or position(old_check in estimate) = 0 then
    raise exception 'Unexpected project_management.mutate definition. Check migrations 041, 088 and 108 before applying 119.';
  end if;
  execute replace(replace(replace(definition,old_check,new_check),old_save,new_save),old_status,new_status);
  execute replace(estimate,old_check,new_check);
end
$migration$;

create table project_management.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references project_management.tasks(id) on delete cascade,
  author_id uuid not null references identity.members(id) on delete restrict,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  -- Posting order. Timestamps can tie.
  position bigint generated always as identity
);
create index task_comments_thread on project_management.task_comments(task_id,position);
alter table project_management.task_comments enable row level security;
revoke all on project_management.task_comments from public;

create function project_management.verified_task_member(p_member uuid,p_sub text,p_email text)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
  select exists(select 1 from identity.members m join neon_auth."user" u on u.id=m.auth_user_id
    where m.id=p_member and m.google_sub=p_sub and m.email=p_email
      and lower(u.email)=m.email and u."emailVerified" is true and u.banned is not true
      and exists(select 1 from neon_auth.account a where a."userId"=u.id and a."providerId"='google' and a."accountId"=m.google_sub));
$$;

-- Everyone who can open the task reads its comments. Null means no access.
create function project_management.read_task_comments(p_member uuid,p_sub text,p_email text,p_task uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'authorId',c.author_id,'body',c.body,'createdAt',c.created_at)
      order by c.position) from project_management.task_comments c where c.task_id=p_task),'[]'::jsonb)
  where project_management.verified_task_member(p_member,p_sub,p_email)
    and project_management.can_access_task(p_member,p_task)
    and exists(select 1 from project_management.tasks t where t.id=p_task and t.kind='task');
$$;

-- Viewers read only. Comments never change the task or its revision.
create function project_management.change_task_comment(p_member uuid,p_sub text,p_email text,p_task uuid,p_comment uuid,p_body text)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare result uuid; project uuid;
begin
  perform pg_advisory_xact_lock(72704,12);
  if not project_management.verified_task_member(p_member,p_sub,p_email) then raise exception 'project_forbidden'; end if;
  select project_id into project from project_management.tasks
    where id=p_task and kind='task' and season=project_management.current_season() for share;
  if not found then raise exception 'project_not_found'; end if;
  if not project_management.can_manage_task(p_member,p_task)
    and not project_management.is_project_member(p_member,project) then raise exception 'project_forbidden'; end if;
  if p_comment is null then
    insert into project_management.task_comments(task_id,author_id,body) values(p_task,p_member,btrim(p_body)) returning id into result;
  else
    delete from project_management.task_comments where id=p_comment and task_id=p_task and author_id=p_member returning id into result;
    if not found then raise exception 'task_comment_unavailable'; end if;
  end if;
  return result;
end;
$$;

revoke all on function project_management.can_manage_project_work(uuid,uuid), project_management.can_manage_task(uuid,uuid),
  project_management.is_project_member(uuid,uuid), project_management.can_add_own_task(uuid,jsonb),
  project_management.verified_task_member(uuid,text,text), project_management.read_task_comments(uuid,text,text,uuid),
  project_management.change_task_comment(uuid,text,text,uuid,uuid,text) from public;
commit;
