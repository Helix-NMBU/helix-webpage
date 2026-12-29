-- A task type for getting everything ready before production, such as booking a machine or checking drawings.
-- Requires: 108 (task types).
begin;

-- The constraint got its name from the database, so it is found by what it checks.
do $migration$
declare
  known text;
begin
  select conname into strict known from pg_constraint where conrelid='project_management.tasks'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%design-review%';
  execute format('alter table project_management.tasks drop constraint %I',known);
end
$migration$;
alter table project_management.tasks add constraint tasks_task_type_check check (
  task_type is null or (kind='task' and task_type in
    ('general','design','design-review','procurement','preparation','manufacturing','inspection','assembly','testing','repair')));

commit;
