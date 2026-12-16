-- Public-link quota. The API calls consume_quota before answering a shared link.
-- 60 requests per address, per link, per hour. Over the limit, the function
-- raises P0001 / quota and the API answers 429. Apply after 0002.

create or replace function public.consume_quota(
  bucket_key text,
  window_start timestamptz,
  max_hits integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_hits integer;
begin
  if bucket_key is null or char_length(bucket_key) < 8 or char_length(bucket_key) > 200
     or max_hits < 1 or max_hits > 10000 or window_start is null then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  insert into public.request_limits as limits (bucket, window_start, hits)
  values (bucket_key, window_start, 1)
  on conflict (bucket, window_start)
  do update set hits = limits.hits + 1
  returning hits into current_hits;
  if current_hits > max_hits then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  return current_hits;
end;
$$;

revoke all on function public.consume_quota(text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.consume_quota(text, timestamptz, integer) to service_role;

comment on table public.request_limits is
  'Public-link quotas. consume_quota increments one bucket per address, link and hour.';
