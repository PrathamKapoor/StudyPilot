begin;
create schema if not exists studypilot_gateway;
revoke all on schema studypilot_gateway from public;

create table if not exists studypilot_gateway.leases (
  subject text not null check (length(subject) = 64),
  request_id uuid not null,
  created_at timestamptz not null default now(),
  active boolean not null default true,
  primary key (subject, request_id)
);
create index if not exists gateway_lease_created on studypilot_gateway.leases(created_at);
revoke all on table studypilot_gateway.leases from public;

create or replace function studypilot_gateway.reserve_detail(who text, request uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  observed timestamptz;
  global_requests bigint;
  learner_requests bigint;
  first_global timestamptz;
  first_learner timestamptz;
  retry_at timestamptz;
begin
  perform pg_advisory_xact_lock(916295041);
  observed := clock_timestamp();
  delete from studypilot_gateway.leases where created_at <= observed - interval '1 day';
  if exists (select from studypilot_gateway.leases where subject = who and request_id = request) then
    return jsonb_build_object('reason', 'duplicate');
  end if;
  select count(*), min(created_at),
         count(*) filter (where subject = who and created_at > observed - interval '1 minute'),
         min(created_at) filter (where subject = who and created_at > observed - interval '1 minute')
    into global_requests, first_global, learner_requests, first_learner
    from studypilot_gateway.leases;
  if global_requests >= 100 or learner_requests >= 6 then
    retry_at := greatest(case when global_requests >= 100 then first_global + interval '1 day' end,
                         case when learner_requests >= 6 then first_learner + interval '1 minute' end);
    return jsonb_build_object('reason', case when global_requests >= 100 then 'global_limited' else 'learner_limited' end,
                              'retryAfterSeconds', ceil(extract(epoch from retry_at - observed))::integer);
  end if;
  if exists (select from studypilot_gateway.leases where subject = who and active and
              created_at > observed - interval '75 seconds') then
    return jsonb_build_object('reason', 'active');
  end if;
  insert into studypilot_gateway.leases(subject, request_id, created_at) values (who, request, observed);
  return jsonb_build_object('reason', 'ok');
end;
$$;

create or replace function studypilot_gateway.reserve(who text, request uuid)
returns text
language sql
security definer
set search_path = pg_catalog
as $$
  select case reason when 'global_limited' then 'limited' when 'learner_limited' then 'limited' else reason end
  from (select studypilot_gateway.reserve_detail(who, request) ->> 'reason' as reason) admission;
$$;

create or replace function studypilot_gateway.release(who text, request uuid)
returns void
language sql
security definer
set search_path = pg_catalog
as $$
  update studypilot_gateway.leases set active = false where subject = who and request_id = request;
$$;
revoke all on function studypilot_gateway.reserve(text, uuid) from public;
revoke all on function studypilot_gateway.reserve_detail(text, uuid) from public;
revoke all on function studypilot_gateway.release(text, uuid) from public;
commit;
