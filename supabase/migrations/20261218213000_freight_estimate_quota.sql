begin;

-- Do not store customer addresses, IDs or estimates in the quota table.
create table private.freight_estimate_quota (
  singleton boolean primary key check (singleton),
  usage_day date not null,
  attempts integer not null check (attempts >= 0),
  last_request timestamptz not null
);
alter table private.freight_estimate_quota enable row level security;
revoke all on private.freight_estimate_quota from public, anon, authenticated;
insert into private.freight_estimate_quota values (true, date '1970-01-01', 0, timestamptz '1970-01-01 UTC');

create function public.reserve_freight_estimate()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  called_at timestamptz := clock_timestamp();
  usage_date date := (called_at at time zone 'UTC')::date;
begin
  update private.freight_estimate_quota q
     set usage_day = usage_date,
         attempts = case when q.usage_day = usage_date then q.attempts + 1 else 1 end,
         last_request = called_at
   where q.singleton and (q.usage_day <> usage_date or q.attempts < 400)
     and q.last_request <= called_at - interval '1 second';
  return found;
end;
$$;
revoke all on function public.reserve_freight_estimate() from public, anon, authenticated;
grant execute on function public.reserve_freight_estimate() to service_role;

commit;
