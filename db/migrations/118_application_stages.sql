-- Track each application through recruitment. Rejected applications are kept for
-- 60 days, then the daily erasure run deletes them and their files.
begin;

alter table website.applications
  add column stage text not null default 'new'
    constraint applications_stage_check
    check (stage in ('new', 'reviewing', 'interview', 'offer', 'accepted', 'rejected')),
  add column rejected_at timestamptz;

-- The erasure date must exist exactly when an application is rejected.
alter table website.applications
  add constraint applications_rejected_at_check
  check ((stage = 'rejected') = (rejected_at is not null));

create index applications_rejected_idx on website.applications (rejected_at)
  where rejected_at is not null;

commit;
