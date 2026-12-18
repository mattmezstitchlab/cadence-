import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  LockKeyhole,
  Monitor,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import Guests from './Guests';
import Planner from './Planner';
import { Budget } from './Budget';
import { Providers, Tasks } from './Views';
import Seating from './Seating';
import { Avatar, Banner, Header, Logo, SymbolIcon } from './ui';
import { MusicContext } from './music';
import type { MusicTools } from './music';
import type { Guest, Room } from './management';
import type { Controls, Format, Plan, Tab } from './model';
import { range } from './model';
import { cachedLaunch, deskBase, hasLocal } from './offline';
import { publicFormats } from './catalog';
import { previewCategories, previewMoments, previewTasks, previewTracks } from './preview-data';
import { browserAuth } from './session';
import { accountHref, eventStartHref, validEventIntent, galleryHref } from './landing-routing.js';
import type { PreviewFeature } from './landing-routing.js';
import { RoleDesk, MinisiteSlide } from './RoleDesks';
import { LandingDock } from './OneDock';
import './landing.css';
import './playlist.css';
import './landing-preview-responsive.css';

const music: MusicTools = {
  pending: 0,
  visible: false,
  byMoment: new Map(),
  open: () => {},
};

const previewFeatures: { id: PreviewFeature; label: string; description: string }[] = [
  {
    id: 'planning',
    label: 'Planning',
    description: 'Une journée, toutes les pistes. Chaque moment trouve sa place dans le bon tempo.',
  },
  {
    id: 'prestataires',
    label: 'Prestataires',
    description: 'Les rôles, les confirmations et les repères utiles réunis au même endroit.',
  },
  {
    id: 'invites',
    label: 'Invités',
    description: 'Suivez les réponses, les foyers et les besoins particuliers dans une seule vue.',
  },
  {
    id: 'seating',
    label: 'Plan de table',
    description: 'Visualisez les tables et les places à partir de la liste des invités.',
  },
  {
    id: 'budget',
    label: 'Budget',
    description: 'Les catégories et les engagements restent liés à votre événement.',
  },
  {
    id: 'tasks',
    label: 'Tâches',
    description: 'Les prochaines actions sont datées et reliées à l’équipe quand il le faut.',
  },
  {
    id: 'playlist',
    label: 'Playlist DJ',
    description: 'Les propositions des invités et la sélection du DJ suivent les moments prévus.',
  },
  {
    id: 'day',
    label: 'Jour J',
    description: 'Le déroulé et les consignes d’équipe restent lisibles sur le terrain.',
  },
  {
    id: 'site',
    label: 'Mini-site',
    description: 'La même journée, telle que les personnes invitées peuvent la lire.',
  },
  {
    id: 'offline',
    label: 'Hors connexion',
    description: 'Préparez un pack local chiffré pour garder les informations utiles sans réseau.',
  },
];

const formatIds = publicFormats.map((format) => format.id);

type ShowcaseFormat = Pick<Format, 'id' | 'name' | 'icon' | 'cover'>;

