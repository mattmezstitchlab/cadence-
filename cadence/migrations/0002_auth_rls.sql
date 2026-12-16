-- Auth and row-level security prepared for the dedicated Cadence project.
-- The running API still uses the service role, which bypasses these policies.
-- Do not put that key in the browser. Do not grant the anon key direct table access.
-- Login, signup and recovery are not wired in the application yet: they need
-- the new project's URL, anon key and email provider before they can be tested.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.events
  add constraint events_owner_fk
  foreign key (owner_id) references auth.users (id) on delete cascade;

create index events_owner_idx on public.events (owner_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke all on function public.handle_new_user() from public, anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

alter table public.event_formats enable row level security;
alter table public.expense_defaults enable row level security;
alter table public.events enable row level security;
alter table public.event_seating enable row level security;
alter table public.event_guests enable row level security;
alter table public.event_access enable row level security;
alter table public.event_playlists enable row level security;
alter table public.profiles enable row level security;

-- No policy is granted to anon or authenticated. The deny-all default stays
-- until the API stops using the service role and each query is scoped to auth.uid().

create table public.request_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (bucket, window_start)
);

comment on table public.request_limits is
  'Reserved for public-link rate limits. No API writes this table yet, so no limit is active.';

alter table public.request_limits enable row level security;
