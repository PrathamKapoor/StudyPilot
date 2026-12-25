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

create or replace function studypilot_gateway.reserve(who text, request uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  perform pg_advisory_xact_lock(916295041);
  delete from studypilot_gateway.leases where created_at <= now() - interval '1 day';
  if exists (select from studypilot_gateway.leases where subject = who and request_id = request) then
    return 'duplicate';
  end if;
  if (select count(*) from studypilot_gateway.leases) >= 100 or
     (select count(*) from studypilot_gateway.leases
       where subject = who and created_at > now() - interval '1 minute') >= 6 then
    return 'limited';
  end if;
  if exists (select from studypilot_gateway.leases where subject = who and active and
              created_at > now() - interval '75 seconds') then
    return 'active';
  end if;
  insert into studypilot_gateway.leases(subject, request_id) values (who, request);
  return 'ok';
end;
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
revoke all on function studypilot_gateway.release(text, uuid) from public;
commit;
