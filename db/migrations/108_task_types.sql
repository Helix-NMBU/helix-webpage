begin;

-- Untyped legacy and generated tasks read as General. Milestones never have a type.
alter table project_management.tasks
  add column if not exists task_type text check (
    task_type is null or (kind = 'task' and task_type in
      ('general','design','design-review','manufacturing','procurement','assembly','inspection','testing','repair'))
  );

-- Like 088, extend the existing authenticated save in place, retaining its grants,
-- project membership checks, revision checks, creator and status-only path.
do $migration$
declare
  definition text := pg_get_functiondef('project_management.mutate(uuid,text,text,jsonb)'::regprocedure);
  old_insert text := 'insert into project_management.tasks(creator_id,id,season,title,description,category,project_id,milestone_id,deadline,start_date,status,priority,kind,partner_name,blocked_reason,completed_at)
      values(p_member_id,target,project_management.current_season()';
  new_insert text := 'insert into project_management.tasks(task_type,creator_id,id,season,title,description,category,project_id,milestone_id,deadline,start_date,status,priority,kind,partner_name,blocked_reason,completed_at)
      values(data->>''taskType'',p_member_id,target,project_management.current_season()';
  old_edit text := 'update project_management.tasks set title = data->>''title'', description = data->>''description'', category = data->>''category'',';
  new_edit text := old_edit || '
        task_type = case when data ? ''taskType'' then data->>''taskType''
          when data->>''kind'' = ''task'' then task_row.task_type else null end,';
begin
  if position(new_insert in definition) > 0 and position(new_edit in definition) > 0 then return; end if;
  if position(old_insert in definition) = 0 or position(old_edit in definition) = 0 then
    raise exception 'Unexpected project_management.mutate definition. Check migrations 041 and 088 before applying 108.';
  end if;
  execute replace(replace(definition, old_insert, new_insert), old_edit, new_edit);
end
$migration$;

commit;
