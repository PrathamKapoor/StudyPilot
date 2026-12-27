begin;
create schema if not exists studypilot_learner;
revoke all on schema studypilot_learner from public;
create table if not exists studypilot_learner.profile (
  owner text primary key check (owner ~ '^[a-f0-9]{64}$'),
  revision integer not null check (revision > 0),
  profile jsonb not null check (jsonb_typeof(profile) = 'object' and octet_length(profile::text) <= 4000),
  memories jsonb not null check (jsonb_typeof(memories) = 'array' and jsonb_array_length(memories) <= 20 and octet_length(memories::text) <= 23500),
  updated_at timestamptz not null default now()
);
revoke all on studypilot_learner.profile from public;
commit;
