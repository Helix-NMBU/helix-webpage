-- Partner projects must satisfy projects_require_lead (023), including when the
-- runner is catching up on an older contribution in the current working season.
begin;

create function partner_deals.project_lead(p_season text, p_department text)
returns uuid language plpgsql set search_path = pg_catalog as $$
declare
  lead_id uuid;
begin
  select dm.member_id into lead_id
  from project_management.department_members dm
  join project_management.departments dep on dep.id = dm.department_id
  join identity.members m on m.id = dm.member_id
  join neon_auth."user" u on u.id = m.auth_user_id
  join neon_auth.account a on a."userId" = u.id and a."providerId" = 'google' and a."accountId" = m.google_sub
  where dep.season = p_season and dep.name = p_department and dm.access_level = 'lead'
    and lower(u.email) = m.email and u."emailVerified" is true and u.banned is not true
  order by dm.member_id limit 1
  for share of dep, dm, m, u, a;
  if lead_id is null then
    if p_department = 'Finance' then
      raise exception 'deal_finance_lead_missing' using errcode = '22023';
    end if;
    raise exception 'deal_marketing_lead_missing' using errcode = '22023';
  end if;
  return lead_id;
end $$;
revoke all on function partner_deals.project_lead(text,text) from public;

-- Preserve the funding, task, and review logic in 075 and the outer budget
-- wrapper from 082. Refuse to patch an unexpected version of any function.
do $$
declare
  target regprocedure;
  definition text;
  columns_sql constant text := 'insert into project_management.projects(id,season,name,description,category,departments,deadline)';
  expected integer;
  department text;
  suffix text;
begin
  foreach target in array array[
    'partner_deals.confirm_won_before_budget_links(uuid,text,text,uuid,integer)'::regprocedure,
    'partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean)'::regprocedure,
    'partner_deals.materialize_invoices_on(date)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    expected := case when target = 'partner_deals.materialize_invoices_on(date)'::regprocedure then 1 else 2 end;
    if cardinality(string_to_array(definition, columns_sql)) <> expected + 1 then
      raise exception 'Unexpected project inserts in %', target;
    end if;
    definition := replace(definition, columns_sql, left(columns_sql, -1) || ',lead_ids)');
    foreach department in array array['finance_dept', 'marketing_dept'] loop
      if department = 'marketing_dept' and expected = 1 then continue; end if;
      suffix := format('array[%s],current_season.end_date);', department);
      if cardinality(string_to_array(definition, suffix)) <> 2 then
        raise exception 'Unexpected % values in %', department, target;
      end if;
      definition := replace(definition, suffix, left(suffix, -2) ||
        format(',array[partner_deals.project_lead(current_season.code,%s)]);', department));
    end loop;
    execute definition;
  end loop;
end $$;

commit;
