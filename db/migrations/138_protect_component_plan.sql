-- The milestone of a planned subsystem and its steps belong to the subsystem's plan. They are changed on the subsystem's
-- page, which keeps the schedule, the concepts and the parts in the car in step. The task pages can no longer delete them or
-- move them to another milestone, project or kind. Everything else about a task works as before.
-- Requires: 124 (component schedule).
begin;

alter function project_management.mutate(uuid,text,text,jsonb) rename to mutate_before_component_plan;

create function project_management.mutate(p_member_id uuid, p_google_sub text, p_email text, p_change jsonb)
returns uuid language plpgsql security invoker set search_path = pg_catalog as $$
declare
  action text := p_change->>'action';
  target uuid := nullif(p_change->>'id','')::uuid;
  current_task project_management.tasks;
  data jsonb := p_change->'task';
begin
  if action in ('delete_task','save_task') and target is not null then
    select * into current_task from project_management.tasks where id = target;
    if found and (
      exists(select 1 from project_management.project_components c where c.milestone_id = current_task.id)
      or (current_task.kind = 'task' and exists(select 1 from project_management.project_components c where c.milestone_id = current_task.milestone_id))
    ) then
      if action = 'delete_task' then raise exception 'component_plan_locked'; end if;
      if data->>'kind' is distinct from current_task.kind
        or nullif(data->>'projectId','')::uuid is distinct from current_task.project_id
        or nullif(data->>'milestoneId','')::uuid is distinct from current_task.milestone_id
        or data->>'category' is distinct from current_task.category then
        raise exception 'component_plan_locked';
      end if;
    end if;
  end if;
  return project_management.mutate_before_component_plan(p_member_id, p_google_sub, p_email, p_change);
end;
$$;

revoke all on function project_management.mutate(uuid,text,text,jsonb), project_management.mutate_before_component_plan(uuid,text,text,jsonb) from public;
grant execute on function project_management.mutate(uuid,text,text,jsonb), project_management.mutate_before_component_plan(uuid,text,text,jsonb) to current_user;
commit;
