begin;

-- One permanent reference across both pipelines, including existing opportunities.
alter table partner_deals.deals add column deal_number integer generated always as identity unique;

-- Resolve an explicitly selected directory record in the same transaction as the
-- existing revision checks and snapshot trigger. Older clients omit contactId.
alter function partner_deals.save_deal(uuid,text,text,jsonb) rename to save_deal_before_contact_selection;
create function partner_deals.save_deal(p_member uuid,p_sub text,p_email text,p_command jsonb)
returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  person partner_deals.contacts%rowtype;
  target uuid;
begin
  if p_command ? 'contactId' then
    perform partner_deals.lock_actor(p_member);
    if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
      raise exception 'deal_forbidden' using errcode='42501';
    end if;
    if p_command->>'contactId' is not null then
      select * into person from partner_deals.contacts
        where id=(p_command->>'contactId')::uuid and organization_id=(p_command->>'organizationId')::uuid
        for update;
      if not found then raise exception 'contact_conflict' using errcode='40001'; end if;
    end if;
    p_command := p_command || jsonb_build_object(
      'contactName', coalesce(person.name,''), 'contactEmail', coalesce(person.email,''));
  end if;
  target := partner_deals.save_deal_before_contact_selection(p_member,p_sub,p_email,p_command);
  if p_command ? 'contactId' and
     (select contact_id from partner_deals.deals where id=target) is distinct from person.id then
    raise exception 'contact_conflict' using errcode='40001';
  end if;
  return target;
end $$;
revoke all on function partner_deals.save_deal(uuid,text,text,jsonb) from public;
commit;
