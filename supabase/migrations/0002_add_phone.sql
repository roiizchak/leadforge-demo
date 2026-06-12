-- gmaps returns business phones even when no email is exposed; keep them.
alter table leads add column if not exists phone text;
