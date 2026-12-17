-- PROPOSITION À VALIDER. Ne pas appliquer sur Supabase sans accord explicite.
-- Cette migration ne modifie aucune table existante.
-- Elle crée le rôle cadence_public, sans droit de lecture directe,
-- et deux fonctions qui ne renvoient ni jeton, ni donnée privée.
-- Le Worker public doit utiliser une clé de ce rôle, jamais la clé service_role.

do $role$
begin
  if not exists (select 1 from pg_roles where rolname = 'cadence_public') then
    create role cadence_public nologin noinherit;
  end if;
end
$role$;

create or replace function public.cadence_public_site(site_key text, invite_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  matches integer;
  event public.events%rowtype;
  site jsonb;
  open text[];
  format_name text;
  cover_path text;
  guest jsonb;
  greeting text := '';
  can_reply boolean := false;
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
  if invite_token is not null and 'rsvp' = any(open) then
    select person into guest
    from public.event_seating seating
    cross join lateral jsonb_array_elements(seating.people) person
    where seating.event_id = event.id
      and person->>'id' = (
        select pass->>'guestId'
        from jsonb_array_elements(coalesce(site->'passes', '[]'::jsonb)) pass
        where pass->>'token' = invite_token
          and pass->>'revokedAt' is null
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
    'cover', case when 'cover' = any(open) then jsonb_build_object('image', '', 'fallback', coalesce(cover_path, ''), 'venue', coalesce(event.venue, '')) else null end,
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
set search_path = public
as $function$
declare
  matches integer;
  event public.events%rowtype;
  site jsonb;
  pass jsonb;
  guest jsonb;
  seating public.event_seating%rowtype;
  written integer;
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
  select item into pass
  from jsonb_array_elements(coalesce(site->'passes', '[]'::jsonb)) item
  where item->>'token' = invite_token
  limit 1;
  if pass is null or pass->>'revokedAt' is not null or (pass->>'expiresAt')::timestamptz <= now() then
    return null;
  end if;
  select * into seating from public.event_seating where event_id = event.id;
  if seating is null then
    return null;
  end if;
  select person into guest
  from jsonb_array_elements(seating.people) person
  where person->>'id' = pass->>'guestId'
  limit 1;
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
        )
        from jsonb_array_elements(people) person
      ),
      journal = coalesce(journal, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid(),
        'at', now(),
        'author', 'Invité',
        'entity', pass->>'guestId',
        'kind', 'Présence',
        'message', trim(both from coalesce(guest->>'first', '') || ' ' || coalesce(guest->>'last', ''))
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
grant execute on function public.consume_quota(text, timestamptz, integer) to cadence_public;