function useFormats() {
  const [formats, setFormats] = useState<ShowcaseFormat[]>(() =>
    publicFormats.map(({ id, name, icon, cover }) => ({ id, name, icon, cover })),
  );
  useEffect(() => {
    let live = true;
    fetch('/api/formats')
      .then((response) => (response.ok ? response.json() : null))
      .then((rows: unknown) => {
        if (!live || !Array.isArray(rows) || rows.length !== publicFormats.length) return;
        const records = rows as Format[];
        if (!records.every((row) => row?.id && row.name && row.icon && row.cover)) return;
        const byId = new Map(records.map((row) => [row.id, row]));
        const curated = publicFormats.map((source) => {
          const record = byId.get(source.id);
          if (!record || record.name !== source.name || record.icon !== source.icon) return null;
          return { id: record.id, name: record.name, icon: record.icon, cover: source.cover };
        });
        if (curated.every((format) => format !== null)) setFormats(curated as ShowcaseFormat[]);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return formats;
}

function useConnected() {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let live = true;
    browserAuth()
      .then((client) => client.auth.getSession())
      .then(({ data }) => {
        if (live) setConnected(!!data.session);
      })
      .catch(() => {
        if (live) setConnected(false);
      });
    return () => {
      live = false;
    };
  }, []);
  return connected;
}

const previewFormat: Format = {
  ...publicFormats[0],
  position: 1,
  tracks: previewTracks.map((track) => ({ ...track })),
  library: previewMoments.map((moment) => ({ ...moment })),
};

const providerLabels: Record<string, { name: string; role: string; arrival: string }> = {
  prep: { name: 'Maison Préparatifs', role: 'Coiffure & beauté', arrival: '08:00' },
  ceremonie: { name: 'Atelier Cérémonie', role: 'Officiant', arrival: '13:30' },
  photo: { name: 'Studio Lumière', role: 'Photographe', arrival: '09:00' },
  repas: { name: 'Maison de Table', role: 'Traiteur', arrival: '11:00' },
  musique: { name: 'Accord & Nuit', role: 'DJ', arrival: '15:00' },
  logistique: { name: 'Atelier Jour J', role: 'Coordination', arrival: '08:30' },
};

function createPreviewPlan(): Plan {
  const providers = previewTracks.map((track) => {
    const provider = providerLabels[track.id] || { name: 'Équipe Cadence', role: 'Intervenant', arrival: '09:00' };
    return {
      id: track.id,
      name: provider.name,
      role: provider.role,
      avatar: '',
      email: '',
      phone: '',
      status: 'Confirmé',
      operation: 'Confirmé',
      signature: '2026-06-01',
      emergency: 'Sur place',
      arrival: provider.arrival,
      location: 'Domaine des Ormes',
      onsite: 'Équipe',
    };
  });
  return {
    id: 'cadence-vitrine-demo',
    format_id: previewFormat.id,
    title: 'Une journée au Domaine',
    date: '2027-06-20',
    venue: 'Domaine des Ormes',
    guests: 48,
    budget: 0,
    share_key: null,
    revision: 1,
    tracks: previewTracks.map((track) => ({ ...track })),
    providers,
    moments: previewMoments.map((moment, index) => ({
      ...moment,
      id: `demo-moment-${index + 1}`,
      provider: moment.track,
      cost: 0,
      paid: false,
      notes: '',
      place: 'Domaine des Ormes',
    })),
    tasks: previewTasks.map((task, index) => ({
      id: `demo-task-${index + 1}`,
      name: task.name,
      day: task.day,
      done: index < 2,
      provider: '',
    })),
    book: {
      currency: 'EUR',
      categories: previewCategories.map((category) => ({ ...category })),
      lines: [],
      contacts: [],
      routes: '',
      parking: '',
      address: '',
      docs: [],
      journal: [],
      assignments: [],
      waiting: [],
    },
  };
}

function previewGuest(
  id: string,
  first: string,
  last: string,
  table: string,
  status: Guest['status'] = 'confirmed',
  meal = '',
): Guest {
  return {
    id,
    first,
    last,
    group: 'Famille et proches',
    email: '',
    phone: '',
    status,
    invitation: 'envoyée',
    table,
    locked: false,
    meal,
    allergy: '',
    access: '',
    notes: '',
    extra: 0,
    names: '',
    sent: '2027-01-12',
    reply: status === 'confirmed' ? '2027-01-19' : '',
  };
}

function createPreviewRoom(): Room {
  const tableOne = { id: 'demo-table-1', name: 'Table d’honneur', capacity: 8, shape: 'round' as const, x: 30, y: 37 };
  const tableTwo = { id: 'demo-table-2', name: 'Orangerie · 01', capacity: 8, shape: 'round' as const, x: 68, y: 40 };
  const tableThree = { id: 'demo-table-3', name: 'Orangerie · 02', capacity: 8, shape: 'rectangle' as const, x: 48, y: 72 };
  return {
    people: [
      previewGuest('demo-guest-1', 'Camille', 'Martin', tableOne.id, 'confirmed', 'Végétarien'),
      previewGuest('demo-guest-2', 'Alex', 'Moreau', tableOne.id),
      previewGuest('demo-guest-3', 'Léa', 'Bernard', tableOne.id),
      previewGuest('demo-guest-4', 'Noé', 'Laurent', tableTwo.id),
      previewGuest('demo-guest-5', 'Inès', 'Petit', tableTwo.id, 'confirmed', 'Sans gluten'),
      previewGuest('demo-guest-6', 'Jules', 'Simon', tableThree.id),
      previewGuest('demo-guest-7', 'Lou', 'Robert', tableThree.id),
      previewGuest('demo-guest-8', 'Mila', 'Garcia', '', 'pending'),
    ],
    tables: [tableOne, tableTwo, tableThree],
    revision: 1,
    journal: [],
  };
}

function showcaseControls(plan: Plan): Controls {
  return {
    plan,
    open: () => {},
    commit: async () => false,
    saving: false,
    readOnly: true,
  };
}

function PlanningPreview({ plan }: { plan: Plan }) {
  const [day, setDay] = useState(0);
  return (
    <Planner
      {...showcaseControls(plan)}
      day={day}
      setDay={setDay}
      history={() => {}}
      canUndo={false}
      canRedo={false}
      focusId=""
      providerFilter=""
      setProviderFilter={() => {}}
      blocked={false}
    />
  );
}

function PlaylistPreview() {
  const songs = [
    { title: 'La Javanaise', artist: 'Serge Gainsbourg', time: '18:30', moment: 'Vin d’honneur' },
    { title: 'Beyond the Sea', artist: 'Bobby Darin', time: '20:00', moment: 'Dîner' },
    { title: 'Dreams', artist: 'Fleetwood Mac', time: '22:15', moment: 'Ouverture de bal' },
  ];
  return (
    <section className="secondary showcase-playlist">
      <div className="section-title">
        <h2>Playlist DJ <small>3 titres</small></h2>
        <button className="btn primary" type="button">Ajouter un titre</button>
      </div>
      <div className="panel showcase-playlist-panel">
        <div className="music-tabs">
          <button type="button" aria-pressed="true">Sélection <b>3</b></button>
          <button type="button" aria-pressed="false">Propositions <b>2</b></button>
          <button type="button" aria-pressed="false">Partager</button>
        </div>
        <div className="music-tools">
          <select aria-label="Filtrer par moment" defaultValue="*">
            <option value="*">Tous les moments</option>
            <option>Vin d’honneur</option>
            <option>Dîner</option>
            <option>Ouverture de bal</option>
          </select>
        </div>
        <div className="music-list">
          {songs.map((song, index) => (
            <section key={song.title}>
              <h3><span>Jour J · {song.time}</span>{song.moment}</h3>
              <div className="song-row">
                <span className="song-number">{String(index + 1).padStart(2, '0')}</span>
                <div className="song-meta">
                  <strong>{song.title}</strong>
                  <span>{song.artist}</span>
                </div>
                <span className="showcase-song-status">Validé</span>
              </div>
            </section>
          ))}
        </div>
        <div className="dialog-actions music-footer">
          <button className="btn subtle" type="button">Exporter CSV</button>
          <button className="btn primary" type="button">Ajouter un titre</button>
        </div>
      </div>
    </section>
  );
}

function DayJPreview({ plan }: { plan: Plan }) {
  const moments = plan.moments.filter((moment) => moment.day === 0).slice(7, 12);
  return (
    <section className="secondary day-j-preview">
      <div className="section-title day-j-heading">
        <div>
          <p className="day-j-kicker">Dimanche 20 juin 2027 · Équipe de coordination</p>
          <h2>Le déroulé du jour</h2>
        </div>
        <span className="day-j-live"><i /> En cours</span>
      </div>
      <div className="day-j-layout">
        <section className="panel field-card day-j-agenda">
          <div className="m-head">
            <div><b>Prochaines étapes</b><small>Vue de démonstration · lecture seule</small></div>
            <span className="day-j-date">Jour J</span>
          </div>
          <div className="day-j-rows">
            {moments.map((moment, index) => (
              <article className="day-j-row" key={moment.id}>
                <time>{range(moment).split('–')[0]?.trim() || '14:00'}</time>
                <span className="day-j-track" />
                <div>
                  <strong>{moment.name}</strong>
                  <small>{index === 0 ? 'Coordination · Domaine des Ormes' : 'Équipe · Domaine des Ormes'}</small>
                </div>
                <span className="day-j-check">{index < 2 ? <Check size={15} /> : 'À venir'}</span>
              </article>
            ))}
          </div>
        </section>
        <aside className="day-j-aside">
          <section className="panel field-card">
            <div className="m-head"><b>Équipe sur place</b><span>6</span></div>
            {plan.providers.slice(0, 3).map((provider) => (
              <div className="day-j-person" key={provider.id}>
                <Avatar person={provider} size={34} />
                <span><strong>{provider.name}</strong><small>{provider.role}</small></span>
                <i />
              </div>
            ))}
          </section>
          <section className="panel field-card day-j-note">
            <span className="day-j-note-icon"><LockKeyhole size={17} /></span>
            <div><strong>Consignes partagées</strong><small>Les accès sont définis par rôle pour chaque événement.</small></div>
          </section>
        </aside>
      </div>
    </section>
  );
}

function OfflinePreview() {
  return (
    <section className="secondary offline-preview">
      <div className="offline-preview-card">
        <div className="offline-preview-state"><span><WifiOff size={18} /></span>Mode hors connexion</div>
        <h2>Votre équipe garde le fil.</h2>
        <p>Préparez les informations utiles sur cet appareil avant le départ. Le pack reste consultable sans réseau.</p>
        <div className="offline-preview-list">
          <div><Check size={16} /><span>Planning du jour</span></div>
          <div><Check size={16} /><span>Annuaire et consignes</span></div>
          <div><Check size={16} /><span>Invités et plan de table</span></div>
        </div>
        <div className="offline-preview-foot"><LockKeyhole size={15} />Pack local chiffré · aucune donnée de la vitrine n’est synchronisée</div>
      </div>
    </section>
  );
}

function FeatureScreen({ feature, plan, room, phase }: { feature: PreviewFeature; plan: Plan; room: Room; phase: 'before' | 'day' | 'after' }) {
  const controls = showcaseControls(plan);
  switch (feature) {
    case 'planning':
      return <PlanningPreview plan={plan} />;
    case 'prestataires':
      return <Providers {...controls} showSchedule={() => {}} preview />;
    case 'invites':
      return <Guests plan={plan} preview={room} />;
    case 'seating':
      return <Seating room={room} save={async () => false} saving={false} error="" clear={() => {}} edit={() => {}} />;
    case 'budget':
      return <Budget {...controls} />;
    case 'tasks':
      return <Tasks {...controls} />;
    case 'playlist':
      return <PlaylistPreview />;
    case 'day':
      return <DayJPreview plan={plan} />;
    case 'site':
      return <MinisiteSlide plan={plan} room={room} phase={phase} />;
    case 'offline':
      return <OfflinePreview />;
    default:
      return null;
  }
}

export function ShowcaseRoute({ feature, embedded = false, onNavigate, phase = 'before' }: { feature: PreviewFeature; embedded?: boolean; onNavigate?: (id: string) => void; phase?: 'before' | 'day' | 'after' }) {
  const plan = useMemo(() => createPreviewPlan(), []);
  const room = useMemo(() => createPreviewRoom(), []);
  const tab: Tab =
    feature === 'prestataires'
      ? 'prestataires'
      : feature === 'invites' || feature === 'seating'
        ? 'invites'
        : feature === 'budget'
          ? 'budget'
          : feature === 'tasks'
            ? 'taches'
            : 'planning';
  const label = previewFeatures.find((item) => item.id === feature)?.label || feature;
  const Root = embedded ? 'div' : 'main';
  return (
    <Root
      className={'showcase-route' + (embedded ? ' showcase-route-embedded showcase-preview-scope' : '')}
      data-showcase={feature}
    >
      <h1 className="showcase-route-title">Aperçu CADENCE — {label}</h1>
      <MusicContext.Provider value={music}>
        <div className="showcase-inert" inert>
          <Header
            plans={[plan]}
            active={plan}
            formats={[previewFormat]}
            select={() => {}}
            navigate={(id) => {
              const mapped = id === 'taches' ? 'tasks' : id;
              if (['planning', 'prestataires', 'invites', 'seating', 'budget', 'tasks', 'playlist', 'day', 'site', 'offline'].includes(mapped)) onNavigate?.(mapped);
            }}
            open={() => {}}
            tab={tab}
            readOnly={false}
          />
          <div className="page-limit workspace">
            <Banner plan={plan} format={previewFormat} open={() => {}} readOnly />
            <FeatureScreen feature={feature} plan={plan} room={room} phase={phase} />
          </div>
        </div>
      </MusicContext.Provider>
      <span className="showcase-route-label">{label} · exemple local</span>
    </Root>
  );
}

function pendingCreationIntent() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('creation')) return undefined;
  return validEventIntent(params.get('creation'), formatIds) || '1';
}

