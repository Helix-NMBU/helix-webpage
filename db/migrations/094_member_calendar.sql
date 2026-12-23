-- Separate grants allow members to use Calendar without granting Gmail access.

begin;

create table if not exists identity.calendar_connections (
  member_id uuid primary key references identity.members(id) on delete cascade,
  gmail_email text not null check (gmail_email = lower(gmail_email)),
  refresh_token_ciphertext text not null,
  granted_scope text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on identity.calendar_connections from public;
grant select, insert, update, delete on identity.calendar_connections to current_user;

commit;
