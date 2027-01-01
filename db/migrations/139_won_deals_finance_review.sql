-- Winning a deal is a sales decision. Funding that may already exist, or a
-- linked record that no longer matches, goes to Finance as a review instead of
-- stopping the deal. No funding record is created until Finance decides.
begin;

create function partner_deals.queue_won_funding_review(p_member uuid,p_contribution uuid)
returns void language plpgsql set search_path=pg_catalog as $$
declare target_deal uuid;
begin
 insert into partner_deals.finance_reviews(contribution_id,organization_name,season_id,amount_ore,status,requested_by)
 select c.id,o.name,c.season_id,c.amount_ore,'pending',p_member
 from partner_deals.contributions c join partner_deals.deals d on d.id=c.deal_id join partner.organizations o on o.id=d.organization_id
 where c.id=p_contribution
 on conflict(contribution_id) do update set organization_name=excluded.organization_name,season_id=excluded.season_id,amount_ore=excluded.amount_ore,status='pending',requested_by=excluded.requested_by,requested_at=now(),resolved_by=null,resolved_at=null,last_unlinked_funding_id=null,manual_reviewed_snapshot=null
  -- Keep a review that Finance already has.
  where partner_deals.finance_reviews.status<>'pending'
   or (partner_deals.finance_reviews.organization_name,partner_deals.finance_reviews.season_id,partner_deals.finance_reviews.amount_ore) is distinct from (excluded.organization_name,excluded.season_id,excluded.amount_ore);
 if not found then return; end if;
 select deal_id into target_deal from partner_deals.contributions where id=p_contribution;
 insert into partner_deals.audit(deal_id,actor_member_id,action,after_snapshot)
 values(target_deal,p_member,'finance_review_requested',jsonb_build_object('count',1,'contributionId',p_contribution,'onWon',true));
end $$;
revoke all on function partner_deals.queue_won_funding_review(uuid,uuid) from public;

-- Replace only the blocks that stopped the deal, the empty-candidate rule and
-- the review fields. Stop if a function is not the one this change was written for.
do $migration$
declare
 target regprocedure;
 definition text;
 fragment text;
 counter text:=$f$   refnum:=finance.issue_counter('funding:'||season_code,p_member);
$f$;
begin
 target:='partner_deals.attach_won_funding(uuid,uuid)'::regprocedure;
 definition:=pg_get_functiondef(target);

 fragment:=$f$     then raise exception 'deal_funding_mismatch' using errcode='22023'; end if;$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected linked funding check in %',target; end if;
 definition:=replace(definition,fragment,$f$     then perform partner_deals.queue_won_funding_review(p_member,c.id); end if;$f$);

 fragment:=$f$     if approved is distinct from candidates then raise exception 'deal_funding_possible_duplicate' using errcode='23505'; end if;
   end if;
$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected duplicate check in %',target; end if;
 -- Take the next reference only when a record will be created. The season lock
 -- above already holds back other funding changes.
 if cardinality(string_to_array(definition,counter))<>2 then raise exception 'Unexpected reference counter in %',target; end if;
 definition:=replace(definition,counter,'');
 definition:=replace(definition,fragment,$f$     if approved is distinct from candidates then
       perform partner_deals.queue_won_funding_review(p_member,c.id);
       continue;
     end if;
   end if;
$f$||counter);
 execute definition;

 -- Finance may reject or delete the matching record while a deal waits. Let them
 -- approve the agreed funding then, since nothing is left to compare.
 target:='partner_deals.resolve_finance_review(uuid,text,text,uuid,text,uuid,integer,jsonb)'::regprocedure;
 definition:=pg_get_functiondef(target);
 fragment:=$f$if jsonb_typeof(p_snapshot)<>'array' or jsonb_array_length(snapshot)=0 or snapshot is distinct from p_snapshot$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected candidate check in %',target; end if;
 execute replace(definition,fragment,$f$if jsonb_typeof(p_snapshot)<>'array' or snapshot is distinct from p_snapshot$f$);

 -- Finance needs to tell sponsor money from grants.
 target:='partner_deals.finance_review_queue(uuid,text,text)'::regprocedure;
 definition:=pg_get_functiondef(target);
 fragment:=$f$'partner',r.organization_name,$f$;
 if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected review fields in %',target; end if;
 execute replace(definition,fragment,$f$'opportunityKind',coalesce(to_jsonb(d)->>'opportunity_kind','deal'),'agreed',d.stage='won' and d.cancelled_at is null and c.pending_change_id is null,'partner',r.organization_name,$f$);
