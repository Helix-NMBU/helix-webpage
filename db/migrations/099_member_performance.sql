-- Owner-only diagnostics, unlinked to member records. No read API.
begin;
create schema if not exists telemetry;
revoke all on schema telemetry from public;

create table if not exists telemetry.member_loads (
  recorded_at timestamptz not null default now(),
  trace uuid primary key,
  release text not null check (release ~ '^[a-f0-9]{40}$'),
  server_release text not null check (server_release ~ '^[a-f0-9]{40}$'),
  route text not null check (length(route) between 1 and 40),
  kind text not null check (kind in ('initial','reload','back_forward','spa')),
  outcome text not null check (outcome in ('usable','rendered','failed','abandoned','timeout')),
  ms integer not null check (ms between 0 and 120000),
  stages jsonb not null check (jsonb_typeof(stages) = 'object'),
  requests jsonb not null check (jsonb_array_length(requests) <= 12)
);
create index if not exists member_loads_recorded_at on telemetry.member_loads (recorded_at);
revoke all on telemetry.member_loads from public;
alter table telemetry.member_loads enable row level security;
commit;
