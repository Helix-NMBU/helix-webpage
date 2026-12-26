begin;

create table finance.external_budget_coverage (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references finance.project_budget_entries(id),
  system_id uuid not null references finance.systems(id),
  source text not null check (char_length(btrim(source)) between 1 and 120),
  amount_ore bigint not null check (amount_ore > 0),
  recorded_by uuid not null references identity.members(id),
  recorded_at timestamptz not null default clock_timestamp(),
  released_by uuid references identity.members(id),
  released_at timestamptz,
  release_reason text,
  check (
    (released_by is null and released_at is null and release_reason is null)
    or (released_by is not null and released_at is not null and release_reason is not null and char_length(btrim(release_reason)) between 1 and 500)
  )
);
create unique index external_budget_coverage_active on finance.external_budget_coverage(entry_id) where released_at is null;
alter table finance.external_budget_coverage enable row level security;
revoke all on table finance.external_budget_coverage from public;

create or replace view finance.effective_budget_entries as
select i.id, i.budget_id, b.season_id, i.public_ref,
  pe.project_budget_id, pb.project_id, pb.responsible_department_id, pb.approved_version_id,
  coalesce(ve.system_id,i.system_id) as system_id,
  coalesce(ve.description,i.description) as description,
  coalesce(ve.category,i.category) as category,
  case when pb.approved_version_id is not null then
    case when ve.entry_id is null or ve.removed or ve.status='cancelled' or i.protected then 0 else ve.planned_ore end
    when b.status='approved' and i.status<>'cancelled' and not i.protected then i.planned_ore else 0 end as planned_ore,
  case when pb.approved_version_id is not null then ve.ordinary_priority
    when i.priority<>'EM' then i.priority else null end as ordinary_priority,
  case when coverage.id is not null and coverage.system_id=ve.system_id and not ve.removed and ve.status<>'cancelled' then 'P0'
    when exists(select 1 from finance.budget_obligations bo join finance.funding_applications fa on fa.id=bo.application_id
      where bo.entry_id=pe.id and bo.released_at is null and fa.awarded_at is not null) then 'P0'
    when pb.approved_version_id is not null then coalesce(ve.ordinary_priority,case when i.priority='EM' then 'P1' else i.priority end)
    else i.priority end as priority,
  coalesce(ve.reuse_status,i.reuse_status) as reuse_status,
  case when pb.approved_version_id is not null then ve.expected_purchase_date else i.expected_purchase_date end as expected_purchase_date,
  case when pb.approved_version_id is not null then ve.owner_member_id else i.owner_member_id end as owner_member_id,
  case when pb.approved_version_id is not null then
    case when ve.entry_id is null or ve.removed then 'cancelled' else ve.status end else i.status end as status,
  case when pb.approved_version_id is not null then ve.note else i.note end as note,
  case when pb.approved_version_id is not null then ve.earmark_id else i.earmark_id end as earmark_id,
  i.protected, greatest(i.revision,coalesce(pb.revision,0)) as revision,
  case when pb.approved_version_id is null then 'legacy' else 'project' end as source,
  b.status as legacy_budget_status,
  coalesce(pc.complete,false) as complete,
  coverage.id as external_coverage_id,
  coverage.source as external_coverage_source,
  case when coverage.system_id=ve.system_id and not ve.removed and ve.status<>'cancelled' then coverage.amount_ore else 0 end as external_covered_ore
from finance.budget_items i join finance.budgets b on b.id=i.budget_id
left join finance.project_budget_entries pe on pe.budget_item_id=i.id
left join finance.project_budgets pb on pb.id=pe.project_budget_id
left join finance.project_budget_version_entries ve on ve.version_id=pb.approved_version_id and ve.entry_id=pe.id
left join finance.project_budget_completion pc on pc.entry_id=pe.id
left join finance.external_budget_coverage coverage on coverage.entry_id=pe.id and coverage.released_at is null;

