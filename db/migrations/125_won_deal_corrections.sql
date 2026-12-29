-- Correct the company, owner, season and sponsor level of a won deal through an
-- amendment, and let Finance sign off closed-season funding when an agreement is
-- cancelled or reopened. Finance and task history is never rewritten.
begin;

-- Names are stored with the change so its history stays readable.
create function partner_deals.agreement_details(p_org uuid,p_owner uuid,p_season uuid,p_level text)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object(
  'organizationId',p_org,'organizationName',(select name from partner.organizations where id=p_org),
  'ownerMemberId',p_owner,'ownerName',(select full_name from identity.members where id=p_owner),
  'seasonId',p_season,'seasonCode',(select code from finance.seasons where id=p_season),
  'sponsorLevel',p_level)
$$;

-- True when an amendment touches more than the deal details. Such changes must
-- still be checked against the linked funding and tasks.
create function partner_deals.amendment_changes_terms(p_before jsonb,p_terms jsonb)
returns boolean language sql immutable set search_path=pg_catalog as $$
 select exists(select 1 from unnest(array['newCash','newInKind','newDeliverables']) list
   where jsonb_array_length(coalesce(p_terms->list,'[]'::jsonb))>0)
 or exists(select 1 from unnest(array['title','contactName','contactEmail','startsOn','endsOn','agreementLink']) field
   where btrim(coalesce(p_terms->>field,''))<>btrim(coalesce(p_before->>field,'')))
 or exists(select 1 from unnest(array['cashChanges','inKindChanges','deliverableChanges']) list
   cross join lateral jsonb_array_elements(p_terms->list) item
   left join lateral (select value from jsonb_array_elements(p_before->list) where value->>'id'=item->>'id') previous on true
   where previous.value is null or coalesce((item->>'retire')::boolean,false)
    or exists(select 1 from unnest(array['amountOre','title','description','dueDate']) field
      where coalesce(item->>field,'')<>coalesce(previous.value->>field,'')))
$$;

alter function partner_deals.record_agreement_change(uuid,text,text,uuid,integer,text,text,jsonb) rename to record_agreement_change_before_details;
create function partner_deals.record_agreement_change(p_member uuid,p_sub text,p_email text,p_deal uuid,p_revision integer,p_kind text,p_reason text,p_terms jsonb)
returns uuid language plpgsql set search_path=pg_catalog as $$
declare d partner_deals.deals%rowtype; target uuid; details jsonb; next_org uuid; next_owner uuid; next_season uuid; next_level text;
begin
 -- Authorizes the member, locks the deal and checks its revision. Any failure
 -- below rolls the recorded change back.
 target:=partner_deals.record_agreement_change_before_details(p_member,p_sub,p_email,p_deal,p_revision,p_kind,p_reason,
  case when jsonb_typeof(p_terms)='object' then p_terms-'details' else p_terms end);
 if p_kind<>'amendment' or not p_terms ? 'details' then return target; end if;
 details:=p_terms->'details';
 if jsonb_typeof(details)<>'object' or not details ?& array['organizationId','ownerMemberId','seasonId','sponsorLevel'] then raise exception 'deal_change_invalid' using errcode='22023'; end if;
 select * into d from partner_deals.deals where id=p_deal;
 next_org:=(details->>'organizationId')::uuid; next_owner:=(details->>'ownerMemberId')::uuid;
 next_season:=(details->>'seasonId')::uuid; next_level:=details->>'sponsorLevel';
 perform 1 from partner.organizations where id=next_org for share;
 if not found then raise exception 'deal_change_invalid' using errcode='22023'; end if;
 if (next_owner is not null and not exists(select 1 from identity.members where id=next_owner))
  or (next_season is distinct from d.primary_season_id and next_season is not null and not exists(select 1 from finance.seasons where id=next_season and status<>'closed'))
  or (next_level is not null and next_level not in ('partner','service','bronze','silver','gold','platinum','main'))
  or (d.opportunity_kind='grant' and next_level is distinct from d.sponsor_level)
 then raise exception 'deal_change_invalid' using errcode='22023'; end if;
 -- New cash is matched to funding by company name. Keep the two reviews apart.
 if next_org<>d.organization_id and jsonb_array_length(coalesce(p_terms->'newCash','[]'::jsonb))>0 then raise exception 'deal_change_company_cash' using errcode='22023'; end if;
 update partner_deals.agreement_changes set
  before_terms=before_terms||jsonb_build_object('details',partner_deals.agreement_details(d.organization_id,d.owner_member_id,d.primary_season_id,d.sponsor_level)),
  proposed_terms=proposed_terms||jsonb_build_object('details',partner_deals.agreement_details(next_org,next_owner,next_season,next_level))
 where id=target;
 return target;
