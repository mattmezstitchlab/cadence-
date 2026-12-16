-- Cadence schema, reconstructed from the API contracts in api/ and server/.
-- Apply on an empty Supabase project dedicated to Cadence. Do not run this
-- against a database that already contains these tables.
--
-- event_formats below is the catalogue read on 2026-12-16 from the existing
-- deployment's public GET /api/formats. It was not rewritten.
-- expense_defaults is intentionally empty: those rows are not in git and are
-- not exposed by any read-only route. Do not invent them. Export them from
-- the current project before the budget suggestions can work:
--   select id, name, pattern, position
--   from public.expense_defaults
--   order by position;

create table public.event_formats (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  name text not null check (char_length(name) between 1 and 80),
  icon text not null check (char_length(icon) between 1 and 40),
  cover text not null check (cover ~ '^/images/[A-Za-z0-9._-]+$'),
  position integer not null unique check (position > 0),
  tracks jsonb not null,
  library jsonb not null
);

insert into public.event_formats (id, name, icon, cover, position, tracks, library) values
  ('mariage', 'Mariage', 'rings', '/images/mariage.webp', 1, $cadence$[{"id":"prep","icon":"sparkles","name":"Préparatifs","color":"peach"},{"id":"ceremonie","icon":"heart","name":"Cérémonies","color":"violet"},{"id":"photo","icon":"camera","name":"Photo & vidéo","color":"blue"},{"id":"repas","icon":"cheers","name":"Réception","color":"mint"},{"id":"musique","icon":"music","name":"Musique","color":"pink"},{"id":"logistique","icon":"truck","name":"Logistique","color":"gold"}]$cadence$::jsonb, $cadence$[{"day":-1,"end":1080,"name":"Installation du lieu","start":840,"track":"logistique","include":true},{"day":-1,"end":1140,"name":"Répétition","start":1080,"track":"ceremonie"},{"day":-1,"end":1350,"name":"Dîner d’accueil","start":1170,"track":"repas","include":true},{"day":0,"end":540,"name":"Livraison des fleurs","start":480,"track":"logistique"},{"day":0,"end":645,"name":"Coiffure & maquillage","start":480,"track":"prep","include":true},{"day":0,"end":600,"name":"Petit-déjeuner","start":510,"track":"repas"},{"day":0,"end":675,"name":"Décoration florale","start":495,"track":"logistique","include":true},{"day":0,"end":660,"name":"Installation DJ","start":540,"track":"musique","include":true},{"day":0,"end":720,"name":"Photos des préparatifs","start":570,"track":"photo","include":true},{"day":0,"end":750,"name":"Habillage","start":660,"track":"prep","include":true},{"day":0,"end":750,"name":"Déjeuner","start":645,"track":"repas","include":true},{"day":0,"end":840,"name":"Mariage civil","start":750,"track":"ceremonie","include":true},{"day":0,"end":945,"name":"Navettes invités","start":825,"track":"logistique","include":true},{"day":0,"end":930,"name":"Photos de couple","start":840,"track":"photo","include":true},{"day":0,"end":915,"name":"Cortège","start":855,"track":"ceremonie"},{"day":0,"end":990,"name":"Cérémonie religieuse","start":900,"track":"ceremonie"},{"day":0,"end":1035,"name":"Cérémonie laïque","start":930,"track":"ceremonie","include":true},{"day":0,"end":1110,"name":"Photographies de groupe","start":1035,"track":"photo","include":true},{"day":0,"end":1155,"name":"Vin d’honneur","start":1035,"track":"repas","include":true},{"day":0,"end":1140,"name":"Saxophone live","start":1005,"track":"musique","include":true},{"day":0,"end":1155,"name":"Retouches","start":1110,"track":"prep"},{"day":0,"end":1185,"name":"Entrée en salle","start":1155,"track":"ceremonie"},{"day":0,"end":1350,"name":"Dîner de mariage","start":1170,"track":"repas","include":true},{"day":0,"end":1245,"name":"Discours des témoins","start":1215,"track":"ceremonie"},{"day":0,"end":1320,"name":"Animations","start":1230,"track":"musique"},{"day":0,"end":1395,"name":"Pièce montée","start":1350,"track":"repas","include":true},{"day":0,"end":1395,"name":"Ouverture de bal","start":1365,"track":"musique","include":true},{"day":0,"end":1620,"name":"Soirée dansante","start":1395,"track":"musique","include":true},{"day":0,"end":1650,"name":"Navettes retour","start":1410,"track":"logistique"},{"day":1,"end":840,"name":"Brunch du lendemain","start":660,"track":"repas","include":true},{"day":1,"end":1020,"name":"Nettoyage et restitution","start":855,"track":"logistique","include":true}]$cadence$::jsonb),
  ('anniversaire', 'Anniversaire', 'cake', '/images/fete.webp', 2, $cadence$[{"id":"prep","icon":"sparkles","name":"Préparatifs","color":"peach"},{"id":"invites","icon":"guests","name":"Invités","color":"violet"},{"id":"repas","icon":"cake","name":"Repas & gâteau","color":"pink"},{"id":"musique","icon":"music","name":"Animations","color":"blue"},{"id":"logistique","icon":"truck","name":"Logistique","color":"mint"}]$cadence$::jsonb, $cadence$[{"day":0,"end":990,"name":"Décoration","start":840,"track":"prep","include":true},{"day":0,"end":990,"name":"Livraison du gâteau","start":930,"track":"logistique","include":true},{"day":0,"end":1110,"name":"Accueil des invités","start":1020,"track":"invites","include":true},{"day":0,"end":1170,"name":"Apéritif","start":1050,"track":"repas","include":true},{"day":0,"end":1170,"name":"Jeux et surprises","start":1080,"track":"musique","include":true},{"day":0,"end":1290,"name":"Dîner","start":1170,"track":"repas","include":true},{"day":0,"end":1365,"name":"Gâteau et bougies","start":1290,"track":"repas","include":true},{"day":0,"end":1380,"name":"Cadeaux","start":1305,"track":"invites","include":true},{"day":0,"end":1560,"name":"Soirée dansante","start":1380,"track":"musique","include":true},{"day":1,"end":720,"name":"Rangement","start":600,"track":"logistique"}]$cadence$::jsonb),
  ('prive', 'Réception privée', 'wine', '/images/table.webp', 3, $cadence$[{"id":"prep","icon":"sparkles","name":"Installation","color":"violet"},{"id":"invites","icon":"guests","name":"Invités","color":"blue"},{"id":"repas","icon":"cheers","name":"Réception","color":"mint"},{"id":"musique","icon":"music","name":"Musique","color":"peach"}]$cadence$::jsonb, $cadence$[{"day":0,"end":1050,"name":"Mise en place","start":840,"track":"prep","include":true},{"day":0,"end":1140,"name":"Accueil","start":1050,"track":"invites","include":true},{"day":0,"end":1200,"name":"Cocktail","start":1080,"track":"repas","include":true},{"day":0,"end":1185,"name":"Duo acoustique","start":1080,"track":"musique","include":true},{"day":0,"end":1380,"name":"Dîner","start":1200,"track":"repas","include":true},{"day":0,"end":1275,"name":"Discours","start":1245,"track":"invites"},{"day":0,"end":1500,"name":"Soirée","start":1380,"track":"musique","include":true}]$cadence$::jsonb),
  ('bapteme', 'Baptême', 'hand', '/images/table.webp', 4, $cadence$[{"id":"prep","icon":"flower","name":"Préparatifs","color":"peach"},{"id":"ceremonie","icon":"church","name":"Cérémonie","color":"violet"},{"id":"photo","icon":"camera","name":"Photographie","color":"blue"},{"id":"repas","icon":"food","name":"Réception","color":"mint"}]$cadence$::jsonb, $cadence$[{"day":0,"end":630,"name":"Préparation","start":510,"track":"prep","include":true},{"day":0,"end":660,"name":"Arrivée des familles","start":600,"track":"ceremonie","include":true},{"day":0,"end":735,"name":"Baptême","start":660,"track":"ceremonie","include":true},{"day":0,"end":810,"name":"Photos de famille","start":735,"track":"photo","include":true},{"day":0,"end":840,"name":"Apéritif","start":750,"track":"repas","include":true},{"day":0,"end":990,"name":"Déjeuner","start":840,"track":"repas","include":true},{"day":0,"end":1020,"name":"Souvenirs et dragées","start":960,"track":"prep"}]$cadence$::jsonb),
  ('seminaire', 'Séminaire', 'stage', '/images/seminaire.webp', 5, $cadence$[{"id":"accueil","icon":"guests","name":"Accueil","color":"peach"},{"id":"scene","icon":"mic","name":"Conférences","color":"violet"},{"id":"ateliers","icon":"task","name":"Ateliers","color":"blue"},{"id":"repas","icon":"coffee","name":"Restauration","color":"mint"},{"id":"technique","icon":"sound","name":"Technique","color":"gold"}]$cadence$::jsonb, $cadence$[{"day":0,"end":555,"name":"Installation son & vidéo","start":450,"track":"technique","include":true},{"day":0,"end":600,"name":"Remise des badges","start":510,"track":"accueil","include":true},{"day":0,"end":570,"name":"Café d’accueil","start":510,"track":"repas","include":true},{"day":0,"end":690,"name":"Plénière d’ouverture","start":585,"track":"scene","include":true},{"day":0,"end":780,"name":"Ateliers en groupes","start":690,"track":"ateliers","include":true},{"day":0,"end":870,"name":"Déjeuner","start":780,"track":"repas","include":true},{"day":0,"end":975,"name":"Table ronde","start":870,"track":"scene","include":true},{"day":0,"end":1065,"name":"Restitution collective","start":975,"track":"ateliers","include":true},{"day":0,"end":1170,"name":"Cocktail de clôture","start":1065,"track":"repas","include":true},{"day":0,"end":1200,"name":"Démontage","start":1080,"track":"technique"}]$cadence$::jsonb),
  ('entreprise', 'Soirée d’entreprise', 'bag', '/images/fete.webp', 6, $cadence$[{"id":"accueil","icon":"guests","name":"Accueil","color":"peach"},{"id":"scene","icon":"mic","name":"Scène","color":"indigo"},{"id":"repas","icon":"cheers","name":"Réception","color":"mint"},{"id":"musique","icon":"music","name":"Animations","color":"pink"},{"id":"logistique","icon":"truck","name":"Logistique","color":"gold"}]$cadence$::jsonb, $cadence$[{"day":0,"end":1050,"name":"Montage de la scène","start":840,"track":"logistique","include":true},{"day":0,"end":1140,"name":"Accueil des équipes","start":1050,"track":"accueil","include":true},{"day":0,"end":1200,"name":"Discours de bienvenue","start":1140,"track":"scene","include":true},{"day":0,"end":1380,"name":"Cocktail dînatoire","start":1200,"track":"repas","include":true},{"day":0,"end":1335,"name":"Remise des prix","start":1275,"track":"scene","include":true},{"day":0,"end":1560,"name":"Soirée DJ","start":1365,"track":"musique","include":true},{"day":0,"end":1575,"name":"Départ des navettes","start":1410,"track":"logistique"}]$cadence$::jsonb),
  ('concert', 'Concert', 'music', '/images/scene.webp', 7, $cadence$[{"id":"scene","icon":"mic","name":"Scène","color":"violet"},{"id":"technique","icon":"sound","name":"Technique","color":"blue"},{"id":"accueil","icon":"guests","name":"Public","color":"peach"},{"id":"repas","icon":"food","name":"Catering","color":"mint"},{"id":"logistique","icon":"truck","name":"Logistique","color":"pink"}]$cadence$::jsonb, $cadence$[{"day":0,"end":690,"name":"Chargement","start":540,"track":"logistique","include":true},{"day":0,"end":780,"name":"Montage régie","start":600,"track":"technique","include":true},{"day":0,"end":840,"name":"Repas des équipes","start":750,"track":"repas","include":true},{"day":0,"end":1020,"name":"Balances","start":870,"track":"scene","include":true},{"day":0,"end":1080,"name":"Contrôle lumières","start":960,"track":"technique","include":true},{"day":0,"end":1200,"name":"Ouverture des portes","start":1110,"track":"accueil","include":true},{"day":0,"end":1245,"name":"Première partie","start":1170,"track":"scene","include":true},{"day":0,"end":1380,"name":"Concert","start":1260,"track":"scene","include":true},{"day":0,"end":1560,"name":"Démontage","start":1380,"track":"logistique","include":true}]$cadence$::jsonb),
  ('festival', 'Festival', 'tent', '/images/scene.webp', 8, $cadence$[{"id":"scene","icon":"mic","name":"Grande scène","color":"violet"},{"id":"studio","icon":"disc","name":"Scène découverte","color":"pink"},{"id":"accueil","icon":"guests","name":"Public","color":"blue"},{"id":"repas","icon":"food","name":"Restauration","color":"mint"},{"id":"logistique","icon":"truck","name":"Production","color":"gold"}]$cadence$::jsonb, $cadence$[{"day":-1,"end":1080,"name":"Montage du site","start":540,"track":"logistique","include":true},{"day":0,"end":660,"name":"Briefing bénévoles","start":570,"track":"logistique","include":true},{"day":0,"end":870,"name":"Ouverture du site","start":720,"track":"accueil","include":true},{"day":0,"end":1380,"name":"Food trucks","start":750,"track":"repas","include":true},{"day":0,"end":960,"name":"Concert découverte","start":840,"track":"studio","include":true},{"day":0,"end":1080,"name":"Concert acoustique","start":960,"track":"scene","include":true},{"day":0,"end":1200,"name":"DJ set","start":1080,"track":"studio","include":true},{"day":0,"end":1365,"name":"Tête d’affiche","start":1230,"track":"scene","include":true},{"day":1,"end":1380,"name":"Deuxième journée","start":720,"track":"accueil","include":true},{"day":2,"end":960,"name":"Démontage","start":480,"track":"logistique","include":true}]$cadence$::jsonb),
  ('inauguration', 'Inauguration', 'monument', '/images/seminaire.webp', 9, $cadence$[{"id":"accueil","icon":"guests","name":"Accueil","color":"mint"},{"id":"protocole","icon":"mic","name":"Protocole","color":"violet"},{"id":"photo","icon":"camera","name":"Médias","color":"blue"},{"id":"repas","icon":"cheers","name":"Cocktail","color":"peach"}]$cadence$::jsonb, $cadence$[{"day":0,"end":660,"name":"Accueil des invités","start":570,"track":"accueil","include":true},{"day":0,"end":720,"name":"Discours inaugural","start":660,"track":"protocole","include":true},{"day":0,"end":750,"name":"Découpe du ruban","start":720,"track":"protocole","include":true},{"day":0,"end":810,"name":"Reportage photo","start":630,"track":"photo","include":true},{"day":0,"end":840,"name":"Visite guidée","start":750,"track":"accueil","include":true},{"day":0,"end":945,"name":"Cocktail","start":825,"track":"repas","include":true}]$cadence$::jsonb),
  ('vernissage', 'Vernissage', 'art', '/images/table.webp', 10, $cadence$[{"id":"prep","icon":"art","name":"Exposition","color":"peach"},{"id":"accueil","icon":"guests","name":"Médiation","color":"violet"},{"id":"scene","icon":"mic","name":"Interventions","color":"blue"},{"id":"repas","icon":"wine","name":"Réception","color":"mint"}]$cadence$::jsonb, $cadence$[{"day":0,"end":840,"name":"Accrochage","start":600,"track":"prep","include":true},{"day":0,"end":990,"name":"Éclairage","start":870,"track":"prep","include":true},{"day":0,"end":1140,"name":"Ouverture de la galerie","start":1050,"track":"accueil","include":true},{"day":0,"end":1215,"name":"Parole aux artistes","start":1140,"track":"scene","include":true},{"day":0,"end":1320,"name":"Verre de l’amitié","start":1215,"track":"repas","include":true}]$cadence$::jsonb),
  ('sport', 'Événement sportif', 'trophy', '/images/sport.webp', 11, $cadence$[{"id":"prep","icon":"tent","name":"Installation","color":"peach"},{"id":"accueil","icon":"guests","name":"Participants","color":"violet"},{"id":"competition","icon":"trophy","name":"Épreuves","color":"blue"},{"id":"repas","icon":"glass","name":"Ravitaillement","color":"mint"}]$cadence$::jsonb, $cadence$[{"day":0,"end":480,"name":"Balisage","start":360,"track":"prep","include":true},{"day":0,"end":570,"name":"Retrait des dossards","start":450,"track":"accueil","include":true},{"day":0,"end":615,"name":"Échauffement","start":570,"track":"accueil","include":true},{"day":0,"end":780,"name":"Course","start":615,"track":"competition","include":true},{"day":0,"end":825,"name":"Ravitaillement","start":645,"track":"repas","include":true},{"day":0,"end":900,"name":"Remise des prix","start":825,"track":"competition","include":true}]$cadence$::jsonb),
  ('libre', 'Sur mesure', 'sparkles', '/images/fete.webp', 12, $cadence$[{"id":"prep","icon":"sparkles","name":"Préparatifs","color":"peach"},{"id":"accueil","icon":"guests","name":"Accueil","color":"violet"},{"id":"programme","icon":"planning","name":"Programme","color":"blue"},{"id":"repas","icon":"food","name":"Restauration","color":"mint"},{"id":"logistique","icon":"truck","name":"Logistique","color":"gold"}]$cadence$::jsonb, $cadence$[{"day":0,"end":540,"name":"Ouverture du lieu","start":480,"track":"prep"},{"day":0,"end":630,"name":"Accueil des invités","start":540,"track":"accueil"},{"day":0,"end":750,"name":"Présentation","start":630,"track":"programme"},{"day":0,"end":840,"name":"Déjeuner","start":750,"track":"repas"},{"day":0,"end":1050,"name":"Clôture","start":990,"track":"programme"},{"day":0,"end":1170,"name":"Démontage","start":1050,"track":"logistique"}]$cadence$::jsonb);

