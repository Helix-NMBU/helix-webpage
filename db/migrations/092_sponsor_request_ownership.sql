-- Partner requests have a null sponsor organization. Require a positive owner
-- match for sponsor contacts while preserving the shared administrator queue.
begin;
do $$
declare
  definition text := pg_get_functiondef('sponsor.mutate_request(uuid,uuid,integer,text,jsonb)'::regprocedure);
  old_guard constant text := 'if contact_org <> item.organization_id then';
begin
  if cardinality(string_to_array(definition, old_guard)) <> 2 then
    raise exception 'Unexpected sponsor request ownership check';
  end if;
  execute replace(definition, old_guard, 'if contact_org is distinct from item.organization_id then');
end $$;
commit;
