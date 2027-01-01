-- A won deal or approved grant holds the one agreed amount. Payments are recorded on it, also in parts.
-- Requires: 078 (invoice progress), 085 (income receipts) and 139 (won deals finance review).
--
-- Only adds. Linked funding records stay, since budget earmarks refer to them, and follow the payments both ways
-- until nothing writes to them any more. The app reads the same totals before and after.
begin;

create table partner_deals.payments (
  id uuid primary key,
  contribution_id uuid not null references partner_deals.contributions(id) on delete restrict,
  amount_ore bigint not null check (amount_ore > 0),
  received_on date check (received_on >= date '2000-01-01'),
  method text check (method in ('bank_transfer','vipps','card','cash','other')),
  reference text check (char_length(btrim(reference)) between 1 and 100),
  -- Follows a funding record that was marked as received there. Older ones may lack a date, and none has a method.
  from_funding boolean not null default false,
  recorded_by uuid not null references identity.members(id),
  recorded_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references identity.members(id),
  void_reason text check (char_length(btrim(void_reason)) between 1 and 300),
  check (from_funding or (received_on is not null and method is not null)),
  check ((voided_at is null) = (void_reason is null)),
  check (voided_by is null or voided_at is not null),
  check (voided_at is null or voided_by is not null or from_funding)
);
create index payments_contribution_idx on partner_deals.payments(contribution_id,received_on);
create unique index payments_one_from_funding on partner_deals.payments(contribution_id) where from_funding and voided_at is null;
create unique index payments_active_reference on partner_deals.payments(contribution_id,method,lower(btrim(reference))) where voided_at is null and reference is not null;

-- Less was paid than agreed, and Finance does not expect the rest.
create table partner_deals.payment_closures (
  contribution_id uuid primary key references partner_deals.contributions(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 300),
  closed_by uuid not null references identity.members(id),
  closed_at timestamptz not null default now()
);
alter table partner_deals.payments enable row level security;
alter table partner_deals.payment_closures enable row level security;

-- Changing the agreed amount changes what is outstanding, never what was paid. Open deals are included: count won ones.
create view partner_deals.contribution_balances with (security_invoker=true) as
select c.id as contribution_id,c.deal_id,c.season_id,c.amount_ore as agreed_ore,p.paid_ore,
  case when x.contribution_id is null then greatest(c.amount_ore-p.paid_ore,0) else 0 end as outstanding_ore,
  case when x.contribution_id is null then 0 else greatest(c.amount_ore-p.paid_ore,0) end as closed_ore,
  p.last_received_on
from partner_deals.contributions c
cross join lateral (select coalesce(sum(y.amount_ore),0)::bigint as paid_ore,max(y.received_on) as last_received_on
  from partner_deals.payments y where y.contribution_id=c.id and y.voided_at is null) p
left join partner_deals.payment_closures x on x.contribution_id=c.id
where c.kind='cash' and c.amount_ore is not null;

-- The funding record was changed: let its one payment follow.
create function partner_deals.payment_from_funding(p_contribution uuid)
returns void language plpgsql set search_path=pg_catalog as $$
declare f finance.funding%rowtype; current partner_deals.payments%rowtype; recorded bigint; wanted bigint:=0;
begin
  select x.* into f from partner_deals.funding_links l join finance.funding x on x.id=l.funding_id where l.contribution_id=p_contribution;
  select * into current from partner_deals.payments where contribution_id=p_contribution and from_funding and voided_at is null for update;
  select coalesce(sum(amount_ore),0) into recorded from partner_deals.payments where contribution_id=p_contribution and not from_funding and voided_at is null;
  if f.status='received' then wanted:=greatest(f.amount_ore-recorded,0);
  elsif f.id is not null and recorded>=f.amount_ore then
    -- Payments recorded on the deal are removed there, one at a time.
    raise exception 'payment_recorded' using errcode='23514';
  end if;
  if current.id is not null and current.amount_ore=wanted and current.received_on is not distinct from f.received_date then return; end if;
  if current.id is not null then
    update partner_deals.payments set voided_at=now(),voided_by=f.updated_by_member_id,void_reason='Funding record changed' where id=current.id;
  end if;
  if wanted>0 then
    insert into partner_deals.payments(id,contribution_id,amount_ore,received_on,from_funding,recorded_by)
    values(gen_random_uuid(),p_contribution,wanted,f.received_date,true,f.updated_by_member_id);
  end if;
