-- Membership is a view over existing projects. The referenced project owns the season.
begin;

create table project_management.project_module_overrides (
  project_id uuid not null references project_management.projects(id) on delete cascade,
  module_key text not null check (module_key in ('production', 'business')),
  decision text not null check (decision in ('include', 'exclude')),
  primary key (project_id, module_key)
);
alter table project_management.project_module_overrides enable row level security;

-- The optional patch lets an operator preview the whole proposed set, including removals.
create function project_management.project_module_keys(
  project_id_in uuid, category_in text, patch jsonb default '{}'
) returns text[] language sql stable security invoker set search_path = pg_catalog as $$
  select array(
    select defaults.module_key
    from (values
      ('production', category_in = 'production', 1),
      ('business', category_in in ('marketing', 'partnership-deliverables'), 2)
    ) defaults(module_key, included, position)
    left join project_management.project_module_overrides stored
      on stored.project_id = project_id_in and stored.module_key = defaults.module_key
    where case coalesce(patch ->> defaults.module_key, stored.decision)
      when 'include' then true
      when 'exclude' then false
      else defaults.included
    end
    order by defaults.position
  )
$$;

revoke all on project_management.project_module_overrides from public;
revoke all on function project_management.project_module_keys(uuid,text,jsonb) from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on project_management.project_module_overrides from %I', browser_role);
    execute format('revoke all on function project_management.project_module_keys(uuid,text,jsonb) from %I', browser_role);
  end loop;
end;
$$;
commit;
