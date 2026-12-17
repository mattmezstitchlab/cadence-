-- PROPOSITION À VALIDER. Ne pas appliquer sur la base active sans accord explicite.
-- Le Worker cadence-public se connecte directement à PostgreSQL via Cloudflare Hyperdrive;
-- il n'utilise ni PostgREST, ni JWT, ni le secret HS256 historique, ni une clé Supabase.
-- cadence_public est un LOGIN NOINHERIT sans appartenance à d'autres rôles; son mot de
-- passe est défini séparément, puis conservé uniquement dans la configuration Hyperdrive.
-- Le rôle reçoit USAGE sur public et EXECUTE sur les trois fonctions listées en fin de
-- migration. Il ne possède aucun objet et n'a pas de droits directs sur les tables.
-- Cette migration efface tout mot de passe préexistant; la nouvelle valeur est définie
-- séparément, jamais incluse ici. Les clés de signature ECC Supabase restent inchangées.
-- Ne jamais installer de service_role ou de clé API dans cadence-public.
-- Hyperdrive vise le direct endpoint Supabase; ne pas intercaler Supavisor/transaction pooler.
-- Cette base Cadence étant dédiée, la migration retire TEMPORARY de PUBLIC au niveau DB
-- (qui l'accorde actuellement à cadence_public, anon, authenticated et service_role),
-- puis accorde CONNECT explicitement à cadence_public. Vérifier cet impact avant application.
-- SECURITY DEFINER reste propriété du rôle de migration; cadence_public n'obtient que
-- EXECUTE sur cadence_public_site, cadence_public_rsvp et cadence_public_consume_quota.
-- Les jetons RSVP sont stockés sous forme d'empreintes SHA-256. La couverture publique
-- est une copie distincte; le bucket privé cadence-files ne s'ouvre pas à ce rôle.

create schema if not exists extensions;
do $crypto$
begin
  if not exists (select 1 from pg_extension where extname = 'pgcrypto') then
    create extension pgcrypto with schema extensions;
  elsif not exists (
    select 1
    from pg_extension extension
    join pg_namespace namespace on namespace.oid = extension.extnamespace
    where extension.extname = 'pgcrypto' and namespace.nspname = 'extensions'
  ) then
    raise exception 'pgcrypto doit rester dans le schema extensions';
  end if;
end
$crypto$;

do $role$
declare
  public_role oid;
  authenticator_role oid;
begin
  if not exists (select 1 from pg_roles where rolname = 'cadence_public') then
    create role cadence_public login noinherit nobypassrls;
  end if;

  -- Hyperdrive authenticates directly as this restricted database role.
  alter role cadence_public
    with login password null nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
  alter role cadence_public reset all;

  select oid into public_role from pg_roles where rolname = 'cadence_public';
  select oid into authenticator_role from pg_roles where rolname = 'authenticator';

  -- Clean up the abandoned PostgREST/JWT proposal if it was tried in a staging DB.
  if authenticator_role is not null and exists (
    select 1 from pg_auth_members where roleid = public_role and member = authenticator_role
  ) then
    execute 'revoke cadence_public from authenticator';
  end if;

  if exists (
    select 1 from pg_auth_members where member = public_role or roleid = public_role
  ) then
    raise exception 'cadence_public must not have role memberships';
  end if;
  if exists (
    select 1 from pg_shdepend
    where refclassid = 'pg_authid'::regclass and refobjid = public_role and deptype = 'o'
  ) then
    raise exception 'cadence_public must not own database objects';
  end if;
  if exists (
    select 1
    from pg_default_acl defaults
    cross join lateral aclexplode(defaults.defaclacl) privilege
    where privilege.grantee = public_role
  ) then
    raise exception 'cadence_public has unexpected default privileges; inspect and remove them before migration';
  end if;
end
$role$;

do $database_acl$
begin
  -- The inspected project grants CONNECT and TEMPORARY to PUBLIC. Hyperdrive needs
  -- CONNECT; this least-privilege login does not need to create temporary tables.
  execute format('revoke all on database %I from cadence_public', current_database());
  execute format('revoke temporary on database %I from public', current_database());
  execute format('grant connect on database %I to cadence_public', current_database());
end
$database_acl$;

-- Fail closed on pre-existing duplicate active links and enforce one event per link.
create unique index if not exists events_public_site_key_unique
  on public.events (lower(providers #>> '{book,site,key}'))
  where providers #>> '{book,site,access}' = 'link'
    and providers #>> '{book,site,key}' ~* '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$';

create table if not exists public.event_public_covers (
  event_id text primary key references public.events (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes bytea not null check (octet_length(bytes) between 1 and 1500000),
  published_at timestamptz not null default now()
);

alter table public.event_public_covers enable row level security;
revoke all on public.event_public_covers from public, anon, authenticated, cadence_public;

do $service$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.event_public_covers to service_role;
  end if;
end
$service$;

create or replace function public.cadence_public_site(site_key text, invite_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  matches integer;
  event public.events%rowtype;
  site jsonb;
  open text[];
  format_name text;
  cover_path text;
  cover_mime text;
  cover_image text := '';
  guest jsonb;
  greeting text := '';
  can_reply boolean := false;
  digest text;
begin
  if site_key is null or site_key !~ '^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$' then
    return null;
  end if;
  select count(*) into matches
  from public.events
  where lower(providers #>> '{book,site,key}') = lower(site_key)
    and providers #>> '{book,site,access}' = 'link';
  if matches <> 1 then
    return null;
  end if;
  select * into event
  from public.events
  where lower(providers #>> '{book,site,key}') = lower(site_key)
    and providers #>> '{book,site,access}' = 'link';
  site := event.providers #> '{book,site}';
  select coalesce(array_agg(section->>'id'), array[]::text[]) into open
  from jsonb_array_elements(coalesce(site->'sections', '[]'::jsonb)) section
  where section->>'visible' = 'true';
  select name, case when cover like '/images/%' then cover else '' end
    into format_name, cover_path
  from public.event_formats
  where id = event.format_id;
  if 'cover' = any(open) then
    select mime, replace(encode(bytes, 'base64'), E'\n', '')
      into cover_mime, cover_image
    from public.event_public_covers
    where event_id = event.id;
    if cover_image is not null and cover_mime in ('image/jpeg', 'image/png', 'image/webp') then
      cover_image := 'data:' || cover_mime || ';base64,' || cover_image;
    else
      cover_image := '';
    end if;
  end if;
  if invite_token is not null and invite_token ~ '^[A-Za-z0-9_-]{43}$' and 'rsvp' = any(open) then
    digest := encode(extensions.digest(convert_to(invite_token, 'UTF8'), 'sha256'::text), 'hex');
    select person into guest
    from public.event_seating seating
    cross join lateral jsonb_array_elements(seating.people) person
    where seating.event_id = event.id
      and person->>'id' = (
        select pass->>'guestId'
        from jsonb_array_elements(coalesce(site->'passes', '[]'::jsonb)) pass
        where pass->>'token' = digest
          and coalesce(pass->>'revokedAt', '') = ''
          and case
            when pass->>'expiresAt' is not null
              and btrim(pass->>'expiresAt') <> ''
              and pg_catalog.pg_input_is_valid(pass->>'expiresAt', 'timestamp with time zone')
            then pg_catalog.isfinite((pass->>'expiresAt')::timestamptz)
              and (pass->>'expiresAt')::timestamptz > clock_timestamp()
            else false
          end
        limit 1
      )
    limit 1;
    if guest is not null then
      can_reply := true;
      greeting := guest->>'first';
    end if;
  end if;
  return jsonb_build_object(
    'title', event.title,
    'date', event.date,
    'format', coalesce(format_name, ''),
    'tone', site->>'tone',
    'titleFont', site->>'titleFont',
    'sections', to_jsonb(open),
    'cover', case when 'cover' = any(open) then jsonb_build_object('image', cover_image, 'fallback', coalesce(cover_path, ''), 'venue', coalesce(event.venue, '')) else null end,
    'story', case when 'story' = any(open) then coalesce(site->>'story', '') else '' end,
    'program', case when 'program' = any(open) then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', moment->>'name',
        'day', (moment->>'day')::int,
        'start', lpad(((moment->>'start')::int / 60)::text, 2, '0') || ':' || lpad(((moment->>'start')::int % 60)::text, 2, '0'),
        'end', lpad(((moment->>'end')::int / 60)::text, 2, '0') || ':' || lpad(((moment->>'end')::int % 60)::text, 2, '0'),
        'place', coalesce(moment->>'place', '')
      ) order by (moment->>'day')::int, (moment->>'start')::int), '[]'::jsonb)
      from jsonb_array_elements(coalesce(event.moments, '[]'::jsonb)) moment
      where moment->>'public' = 'true'
    ) else '[]'::jsonb end,
    'places', case when 'places' = any(open) then jsonb_build_object(
      'venue', coalesce(event.venue, ''),
      'address', coalesce(event.providers #>> '{book,address}', ''),
      'routes', coalesce(event.providers #>> '{book,routes}', ''),
      'parking', coalesce(event.providers #>> '{book,parking}', '')
    ) else null end,
    'practical', case when 'practical' = any(open) then coalesce(site->>'practical', '') else '' end,
    'stay', case when 'stay' = any(open) then coalesce(site->>'stay', '') else '' end,
    'gallery', '[]'::jsonb,
    'team', case when 'team' = any(open) then (
      select coalesce(jsonb_agg(jsonb_build_object('name', provider->>'name', 'role', coalesce(provider->>'role', ''))), '[]'::jsonb)
      from jsonb_array_elements(coalesce(event.providers->'items', '[]'::jsonb)) provider
      where provider->>'directory' = 'true' and coalesce(provider->>'name', '') <> ''
    ) else '[]'::jsonb end,
    'music', case when 'music' = any(open) then (
      select coalesce(jsonb_agg(jsonb_build_object('title', song->>'title', 'artist', song->>'artist')), '[]'::jsonb)
      from public.event_playlists playlist
      cross join lateral jsonb_array_elements(coalesce(playlist.songs, '[]'::jsonb)) song
      where playlist.event_id = event.id and coalesce(song->>'title', '') <> '' and coalesce(song->>'artist', '') <> ''
    ) else '[]'::jsonb end,
    'links', case when 'links' = any(open) then coalesce(site->'links', '[]'::jsonb) else '[]'::jsonb end,
    'pot', case when 'links' = any(open) then coalesce(site->>'pot', '') else '' end,
    'rsvp', can_reply,
    'greeting', greeting
  );
end;
$function$;

create or replace function public.cadence_public_rsvp(site_key text, invite_token text, answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  matches integer;
  event public.events%rowtype;
  site jsonb;
  pass jsonb;
  guest jsonb;
  seating public.event_seating%rowtype;
  written integer;
  digest text;
  expires_at timestamptz;
begin
  if answer is null or answer not in ('confirmed', 'declined') then
    return null;
  end if;
  if site_key is null or invite_token is null
     or site_key !~ '^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'
     or invite_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;
  select count(*) into matches
  from public.events
  where lower(providers #>> '{book,site,key}') = lower(site_key)
    and providers #>> '{book,site,access}' = 'link';
  if matches <> 1 then
    return null;
  end if;
  select * into event
  from public.events
  where lower(providers #>> '{book,site,key}') = lower(site_key)
    and providers #>> '{book,site,access}' = 'link'
  for update;
  if not found then
    return null;
  end if;
  site := event.providers #> '{book,site}';
  if not exists (
    select 1 from jsonb_array_elements(coalesce(site->'sections', '[]'::jsonb)) section
    where section->>'id' = 'rsvp' and section->>'visible' = 'true'
  ) then
    return null;
  end if;
  digest := encode(extensions.digest(convert_to(invite_token, 'UTF8'), 'sha256'::text), 'hex');
  select item into pass
  from jsonb_array_elements(coalesce(site->'passes', '[]'::jsonb)) item
  where item->>'token' = digest
  limit 1;
  if pass is null or coalesce(pass->>'revokedAt', '') <> '' then
    return null;
  end if;
  if pass->>'expiresAt' is null or btrim(pass->>'expiresAt') = '' then
    return null;
  end if;
  if not pg_catalog.pg_input_is_valid(pass->>'expiresAt', 'timestamp with time zone') then
    return null;
  end if;
  expires_at := (pass->>'expiresAt')::timestamptz;
  if not pg_catalog.isfinite(expires_at) or expires_at <= clock_timestamp() then
    return null;
  end if;
  select * into seating from public.event_seating where event_id = event.id;
  if seating is null then
    return null;
  end if;
  if (
    select count(*)
    from jsonb_array_elements(seating.people) person
    where person->>'id' = pass->>'guestId'
  ) <> 1 then
    return null;
  end if;
  select person into guest
  from jsonb_array_elements(seating.people) person
  where person->>'id' = pass->>'guestId';
  if guest is null then
    return null;
  end if;
  if guest->>'status' = answer then
    return '{"ok":true}'::jsonb;
  end if;
  update public.event_seating
  set people = (
        select jsonb_agg(
          case
            when person->>'id' = pass->>'guestId'
              then person || jsonb_build_object('status', answer, 'reply', to_char(now(), 'YYYY-MM-DD'))
            else person
          end
          order by ordinality
        )
        from jsonb_array_elements(people) with ordinality as listed(person, ordinality)
      ),
      journal = coalesce(journal, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid(),
        'at', now(),
        'author', 'Invité',
        'entity', pass->>'guestId',
        'kind', 'Présence',
        'message', btrim(coalesce(guest->>'first', '') || ' ' || coalesce(guest->>'last', ''))
          || ' : ' || case when answer = 'confirmed' then 'Accepté' else 'Refusé' end
      )),
      revision = revision + 1
  where event_id = event.id
    and revision = seating.revision;
  get diagnostics written = row_count;
  if written <> 1 then
    raise exception 'conflict' using errcode = '40001';
  end if;
  return '{"ok":true}'::jsonb;
end;
$function$;

revoke all on function public.cadence_public_site(text, text) from public, anon, authenticated;
revoke all on function public.cadence_public_rsvp(text, text, text) from public, anon, authenticated;

-- Le paramètre window_start porte le même nom que la colonne. Le SQL dynamique
-- évite le conflit plpgsql et permet un search_path vide, sans changer l'appel.
revoke all on function public.consume_quota(text, timestamptz, integer) from public, anon, authenticated;

create or replace function public.consume_quota(
  bucket_key text,
  window_start timestamptz,
  max_hits integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $quota$
declare
  current_hits integer;
begin
  if bucket_key is null or char_length(bucket_key) < 8 or char_length(bucket_key) > 200
     or max_hits < 1 or max_hits > 10000 or window_start is null then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  execute
    'insert into public.request_limits as limits (bucket, window_start, hits)
     values ($1, $2, 1)
     on conflict (bucket, window_start)
     do update set hits = limits.hits + 1
     returning hits'
    into current_hits
    using bucket_key, window_start;
  if current_hits > max_hits then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  return current_hits;
end;
$quota$;

-- The invited Worker cannot choose a bucket, window or limit. PostgreSQL pins the
-- accepted scopes, per-hour window and limits (60 reads / 8 RSVP writes).
create or replace function public.cadence_public_consume_quota(
  scope_key text,
  site_key text,
  client_address inet
)
returns integer
language plpgsql
security definer
set search_path = ''
as $public_quota$
declare
  max_hits integer;
  bucket_key text;
  window_start timestamptz;
  current_hits integer;
begin
  if scope_key is null or scope_key not in ('site-read', 'site-write') then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  if site_key is null
     or (site_key <> 'invalid' and site_key !~* '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$') then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  if client_address is null
     or (family(client_address) = 4 and masklen(client_address) <> 32)
     or (family(client_address) = 6 and masklen(client_address) <> 128) then
    raise exception 'quota' using errcode = 'P0001';
  end if;

  max_hits := case scope_key when 'site-read' then 60 else 8 end;
  bucket_key := scope_key || ':' ||
    case when site_key = 'invalid' then 'invalid' else lower(site_key) end || ':' ||
    host(client_address);
  window_start := date_trunc('hour', clock_timestamp() at time zone 'UTC') at time zone 'UTC';

  execute
    'insert into public.request_limits as limits (bucket, window_start, hits)
     values ($1, $2, 1)
     on conflict (bucket, window_start)
     do update set hits = limits.hits + 1
     returning hits'
    into current_hits
    using bucket_key, window_start;
  if current_hits > max_hits then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  return current_hits;
end;
$public_quota$;

revoke all on function public.cadence_public_consume_quota(text, text, inet) from public, anon, authenticated;

-- Remove pre-existing direct ACLs for this role in every application schema.
-- PUBLIC or inherited access cannot be revoked from this role alone, so the audit
-- below fails closed if any such effective privilege remains.
do $direct_acl$
declare
  application_schema record;
begin
  for application_schema in
    select nspname from pg_namespace
    where nspname <> 'information_schema' and left(nspname, 3) <> 'pg_'
  loop
    execute format('revoke all on schema %I from cadence_public', application_schema.nspname);
    execute format('revoke all on all tables in schema %I from cadence_public', application_schema.nspname);
    execute format('revoke all on all sequences in schema %I from cadence_public', application_schema.nspname);
    execute format('revoke execute on all functions in schema %I from cadence_public', application_schema.nspname);
  end loop;
end
$direct_acl$;

-- Regrant exactly the interface the public Worker needs.
grant usage on schema public to cadence_public;
grant execute on function public.cadence_public_site(text, text) to cadence_public;
grant execute on function public.cadence_public_rsvp(text, text, text) to cadence_public;
grant execute on function public.cadence_public_consume_quota(text, text, inet) to cadence_public;

do $effective_acl$
declare
  public_role oid;
  role_flags record;
begin
  select * into role_flags from pg_roles where rolname = 'cadence_public';
  public_role := role_flags.oid;

  if public_role is null then
    raise exception 'cadence_public role audit failed';
  end if;
  if not role_flags.rolcanlogin or role_flags.rolinherit or role_flags.rolsuper
     or role_flags.rolcreatedb or role_flags.rolcreaterole or role_flags.rolreplication
     or role_flags.rolbypassrls or role_flags.rolconfig is not null
     or exists (select 1 from pg_db_role_setting where setrole = public_role) then
    raise exception 'cadence_public role attributes/settings are not least-privilege';
  end if;
  if exists (
    select 1 from pg_auth_members where member = public_role or roleid = public_role
  ) then
    raise exception 'cadence_public must not have role memberships';
  end if;
  if not has_database_privilege('cadence_public', current_database(), 'CONNECT')
     or has_database_privilege('cadence_public', current_database(), 'CREATE')
     or has_database_privilege('cadence_public', current_database(), 'TEMPORARY') then
    raise exception 'cadence_public database ACL must be CONNECT only (no CREATE or TEMPORARY)';
  end if;
  if exists (
    select 1 from pg_shdepend
    where refclassid = 'pg_authid'::regclass and refobjid = public_role and deptype = 'o'
  ) then
    raise exception 'cadence_public unexpectedly owns database objects';
  end if;
  if exists (
    select 1
    from pg_default_acl defaults
    cross join lateral aclexplode(defaults.defaclacl) privilege
    where privilege.grantee = public_role
  ) then
    raise exception 'cadence_public still has default privileges';
  end if;

  if has_schema_privilege('cadence_public', 'public', 'CREATE') then
    raise exception 'cadence_public must not CREATE in public';
  end if;
  if exists (
    select 1 from pg_namespace schema
    where schema.nspname not in ('public', 'pg_catalog', 'information_schema')
      and left(schema.nspname, 3) <> 'pg_'
      and has_schema_privilege('cadence_public', schema.oid, 'USAGE')
  ) then
    raise exception 'cadence_public has unexpected schema USAGE (including PUBLIC/inherited grants)';
  end if;
  if exists (
    select 1
    from pg_class relation
    join pg_namespace schema on schema.oid = relation.relnamespace
    where schema.nspname not in ('pg_catalog', 'information_schema')
      and left(schema.nspname, 3) <> 'pg_'
      and relation.relkind in ('r', 'p', 'v', 'm', 'f')
      and (
        has_table_privilege('cadence_public', relation.oid, 'SELECT')
        or has_table_privilege('cadence_public', relation.oid, 'INSERT')
        or has_table_privilege('cadence_public', relation.oid, 'UPDATE')
        or has_table_privilege('cadence_public', relation.oid, 'DELETE')
        or has_table_privilege('cadence_public', relation.oid, 'TRUNCATE')
        or has_table_privilege('cadence_public', relation.oid, 'REFERENCES')
        or has_table_privilege('cadence_public', relation.oid, 'TRIGGER')
        or has_table_privilege('cadence_public', relation.oid, 'MAINTAIN')
      )
  ) then
    raise exception 'cadence_public has unexpected effective table privileges (PUBLIC/inherited/direct)';
  end if;
  if exists (
    select 1
    from pg_class relation
    join pg_namespace schema on schema.oid = relation.relnamespace
    where schema.nspname not in ('pg_catalog', 'information_schema')
      and left(schema.nspname, 3) <> 'pg_'
      and relation.relkind = 'S'
      and (
        has_sequence_privilege('cadence_public', relation.oid, 'USAGE')
        or has_sequence_privilege('cadence_public', relation.oid, 'SELECT')
        or has_sequence_privilege('cadence_public', relation.oid, 'UPDATE')
      )
  ) then
    raise exception 'cadence_public has unexpected effective sequence privileges';
  end if;
  if exists (
    select 1
    from pg_proc function_row
    join pg_namespace schema on schema.oid = function_row.pronamespace
    where schema.nspname = 'public'
      and function_row.oid not in (
        'public.cadence_public_site(text,text)'::regprocedure,
        'public.cadence_public_rsvp(text,text,text)'::regprocedure,
        'public.cadence_public_consume_quota(text,text,inet)'::regprocedure
      )
      and has_function_privilege('cadence_public', function_row.oid, 'EXECUTE')
  ) then
    raise exception 'cadence_public can EXECUTE an unapproved public function (PUBLIC/inherited/direct grant)';
  end if;
  if not has_function_privilege('cadence_public', 'public.cadence_public_site(text,text)', 'EXECUTE')
     or not has_function_privilege('cadence_public', 'public.cadence_public_rsvp(text,text,text)', 'EXECUTE')
     or not has_function_privilege('cadence_public', 'public.cadence_public_consume_quota(text,text,inet)', 'EXECUTE')
     or has_function_privilege('cadence_public', 'public.consume_quota(text,timestamp with time zone,integer)', 'EXECUTE') then
    raise exception 'cadence_public must have only the approved, bounded EXECUTE grants';
  end if;
  if has_function_privilege('anon', 'public.cadence_public_site(text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.cadence_public_rsvp(text,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.cadence_public_consume_quota(text,text,inet)', 'EXECUTE')
     or has_function_privilege('anon', 'public.consume_quota(text,timestamp with time zone,integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.cadence_public_site(text,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.cadence_public_rsvp(text,text,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.cadence_public_consume_quota(text,text,inet)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.consume_quota(text,timestamp with time zone,integer)', 'EXECUTE') then
    raise exception 'public-site and quota functions must not be executable by anon/authenticated';
  end if;
  if has_function_privilege('service_role', 'public.cadence_public_consume_quota(text,text,inet)', 'EXECUTE') then
    raise exception 'service_role must not receive the cadence-public quota function';
  end if;
end
$effective_acl$;
