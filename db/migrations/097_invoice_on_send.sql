-- The invoice task is created at handoff. Its sent date is the only invoice
-- date shown on agreements. Existing planned dates are not evidence of sending.
begin;

-- Keep the budget locks in 082 and the project lead checks added by 088.
-- Fail if a function has changed instead of silently replacing unrelated code.
do $migration$
declare
  target regprocedure;
  definition text;
  fragment text;
  deadline text;
begin
  foreach target in array array[
    'partner_deals.confirm_won_before_budget_links(uuid,text,text,uuid,integer)'::regprocedure,
    'partner_deals.materialize_invoices_on(date)'::regprocedure,
    'partner_deals.resolve_agreement_change(uuid,text,text,uuid,text,boolean)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if target = 'partner_deals.confirm_won_before_budget_links(uuid,text,text,uuid,integer)'::regprocedure then
      fragment := $guard$if d.opportunity_kind='deal' and exists(select 1 from partner_deals.contributions where deal_id=d.id and kind='cash' and retired_at is null and invoice_date is null) then raise exception 'deal_invoice_date_required' using errcode='22023'; end if;$guard$;
      if cardinality(string_to_array(definition, fragment)) <> 2 then
        raise exception 'Unexpected Won validation in %', target;
      end if;
      definition := replace(definition, fragment, '');
      deadline := 'contribution.invoice_date';
    elsif target = 'partner_deals.materialize_invoices_on(date)'::regprocedure then
      deadline := 'rec.invoice_date';
    else
      -- Amendments may change cash terms, but cannot change when Finance sent
      -- an invoice or use an old prediction as a new task deadline.
      fragment := $date$new_date:=nullif(item->>'invoiceDate','')::date;$date$;
      if cardinality(string_to_array(definition, fragment)) <> 2 then
        raise exception 'Unexpected amendment reconciliation in %', target;
      end if;
      definition := replace(definition, fragment, 'new_date:=c.invoice_date;');
      deadline := 'c.invoice_date';
    end if;
    fragment := 'milestone_id,' || deadline || ',''todo''';
    if cardinality(string_to_array(definition, fragment)) <> 2 then
      raise exception 'Unexpected invoice task in %', target;
    end if;
    execute replace(definition, fragment, 'milestone_id,null,''todo''');
  end loop;

  target := 'partner_deals.record_agreement_change(uuid,text,text,uuid,integer,text,text,jsonb)'::regprocedure;
  definition := pg_get_functiondef(target);
  fragment := $required$ or (d.opportunity_kind='deal' and nullif(item->>'invoiceDate','') is null)$required$;
  if cardinality(string_to_array(definition, fragment)) <> 3 then
    raise exception 'Unexpected cash validation in %', target;
  end if;
  definition := replace(definition, fragment, '');
  -- Ignore forecast dates from older clients for new contributions.
  fragment := $insert$(item->>'amountOre')::bigint,nullif(item->>'invoiceDate','')::date,$insert$;
  if cardinality(string_to_array(definition, fragment)) <> 2 then
    raise exception 'Unexpected cash insert in %', target;
  end if;
  execute replace(definition, fragment, $insert$(item->>'amountOre')::bigint,null,$insert$);
end $migration$;

commit;
