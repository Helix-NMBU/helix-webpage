-- Withdrawing a CV must erase the published copy, not only hide it. This was added
-- to 001_member_cv.sql after that file had already run in production, so databases
-- created earlier still keep the published data. The private draft is never touched.
begin;

alter table cv.publications alter column snapshot drop not null;
alter table cv.directory_entries alter column full_name drop not null;

-- Same function as in 001_member_cv.sql.
create or replace function cv.commit_member_cv(
  p_member_id uuid,
  p_action text,
  p_expected_revision integer,
  p_draft jsonb default null,
  p_sharing jsonb default null,
  p_path text default null
) returns jsonb
language plpgsql
set search_path = cv, pg_temp
as $$
declare
  item cv.documents%rowtype;
  next_revision integer;
  old_directory_path text;
  snapshot jsonb;
begin
  select * into item from cv.documents where member_id = p_member_id for update;
  if item.member_id is null then raise exception 'Member profile not found' using errcode = '42501'; end if;
  if p_expected_revision is null or p_expected_revision <> item.revision then raise exception 'Revision conflict' using errcode = '40001'; end if;
  if p_action is null or p_action not in ('save', 'publish', 'withdraw') then raise exception 'Invalid action' using errcode = '22023'; end if;
  next_revision := item.revision + 1;
  if p_action in ('save', 'publish') then
    if jsonb_typeof(p_draft) is distinct from 'object' or jsonb_typeof(p_sharing) is distinct from 'object'
      or jsonb_typeof(p_sharing->'cv') is distinct from 'boolean'
      or jsonb_typeof(p_sharing->'email') is distinct from 'boolean'
      or jsonb_typeof(p_sharing->'phone') is distinct from 'boolean'
      then raise exception 'Invalid CV' using errcode = '22023'; end if;
    update cv.documents set draft = p_draft, sharing = p_sharing where member_id = p_member_id;
  end if;
  if p_action in ('publish', 'withdraw') then
    select cv_path into old_directory_path from cv.directory_entries where member_id = p_member_id;
    if item.published_path is not null then
      insert into cv.file_cleanup (path, member_id) values (item.published_path, p_member_id) on conflict do nothing;
    end if;
    if old_directory_path is not null and old_directory_path is distinct from item.published_path then
      insert into cv.file_cleanup (path, member_id) values (old_directory_path, p_member_id) on conflict do nothing;
    end if;
  end if;
  if p_action = 'publish' then
    if coalesce(trim(p_draft->>'fullName'), '') = '' or not exists (
      select 1 from jsonb_array_elements(p_draft->'education') e
      where coalesce(trim(e->>'institution'), '') <> '' and coalesce(trim(e->>'degree'), '') <> ''
    ) then raise exception 'Incomplete publication' using errcode = '22023'; end if;
    if (p_sharing->>'cv')::boolean then
      if p_path is null or p_path !~ ('^' || p_member_id::text || '/[0-9a-f-]{36}[.]pdf$') or p_path = item.published_path
        then raise exception 'Invalid generated PDF path' using errcode = '22023'; end if;
      if not exists (
        select 1 from cv.upload_candidates c
        where c.path = p_path and c.member_id = p_member_id and c.expected_revision = p_expected_revision
          and c.status = 'pending' and c.expires_at > clock_timestamp()
      ) then raise exception 'Upload candidate cancelled or expired' using errcode = '40001'; end if;
    elsif p_path is not null then raise exception 'CV sharing disabled' using errcode = '22023'; end if;
    snapshot := p_draft || jsonb_build_object(
      'contactEmail', case when (p_sharing->>'email')::boolean then p_draft->>'contactEmail' else '' end,
      'phone', case when (p_sharing->>'phone')::boolean then p_draft->>'phone' else '' end
    );
    insert into cv.publications (member_id, revision, snapshot, sharing, path)
    values (p_member_id, next_revision, snapshot, p_sharing, p_path);
    insert into cv.directory_entries (
      member_id, visible, full_name, contact_email, phone, linkedin, field_of_study, graduation_year,
      cv_path, share_cv, share_email, share_phone, career_entries, helix_roles, published_revision
    ) values (
      p_member_id, true, snapshot->>'fullName',
      nullif(snapshot->>'contactEmail', ''), nullif(snapshot->>'phone', ''),
      (select l->>'url' from jsonb_array_elements(snapshot->'links') l where lower(l->>'label') = 'linkedin' limit 1),
      nullif(snapshot->>'fieldOfStudy', ''),
      case when snapshot->>'graduationYear' ~ '^[0-9]{4}$' then (snapshot->>'graduationYear')::integer else null end,
      p_path, (p_sharing->>'cv')::boolean, (p_sharing->>'email')::boolean, (p_sharing->>'phone')::boolean,
      coalesce(snapshot->'experience', '[]'::jsonb),
      coalesce((
        select jsonb_agg(jsonb_build_object('season', role.season, 'title', role.title) order by role.season, role.title)
        from (
          select distinct coalesce(nullif(entry.season, ''), 'Helix') as season, entry.title
          from (
            select p->>'season' as season, p->>'role' as title
            from jsonb_array_elements(snapshot->'projects') p
            union all
            select e->>'season' as season, e->>'title' as title
            from jsonb_array_elements(snapshot->'experience') e
            where lower(btrim(regexp_replace(e->>'organization', U&'[\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+', ' ', 'g'))) in ('helix', 'helix nmbu')
          ) entry
          where coalesce(entry.title, '') <> ''
        ) role
      ), '[]'::jsonb),
      next_revision
    )
    on conflict (member_id) do update set
      visible = true,
      full_name = excluded.full_name,
      contact_email = excluded.contact_email,
      phone = excluded.phone,
      linkedin = excluded.linkedin,
      field_of_study = excluded.field_of_study,
      graduation_year = excluded.graduation_year,
      cv_path = excluded.cv_path,
      share_cv = excluded.share_cv,
      share_email = excluded.share_email,
      share_phone = excluded.share_phone,
      career_entries = excluded.career_entries,
      helix_roles = excluded.helix_roles,
      published_revision = excluded.published_revision,
      updated_at = now();
    update cv.documents
      set published_revision = next_revision, published_at = now(), published_path = p_path
      where member_id = p_member_id;
    update cv.upload_candidates set status = 'current' where member_id = p_member_id and path = p_path;
  elsif p_action = 'withdraw' then
    -- Drop the published personal data. The private draft on cv.documents stays.
    update cv.publications set snapshot = null, path = null where member_id = p_member_id;
    update cv.directory_entries set
      visible = false, share_cv = false, share_email = false, share_phone = false,
      full_name = null, contact_email = null, phone = null, linkedin = null,
      field_of_study = null, graduation_year = null, cv_path = null,
      career_entries = '[]'::jsonb, helix_roles = '[]'::jsonb, updated_at = now()
    where member_id = p_member_id;
    update cv.documents
      set published_revision = null, published_at = null, published_path = null
      where member_id = p_member_id;
  end if;
  update cv.documents set revision = next_revision, updated_at = now() where member_id = p_member_id
  returning * into item;
  return to_jsonb(item);
end
$$;

revoke all on function cv.commit_member_cv(uuid, text, integer, jsonb, jsonb, text) from public;

-- Erase what earlier withdrawals left behind. A visible entry is still published.
update cv.publications p set snapshot = null, path = null
where (p.snapshot is not null or p.path is not null)
  and not exists (select 1 from cv.directory_entries d where d.member_id = p.member_id and d.visible);

update cv.directory_entries set
  share_cv = false, share_email = false, share_phone = false,
  full_name = null, contact_email = null, phone = null, linkedin = null,
  field_of_study = null, graduation_year = null, cv_path = null,
  career_entries = '[]'::jsonb, helix_roles = '[]'::jsonb, updated_at = now()
where not visible;

commit;