end $$;

create function partner_deals.follow_funding()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare target uuid;
begin
  if coalesce(current_setting('partner_deals.payment_sync',true),'')='on' then return null; end if;
  select contribution_id into target from partner_deals.funding_links where funding_id=new.id;
  if target is not null then perform partner_deals.payment_from_funding(target); end if;
  return null;
end $$;
create trigger payments_follow_funding after update of status,amount_ore,received_date on finance.funding
for each row when ((old.status,old.amount_ore,old.received_date) is distinct from (new.status,new.amount_ore,new.received_date))
execute function partner_deals.follow_funding();

create function partner_deals.follow_funding_link()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if tg_op='INSERT' then
    -- Money already received on the record counts, together with what was recorded on the deal.
    if exists(select 1 from finance.funding where id=new.funding_id and status<>'received')
      and exists(select 1 from partner_deals.payments where contribution_id=new.contribution_id and voided_at is null) then
      perform partner_deals.funding_from_payments(new.contribution_id,new.linked_by_member_id);
    else
      perform partner_deals.payment_from_funding(new.contribution_id);
    end if;
    return null;
  end if;
  -- An unlinked record stands on its own again, so its money must not count twice.
  if exists(select 1 from partner_deals.payments where contribution_id=old.contribution_id and not from_funding and voided_at is null)
    and exists(select 1 from finance.funding where id=old.funding_id and status='received') then
    raise exception 'payment_recorded' using errcode='23514';
  end if;
  if exists(select 1 from partner_deals.contributions c join partner_deals.deals d on d.id=c.deal_id where c.id=old.contribution_id and d.stage='won') then
    update partner_deals.payments set voided_at=now(),void_reason='Funding record unlinked' where contribution_id=old.contribution_id and from_funding and voided_at is null;
  else
    -- Before a deal is won its items can still be removed, which history would prevent.
    delete from partner_deals.payments where contribution_id=old.contribution_id and from_funding;
  end if;
  return null;
end $$;
create trigger payments_follow_funding_link after insert or delete on partner_deals.funding_links
for each row execute function partner_deals.follow_funding_link();

-- A payment was recorded on the deal: let the funding record follow. It is received when everything is paid.
create function partner_deals.funding_from_payments(p_contribution uuid,p_member uuid)
returns void language plpgsql set search_path=pg_catalog as $$
declare f finance.funding%rowtype; balance partner_deals.contribution_balances%rowtype; received boolean; next_date date;
  previous text:=coalesce(current_setting('partner_deals.payment_sync',true),'');
begin
  select x.* into f from partner_deals.funding_links l join finance.funding x on x.id=l.funding_id where l.contribution_id=p_contribution for update of x;
  if f.id is null or f.status not in ('secured','received') then return; end if;
  select * into balance from partner_deals.contribution_balances where contribution_id=p_contribution;
  received:=(balance.paid_ore>=balance.agreed_ore and not partner_deals.linked_funding_mismatch(p_contribution))
    or (f.status='received' and balance.paid_ore>=f.amount_ore);
  next_date:=case when received then balance.last_received_on end;
  if (f.status='received')=received and f.received_date is not distinct from next_date then return; end if;
  perform set_config('partner_deals.payment_sync','on',true);
  update finance.funding set status=case when received then 'received' else 'secured' end,received_date=next_date,
    revision=revision+1,updated_at=clock_timestamp(),updated_by_member_id=p_member where id=f.id;
  perform set_config('partner_deals.payment_sync',previous,true);
  perform finance.audit_change(p_member,'funding',f.id::text,'status',f.status,case when received then 'received' else 'secured' end);
  perform finance.audit_change(p_member,'funding',f.id::text,'received_date',f.received_date::text,next_date::text);
end $$;

