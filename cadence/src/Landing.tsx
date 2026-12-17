import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import Guests from './Guests';
import Planner from './Planner';
import { Budget } from './Budget';
import { Providers, Tasks } from './Views';
import Seating from './Seating';
import { OfflineButton } from './DayDesk';
import { Logo, SymbolIcon } from './ui';
import { MusicContext } from './music';
import type { MusicTools } from './music';
import { newTable } from './management';
import type { Plan, Format } from './model';
import { publicFormats } from './catalog';
import { previewCategories, previewMoments, previewTasks, previewTracks } from './preview-data';
import { browserAuth } from './session';
import './landing.css';
import './playlist.css';

const music: MusicTools = {
  pending: 0,
  visible: false,
  byMoment: new Map(),
  open: () => {},
};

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

function useFormats() {
  const [formats, setFormats] = useState<Format[] | typeof publicFormats>(publicFormats);
  useEffect(() => {
    let live = true;
    fetch('/api/formats')
      .then((response) => (response.ok ? response.json() : null))
      .then((rows) => {
        if (!live || !Array.isArray(rows) || rows.length !== 12) return;
        if (rows.every((row) => row?.id && row.name && row.icon && row.cover)) setFormats(rows);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return formats;
}

function previewPlan(): Plan {
  const providers = previewTracks.map((track) => ({
    id: track.id,
    name: track.name,
    role: track.name,
    avatar: '',
    email: '',
    phone: '',
    status: 'Confirmé',
    operation: 'Confirmé',
    signature: '2026-06-01',
    emergency: 'Sur place',
    arrival: '16:00',
    location: 'Lieu',
    onsite: 'Équipe',
  }));
  return {
    id: 'apercu',
    format_id: 'mariage',
    title: 'Mariage',
    date: '2027-06-20',
    venue: '',
    guests: 0,
    budget: 0,
    share_key: null,
    revision: 1,
    tracks: previewTracks.map((track) => ({ ...track })),
    providers,
    moments: previewMoments.map((moment, index) => ({
      ...moment,
      id: `moment-${index + 1}`,
      provider: moment.track,
      cost: 0,
      paid: false,
      notes: '',
      place: '',
    })),
    tasks: previewTasks.map((task, index) => ({
      id: `tache-${index + 1}`,
      name: task.name,
      day: task.day,
      done: false,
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

function Shot({ children }: { children: ReactNode }) {
  return (
    <div className="shot">
      <div className="shot-scale" inert>
        <MusicContext.Provider value={music}>{children}</MusicContext.Provider>
      </div>
    </div>
  );
}

function PlanningShot({ plan, day }: { plan: Plan; day: number }) {
  const [current, setDay] = useState(day);
  return (
    <Planner
      plan={plan}
      open={() => {}}
      commit={async () => false}
      saving={false}
      readOnly={false}
      day={current}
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

export function Landing() {
  const connected = useConnected();
  const formats = useFormats();
  const plan = useMemo(() => previewPlan(), []);
  const room = useMemo(() => {
    const names = ['Table 1', 'Table 2', 'Table 3', 'Table 4'];
    const tables = names.reduce<ReturnType<typeof newTable>[]>((list, name) => [...list, newTable(list, name)], []);
    return { people: [], tables, revision: 1, journal: [] };
  }, []);
  const enter = connected ? '/' : '/?compte';
  const create = connected ? '/' : '/?compte&intent=inscription';
  return (
    <div className="landing">
      <header className="landing-bar">
        <div className="landing-limit landing-bar-inner">
          <a className="landing-logo" href="#accueil" aria-label="Cadence, accueil">
            <Logo />
          </a>
          <nav className="landing-nav" aria-label="Présentation">
            <a href="#fonctions">Fonctionnalités</a>
            <a href="#evenements">Événements</a>
            <a href={enter}>{connected ? 'Mes événements' : 'Connexion'}</a>
          </nav>
        </div>
      </header>
      <main id="accueil">
        <section className="hero landing-limit">
          <div className="hero-copy">
            <p className="eyebrow">Mariages et autres événements</p>
            <h1>Chaque événement a son rythme.</h1>
            <p className="lede">Imaginez. Organisez. Coordonnez. Profitez.</p>
            <div className="hero-actions">
              <a className="btn primary" href={create}>
                {connected ? 'Mes événements' : 'Créer mon événement'}
              </a>
              <a className="btn" href={enter}>
                {connected ? 'Mon compte' : 'Se connecter'}
              </a>
            </div>
          </div>
          <figure className="hero-photo">
            <img src="/images/mariage.webp" alt="Réception couverte, visuel du format Mariage" />
          </figure>
        </section>

        <section className="landing-limit phases" aria-labelledby="rythme">
          <h2 id="rythme">Avant, le jour J, après</h2>
          <div className="phase-grid">
            <article>
              <h3>Avant</h3>
              <p>Les tâches et les moments sont regroupés par date, avant le jour de l’événement.</p>
            </article>
            <article>
              <h3>Jour J</h3>
              <p>Le déroulé horaire s’ouvre sur la grille. Le pupitre d’équipe suit la journée en cours.</p>
            </article>
            <article>
              <h3>Après</h3>
              <p>Les tâches et les moments qui suivent le jour J restent datés, sur la même grille.</p>
            </article>
          </div>
        </section>

        <section className="landing-limit features" id="fonctions" aria-labelledby="fonctions-titre">
          <h2 id="fonctions-titre">L’interface, telle qu’elle est</h2>
          <p className="section-lede">
            Les vues ci-dessous sont les écrans de Cadence. Les moments affichés viennent de la bibliothèque
            Mariage. Aucun invité, aucun tarif et aucun client n’y sont ajoutés.
          </p>
          <article className="feature">
            <div>
              <h3>Planning</h3>
              <p>
                Grille horaire par pistes. Un moment se pose, se déplace et s’étire par pas de 15 minutes. La
                bibliothèque propose des idées selon le type d’événement.
              </p>
            </div>
            <Shot>
              <PlanningShot plan={plan} day={0} />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Prestataires</h3>
              <p>Chaque fiche porte un rôle, un statut et le suivi du jour J. Les coordonnées restent vides tant qu’elles ne sont pas saisies.</p>
            </div>
            <Shot>
              <Providers
                plan={plan}
                open={() => {}}
                commit={async () => false}
                saving={false}
                readOnly={false}
                showSchedule={() => {}}
              />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Invités</h3>
              <p>Liste, réponses, foyers, repas, allergies, accessibilité, import et relance. Ici, la liste est encore vide.</p>
            </div>
            <Shot>
              <Guests plan={plan} preview={room} />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Plan de table</h3>
              <p>Tables rondes, carrées ou rectangulaires, déplacées sur le plan. Les places se comptent à partir des invités confirmés.</p>
            </div>
            <Shot>
              <Seating
                room={room}
                save={async () => false}
                saving={false}
                error=""
                clear={() => {}}
                edit={() => {}}
              />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Budget</h3>
              <p>Les vingt catégories du référentiel Cadence. Aucun montant n’est proposé : les lignes restent à estimer.</p>
            </div>
            <Shot>
              <Budget plan={plan} open={() => {}} commit={async () => false} saving={false} readOnly={false} />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Tâches</h3>
              <p>Cases à cocher, date relative au jour J, et lien possible vers un prestataire.</p>
            </div>
            <Shot>
              <Tasks plan={plan} open={() => {}} commit={async () => false} saving={false} readOnly={false} />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Playlist DJ</h3>
              <p>Les titres se rattachent à un moment. Deux liens distincts : les invités proposent, le DJ lit les titres validés.</p>
            </div>
            <Shot>
              <div className="playlist-sheet">
                <div className="music-tabs">
                  <button type="button" aria-pressed="true">
                    Sélection <b>0</b>
                  </button>
                  <button type="button">
                    Propositions <b>0</b>
                  </button>
                  <button type="button">Partager</button>
                </div>
                <div className="music-links">
                  <section className="music-link">
                    <strong>Invités · proposer un titre</strong>
                    <p className="form-note">
                      Les invités choisissent un moment et proposent un morceau. Vous validez chaque proposition.
                    </p>
                  </section>
                  <section className="music-link">
                    <strong>DJ · consulter la playlist</strong>
                    <p className="form-note">
                      Le DJ retrouve les titres validés, classés par horaire, et peut exporter la liste en CSV.
                    </p>
                  </section>
                </div>
              </div>
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Coordination du jour J</h3>
              <p>
                L’onglet Jour J ouvre le déroulé horaire. Le pupitre d’équipe distingue administrateur, prestataire,
                coordination et responsable de table.
              </p>
            </div>
            <Shot>
              <PlanningShot plan={plan} day={0} />
            </Shot>
          </article>
          <article className="feature">
            <div>
              <h3>Préparation hors connexion</h3>
              <p>Préparez un pack sur cet appareil avec une connexion internet, ou ouvrez un lien d’équipe déjà préparé.</p>
            </div>
            <Shot>
              <div className="offline-sheet">
                <OfflineButton plan={plan} />
                <p>
                  Préparez un pack sur cet appareil avec une connexion internet ou ouvrez votre lien d’équipe déjà
                  préparé.
                </p>
              </div>
            </Shot>
          </article>
        </section>

        <section className="landing-limit events" id="evenements" aria-labelledby="evenements-titre">
          <h2 id="evenements-titre">Douze types d’événements</h2>
          <p className="section-lede">Le référentiel déjà en place. Le mariage en fait partie, il n’est pas le seul.</p>
          <ul className="event-grid">
            {formats.map((format) => (
              <li key={format.id}>
                <a href={create}>
                  <img src={format.cover} alt="" />
                  <span>
                    <SymbolIcon name={format.icon} />
                    {format.name}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="landing-foot">
        <div className="landing-limit landing-foot-inner">
          <Logo />
          <a className="btn primary" href={create}>
            {connected ? 'Mes événements' : 'Créer mon événement'}
          </a>
          <a className="btn" href={enter}>
            {connected ? 'Mon compte' : 'Se connecter'}
          </a>
        </div>
      </footer>
    </div>
  );
}
