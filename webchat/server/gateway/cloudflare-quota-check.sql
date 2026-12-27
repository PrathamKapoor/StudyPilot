-- Apply cloudflare-quota.sql first in an empty, disposable PostgreSQL database.
-- Run with psql -X -v ON_ERROR_STOP=1 -f cloudflare-quota-check.sql.
-- Run before 23:58:25 UTC. The fixtures model the prior day without changing the clock.

begin isolation level read committed;
set local statement_timeout = '5s';

do $check$
declare
  subject_a constant text := repeat('a', 64);
  subject_b constant text := repeat('b', 64);
  prior constant uuid := 'ca110000-0000-4000-8000-000000000001';
  first_try constant uuid := 'ca110000-0000-4000-8000-000000000002';
  retry constant uuid := 'ca110000-0000-4000-8000-000000000003';
  denied constant uuid := 'ca110000-0000-4000-8000-000000000004';
  utc_now timestamp;
  today date;
  n integer;
begin
  if not pg_try_advisory_xact_lock(916295042) then
    raise exception 'Cloudflare accounting is busy';
  end if;
  lock table studypilot_gateway.cloudflare_usage in share row exclusive mode nowait;
  if exists (select from studypilot_gateway.cloudflare_usage) then
    raise exception 'Run only against an empty, disposable Cloudflare ledger';
  end if;

  utc_now := clock_timestamp() at time zone 'UTC';
  today := utc_now::date;
  if utc_now::time >= time '23:58:25' then
    raise exception 'Rerun after 00:00 UTC to allow the admission checks';
  end if;
  -- Make the session's local date differ from UTC in either half of the day.
  perform set_config('TimeZone', case when utc_now::time < time '12:00'
    then 'Etc/GMT+12' else 'Pacific/Kiritimati' end, true);

  insert into studypilot_gateway.cloudflare_usage (reservation, subject, utc_day, operation, held)
    values (prior, subject_a, today - 1, 'module', 900);
  if studypilot_gateway.reserve_cloudflare(subject_a, first_try, 900, 'module') is distinct from 'ok' then
    raise exception 'Yesterday must not consume today''s subject quota';
  end if;
  if studypilot_gateway.reserve_cloudflare(subject_a, denied, 1, 'module') is distinct from 'limited' then
    raise exception 'An unsettled hold must count toward the subject cap';
  end if;

  perform studypilot_gateway.reconcile_cloudflare(subject_a, prior, 200);
  perform studypilot_gateway.reconcile_cloudflare(subject_b, first_try, 1);
  begin
    perform studypilot_gateway.reconcile_cloudflare(subject_a, first_try, 0);
    raise exception 'Zero settlement should violate the ledger check constraint';
  exception when check_violation then
    null;
  end;
  if not exists (select from studypilot_gateway.cloudflare_usage
    where reservation = first_try and utc_day = today and held = 900 and settled is null) then
    raise exception 'New holds must use the UTC date and survive invalid or wrong-subject settlement';
  end if;
  if not exists (select from studypilot_gateway.cloudflare_usage
    where reservation = prior and utc_day = today - 1 and settled = 200) then
    raise exception 'Late settlement must update the original UTC day';
  end if;

  perform studypilot_gateway.reconcile_cloudflare(subject_a, first_try, 250);
  perform studypilot_gateway.reconcile_cloudflare(subject_a, first_try, 250);
  perform studypilot_gateway.reconcile_cloudflare(subject_a, first_try, 1);
  if (select settled from studypilot_gateway.cloudflare_usage
      where reservation = first_try) is distinct from 250 then
    raise exception 'Settlement replay must preserve the first measurement';
  end if;
  if studypilot_gateway.reserve_cloudflare(subject_a, retry, 650, 'module') is distinct from 'ok' then
    raise exception 'Regeneration must fit alongside the first settlement';
  end if;
  if studypilot_gateway.reserve_cloudflare(subject_a, denied, 1, 'module') is distinct from 'limited' then
    raise exception 'Regeneration must have its own hold';
  end if;

  for n in 16..24 loop
    if studypilot_gateway.reserve_cloudflare(lpad(n::text, 64, '0'),
      ('ca110000-0000-4000-8000-0000000000' || to_hex(n))::uuid, 900, 'chat')
      is distinct from 'ok' then
      raise exception 'Admission below or at the global limit failed for fixture %', n;
    end if;
  end loop;
  if studypilot_gateway.reserve_cloudflare(subject_b, denied, 1, 'chat') is distinct from 'limited' then
    raise exception 'Admission must enforce the global limit across subjects';
  end if;
  if exists (select from studypilot_gateway.cloudflare_usage where reservation = denied) then
    raise exception 'Global rejection must leave no reservation row';
  end if;
  if (select count(*) from studypilot_gateway.cloudflare_usage) <> 12 then
    raise exception 'Expected twelve synthetic rows before rollback';
  end if;
end;
$check$;

rollback;

do $rollback_check$
begin
  if exists (select from studypilot_gateway.cloudflare_usage
    where reservation between 'ca110000-0000-4000-8000-000000000001'
                          and 'ca110000-0000-4000-8000-0000000000ff') then
    raise exception 'Synthetic Cloudflare quota rows survived rollback';
  end if;
  raise notice 'Cloudflare quota fixtures rolled back';
end;
$rollback_check$;
