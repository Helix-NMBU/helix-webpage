-- Dated notes on a company, separate from the deals it may have.
-- Notes brought in from earlier seasons have no member account behind them, so
-- they keep the recorded name, season and source document instead.
begin;

create table partner_deals.company_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references partner.organizations(id) on delete cascade,
  author_id uuid references identity.members(id) on delete restrict,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  season_code text check (season_code ~ '^S[0-9]{2}$'),
  imported_author text check (length(imported_author) <= 160),
  source text check (length(source) between 1 and 200),
  -- Repeating an import must not add the same note twice.
  import_key text unique check (length(import_key) between 1 and 200),
  created_at timestamptz not null default now(),
  constraint company_notes_origin check (
    case when import_key is null
      then author_id is not null and num_nonnulls(season_code,imported_author,source)=0
      else author_id is null and source is not null end)
);
create index company_notes_thread on partner_deals.company_notes(organization_id, created_at desc, id);
alter table partner_deals.company_notes enable row level security;
revoke all on partner_deals.company_notes from public;

-- Members delete their own notes. Imported notes have no owner, so any pipeline
-- member may remove one, for example when it contains private details.
create function partner_deals.change_company_note(p_member uuid, p_sub text, p_email text,
  p_org uuid, p_note uuid, p_body text)
returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
  perform partner_deals.lock_actor(p_member);
  if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
    raise exception 'deal_forbidden' using errcode='42501';
  end if;
  if p_note is null then
    insert into partner_deals.company_notes(organization_id,author_id,body)
      values(p_org,p_member,btrim(p_body)) returning id into result;
  else
    delete from partner_deals.company_notes
      where id=p_note and organization_id=p_org and (author_id=p_member or author_id is null)
      returning id into result;
    if not found then raise exception 'note_unavailable'; end if;
  end if;
  return result;
end $$;
revoke all on function partner_deals.change_company_note(uuid,text,text,uuid,uuid,text) from public;
commit;