end $$;

-- Closed-season funding that no longer fits the agreement's state. It cannot be
-- edited, so Finance confirms that the record should stay as it is.
create function partner_deals.closed_funding_needs_signoff(p_kind text,p_contribution uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from partner_deals.contributions c join finance.seasons s on s.id=c.season_id and s.status='closed'
  join partner_deals.funding_links l on l.contribution_id=c.id join finance.funding f on f.id=l.funding_id
  where c.id=p_contribution and case p_kind
   when 'cancellation' then f.status not in ('deleted','rejected','received') and f.received_date is null
   when 'reopening' then f.status not in ('secured','received') or (partner_deals.linked_funding_mismatch(c.id) and not exists(
     select 1 from partner_deals.manual_reconciliation_items mr join partner_deals.agreement_changes ac on ac.id=mr.change_id
     where mr.kind='cash' and mr.item_id=c.id and ac.status='resolved'))
   else false end)
$$;

-- Finance may verify a record that already carries the proposed company name, or
-- one from a closed season while its agreement is being reopened.
create or replace function partner_deals.manual_funding_record_valid(p_contribution uuid,p_funding uuid) returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from partner_deals.contributions c join partner_deals.deals d on d.id=c.deal_id join partner.organizations o on o.id=d.organization_id
  join finance.funding f on f.id=p_funding join finance.seasons s on s.id=c.season_id
  left join partner_deals.agreement_changes ac on ac.deal_id=d.id and ac.status='pending'
  left join partner.organizations proposed on ac.kind='amendment' and proposed.id=(ac.proposed_terms->'details'->>'organizationId')::uuid
  where c.id=p_contribution and f.season_id=c.season_id and f.funding_type=partner_deals.funding_type_for_deal(c.deal_id)
  and (f.status in ('secured','received') or (d.cancelled_at is not null and partner_deals.manual_cancellation_reviewable(d.id,c.id) and f.status in ('deleted','rejected') and f.received_date is null)
   or (s.status='closed' and ac.kind='reopening'))
  and lower(btrim(f.source_name)) in (lower(btrim(o.name)),lower(btrim(proposed.name))))
$$;

alter function partner_deals.request_finance_review(uuid,text,text,uuid,integer) rename to request_finance_review_before_closed_seasons;
create function partner_deals.request_finance_review(p_member uuid,p_sub text,p_email text,p_deal uuid,p_revision integer)
returns integer language plpgsql set search_path=pg_catalog as $$
declare requested integer; total integer;
begin
 perform partner_deals.lock_actor(p_member);
 if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then raise exception 'deal_forbidden' using errcode='42501'; end if;
 perform 1 from partner_deals.deals where id=p_deal for update;
 -- Each cancellation or reopening gets its own review, even when Finance
 -- verified the same unchanged record for an earlier one.
 with affected as (
  insert into partner_deals.manual_reconciliation_items(change_id,kind,item_id,funding_snapshot)
  select ac.id,'cash',c.id,partner_deals.manual_funding_snapshot(c.id)
  from partner_deals.agreement_changes ac join partner_deals.contributions c on c.deal_id=ac.deal_id
  where ac.deal_id=p_deal and ac.status='pending' and c.kind='cash' and c.retired_at is null and c.pending_change_id is null
   and partner_deals.closed_funding_needs_signoff(ac.kind,c.id)
  on conflict do nothing returning item_id
 )
 insert into partner_deals.finance_reviews(contribution_id,organization_name,season_id,amount_ore,status,requested_by)
 select c.id,o.name,c.season_id,c.amount_ore,'pending',p_member from affected
 join partner_deals.contributions c on c.id=affected.item_id join partner_deals.deals d on d.id=c.deal_id join partner.organizations o on o.id=d.organization_id
 on conflict(contribution_id) do update set organization_name=excluded.organization_name,season_id=excluded.season_id,amount_ore=excluded.amount_ore,status='pending',requested_by=excluded.requested_by,requested_at=now(),resolved_by=null,resolved_at=null,last_unlinked_funding_id=null,manual_reviewed_snapshot=null;
 get diagnostics requested = row_count;
 begin
  total:=partner_deals.request_finance_review_before_closed_seasons(p_member,p_sub,p_email,p_deal,p_revision);
 exception when sqlstate '22023' then
  if requested=0 or sqlerrm<>'deal_review_no_matches' then raise; end if;
  total:=requested;
 end;
 if requested>0 then insert into partner_deals.audit(deal_id,actor_member_id,action,after_snapshot) values(p_deal,p_member,'finance_review_requested',jsonb_build_object('count',requested,'closedSeason',true)); end if;
 return total;
