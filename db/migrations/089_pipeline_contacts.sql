-- Company identities already live in partner.organizations. Pipeline contacts
-- are business records only and must never create a portal membership.
begin;

create table partner_deals.contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references partner.organizations(id),
  email text not null check (email = lower(btrim(email)) and length(email) between 1 and 254),
  name text not null check (length(name) <= 160),
  revision integer not null default 0 check (revision >= 0),
  unique (organization_id, email),
  unique (organization_id, id)
);
alter table partner_deals.contacts enable row level security;
revoke all on partner_deals.contacts from public;

alter table partner_deals.deals
  add column contact_id uuid,
  add constraint deal_contact_company foreign key (organization_id, contact_id)
    references partner_deals.contacts(organization_id, id);
create index deals_contact_idx on partner_deals.deals(contact_id) where contact_id is not null;

-- Preserve the exact contact text signed on each deal. A name alone is not an
-- identity. Prefer the most recently recorded non-empty name for the directory.
insert into partner_deals.contacts (organization_id, email, name)
select distinct on (organization_id, lower(btrim(contact_email)))
  organization_id, lower(btrim(contact_email)), btrim(contact_name)
from partner_deals.deals
where btrim(contact_email) <> ''
order by organization_id, lower(btrim(contact_email)), (btrim(contact_name) <> '') desc, updated_at desc, id;

update partner_deals.deals d set contact_id = c.id
from partner_deals.contacts c
where d.organization_id = c.organization_id and lower(btrim(d.contact_email)) = c.email;

-- Link through the existing authorized deal / agreement write transaction.
-- Re-saving an unrelated field must not replace the shared contact's name.
create function partner_deals.link_contact() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  address text := lower(btrim(new.contact_email));
begin
  if tg_op = 'UPDATE' and
     (new.organization_id, new.contact_name, new.contact_email) is not distinct from
     (old.organization_id, old.contact_name, old.contact_email) then
    new.contact_id := old.contact_id;
  elsif address = '' then
    new.contact_id := null;
  else
    insert into partner_deals.contacts as existing (organization_id, email, name)
    values (new.organization_id, address, btrim(new.contact_name))
    on conflict (organization_id, email) do update
      set name = coalesce(nullif(excluded.name, ''), existing.name),
          revision = existing.revision + case when excluded.name <> '' and excluded.name <> existing.name then 1 else 0 end
    returning id into new.contact_id;
  end if;
  return new;
end $$;
revoke all on function partner_deals.link_contact() from public;
create trigger link_pipeline_contact before insert or update of organization_id, contact_name, contact_email, contact_id
  on partner_deals.deals for each row execute function partner_deals.link_contact();
-- Standalone contacts can be created before a deal exists. Directory edits
-- retain the same contact id and never rewrite the original terms on a deal.
create function partner_deals.save_contact(
  p_member uuid, p_sub text, p_email text, p_org uuid, p_id uuid, p_revision integer,
  p_name text, p_address text
) returns uuid language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  target uuid;
  address text := lower(btrim(p_address));
begin
  perform partner_deals.lock_actor(p_member);
  if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
    raise exception 'deal_forbidden' using errcode='42501';
  end if;
  if p_org is null or p_name is null or length(btrim(p_name)) not between 1 and 160
     or address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'deal_invalid' using errcode='22023';
  end if;
  if p_id is null then
    insert into partner_deals.contacts(organization_id,name,email)
      values (p_org,btrim(p_name),address) returning id into target;
  else
    update partner_deals.contacts set name=btrim(p_name), email=address, revision=revision+1
      where id=p_id and organization_id=p_org and revision=p_revision returning id into target;
    if not found then raise exception 'contact_conflict' using errcode='40001'; end if;
  end if;
  return target;
exception when unique_violation then
  raise exception 'contact_duplicate' using errcode='23505';
end $$;
revoke all on function partner_deals.save_contact(uuid,text,text,uuid,uuid,integer,text,text) from public;
commit;