export function ShowcaseExperience() {
  const slides = [
    {
      id: 'organizer' as const,
      index: '01',
      title: 'Organisateurs',
      lede: 'Toute la journée, du premier rendez-vous au dernier morceau.',
      features: [
        ['planning', 'Planning'],
        ['prestataires', 'Prestataires'],
        ['invites', 'Invités'],
        ['seating', 'Plan de table'],
        ['budget', 'Budget'],
        ['tasks', 'Tâches'],
        ['playlist', 'Playlist'],
        ['day', 'Jour J'],
        ['site', 'Mini-site'],
        ['offline', 'Hors connexion'],
      ],
    },
    {
      id: 'participant' as const,
      index: '02',
      title: 'Participants',
      lede: 'L’invitation, le programme et votre place. Rien de plus.',
      features: [
        ['invitations', 'Invitation'],
        ['programme', 'Programme'],
        ['presence', 'Ma présence'],
        ['table', 'Ma table'],
        ['repas', 'Mon repas'],
        ['informations', 'Informations'],
        ['souvenirs', 'Souvenirs'],
      ],
    },
    {
      id: 'provider' as const,
      index: '03',
      title: 'Prestataires',
      lede: 'Vos horaires, vos documents et vos paiements. Pas ceux des autres.',
      features: [
        ['agenda', 'Agenda'],
        ['prestations', 'Prestations'],
        ['contrats', 'Contrats'],
        ['documents', 'Documents'],
        ['paiements', 'Paiements'],
        ['missions', 'Missions'],
        ['jour', 'Jour J'],
      ],
    },
    {
      id: 'team' as const,
      index: '04',
      title: 'Équipe',
      lede: 'Les missions qui vous sont confiées, lisibles sur le terrain.',
      features: [
        ['missions', 'Missions'],
        ['planning', 'Planning'],
        ['equipe', 'Équipe'],
        ['contacts', 'Contacts'],
        ['documents', 'Documents'],
        ['jour', 'Jour J'],
        ['hors-ligne', 'Hors connexion'],
      ],
    },
  ];
  const [role, setRole] = useState<(typeof slides)[number]['id']>('organizer');
  const [feature, setFeature] = useState('planning');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [phase, setPhase] = useState<'before' | 'day' | 'after'>('before');
  const [shape, setShape] = useState<'liste' | 'chrono' | 'journee'>('liste');
  const plan = useMemo(() => createPreviewPlan(), []);
  const room = useMemo(() => createPreviewRoom(), []);
  const slide = slides.find((item) => item.id === role) || slides[0];
  const current = slide.features.some((item) => item[0] === feature) ? feature : slide.features[0][0];
  const choose = (next: (typeof slides)[number]['id']) => {
    const found = slides.find((item) => item.id === next) || slides[0];
    setRole(found.id);
    setFeature(found.features[0][0]);
    if (found.id === 'team') setDevice('mobile');
  };
  const screen = device === 'desktop' ? (
    <div className="device-stage desktop-stage">
      <div className="desktop-device">
        <div className="desktop-frame">
          <div className="desktop-chrome" aria-hidden="true">
            <span className="chrome-dots"><i /><i /><i /></span>
            <span className="chrome-brand">CADENCE</span>
            <span className="chrome-mark">{slide.title}</span>
          </div>
          <div className="showcase-preview-viewport desktop-preview-viewport">
            {role === 'organizer' ? (
              <ShowcaseRoute key={current} feature={current as PreviewFeature} embedded phase={phase} onNavigate={(id) => setFeature(id)} />
            ) : (
              <div className="showcase-route showcase-route-embedded showcase-preview-scope" data-showcase={role}>
                <div className="showcase-inert">
                  <RoleDesk role={role} section={current} plan={plan} room={room} phase={phase} shape={shape} onShape={setShape} onSection={setFeature} />
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="desktop-base" aria-hidden="true"><span /></div>
      </div>
    </div>
  ) : (
    <div className="device-stage mobile-stage">
      <div className="phone-frame">
        <span className="phone-camera" aria-hidden="true" />
        <div className="showcase-preview-viewport mobile-preview-viewport">
          {role === 'organizer' ? (
            <ShowcaseRoute key={`m-${current}`} feature={current as PreviewFeature} embedded phase={phase} onNavigate={(id) => setFeature(id)} />
          ) : (
            <div className="showcase-route showcase-route-embedded showcase-preview-scope" data-showcase={role}>
              <div className="showcase-inert">
                <RoleDesk role={role} section={current} plan={plan} room={room} phase={phase} shape={shape} onShape={setShape} onSection={setFeature} />
              </div>
            </div>
          )}
        </div>
        <span className="phone-home" aria-hidden="true" />
      </div>
    </div>
  );

  return (
    <div className="showcase-interactive product-show">
      <header className="product-intro">
        <h2 id="showcase-title">Tout s'accorde.</h2>
        <p>Un événement. Quatre façons de le vivre.</p>
      </header>
      <div className="product-roles" role="tablist" aria-label="Quatre façons de vivre l’événement">
        {slides.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={role === item.id} onClick={() => choose(item.id)}>
            {item.title}
          </button>
        ))}
      </div>
      <div className="product-layout">
        <div className="product-copy">

          <h3>{slide.title}</h3>
          <p>{slide.lede}</p>
          <div className="product-features" role="group" aria-label={`Fonctions ${slide.title}`}>
            {slide.features.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={current === id} onClick={() => setFeature(id)}>{label}</button>
            ))}
          </div>
          <div className="device-switch" role="group" aria-label="Format de l’aperçu">
            <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}><Monitor size={16} /> Ordinateur</button>
            <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}><Smartphone size={16} /> Mobile</button>
          </div>
          {(role === 'participant' && current === 'invitations') || (role === 'organizer' && current === 'site') ? (
            <div className="desk-phases product-phases" role="group" aria-label="Phase du mini-site">
              {([['before', 'Avant'], ['day', 'Jour J'], ['after', 'Après']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={phase === id} onClick={() => setPhase(id)}>{label}</button>
              ))}
            </div>
          ) : null}
          {role === 'provider' && current === 'agenda' ? (
            <div className="desk-phases product-phases" role="group" aria-label="Représentation de l’agenda">
              {([['liste', 'Liste'], ['chrono', 'Chronologie'], ['journee', 'Journée']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={shape === id} onClick={() => setShape(id)}>{label}</button>
              ))}
            </div>
          ) : null}
        </div>
        {screen}
      </div>
      <p className="showcase-footnote">Même journée de démonstration, quatre lectures. Changer de rôle ici n’ouvre aucun accès réel. Aucune donnée privée, aucune écriture.</p>
    </div>
  );
}

