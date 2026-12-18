-- Proposed for isolated preproduction only. No public-site grants or existing
-- event schema modifications. Owner must be verified by the organizer API.
begin;
create table public.cadence_studio_spaces (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  template jsonb not null check (jsonb_typeof(template) = 'object' and octet_length(template::text) <= 512),
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 240000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
create index cadence_studio_spaces_owner_idx on public.cadence_studio_spaces(owner_id,updated_at desc);
alter table public.cadence_studio_spaces enable row level security;
revoke all on public.cadence_studio_spaces from public, anon, authenticated;
revoke all on public.cadence_studio_spaces from service_role;
grant select,insert,update on public.cadence_studio_spaces to service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname='cadence_public') then
    execute 'revoke all on public.cadence_studio_spaces from cadence_public';
  end if;
end $$;
-- Intentionally no RLS policies and no publication/project-sharing endpoints.
commit;