create table public.expense_defaults (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  name text not null check (char_length(name) between 1 and 80),
  pattern text,
  position integer not null unique check (position > 0)
);

create table public.events (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  workspace text not null check (workspace ~ '^[A-Za-z0-9_-]{1,80}$'),
  format_id text not null references public.event_formats (id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  venue text not null default '' check (char_length(venue) <= 180),
  date date not null,
  budget numeric not null default 0 check (budget >= 0 and budget <= 1000000000),
  guests integer not null default 0 check (guests >= 0 and guests <= 1000000),
  tracks jsonb not null,
  moments jsonb not null,
  providers jsonb not null,
  tasks jsonb not null,
  share_key uuid unique,
  share_expires_at timestamptz,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  owner_id uuid
);

comment on column public.events.workspace is
  'Legacy isolation key: SHA-256 of the browser capability token, or example. Kept until Supabase Auth replaces it.';
comment on column public.events.share_expires_at is
  'Prepared for public-link expiry. The API does not enforce it yet.';
comment on table public.expense_defaults is
  'Empty on purpose. Seed only from an export of the original project.';

create index events_workspace_created_idx on public.events (workspace, created_at);

create table public.event_seating (
  event_id text primary key references public.events (id) on delete cascade,
  people jsonb not null default '[]'::jsonb,
  tables jsonb not null default '[]'::jsonb,
  journal jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check (revision >= 1)
);

create table public.event_guests (
  id text primary key,
  event_id text not null references public.events (id) on delete cascade,
  name text not null,
  email text,
  table_name text,
  status text
);

create index event_guests_event_idx on public.event_guests (event_id, name, id);

create table public.event_access (
  id uuid primary key,
  event_id text not null references public.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 110),
  role text not null check (role in ('coordinator', 'table', 'vendor')),
  target text not null default '',
  finance boolean not null default false,
  place boolean not null default false,
  needs boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);

comment on column public.event_access.expires_at is
  'Prepared for link expiry. The API does not enforce it yet.';
comment on column public.event_access.revoked_at is
  'Prepared for an explicit revocation stamp. Deleting the row remains the current revocation.';

create index event_access_event_idx on public.event_access (event_id, created_at);

create table public.event_playlists (
  event_id text primary key references public.events (id) on delete cascade,
  songs jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check (revision >= 1),
  guest_key uuid unique,
  dj_key uuid unique,
  guest_expires_at timestamptz,
  dj_expires_at timestamptz
);

comment on column public.event_playlists.guest_expires_at is
  'Prepared for guest-link expiry. The API does not enforce it yet.';
comment on column public.event_playlists.dj_expires_at is
  'Prepared for DJ-link expiry. The API does not enforce it yet.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cadence-files',
  'cadence-files',
  false,
  3000000,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
