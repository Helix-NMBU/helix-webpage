-- Project ownership is independent of first login. Actor, task owner and
-- Finance verification remain unchanged.
begin;

create or replace function partner_deals.project_lead(p_season text, p_department text)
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
  -- A pending directory member may already lead a department (029/030).
  -- Prefer a verified lead. Never substitute a disabled or unverified account.
  if lead_id is null and p_department = 'Business & Marketing' then
    select dm.member_id into lead_id
    from project_management.department_members dm
    join project_management.departments dep on dep.id = dm.department_id
    join identity.members m on m.id = dm.member_id
    where dep.season = p_season and dep.name = p_department and dm.access_level = 'lead'
      and m.auth_user_id is null and m.google_sub is null and m.verified_at is null
    order by dm.member_id limit 1
    for share of dep, dm, m;
  end if;
  if lead_id is null then
    if p_department = 'Finance' then
      raise exception 'deal_finance_lead_missing' using errcode = '22023';
    end if;
    raise exception 'deal_marketing_lead_missing' using errcode = '22023';
  end if;
  return lead_id;
end $$;

-- Both inserts already call project_lead (088). Remove only the redundant
-- verified-only Marketing prechecks from 075, preserving later patches.
do $migration$
declare
  target regprocedure;
  definition text;
  fragment text;
begin
  foreach target in array array[
    'partner_deals.confirm_won_before_budget_links(uuid,text,text,uuid,integer)'::regprocedure,
    'partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if target = 'partner_deals.confirm_won_before_budget_links(uuid,text,text,uuid,integer)'::regprocedure then
      fragment := $won$ if exists(select 1 from partner_deals.deliverables where deal_id=d.id and owner_member_id is null) then
  -- An unassigned task must have a verified department lead who can manage it.
  perform dm.member_id from project_management.department_members dm
   join project_management.departments dep on dep.id=dm.department_id
   join identity.members m on m.id=dm.member_id join neon_auth."user" u on u.id=m.auth_user_id
   join neon_auth.account a on a."userId"=u.id and a."providerId"='google' and a."accountId"=m.google_sub
   where dep.season=current_season.code and dep.name=marketing_dept and dm.access_level='lead'
    and lower(u.email)=m.email and u."emailVerified" is true and u.banned is not true
   for share of dm,m,u,a;
  if not found then raise exception 'deal_marketing_lead_missing' using errcode='22023'; end if;
 end if;
$won$;
    else
      fragment := $amend$    perform dm.member_id from project_management.department_members dm join project_management.departments dep on dep.id=dm.department_id join identity.members m on m.id=dm.member_id join neon_auth."user" u on u.id=m.auth_user_id join neon_auth.account a on a."userId"=u.id and a."providerId"='google' and a."accountId"=m.google_sub where dep.season=current_season.code and dep.name=marketing_dept and dm.access_level='lead' and lower(u.email)=m.email and u."emailVerified" is true and u.banned is not true for share of dm,m,u,a;
    if not found then raise exception 'deal_marketing_lead_missing' using errcode='22023'; end if;
$amend$;
    end if;
    if cardinality(string_to_array(definition, fragment)) <> 2
       or cardinality(string_to_array(definition, 'array[partner_deals.project_lead(current_season.code,marketing_dept)]')) <> 2 then
      raise exception 'Unexpected Marketing project handoff in %', target;
    end if;
    execute replace(definition, fragment, '');
  end loop;
end $migration$;

commit;
