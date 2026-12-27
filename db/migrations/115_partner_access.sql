-- Administrators manage partner portal access from the member platform.
-- Agreement dates apply to the whole organization, so an ended agreement removes
-- access for every contact. Both days are included and follow the Oslo calendar.
-- Existing organizations keep their access: an empty date sets no limit.
begin;

alter table partner.organizations
  add column agreement_starts_on date,
  add column agreement_ends_on date,
  add column access_revision integer not null default 0 check (access_revision >= 0),
  add constraint partner_organizations_agreement_dates_check
    check (agreement_ends_on >= agreement_starts_on);
alter table partner.memberships
  add column contact_name text not null default '' check (length(contact_name) <= 160);

-- Keep history when a company is later deleted from the directory.
create table partner.access_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  membership_id uuid,
  actor_auth_user_id uuid not null,
  actor_email text not null,
  before jsonb,
  after jsonb not null,
  created_at timestamptz not null default now()
);
create index partner_access_audit_organization on partner.access_audit (organization_id, id desc);
alter table partner.access_audit enable row level security;
revoke all on partner.access_audit from public;

create function partner.agreement_is_current(p_starts date, p_ends date)
returns boolean language sql stable security invoker set search_path = pg_catalog as $$
  select coalesce(p_starts <= (now() at time zone 'Europe/Oslo')::date, true)
    and coalesce(p_ends >= (now() at time zone 'Europe/Oslo')::date, true);
$$;

-- Both functions keep their earlier checks and add the organization's agreement dates.
create or replace function partner.can_request_otp(p_email text)
returns boolean
language sql stable security invoker set search_path = pg_catalog
as $$
  select exists (
    select 1 from partner.memberships m
    join partner.organizations o on o.id = m.organization_id
    where m.invited_email = lower(btrim(p_email))
      and m.status = 'active' and m.approved_at <= now() and m.starts_at <= now() and m.revoked_at is null
      and (m.expires_at is null or m.expires_at > now())
      and o.active is true and o.revoked_at is null
      and partner.agreement_is_current(o.agreement_starts_on, o.agreement_ends_on)
      and (m.auth_user_id is null or exists (
        select 1 from neon_auth."user" u where u.id = m.auth_user_id
          and lower(btrim(u.email)) = m.invited_email and u.banned is not true
      ))
      and not exists (
        select 1 from neon_auth."user" u
        where lower(btrim(u.email)) = m.invited_email and u.banned is true
      )
  );
$$;

create or replace function partner.authorized_memberships(p_auth_user_id uuid)
returns table (organization_id uuid, organization_name text, email text, full_name text)
language sql stable security invoker set search_path = pg_catalog
as $$
  select o.id, o.name, u.email, u.name
  from neon_auth."user" u
  join partner.memberships m on m.invited_email = lower(btrim(u.email))
    and (m.auth_user_id is null or m.auth_user_id = u.id)
  join partner.organizations o on o.id = m.organization_id
  where u.id = p_auth_user_id and u."emailVerified" is true and u.banned is not true
    and m.status = 'active' and m.approved_at <= now() and m.starts_at <= now() and m.revoked_at is null
    and (m.expires_at is null or m.expires_at > now())
    and o.active is true and o.revoked_at is null
    and partner.agreement_is_current(o.agreement_starts_on, o.agreement_ends_on)
  order by o.name, o.id;
$$;

-- Writes recheck the administrator grant and hold it until the change commits.
create function partner.lock_access_administrator(p_actor uuid)
returns text language plpgsql security invoker set search_path = pg_catalog as $$
declare address text;
begin
  select s.email into address
    from sponsor.staff s join neon_auth."user" u on u.id = s.auth_user_id and lower(u.email) = s.email
    where s.auth_user_id = p_actor and s.active and s.role = 'admin'
      and u."emailVerified" is true and u.banned is not true
    for share of s;
  if address is null then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;
  return address;
end;
$$;

-- A new partner reuses a company with the same name, so the directory gets no duplicate.
create function partner.save_access_organization(
  p_actor uuid, p_organization uuid, p_revision integer, p_name text,
  p_active boolean, p_tier text, p_starts date, p_ends date
) returns uuid language plpgsql security invoker set search_path = pg_catalog as $$
declare
  actor_address text;
  matches uuid[];
  target uuid := p_organization;
  previous partner.organizations%rowtype;
