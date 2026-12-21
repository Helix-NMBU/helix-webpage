begin;
-- Only the member's own workspace snapshot returns these flags.
alter table identity.member_preferences
  add column if not exists get_started jsonb not null default '{}'::jsonb
  check (jsonb_typeof(get_started) = 'object');
commit;
