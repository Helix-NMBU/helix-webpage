begin;

create table partner_deals.comments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references partner_deals.deals(id) on delete cascade,
  author_id uuid not null references identity.members(id) on delete restrict,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index deal_comments_thread on partner_deals.comments(deal_id, created_at, id);
revoke all on partner_deals.comments from public;

-- Comments never modify agreement terms or advance the deal revision.
create function partner_deals.change_comment(p_member uuid, p_sub text, p_email text,
  p_deal uuid, p_comment uuid, p_body text)
returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
  perform partner_deals.lock_actor(p_member);
  if not coalesce((select pipeline from partner_deals.capabilities(p_member,p_sub,p_email)),false) then
    raise exception 'deal_forbidden' using errcode='42501';
  end if;
  if p_comment is null then
    insert into partner_deals.comments(deal_id,author_id,body)
      values(p_deal,p_member,btrim(p_body)) returning id into result;
  else
    delete from partner_deals.comments
      where id=p_comment and deal_id=p_deal and author_id=p_member returning id into result;
    if not found then raise exception 'comment_unavailable'; end if;
  end if;
  return result;
end $$;
revoke all on function partner_deals.change_comment(uuid,text,text,uuid,uuid,text) from public;
commit;
