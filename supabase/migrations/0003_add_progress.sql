-- Live per-phase progress counts for the run UI.
alter table jobs add column if not exists progress jsonb not null default
  '{"total":0,"scraped":0,"enriched":0,"personalized":0}'::jsonb;