-- Locks in the same order as the funding reviews.
create function partner_deals.lock_payment_target(p_member uuid,p_sub text,p_email text,p_contribution uuid)
returns partner_deals.contributions language plpgsql set search_path=pg_catalog as $$
declare c partner_deals.contributions%rowtype; d partner_deals.deals%rowtype; season_state text;
begin
  perform partner_deals.lock_actor(p_member);
  perform 1 from finance.member_grants where member_id=p_member for share;
  if not partner_deals.finance_reviewer(p_member,p_sub,p_email) then raise exception 'payment_forbidden' using errcode='42501'; end if;
  select * into c from partner_deals.contributions where id=p_contribution;
  if not found then raise exception 'payment_invalid' using errcode='22023'; end if;
  select * into d from partner_deals.deals where id=c.deal_id for update;
  perform 1 from partner.organizations where id=d.organization_id for share;
  select * into c from partner_deals.contributions where id=p_contribution and deal_id=d.id for update;
  if not found or d.stage<>'won' or c.kind<>'cash' or c.amount_ore is null then raise exception 'payment_invalid' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(75982,hashtext(c.season_id::text));
  select status into season_state from finance.seasons where id=c.season_id for share;
  if season_state is distinct from 'closed' then return c; end if;
  raise exception 'payment_closed_season' using errcode='42501';
end $$;

-- The caller chooses the payment ID, so sending the same payment again changes nothing.
create function partner_deals.record_payment(p_member uuid,p_sub text,p_email text,p_payment uuid,p_contribution uuid,p_amount bigint,p_received_on date,p_method text,p_reference text)
returns uuid language plpgsql set search_path=pg_catalog as $$
declare c partner_deals.contributions%rowtype; known partner_deals.payments%rowtype; note text:=nullif(btrim(p_reference),'');
begin
  c:=partner_deals.lock_payment_target(p_member,p_sub,p_email,p_contribution);
  select * into known from partner_deals.payments where id=p_payment;
  if found then
    if (known.contribution_id,known.amount_ore,known.received_on,known.method,known.reference,known.recorded_by) is not distinct from (c.id,p_amount,p_received_on,p_method,note,p_member) then return known.id; end if;
    raise exception 'payment_conflict' using errcode='40001';
  end if;
  if p_payment is null or p_amount is null or p_amount<=0 or p_received_on is null or p_received_on<date '2000-01-01'
    or p_received_on>(clock_timestamp() at time zone 'Europe/Oslo')::date or p_method is null
    or p_method not in ('bank_transfer','vipps','card','cash','other') or char_length(note)>100
  then raise exception 'payment_invalid' using errcode='22023'; end if;
  if c.retired_at is not null or c.pending_change_id is not null
    or p_amount>(select outstanding_ore from partner_deals.contribution_balances where contribution_id=c.id)
  then raise exception 'payment_exceeds_outstanding' using errcode='23514'; end if;
  if note is not null and exists(select 1 from partner_deals.payments where contribution_id=c.id and method=p_method and lower(btrim(reference))=lower(note) and voided_at is null)
  then raise exception 'payment_duplicate_reference' using errcode='23505'; end if;
  insert into partner_deals.payments(id,contribution_id,amount_ore,received_on,method,reference,recorded_by)
  values(p_payment,c.id,p_amount,p_received_on,p_method,note,p_member);
  perform partner_deals.funding_from_payments(c.id,p_member);
  insert into partner_deals.audit(deal_id,actor_member_id,action,after_snapshot) values(c.deal_id,p_member,'payment_recorded',
    jsonb_build_object('paymentId',p_payment,'contributionId',c.id,'amountOre',p_amount::text,'receivedOn',p_received_on,'method',p_method));
  perform finance.bump_view_version();
  return p_payment;
end $$;

create function partner_deals.void_payment(p_member uuid,p_sub text,p_email text,p_payment uuid,p_reason text)
returns void language plpgsql set search_path=pg_catalog as $$
declare c partner_deals.contributions%rowtype; target uuid;
begin
  select contribution_id into target from partner_deals.payments where id=p_payment;
  c:=partner_deals.lock_payment_target(p_member,p_sub,p_email,target);
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then raise exception 'payment_invalid' using errcode='22023'; end if;
  update partner_deals.payments set voided_at=now(),voided_by=p_member,void_reason=btrim(p_reason) where id=p_payment and voided_at is null;
  if not found then raise exception 'payment_conflict' using errcode='40001'; end if;
  perform partner_deals.funding_from_payments(c.id,p_member);
  insert into partner_deals.audit(deal_id,actor_member_id,action,after_snapshot) values(c.deal_id,p_member,'payment_voided',
    jsonb_build_object('paymentId',p_payment,'contributionId',c.id,'reason',btrim(p_reason)));
  perform finance.bump_view_version();
