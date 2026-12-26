-- Load in an operator session only. No persistent procedure or browser grant.
create or replace function pg_temp.configure_project_modules(
  season_in text, changes jsonb, apply_changes boolean default false
) returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare
  preview jsonb;
  rollback_changes jsonb;
  valid boolean;
begin
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) = 0
    or exists (select from jsonb_array_elements(changes) entry
      where entry - array['projectId','moduleKey','before','after'] <> '{}') then
    raise exception 'Expected a nonempty array of exact project changes';
  end if;

  -- Keep season, areas and associations stable from revalidation through the last write.
  if apply_changes then
    lock table finance.settings in share mode;
    perform p.id from project_management.projects p
      where p.id in (select (entry->>'projectId')::uuid from jsonb_array_elements(changes) entry)
      order by p.id for share;
    lock table project_management.project_module_overrides in share row exclusive mode;
  end if;
  if season_in is distinct from project_management.current_season() then
    raise exception 'Expected the active season';
  end if;

  with requested as (
    select "projectId" as id, "moduleKey" as key, "before" as expected, "after" as proposed
    from jsonb_to_recordset(changes) as r("projectId" uuid, "moduleKey" text, "before" text, "after" text)
  ), patches as (
    select id, jsonb_object_agg(key, proposed) as patch from requested group by id
  ), checked as (
    select r.*, p.category, coalesce(o.decision, 'default') as previous, patches.patch
    from requested r
    left join project_management.projects p on p.id = r.id and p.season = season_in
    left join project_management.project_module_overrides o on o.project_id = r.id and o.module_key = r.key
    left join patches on patches.id = r.id
  )
  select count(*) = count(distinct (id, key))
      and bool_and((category is not null and key in ('production','business')
        and expected in ('default','include','exclude') and proposed in ('default','include','exclude')
        and previous in (expected, proposed)) is true),
    jsonb_agg(jsonb_build_object('projectId', id, 'area', category, 'moduleKey', key,
      'before', previous, 'after', proposed,
      'moduleKeys', project_management.project_module_keys(id, category, patch)) order by id, key),
    coalesce(jsonb_agg(jsonb_build_object('projectId', id, 'moduleKey', key, 'before', proposed, 'after', previous)
      order by id, key) filter (where previous <> proposed), '[]')
  into valid, preview, rollback_changes
  from checked;

  if valid is not true then
    raise exception 'Invalid, stale or duplicate project module change';
  end if;
  if apply_changes then
    delete from project_management.project_module_overrides o
      using jsonb_array_elements(preview) entry
      where o.project_id = (entry->>'projectId')::uuid and o.module_key = entry->>'moduleKey'
        and entry->>'after' = 'default';
    insert into project_management.project_module_overrides(project_id, module_key, decision)
      select (entry->>'projectId')::uuid, entry->>'moduleKey', entry->>'after'
      from jsonb_array_elements(preview) entry
      where entry->>'after' <> 'default' and entry->>'after' <> entry->>'before'
      on conflict (project_id, module_key) do update set decision = excluded.decision;
  end if;
  return jsonb_build_object('season', season_in, 'applied', apply_changes, 'changes', preview, 'rollback', rollback_changes);
end;
$$;