const universalEntries = [
  {
    id: 'participants',
    menu: 'Participants',
    title: 'Les moments se vivent ensemble.',
    lede: 'Retrouver une invitation, participer à un événement et créer sa carte personnelle.',
    action: 'Participer',
    note: 'L’invitation se retrouve avec le lien envoyé par l’organisateur. La recherche publique n’est pas ouverte.',
    image: '/images/guide-les-personnes.webp',
    alt: 'Portrait de profil sur un fond lumineux',
  },
  {
    id: 'organisateurs',
    menu: 'Organisateurs',
    title: 'Chaque événement a son rythme.',
    lede: 'Imaginer, organiser, coordonner et profiter de son événement.',
    action: 'Organiser',
    note: '',
    image: '/images/guide-evenements.webp',
    alt: 'Un événement partagé',
  },
  {
    id: 'professionnels',
    menu: 'Professionnels',
    title: 'Chaque talent compte.',
    lede: 'Présenter son activité et collaborer aux événements.',
    action: 'Présenter mon activité',
    note: 'Le registre public des professionnels n’est pas encore ouvert.',
    image: '/images/guide-professionnels.webp',
    alt: 'Portrait d’un professionnel',
  },
  {
    id: 'sites-internet',
    menu: 'Sites Internet',
    title: 'Chaque métier mérite son univers.',
    lede: 'Découvrir des modèles de sites personnalisables adaptés à son activité.',
    action: 'Découvrir les modèles',
    note: '',
    image: '/images/scene.webp',
    alt: 'Un lieu qui pourrait accueillir un site sur mesure',
  },
  {
    id: 'communication',
    menu: 'Communication',
    title: 'Une identité. Tous les supports.',
    lede: 'Créer ses supports graphiques, imprimés et numériques.',
    action: 'Découvrir nos créations',
    note: '',
    image: '/images/fete.webp',
    alt: 'Une soirée, un support de communication vivant',
  },
] as const;

