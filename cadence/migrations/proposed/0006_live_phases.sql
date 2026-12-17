-- CADENCE — temporalités du mini-site.
-- PROPOSITION UNIQUEMENT. NE PAS APPLIQUER sur le projet Supabase actif
-- sans validation explicite. Aucun nouveau droit, aucune table, aucun rôle.
-- CREATE OR REPLACE conserve les GRANT déjà posés sur cadence_public_site.
-- Tant que ce fichier n'est pas appliqué, le Worker public continue de
-- renvoyer la projection Avant. L'éditeur et l'API organisateur, eux,
-- calculent Avant / Jour J / Après.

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
  source jsonb;
  open text[];
  format_name text;
  cover_path text;
  cover_mime text;
  cover_image text := '';
  guest jsonb;
  seating public.event_seating%rowtype;
  greeting text := '';
  can_reply boolean := false;
  digest text;
  live_mode text;
  zone text;
  phase text;
  today text;
  seat jsonb := null;
  places integer := 0;
  table_name text := '';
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
  live_mode := coalesce(site->>'live', 'auto');
  zone := case
    when site->>'timezone' in (
      'Europe/Paris', 'Europe/Brussels', 'Europe/Zurich', 'Europe/London', 'Europe/Lisbon', 'Europe/Madrid',
      'America/Martinique', 'America/Guadeloupe', 'America/Cayenne', 'America/Montreal',
      'Pacific/Tahiti', 'Indian/Reunion', 'Pacific/Noumea'
    ) then site->>'timezone'
    else 'Europe/Paris'
  end;
  if live_mode in ('before', 'day', 'after') then
    phase := live_mode;
  else
    today := to_char(clock_timestamp() at time zone zone, 'YYYY-MM-DD');
    if event.date::text > today then
      phase := 'before';
    elsif event.date::text < today then
      phase := 'after';
    else
      phase := 'day';
    end if;
  end if;
  source := case phase
    when 'day' then coalesce(site #> '{phases,day}', '[
      {"id":"clock","visible":true},{"id":"now","visible":true},{"id":"program","visible":true},
      {"id":"flash","visible":true},{"id":"seat","visible":true},{"id":"places","visible":true},
      {"id":"music","visible":true},{"id":"useful","visible":true}
    ]'::jsonb)
    when 'after' then coalesce(site #> '{phases,after}', '[
      {"id":"thanks","visible":true},{"id":"memories","visible":true},{"id":"album","visible":true},
      {"id":"videos","visible":true},{"id":"playlist","visible":true},{"id":"guestbook","visible":false}
    ]'::jsonb)
    else coalesce(site->'sections', '[]'::jsonb)
  end;
  select coalesce(array_agg(section->>'id'), array[]::text[]) into open
  from jsonb_array_elements(coalesce(source, '[]'::jsonb)) section
  where section->>'visible' = 'true'
    and section->>'id' <> 'guestbook';
  select name, case when cover like '/images/%' then cover else '' end
    into format_name, cover_path
  from public.event_formats
  where id = event.format_id;
  if site->>'coverPublished' = 'true' and coalesce(site->>'cover', '') <> '' then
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
  if invite_token is not null and invite_token ~ '^[A-Za-z0-9_-]{43}$' then
    digest := encode(extensions.digest(convert_to(invite_token, 'UTF8'), 'sha256'::text), 'hex');
    select person into guest
    from public.event_seating listed
    cross join lateral jsonb_array_elements(listed.people) person
    where listed.event_id = event.id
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
    if guest is not null and (
      select count(*)
      from public.event_seating listed
      cross join lateral jsonb_array_elements(listed.people) person
      where listed.event_id = event.id and person->>'id' = guest->>'id'
    ) = 1 then
      if 'rsvp' = any(open) then
        can_reply := true;
        greeting := guest->>'first';
      end if;
      if 'seat' = any(open) then
        select * into seating from public.event_seating where event_id = event.id;
        select tbl->>'name' into table_name
        from jsonb_array_elements(coalesce(seating.tables, '[]'::jsonb)) tbl
        where tbl->>'id' = guest->>'table'
        limit 1;
        places := case
          when guest->>'status' = 'declined' then 0
          else 1 + greatest(coalesce((guest->>'extra')::int, 0), 0)
        end;
        seat := jsonb_build_object('table', coalesce(table_name, ''), 'places', places);
      end if;
    end if;
  end if;
  return jsonb_build_object(
    'title', event.title,
    'date', event.date,
    'format', coalesce(format_name, ''),
    'tone', site->>'tone',
    'titleFont', site->>'titleFont',
    'phase', phase,
    'timezone', zone,
    'sections', to_jsonb(open),
    'cover', case when 'cover' = any(open) then jsonb_build_object(
      'image', cover_image,
      'fallback', case when cover_image = '' then coalesce(cover_path, '') else '' end,
      'venue', coalesce(event.venue, '')
    ) else null end,
    'banner', case when phase = 'before' then '' else case when cover_image <> '' then cover_image else coalesce(cover_path, '') end end,
    'story', case when 'story' = any(open) then coalesce(site->>'story', '') else '' end,
    'program', case when 'program' = any(open) or 'now' = any(open) then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', moment->>'name',
        'day', (moment->>'day')::int,
        'start', lpad(((moment->>'start')::int / 60)::text, 2, '0') || ':' || lpad(((moment->>'start')::int % 60)::text, 2, '0'),
        'end', lpad(((moment->>'end')::int / 60)::text, 2, '0') || ':' || lpad(((moment->>'end')::int % 60)::text, 2, '0'),
        'place', coalesce(moment->>'place', '')
      ) order by (moment->>'day')::int, (moment->>'start')::int), '[]'::jsonb)
      from jsonb_array_elements(coalesce(event.moments, '[]'::jsonb)) moment
      where moment->>'public' = 'true' and coalesce(moment->>'name', '') <> ''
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
    'music', case when 'music' = any(open) or 'playlist' = any(open) then (
      select coalesce(jsonb_agg(jsonb_build_object('title', song->>'title', 'artist', song->>'artist')), '[]'::jsonb)
      from public.event_playlists playlist
      cross join lateral jsonb_array_elements(coalesce(playlist.songs, '[]'::jsonb)) song
      where playlist.event_id = event.id and coalesce(song->>'title', '') <> '' and coalesce(song->>'artist', '') <> ''
    ) else '[]'::jsonb end,
    'links', case when 'links' = any(open) then coalesce(site->'links', '[]'::jsonb) else '[]'::jsonb end,
    'pot', case when 'links' = any(open) then coalesce(site->>'pot', '') else '' end,
    'rsvp', can_reply,
    'greeting', greeting,
    'flash', case when 'flash' = any(open) then coalesce(site->>'flash', '') else '' end,
    'useful', case when 'useful' = any(open) then coalesce(site->>'useful', '') else '' end,
    'seat', case when 'seat' = any(open) then seat else null end,
    'thanks', case when 'thanks' = any(open) then coalesce(site->>'thanks', '') else '' end,
    'memories', case when 'memories' = any(open) then coalesce(site->>'memories', '') else '' end,
    'videos', case when 'videos' = any(open) then coalesce(site->'videos', '[]'::jsonb) else '[]'::jsonb end
  );
end;
$function$;