end $migration$;

-- Finance confirms that an existing record is the won agreement's money. The
-- record takes the agreed amount and is linked in the same transaction.
create function partner_deals.align_finance_review(p_member uuid,p_sub text,p_email text,p_review uuid,p_funding uuid,p_revision integer)
returns void language plpgsql set search_path=pg_catalog as $$
declare d partner_deals.deals%rowtype; c partner_deals.contributions%rowtype; f finance.funding%rowtype; org text; target_deal uuid; target_contribution uuid; linked uuid;
begin
 perform partner_deals.lock_actor(p_member);
 perform 1 from finance.member_grants where member_id=p_member for share;
 if not partner_deals.finance_reviewer(p_member,p_sub,p_email) then raise exception 'deal_funding_forbidden' using errcode='42501'; end if;
 select c0.deal_id,c0.id into target_deal,target_contribution from partner_deals.finance_reviews r join partner_deals.contributions c0 on c0.id=r.contribution_id where r.id=p_review and r.status='pending';
 if target_deal is null then raise exception 'deal_review_changed' using errcode='40001'; end if;
 select * into d from partner_deals.deals where id=target_deal for update;
 select name into org from partner.organizations where id=d.organization_id for share;
 select * into c from partner_deals.contributions where id=target_contribution for update;
 -- Only agreed terms may change a finance record, never a draft or a proposed amendment.
 if d.stage<>'won' or d.cancelled_at is not null or c.pending_change_id is not null or c.retired_at is not null or c.kind<>'cash' or c.amount_ore is null
  or exists(select 1 from partner_deals.manual_reconciliation_items mr where mr.kind='cash' and mr.item_id=c.id)
 then raise exception 'deal_review_changed' using errcode='40001'; end if;
 perform pg_advisory_xact_lock(75982,hashtext(c.season_id::text));
 perform 1 from finance.seasons where id=c.season_id and status<>'closed' for update;
 if not found then raise exception 'deal_funding_closed' using errcode='42501'; end if;
 select * into f from finance.funding where id=p_funding for update;
 select funding_id into linked from partner_deals.funding_links where contribution_id=c.id;
 -- Money already received keeps its amount.
 if f.id is null or f.revision is distinct from p_revision or f.season_id<>c.season_id or f.status not in ('prospect','applied','secured')
  or lower(btrim(f.source_name))<>lower(btrim(org)) or (linked is not null and linked<>f.id)
  or not (linked is not distinct from f.id or exists(select 1 from jsonb_array_elements(partner_deals.funding_candidate_snapshot(c.id)) x where x->>'id'=f.id::text))
 then raise exception 'deal_review_changed' using errcode='40001'; end if;
 update finance.funding set amount_ore=c.amount_ore,status='secured',revision=revision+1,updated_at=clock_timestamp(),updated_by_member_id=p_member where id=f.id;
 perform finance.audit_change(p_member,'funding',f.id::text,'amount_nok',finance.format_ore(f.amount_ore),finance.format_ore(c.amount_ore));
 perform finance.audit_change(p_member,'funding',f.id::text,'status',f.status,'secured');
 perform partner_deals.resolve_finance_review(p_member,p_sub,p_email,p_review,case when linked is null then 'link' else 'verified' end,f.id,f.revision+1,null);
 perform finance.bump_view_version();
end $$;
revoke all on function partner_deals.align_finance_review(uuid,text,text,uuid,uuid,integer) from public;
commit;