end $$;

-- A reason closes the rest. Without one it is expected again.
create function partner_deals.close_outstanding(p_member uuid,p_sub text,p_email text,p_contribution uuid,p_reason text)
returns void language plpgsql set search_path=pg_catalog as $$
declare c partner_deals.contributions%rowtype; note text:=nullif(btrim(p_reason),''); rest bigint;
begin
  c:=partner_deals.lock_payment_target(p_member,p_sub,p_email,p_contribution);
  select outstanding_ore into rest from partner_deals.contribution_balances where contribution_id=c.id;
  if note is not null then
    if char_length(note)>300 then raise exception 'payment_invalid' using errcode='22023'; end if;
    if rest=0 then raise exception 'payment_conflict' using errcode='40001'; end if;
    insert into partner_deals.payment_closures(contribution_id,reason,closed_by) values(c.id,note,p_member);
  else
    if exists(select 1 from partner_deals.task_links l join project_management.tasks t on t.id=l.task_id where l.contribution_id=c.id and l.kind='invoice' and t.status='done')
    then raise exception 'invoice_completion_required' using errcode='23514'; end if;
    delete from partner_deals.payment_closures where contribution_id=c.id;
    if not found then raise exception 'payment_conflict' using errcode='40001'; end if;
  end if;
  insert into partner_deals.audit(deal_id,actor_member_id,action,after_snapshot) values(c.deal_id,p_member,
    case when note is null then 'outstanding_reopened' else 'outstanding_closed' end,jsonb_strip_nulls(jsonb_build_object('contributionId',c.id,'reason',note,'amountOre',nullif(rest,0)::text)));
  perform finance.bump_view_version();
end $$;

-- An invoice task can also be finished when Finance has closed the rest.
do $migration$
declare definition text:=pg_get_functiondef('partner_deals.guard_invoice_completion()'::regprocedure);
  fragment text:='if link.invoice_sent_date is null or not exists(';
begin
  if cardinality(string_to_array(definition,fragment))<>2 then raise exception 'Unexpected invoice completion check'; end if;
  execute replace(definition,fragment,'if link.invoice_sent_date is null or not exists(select 1 from partner_deals.payment_closures x where x.contribution_id=link.contribution_id) and not exists(');
end $migration$;

-- Money already received on deals and grants.
insert into partner_deals.payments(id,contribution_id,amount_ore,received_on,from_funding,recorded_by,recorded_at)
select gen_random_uuid(),l.contribution_id,f.amount_ore,f.received_date,true,f.updated_by_member_id,f.updated_at
from partner_deals.funding_links l join finance.funding f on f.id=l.funding_id where f.status='received';

do $check$
begin
  if exists(
    (select f.season_id,sum(f.amount_ore) from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where f.status='received' group by 1)
    except (select c.season_id,sum(p.amount_ore) from partner_deals.payments p join partner_deals.contributions c on c.id=p.contribution_id group by 1)
  ) then raise exception 'Received totals changed. Check linked funding in another season before continuing.'; end if;
end $check$;

revoke all on partner_deals.payments,partner_deals.payment_closures,partner_deals.contribution_balances from public;
revoke all on function partner_deals.payment_from_funding(uuid),partner_deals.follow_funding(),partner_deals.follow_funding_link(),
  partner_deals.funding_from_payments(uuid,uuid),partner_deals.lock_payment_target(uuid,text,text,uuid),
  partner_deals.record_payment(uuid,text,text,uuid,uuid,bigint,date,text,text),partner_deals.void_payment(uuid,text,text,uuid,text),
  partner_deals.close_outstanding(uuid,text,text,uuid,text) from public;
commit;
