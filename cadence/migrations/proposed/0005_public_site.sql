-- PROPOSITION À VALIDER. Ne pas appliquer sur la base active sans accord explicite.
-- Le rôle cadence_public n'a aucun droit de table. PostgREST ne peut l'incarner
-- que si authenticator en est membre et que le JWT porte role=cadence_public.
-- Les clés sb_secret_ et sb_publishable_ ne peuvent pas viser ce rôle.
-- L'identifiant serveur est un JWT HS256 { "role": "cadence_public", "iss": "supabase" },
-- signé avec le secret JWT du projet, jamais avec la clé service_role.
-- Rotation : émettre un nouveau JWT et remplacer le secret Worker SUPABASE_PUBLIC_KEY.
-- Coupure immédiate : revoke cadence_public from authenticator.
-- Ne pas régénérer le secret JWT du projet : les sessions des comptes seraient invalidées.
-- Les fonctions restent propriété du rôle de migration (postgres), SECURITY DEFINER,
-- search_path vide. Ne pas les donner à cadence_public.
-- Les jetons RSVP sont des empreintes SHA-256. La couverture publiée est une copie
-- distincte : le bucket privé cadence-files n'est ni ouvert ni lisible par ce rôle.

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
begin
  if not exists (select 1 from pg_roles where rolname = 'cadence_public') then
    create role cadence_public nologin noinherit nobypassrls;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    grant cadence_public to authenticator;
  end if;
end
$role$;

create table if not exists public.event_public_covers (
  event_id text primary key references public.events (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes bytea not null check (octet_length(bytes) between 1 and 1500000),
  published_at timestamptz not null default now()
);

alter table public.event_public_covers enable row level security;
revoke all on public.event_public_covers from public, anon, authenticated, cadence_public;
revoke all on all tables in schema public from cadence_public;
revoke all on all sequences in schema public from cadence_public;

do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'revoke all on schema storage from cadence_public';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.event_public_covers to service_role;
  end if;
end
$storage$;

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
  where providers #>> '{book,site,key}' = site_key
    and providers #>> '{book,site,access}' = 'link';
  if matches <> 1 then
    return null;
  end if;
  select * into event
  from public.events
  where providers #>> '{book,site,key}' = site_key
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
          and pass->>'expiresAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
          and (pass->>'expiresAt')::timestamptz > now()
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
begin
  if answer not in ('confirmed', 'declined') then
    return null;
  end if;
  if site_key is null or invite_token is null
     or site_key !~ '^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'
     or invite_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;
  select count(*) into matches
  from public.events
  where providers #>> '{book,site,key}' = site_key
    and providers #>> '{book,site,access}' = 'link';
  if matches <> 1 then
    return null;
  end if;
  select * into event
  from public.events
  where providers #>> '{book,site,key}' = site_key
    and providers #>> '{book,site,access}' = 'link';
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
  if pass is null
     or coalesce(pass->>'revokedAt', '') <> ''
     or pass->>'expiresAt' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
     or (pass->>'expiresAt')::timestamptz <= now() then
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
grant execute on function public.cadence_public_site(text, text) to cadence_public;
grant execute on function public.cadence_public_rsvp(text, text, text) to cadence_public;
grant usage on schema public to cadence_public;

-- Le paramètre window_start porte le même nom que la colonne. Le SQL dynamique
-- évite le conflit plpgsql et permet un search_path vide, sans changer l'appel.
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

grant execute on function public.consume_quota(text, timestamptz, integer) to cadence_public;
