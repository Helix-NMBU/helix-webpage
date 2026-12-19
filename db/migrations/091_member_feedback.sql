-- Receipts outlive triage changes and task deletion. Keep no duplicate report text.
begin;
create table if not exists project_management.feedback_receipts (
  member_id uuid not null references identity.members(id) on delete cascade,
  submission_id uuid not null,
  payload_digest bytea not null,
  primary key (member_id, submission_id)
);
revoke all on project_management.feedback_receipts from public;

create or replace function project_management.submit_member_feedback(
  actor uuid, google_subject text, account_email text, submission uuid,
  task_title text, details text, project uuid, milestone uuid
) returns uuid language plpgsql security invoker set search_path = pg_catalog as $$
declare
  fingerprint bytea := sha256(convert_to(jsonb_build_array(task_title, details)::text, 'UTF8'));
  prior bytea;
  destination project_management.projects%rowtype;
begin
  -- Follow mutate's lock order, including the statement-level hierarchy triggers.
  perform pg_advisory_xact_lock(72704, 12);
  perform m.id from identity.members m
    join neon_auth."user" u on u.id=m.auth_user_id
    join neon_auth.account a on a."userId"=u.id and a."providerId"='google' and a."accountId"=m.google_sub
    where m.id=actor and m.google_sub=google_subject and m.email=account_email
      and lower(u.email)=m.email and u."emailVerified" is true and u.banned is not true
    for share of m;
  if not found then raise exception 'feedback_forbidden'; end if;

  select payload_digest into prior from project_management.feedback_receipts
    where member_id=actor and submission_id=submission;
  if found then
    if prior <> fingerprint then raise exception 'feedback_conflict'; end if;
    return submission;
  end if;

  select p.* into destination from project_management.projects p
    join project_management.tasks t on t.project_id=p.id and t.category=p.category and t.season=p.season
    where p.id=project and p.season=project_management.current_season()
      and p.departments=array['Software & Autonomous']::text[]
      and p.category='operations' and p.status not in ('done','cancelled')
      and t.id=milestone and t.kind='milestone' and t.status not in ('done','cancelled')
    for share of p,t;
  if not found then raise exception 'feedback_unavailable'; end if;

  insert into project_management.feedback_receipts(member_id,submission_id,payload_digest)
    values(actor, submission, fingerprint);
  insert into project_management.tasks(id, creator_id, season, title, description, category,
    project_id, milestone_id, status, priority, kind)
    values(gen_random_uuid(), actor, destination.season, task_title, details,
      destination.category, project, milestone, 'backlog', 'normal', 'task');
  return submission;
end;
$$;
revoke all on function project_management.submit_member_feedback(uuid,text,text,uuid,text,text,uuid,uuid) from public;
grant execute on function project_management.submit_member_feedback(uuid,text,text,uuid,text,text,uuid,uuid) to current_user;
commit;
