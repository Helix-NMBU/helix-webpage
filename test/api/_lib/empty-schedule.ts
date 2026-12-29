/** Stands in for migrations 124 and 128 where a test builds only part of the database, without components and a bill of materials. */
export const emptySchedule = `create function project_management.schedule_steps(p_season text)
  returns table(id uuid,component_id uuid,due date,status text,days integer,machine text,waits_for jsonb,started_on date,suggested boolean)
  language sql stable as $$ select null::uuid,null::uuid,null::date,null::text,null::integer,null::text,null::jsonb,null::date,null::boolean where false $$;
  create function project_management.is_suggested(p_task uuid) returns boolean language sql stable as $$ select false $$`;