end $$;

-- Replace only the closed-season blocks. Stop if the function is not the one
-- this change was written for.
do $migration$
declare
 target regprocedure:='partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean)'::regprocedure;
 definition text:=pg_get_functiondef(target);
 fragment text;
 closed_task text:=$t$if exists(select 1 from finance.seasons fs where fs.code=task.season and fs.status='closed') and ((change_row.kind='cancellation' and task.status not in ('done','cancelled')) or (change_row.kind='reopening' and task.status='cancelled')) then raise exception 'deal_change_closed_season' using errcode='40001'; end if;$t$;
 keep_task text:=$t$if exists(select 1 from finance.seasons fs where fs.code=task.season and fs.status='closed') and ((change_row.kind='cancellation' and task.status not in ('done','cancelled')) or (change_row.kind='reopening' and task.status='cancelled')) then
    if not coalesce(p_manual,false) then raise exception 'deal_change_manual_required' using errcode='40001'; end if;
    $t$;
begin
 fragment:=$f$if change_row.kind='cancellation' then
    if partner_deals.manual_funding_needs_review(c.id)$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected cancellation review in %',target; end if;
 definition:=replace(definition,fragment,$f$if partner_deals.closed_funding_needs_signoff(change_row.kind,c.id) then
    -- Keep the closed record exactly as Finance verified it for this change.
    if not exists(select 1 from partner_deals.manual_reconciliation_items mr where mr.change_id=change_row.id and mr.kind='cash' and mr.item_id=c.id)
     or not partner_deals.manual_finance_review_ready(c.id) then raise exception 'deal_change_closed_finance' using errcode='40001'; end if;
    if not coalesce(p_manual,false) then raise exception 'deal_change_manual_required' using errcode='40001'; end if;
    update partner_deals.manual_reconciliation_items set funding_snapshot=partner_deals.manual_funding_snapshot(c.id) where change_id=change_row.id and kind='cash' and item_id=c.id;
   elsif change_row.kind='cancellation' then
    if partner_deals.manual_funding_needs_review(c.id)$f$);
 fragment:=closed_task||$f$
    if task.status='done' then$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected invoice task review in %',target; end if;
 definition:=replace(definition,fragment,keep_task||$f$insert into partner_deals.manual_reconciliation_items(change_id,kind,item_id,funding_snapshot) values(change_row.id,'cash',c.id,partner_deals.manual_funding_snapshot(c.id)) on conflict do nothing;
    elsif task.status='done' then$f$);
 fragment:=closed_task||$f$
   if task.status='done' then$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected deliverable task review in %',target; end if;
 definition:=replace(definition,fragment,keep_task||$f$insert into partner_deals.manual_reconciliation_items(change_id,kind,item_id) values(change_row.id,'deliverable',v.id) on conflict do nothing;
   elsif task.status='done' then$f$);
 execute definition;
end $migration$;

