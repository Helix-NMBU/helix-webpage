-- One override per feature for this platform. Defaults live in the shared registry.
begin;

create table if not exists identity.feature_toggles (
  feature_key text primary key,
  enabled boolean not null,
  updated_by_member_id uuid references identity.members(id) on delete set null,
  updated_at timestamptz not null default now()
);

revoke all on identity.feature_toggles from public;
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on identity.feature_toggles from %I', browser_role);
  end loop;
end;
$$;
grant select, insert, update on identity.feature_toggles to current_user;

commit;