create function finance.apply_external_budget_coverage(
  p_actor uuid, p_sub text, p_email text, p_request uuid, p_hash text, p_command jsonb
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  action text := p_command->>'action';
  entry_ids uuid[];
  current_code text;
  matched integer;
  replay jsonb;
  source text := nullif(btrim(p_command->>'source'), '');
  reason text := nullif(btrim(p_command->>'reason'), '');
  record_row record;
  coverage_id uuid;
begin
  if action is null or action not in ('markExternalBudgetCoverage', 'releaseExternalBudgetCoverage')
    or jsonb_typeof(p_command->'entryIds') is distinct from 'array' then
    raise exception 'finance:EXTERNAL_COVERAGE_INVALID';
  end if;
  select array_agg(distinct value::uuid order by value::uuid) into entry_ids
  from jsonb_array_elements_text(p_command->'entryIds');
  if coalesce(cardinality(entry_ids), 0) not between 1 and 100 or array_position(entry_ids, null) is not null
    or (action = 'markExternalBudgetCoverage' and (source is null or char_length(source) > 120))
    or (action = 'releaseExternalBudgetCoverage' and (reason is null or char_length(reason) > 500)) then
    raise exception 'finance:EXTERNAL_COVERAGE_INVALID';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || ':' || p_request::text, 0));
  perform h.id from finance.project_budgets h
  where exists (select 1 from finance.project_budget_entries e where e.project_budget_id=h.id and e.id=any(entry_ids))
  order by h.id for update;
  perform p.id from project_management.projects p
  where exists (select 1 from finance.project_budgets h join finance.project_budget_entries e on e.project_budget_id=h.id
    where h.project_id=p.id and e.id=any(entry_ids))
  order by p.id for share;
  perform finance.lock_funding_application_actor(p_actor);
  if not finance.funding_application_head(p_actor,p_sub,p_email) then
    raise exception 'FINANCE|denied|Head of Finance access is required.';
  end if;
  replay := finance.begin_purchase_mutation(p_actor,p_request,action,p_hash,'approveBudget');
  if replay is not null then return replay; end if;

  select setting_value #>> '{}' into current_code from finance.settings where setting_key='current_season' for share;
  if current_code is distinct from p_command->>'seasonCode' then
    raise exception 'finance:EXTERNAL_COVERAGE_CHANGED';
  end if;
  perform id from finance.seasons where code=current_code and status<>'closed' for share;
  if not found then raise exception 'finance:EXTERNAL_COVERAGE_CHANGED'; end if;

  -- Entry locks match Finance registrations and budget promotions that write the anchors.
  perform i.id from finance.budget_items i where i.id=any(entry_ids) order by i.id for update;
  if (select version from finance.view_versions where singleton) is distinct from (p_command->>'expectedViewVersion')::bigint then
    raise exception 'finance:EXTERNAL_COVERAGE_CHANGED';
  end if;

  matched := 0;
  for record_row in
    select e.id, e.system_id, e.external_coverage_id, e.external_coverage_source,
      e.planned_ore - finance.item_registered_actual_ore(e.id) as remaining_ore
    from finance.effective_budget_entries e join finance.seasons s on s.id=e.season_id
    where e.id=any(entry_ids) and s.code=current_code and e.source='project'
      and (case when action='markExternalBudgetCoverage'
        then e.external_coverage_id is null and e.priority in ('P1','P2','P3','P4') and e.earmark_id is null
          and not e.complete and e.status<>'cancelled'
        else e.external_coverage_id is not null end)
    order by e.id
  loop
    if action = 'markExternalBudgetCoverage' then
      if record_row.remaining_ore <= 0 then raise exception 'finance:EXTERNAL_COVERAGE_CHANGED'; end if;
      insert into finance.external_budget_coverage(entry_id,system_id,source,amount_ore,recorded_by)
      values (record_row.id,record_row.system_id,source,record_row.remaining_ore,p_actor)
      returning id into coverage_id;
      perform finance.append_audit(p_actor,'external_budget_coverage',coverage_id::text,'status',null,'recorded',null);
    else
      update finance.external_budget_coverage set released_by=p_actor,released_at=clock_timestamp(),release_reason=reason
      where id=record_row.external_coverage_id and released_at is null
      returning id into coverage_id;
      if not found then raise exception 'finance:EXTERNAL_COVERAGE_CHANGED'; end if;
      perform finance.append_audit(p_actor,'external_budget_coverage',coverage_id::text,'status','recorded','released',reason);
    end if;
    matched := matched + 1;
  end loop;
  if matched <> cardinality(entry_ids) then raise exception 'finance:EXTERNAL_COVERAGE_CHANGED'; end if;
  return finance.finish_purchase_mutation(p_actor,p_request,action,p_hash,coverage_id,'[]'::jsonb);
end;
$$;
revoke all on function finance.apply_external_budget_coverage(uuid,text,text,uuid,text,jsonb) from public;

commit;