function universalIndex() {
  const id = window.location.hash.replace(/^#/, '');
  const index = universalEntries.findIndex((entry) => entry.id === id);
  return index < 0 ? 0 : index;
}

export function Landing() {
  const connected = useConnected();
  const formats = useFormats();
  const pending = pendingCreationIntent();
  const offlinePack = (cachedLaunch || !navigator.onLine) && hasLocal();
  const create = eventStartHref(connected, pending);
  const enter = offlinePack ? deskBase() : connected ? '/#bureau' : accountHref(pending);
  const enterLabel = offlinePack ? 'Ouvrir le pack' : connected ? 'Mes espaces' : 'Connexion';
  const [index, choose] = useState(universalIndex);
  const entry = universalEntries[index];

  useEffect(() => {
    const select = () => choose(universalIndex());
    window.addEventListener('hashchange', select);
    return () => window.removeEventListener('hashchange', select);
  }, []);

  const selectEntry = (id: string) => {
    const next = universalEntries.findIndex((item) => item.id === id);
    if (next < 0) return;
    choose(next);
    const url = `${window.location.pathname}${window.location.search}#${id}`;
    window.history.replaceState(window.history.state, '', url);
  };

  const actionHref =
    entry.id === 'organisateurs'
      ? create
      : entry.id === 'professionnels'
        ? (connected ? '/#bureau' : accountHref())
        : entry.id === 'sites-internet'
        ? galleryHref(connected,'site')
        : entry.id === 'participants'
        ? `https://lemondeaime.com/point-zero/#${entry.id}`
        : `https://lemondeaime.com/#${entry.id}`;

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-limit landing-header-inner">
          <a className="landing-logo" href="#participants" aria-label="CADENCE, accueil" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button) return;
            event.preventDefault();
            selectEntry('participants');
          }}>
            <Logo />
          </a>
          <details className="app-switch">
            <summary>Applications</summary>
            <div>
              <a href="https://lemondeaime.com/">AIME ONE</a>
              <a href="#accueil" aria-current="page">CADENCE</a>
              <a href="https://lemondeaime.com/point-zero/">POINT ZÉRO</a>
            </div>
          </details>
          <nav className="landing-nav" aria-label="Navigation principale">
            {universalEntries.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={item.id === entry.id ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button) return;
                  event.preventDefault();
                  selectEntry(item.id);
                }}
              >
                {item.menu}
              </a>
            ))}
          </nav>
          <a className="landing-account" href={enter}>{enterLabel}</a>
        </div>
      </header>

      <main id="accueil">
        <section className="hero" aria-labelledby="hero-title">
          <img
            key={entry.id}
            className="hero-photo"
            src={entry.image}
            alt={entry.alt}
            fetchPriority="high"
            width="1536"
            height="512"
          />
          <div className="hero-shade" />
          <div className="hero-inner landing-limit">
            <div className="hero-copy">

              <h1 id="hero-title">{entry.id==='participants'?'Tout commence par vous.':entry.title}</h1>
              <p className="hero-lede">{entry.id==='participants'?'Une carte, plusieurs espaces. Créer un site, une activité ou un événement, à partir de la même identité.':entry.lede}</p>
              {entry.note && <p className="hero-note">{entry.note}</p>}
              <div className="hero-actions">
                <a className="landing-button landing-button-light" href={enter}>Créer ma carte<ArrowUpRight size={17}/></a>
                <a
                  className="landing-button landing-button-outline"
                  href={actionHref}
                  {...(actionHref.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                >
                  {entry.action}<ArrowUpRight size={17} />
                </a>
              </div>
            </div>

          </div>
          <a className="hero-scroll" href="#fonctions" aria-label="Dérouler — découvrir les fonctionnalités">
            <span /> Dérouler
          </a>
        </section>

        <section className="showcase-section" id="fonctions" aria-labelledby="showcase-title">
          <div className="landing-limit">
            <ShowcaseExperience />
          </div>
        </section>

        <section className="event-section" id="evenements" aria-labelledby="events-title">
          <div className="landing-limit">
            <div className="event-intro">
              <div>

                <h2 id="events-title">À chaque événement, son rythme.</h2>
              </div>
              <p>Choisissez votre format : la création s’ouvrira au bon endroit, sans rien lancer à votre place.</p>
            </div>
            <ul className="event-grid">
              {formats.map((format) => (
                <li key={format.id}>
                  <a
                    className="event-card"
                    href={eventStartHref(connected, format.id)}
                    data-format-id={format.id}
                  >
                    <span className="event-card-image">
                      <img src={format.cover} alt="" loading="lazy" width="640" height="480" />

                    </span>
                    <span className="event-card-caption">
                      <span className="event-card-icon"><SymbolIcon name={format.icon} size={18} /></span>
                      <strong>{format.name}</strong>
                      <ArrowUpRight className="event-card-arrow" size={18} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-limit footer-main">
          <div className="footer-brand">
            <Logo />
            <span>Chaque événement a son rythme.</span>
          </div>
          <div className="footer-actions">
            <a className="landing-button landing-button-dark" href={create}>
              Organiser<ArrowUpRight size={17} />
            </a>
            <a className="footer-link" href={enter}>{enterLabel}</a>
          </div>
        </div>
        <div className="landing-limit footer-bottom">
          <span>CADENCE · ORGANISER, COORDONNER, PROFITER.</span>
          <a href="#accueil">Retour en haut ↑</a>
        </div>
      </footer>
      <LandingDock connected={connected} enter={enter} models={connected?'/#modeles':accountHref(undefined,'modeles')} create={create}/>
    </div>
  );
}