alter function partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean) rename to resolve_agreement_change_before_details;
create function partner_deals.resolve_agreement_change(p_member uuid,p_sub text,p_email text,p_change uuid,p_note text,p_manual boolean)
returns uuid language plpgsql set search_path=pg_catalog as $$
declare ac partner_deals.agreement_changes%rowtype; d partner_deals.deals%rowtype; prior jsonb; details jsonb; next_org uuid; old_name text; new_name text; linked uuid[];
begin
 perform pg_advisory_xact_lock(72704,12);
 perform partner_deals.lock_actor(p_member);
 if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then raise exception 'deal_forbidden' using errcode='42501'; end if;
 select deal_id into d.id from partner_deals.agreement_changes where id=p_change;
 select * into d from partner_deals.deals where id=d.id for update;
 select * into ac from partner_deals.agreement_changes where id=p_change for update;
 details:=ac.proposed_terms->'details';
 if ac.id is null or ac.status<>'pending' or ac.kind<>'amendment' or d.cancelled_at is not null or details is null then
  return partner_deals.resolve_agreement_change_before_details(p_member,p_sub,p_email,p_change,p_note,p_manual);
 end if;
 if p_note is null or length(btrim(p_note)) not between 1 and 2000 then raise exception 'deal_change_invalid' using errcode='22023'; end if;
 prior:=to_jsonb(d);
 next_org:=(details->>'organizationId')::uuid;
 if next_org<>d.organization_id then
  if exists(select 1 from partner_deals.contributions c join finance.seasons s on s.id=c.season_id
    where c.deal_id=d.id and c.kind='cash' and c.retired_at is null and s.status='closed') then raise exception 'deal_change_company_closed' using errcode='40001'; end if;
  select name into old_name from partner.organizations where id=d.organization_id;
  select name into new_name from partner.organizations where id=next_org for share;
  if new_name is null then raise exception 'deal_change_conflict' using errcode='40001'; end if;
  if exists(select 1 from partner_deals.contributions c join partner_deals.funding_links l on l.contribution_id=c.id join finance.funding f on f.id=l.funding_id
    where c.deal_id=d.id and c.kind='cash' and c.retired_at is null and lower(btrim(f.source_name))<>lower(btrim(new_name))) then raise exception 'deal_change_company_finance' using errcode='40001'; end if;
  -- The contact moves together with the company, so its old name is not copied over.
  update partner_deals.deals set organization_id=next_org,contact_name=coalesce(ac.proposed_terms->>'contactName',''),contact_email=coalesce(ac.proposed_terms->>'contactEmail','') where id=d.id;
 end if;
 if next_org<>d.organization_id or partner_deals.amendment_changes_terms(ac.before_terms,ac.proposed_terms) then
  -- Checks linked funding against the corrected company, then applies the terms.
  perform partner_deals.resolve_agreement_change_before_details(p_member,p_sub,p_email,p_change,p_note,p_manual);
 else
  update partner_deals.agreement_changes set status='resolved',resolved_by=p_member,resolved_at=now(),resolution_note=btrim(p_note) where id=ac.id;
  update partner_deals.deals set revision=revision+1,updated_by_member_id=p_member,updated_at=now() where id=d.id;
 end if;
 update partner_deals.deals set owner_member_id=(details->>'ownerMemberId')::uuid,primary_season_id=(details->>'seasonId')::uuid,sponsor_level=details->>'sponsorLevel' where id=d.id;
 if new_name is not null then
  -- Relabel open work. Finished tasks and closed seasons keep the original company.
  select coalesce(array_agg(task_id),'{}') into linked from partner_deals.task_links where deal_id=d.id;
  update project_management.projects p set name=case p.name when left(old_name||' partnership',200) then left(new_name||' partnership',200) else left(new_name||' invoicing',200) end,revision=p.revision+1
  where p.id in (select project_id from project_management.tasks where id=any(linked) and status not in ('done','cancelled'))
   and p.name in (left(old_name||' partnership',200),left(old_name||' invoicing',200))
   and not exists(select 1 from finance.seasons s where s.code=p.season and s.status='closed');
  update project_management.tasks t set partner_name=new_name,revision=t.revision+1,
   title=case when t.title=left('Invoice '||old_name,200) then left('Invoice '||new_name,200) else t.title end
  where (t.id=any(linked) or t.id in (select milestone_id from project_management.tasks where id=any(linked)))
   and t.partner_name=old_name and t.status not in ('done','cancelled')
   and not exists(select 1 from finance.seasons s where s.code=t.season and s.status='closed');
 end if;
 insert into partner_deals.audit(deal_id,actor_member_id,action,before_snapshot,after_snapshot)
 select d.id,p_member,'agreement_details_corrected',prior,jsonb_build_object('deal',to_jsonb(x),'changeId',ac.id,'note',btrim(p_note)) from partner_deals.deals x where x.id=d.id;
 return ac.id;
end $$;

revoke all on function partner_deals.agreement_details(uuid,uuid,uuid,text) from public;
revoke all on function partner_deals.amendment_changes_terms(jsonb,jsonb) from public;
revoke all on function partner_deals.closed_funding_needs_signoff(text,uuid) from public;
revoke all on function partner_deals.record_agreement_change(uuid,text,text,uuid,integer,text,text,jsonb) from public;
revoke all on function partner_deals.request_finance_review(uuid,text,text,uuid,integer) from public;
revoke all on function partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean) from public;
commit;
