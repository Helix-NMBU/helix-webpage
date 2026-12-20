-- Keep company history addressable by its original ID after the live row is removed.
begin;
alter table partner_deals.organization_audit
  alter column organization_id drop not null,
  add column deleted_organization_id uuid,
  add constraint organization_audit_one_target check (num_nonnulls(organization_id,deleted_organization_id)=1);

create function partner_deals.delete_directory_record(
  p_member uuid, p_sub text, p_email text, p_kind text, p_org uuid, p_id uuid, p_revision integer
) returns void language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  current_revision integer;
  portal_active boolean;
begin
  perform partner_deals.lock_actor(p_member);
  if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
    raise exception 'deal_forbidden' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('company','contact') or p_org is null or p_id is null
     or p_revision is null or p_revision < 0 or (p_kind='company' and p_org<>p_id) then
    raise exception 'deal_invalid' using errcode='22023';
  end if;

  -- Missing IDs are safe retries after a lost response. Never match a replacement by name or email.
  if p_kind='contact' then
    select revision into current_revision from partner_deals.contacts
      where id=p_id and organization_id=p_org for update;
    if not found then
      if exists(select 1 from partner_deals.contacts where id=p_id) then
        raise exception 'directory_conflict' using errcode='40001';
      end if;
      return;
    end if;
    if current_revision<>p_revision then raise exception 'directory_conflict' using errcode='40001'; end if;
    delete from partner_deals.contacts where id=p_id and organization_id=p_org;
    return;
  end if;

  -- Lock the parent before checking children. In particular, the portal membership
  -- FK uses ON DELETE CASCADE and must never be exercised by a pipeline editor.
  select active into portal_active from partner.organizations where id=p_org for update;
  if not found then return; end if;
  select revision into current_revision from partner_deals.organization_versions
    where organization_id=p_org for update;
  if coalesce(current_revision,0)<>p_revision then raise exception 'directory_conflict' using errcode='40001'; end if;
  if portal_active or exists(select 1 from partner.memberships where organization_id=p_org) then
    raise exception 'directory_portal' using errcode='55000';
  end if;
  if exists(select 1 from partner_deals.contacts where organization_id=p_org)
     or exists(select 1 from partner_deals.deals where organization_id=p_org)
     or exists(select 1 from partner_deals.contributions c where to_jsonb(c)->>'organization_id'=p_org::text) then
    raise exception 'directory_linked' using errcode='55000';
  end if;

  update partner_deals.organization_audit set deleted_organization_id=p_org,organization_id=null
    where organization_id=p_org;
  insert into partner_deals.organization_audit(deleted_organization_id,actor_member_id,action,snapshot)
    values(p_org,p_member,'deleted',jsonb_build_object('revision',p_revision));
  delete from partner_deals.organization_versions where organization_id=p_org;
  delete from partner.organizations where id=p_org;
exception when foreign_key_violation then
  raise exception 'directory_linked' using errcode='55000';
end $$;
revoke all on function partner_deals.delete_directory_record(uuid,text,text,text,uuid,uuid,integer) from public;
commit;
