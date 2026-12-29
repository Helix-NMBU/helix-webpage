-- Rejected applications are kept for 60 days. They must not stop the applicant
-- from applying again in the same season. The index keeps its name so that
-- repeating 005 or 009 does not bring the stricter rule back.
begin;

drop index website.applications_one_per_email_per_season;
create unique index applications_one_per_email_per_season
  on website.applications (lower(email), season)
  where stage <> 'rejected';

commit;