begin
  actor_address := partner.lock_access_administrator(p_actor);
  if p_active is null or (p_active and (p_tier is null or p_starts is null or p_ends is null)) then
    raise exception 'Choose a tier and both agreement dates.' using errcode = '22023';
  end if;
  if target is null then
    if p_name is null or length(btrim(p_name)) not between 1 and 200 then
      raise exception 'Enter a partner name.' using errcode = '22023';
    end if;
    -- Serialize creation so two administrators cannot add the same name at once.
    perform pg_advisory_xact_lock(hashtext('partner.access'), hashtext(lower(btrim(p_name))));
    select array_agg(id) into matches from partner.organizations where lower(btrim(name)) = lower(btrim(p_name));
    if cardinality(matches) > 1 then
      raise exception 'Several companies have this name.' using errcode = '21000';
    end if;
    target := matches[1];
    if target is null then
      insert into partner.organizations (name, active) values (btrim(p_name), false) returning id into target;
    end if;
    select * into previous from partner.organizations where id = target for update;
    if previous.active or previous.agreement_tier is not null
      or exists (select 1 from partner.memberships where organization_id = target) then
      raise exception 'This partner is already in the list.' using errcode = '23505';
    end if;
  else
    select * into previous from partner.organizations where id = target for update;
    if not found then raise exception 'Partner not found.' using errcode = 'P0002'; end if;
    if p_revision is distinct from previous.access_revision then
      raise exception 'This partner changed.' using errcode = '40001';
    end if;
  end if;
  update partner.organizations set
    active = p_active, revoked_at = case when p_active then null else revoked_at end,
    agreement_tier = p_tier, agreement_starts_on = p_starts, agreement_ends_on = p_ends,
    access_revision = access_revision + 1
    where id = target;
  insert into partner.access_audit (organization_id, actor_auth_user_id, actor_email, before, after)
    values (target, p_actor, actor_address,
      jsonb_build_object('active', previous.active and previous.revoked_at is null, 'tier', previous.agreement_tier,
        'startsOn', previous.agreement_starts_on, 'endsOn', previous.agreement_ends_on),
      jsonb_build_object('active', p_active, 'tier', p_tier, 'startsOn', p_starts, 'endsOn', p_ends));
  return target;
end;
$$;

create function partner.save_access_contact(
  p_actor uuid, p_organization uuid, p_revision integer, p_contact uuid,
  p_name text, p_email text, p_active boolean
) returns uuid language plpgsql security invoker set search_path = pg_catalog as $$
declare
  actor_address text;
  address text := lower(btrim(p_email));
  revision integer;
  target uuid := p_contact;
  previous partner.memberships%rowtype;
  renewed boolean;
begin
  actor_address := partner.lock_access_administrator(p_actor);
  if p_active is null or address is null or address = '' then
    raise exception 'Check the contact details.' using errcode = '22023';
  end if;
  select access_revision into revision from partner.organizations where id = p_organization for update;
  if not found then raise exception 'Partner not found.' using errcode = 'P0002'; end if;
  if p_revision is distinct from revision then
    raise exception 'This partner changed.' using errcode = '40001';
  end if;
  if target is null then
    insert into partner.memberships (organization_id, invited_email, contact_name, status, approved_at, revoked_at)
      values (p_organization, address, btrim(coalesce(p_name, '')),
        case when p_active then 'active' else 'revoked' end, now(), case when p_active then null else now() end)
      returning id into target;
  else
    select * into previous from partner.memberships
      where id = target and organization_id = p_organization for update;
    if not found then raise exception 'Contact not found.' using errcode = 'P0002'; end if;
    -- Restoring access starts a new approval. Editing a current contact keeps its limits.
    renewed := p_active and not (previous.status = 'active' and previous.approved_at <= now()
      and previous.starts_at <= now() and previous.revoked_at is null
      and (previous.expires_at is null or previous.expires_at > now()));
    update partner.memberships set
      contact_name = btrim(coalesce(p_name, '')), invited_email = address,
      -- A new address must be verified by its own account.
      auth_user_id = case when invited_email = address then auth_user_id end,
      status = case when p_active then 'active' else 'revoked' end,
      revoked_at = case when p_active then null else coalesce(revoked_at, now()) end,
      approved_at = case when renewed then now() else approved_at end,
      starts_at = case when renewed then least(starts_at, now()) else starts_at end,
      expires_at = case when renewed then null else expires_at end
      where id = target;
  end if;
  update partner.organizations set access_revision = access_revision + 1 where id = p_organization;
  insert into partner.access_audit (organization_id, membership_id, actor_auth_user_id, actor_email, before, after)
    values (p_organization, target, p_actor, actor_address,
      case when p_contact is not null then jsonb_build_object('name', previous.contact_name,
        'email', previous.invited_email, 'status', previous.status, 'expiresAt', previous.expires_at) end,
      jsonb_build_object('name', btrim(coalesce(p_name, '')), 'email', address,
        'status', case when p_active then 'active' else 'revoked' end));
  return target;
end;
$$;

revoke all on function partner.agreement_is_current(date, date) from public;
revoke all on function partner.lock_access_administrator(uuid) from public;
revoke all on function partner.save_access_organization(uuid, uuid, integer, text, boolean, text, date, date) from public;
revoke all on function partner.save_access_contact(uuid, uuid, integer, uuid, text, text, boolean) from public;
-- Match the browser-role restrictions on the rest of this schema.
do $$
declare browser_role text;
begin
  for browser_role in select rolname from pg_roles where rolname in ('anon', 'anonymous', 'authenticated') loop
    execute format('revoke all on all tables in schema partner from %I', browser_role);
    execute format('revoke all on all functions in schema partner from %I', browser_role);
  end loop;
end;
$$;

commit;
