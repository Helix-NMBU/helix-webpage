-- Work can be saved without a priority, and projects remember when they were created.
-- Existing records keep their priority. Older projects have no reliable created date, so it stays empty.
-- Requires: 119 (task access).
begin;

-- These constraints got their names from the database, so they are found by what they check.
do $migration$
declare
  target regclass;
  known text;
begin
  foreach target in array array['project_management.tasks'::regclass,'project_management.projects'::regclass] loop
    select conname into strict known from pg_constraint where conrelid=target and contype='c'
      and pg_get_constraintdef(oid) like '%priority%urgent%';
    execute format('alter table %s drop constraint %I',target,known);
    execute format('alter table %s add constraint %I check (priority in (''none'',''low'',''normal'',''high'',''urgent''))',target,known);
  end loop;
end
$migration$;

-- Added without a default first, so existing rows are not stamped with the time of this migration.
alter table project_management.projects add column if not exists created_at timestamptz;
alter table project_management.projects alter column created_at set default now();

-- Like 119, extend the installed function in place, keeping its checks and grants.
do $migration$
declare
  definition text := pg_get_functiondef('project_management.mutate(uuid,text,text,jsonb)'::regprocedure);
  old_check text := 'data->>''priority'' not in (''low'',''normal'',''high'',''urgent'')';
  new_check text := 'data->>''priority'' not in (''none'',''low'',''normal'',''high'',''urgent'')';
begin
  if position(new_check in definition) > 0 then return; end if;
  if position(old_check in definition) = 0 then
    raise exception 'Unexpected project_management.mutate definition. Check migrations 041 and 119 before applying 136.';
  end if;
  execute replace(definition,old_check,new_check);
end
$migration$;

commit;
