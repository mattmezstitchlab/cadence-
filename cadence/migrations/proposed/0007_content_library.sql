-- Proposed for isolated preproduction only. No public-site grants.
begin;
create table public.cadence_content_library (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  source text not null check(source in ('services','products','projects','media','resources','events','people','places','organizations','needs','documents')),
  title text not null check(char_length(btrim(title)) between 1 and 120),
  body text not null default '' check(char_length(body)<=1000),
  archived boolean not null default false,
  revision integer not null default 1 check(revision>0),
  updated_at timestamptz not null default now()
);
create index cadence_content_owner_source_idx on public.cadence_content_library(owner_id,source,updated_at desc,id);
alter table public.cadence_content_library enable row level security;
revoke all on public.cadence_content_library from public, anon, authenticated, service_role;
grant select,insert,update on public.cadence_content_library to service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname='cadence_public') then
    execute 'revoke all on public.cadence_content_library from cadence_public';
  end if;
end $$;
-- No DELETE grant: archived items retain stable references. Owner deletion
-- cascades. No public read or authenticated direct table policy.
commit;
