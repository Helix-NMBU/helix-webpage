-- The CRM holds business metadata only. Portal membership is unchanged.
begin;
alter table partner_deals.organization_versions
  add column domain text not null default '' check(length(domain)<=253),
  add column description text not null default '' check(length(description)<=2000);
alter table partner_deals.contacts
  add column job_title text not null default '' check(length(job_title)<=120),
  add column phone text not null default '' check(length(phone)<=48);

-- Use the same authorization, revision checks and funding locks as the pipeline.
create function partner_deals.save_company(
  p_member uuid, p_sub text, p_email text, p_id uuid, p_revision integer,
  p_name text, p_domain text, p_description text
) returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  target uuid;
  previous text;
begin
  perform partner_deals.lock_actor(p_member);
  if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
    raise exception 'deal_forbidden' using errcode='42501';
  end if;
  if p_id is null then
    target:=partner_deals.create_organization(p_member,p_sub,p_email,p_name);
  else
    select name into previous from partner.organizations where id=p_id for update;
    if not found then raise exception 'company_conflict' using errcode='40001'; end if;
    if previous is distinct from btrim(p_name) then
      target:=partner_deals.rename_organization(p_member,p_sub,p_email,p_id,p_revision,p_name);
    else
      insert into partner_deals.organization_versions(organization_id) values(p_id) on conflict do nothing;
      update partner_deals.organization_versions set revision=revision+1
        where organization_id=p_id and revision=p_revision returning organization_id into target;
      if not found then raise exception 'company_conflict' using errcode='40001'; end if;
    end if;
  end if;
  update partner_deals.organization_versions set domain=p_domain,description=p_description where organization_id=target;
  insert into partner_deals.organization_audit(organization_id,actor_member_id,action,snapshot)
    values(target,p_member,'profile_updated',jsonb_build_object('domain',p_domain,'description',p_description));
  return target;
end $$;
create function partner_deals.save_contact_details(
  p_member uuid, p_sub text, p_email text, p_org uuid, p_id uuid, p_revision integer,
  p_name text, p_address text, p_title text, p_phone text
) returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare target uuid;
begin
  target:=partner_deals.save_contact(p_member,p_sub,p_email,p_org,p_id,p_revision,p_name,p_address);
  update partner_deals.contacts set job_title=coalesce(p_title,job_title), phone=coalesce(p_phone,phone)
    where id=target;
  return target;
end $$;
revoke all on function partner_deals.save_company(uuid,text,text,uuid,integer,text,text,text) from public;
revoke all on function partner_deals.save_contact_details(uuid,text,text,uuid,uuid,integer,text,text,text,text) from public;
commit;
