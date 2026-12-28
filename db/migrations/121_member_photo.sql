-- Google profile photo, refreshed from the verified Google ID token at sign-in.
-- Neon Auth only copies the photo when it creates the login. Safe to run repeatedly.
begin;

alter table identity.members
  add column if not exists photo_url text
  constraint members_photo_url_check check (
    photo_url is null or (photo_url ~ '^https://' and char_length(photo_url) <= 2048)
  );

comment on column identity.members.photo_url is
  'Google profile photo from the latest verified sign-in. Falls back to neon_auth."user".image when null.';

commit;
