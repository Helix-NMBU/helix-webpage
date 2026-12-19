-- Older tasks have no reliable author. Leave them unattributed.
alter table project_management.tasks
  add column if not exists creator_id uuid references identity.members(id) on delete set null;

-- Extend only the authenticated insert in 041. Retain the installed function's
-- authorization, conflict detection, and grants. Edits never write the creator.
do $migration$
declare
  definition text := pg_get_functiondef('project_management.mutate(uuid,text,text,jsonb)'::regprocedure);
  original text := 'insert into project_management.tasks(id,season,title,description,category,project_id,milestone_id,deadline,start_date,status,priority,kind,partner_name,blocked_reason,completed_at)
      values(target,project_management.current_season()';
  replacement text := 'insert into project_management.tasks(creator_id,id,season,title,description,category,project_id,milestone_id,deadline,start_date,status,priority,kind,partner_name,blocked_reason,completed_at)
      values(p_member_id,target,project_management.current_season()';
begin
  if position(replacement in definition) > 0 then return; end if;
  if position(original in definition) = 0 then
    raise exception 'Unexpected project_management.mutate definition. Check task creation before applying 088.';
  end if;
  execute replace(definition, original, replacement);
end
$migration$;
