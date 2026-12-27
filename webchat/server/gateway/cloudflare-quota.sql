begin;
create schema if not exists studypilot_gateway;
revoke all on schema studypilot_gateway from public;

create table if not exists studypilot_gateway.cloudflare_usage (
  reservation uuid primary key,
  subject text not null check (length(subject) = 64),
  utc_day date not null,
  operation text not null check (operation in ('chat','outline','module','questions')),
  held integer not null check (held between 1 and 9000),
  settled integer check (settled between 1 and 25000)
);
create index if not exists cloudflare_usage_by_day
  on studypilot_gateway.cloudflare_usage(utc_day, subject);
revoke all on table studypilot_gateway.cloudflare_usage from public;

create or replace function studypilot_gateway.reserve_cloudflare(who text, attempt uuid, units integer, kind text)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  wall_time timestamp;
  today date;
  total bigint;
  personal bigint;
begin
  perform pg_advisory_xact_lock(916295042);
  wall_time := clock_timestamp() at time zone 'UTC';
  today := wall_time::date;
  -- Leave enough time for the maximum gateway deadline before the provider's daily reset.
  if wall_time::time >= time '23:58:30' then
    return 'limited';
  end if;
  if units is null or units < 1 or units > 900 then
    return 'limited';
  end if;
  delete from studypilot_gateway.cloudflare_usage where utc_day < today - 7;
  select coalesce(sum(coalesce(settled, held)),0),
         coalesce(sum(coalesce(settled, held)) filter (where subject = who),0)
    into total, personal from studypilot_gateway.cloudflare_usage where utc_day = today;
  if total + units > 9000 or personal + units > 900 then
    return 'limited';
  end if;
  insert into studypilot_gateway.cloudflare_usage(reservation,subject,utc_day,operation,held)
    values (attempt,who,today,kind,units);
  return 'ok';
end;
$$;

create or replace function studypilot_gateway.reconcile_cloudflare(who text, attempt uuid, units integer)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  perform pg_advisory_xact_lock(916295042);
  update studypilot_gateway.cloudflare_usage set settled = units
    where reservation = attempt and subject = who and settled is null;
end;
$$;
revoke all on function studypilot_gateway.reserve_cloudflare(text, uuid, integer, text) from public;
revoke all on function studypilot_gateway.reconcile_cloudflare(text, uuid, integer) from public;
commit;
