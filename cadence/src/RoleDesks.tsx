import { useMemo, useState, type ReactNode } from 'react';
import { vendorLedger, visibleMissions } from '../server/projection.js';
import { participantView } from './demo-view';
import { clock, projectRoles } from './four-views.js';
import type { Room } from './management';
import type { Plan } from './model';
import { SiteCanvas, type SiteViewData } from './SiteView';
import './management.css';
import './role-desk.css';

export type DeskRole = 'participant' | 'provider' | 'team';
export type DeskStatus = 'ready' | 'loading' | 'empty' | 'error' | 'revoked';

const participantNav = [
  ['evenements', 'Mes événements'],
  ['invitations', 'Invitations'],
  ['programme', 'Programme'],
  ['presence', 'Ma présence'],
  ['table', 'Ma table'],
  ['repas', 'Mon repas'],
  ['informations', 'Informations'],
  ['souvenirs', 'Souvenirs'],
] as const;

const providerNav = [
  ['evenements', 'Mes événements'],
  ['agenda', 'Agenda'],
  ['prestations', 'Prestations'],
  ['contrats', 'Contrats'],
  ['paiements', 'Paiements'],
  ['documents', 'Documents'],
  ['missions', 'Missions'],
  ['jour', 'Jour J'],
] as const;

const teamNav = [
  ['evenements', 'Mes événements'],
  ['planning', 'Planning'],
  ['missions', 'Mes missions'],
  ['equipe', 'Équipe'],
  ['contacts', 'Contacts'],
  ['documents', 'Documents'],
  ['jour', 'Jour J'],
  ['hors-ligne', 'Hors connexion'],
] as const;

// eslint-disable-next-line react-refresh/only-export-components -- shared by the landing selector and the desks
export function navFor(role: DeskRole) {
  if (role === 'provider') return providerNav;
  if (role === 'team') return teamNav;
  return participantNav;
}

function Shell({
  title,
  nav,
  active,
  onSection,
  children,
}: {
  title: string;
  nav: readonly (readonly [string, string])[];
  active: string;
  onSection?: (id: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="app-shell role-desk">
      <p className="desk-boundary">Jeton d’événement. L’identité Point Zéro, qui reliera plusieurs rôles, n’est pas encore en place. Le changement de rôle n’existe que dans la démonstration.</p>
      <header className="topbar">
        <div className="page-limit topbar-inner">
          <div className="brand-part"><strong>CADENCE</strong></div>
          <nav className="nav-tabs" aria-label="Navigation métier">
            {nav.map(([id, label]) => (
              <button key={id} type="button" className={id === active ? 'active' : ''} aria-current={id === active ? 'page' : undefined} onClick={() => onSection?.(id)}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="page-limit workspace">
        <p className="desk-event">{title}</p>
        {children}
      </main>
    </div>
  );
}

function Rows({ moments }: { moments: { id?: string; name: string; start?: number; end?: number; place?: string; coverage?: string }[] }) {
  if (!moments.length) return <p>Rien n’est ouvert pour cette vue.</p>;
  return (
    <section className="panel field-card">
      {moments.map((moment) => (
        <article className="field-row" key={(moment.id || moment.name) + String(moment.start)}>
          <span>{moment.start == null ? '—' : `${clock(moment.start)}${moment.end != null ? ` – ${clock(moment.end)}` : ''}`}</span>
          <div>
            <b>{moment.name}</b>
            <p>{moment.coverage || moment.place || 'Domaine des Ormes'}</p>
          </div>
        </article>
      ))}
    </section>
  );
}

export function RoleDesk({
  role,
  section,
  status = 'ready',
  plan,
  room,
  onSection,
  phase = 'before',
  shape,
  onShape,
}: {
  role: DeskRole;
  section: string;
  status?: DeskStatus;
  plan?: Plan;
  room?: Room;
  onSection?: (id: string) => void;
  phase?: 'before' | 'day' | 'after';
  shape?: 'liste' | 'chrono' | 'journee';
  onShape?: (shape: 'liste' | 'chrono' | 'journee') => void;
}) {
  const nav = navFor(role);
  const active = nav.some((item) => item[0] === section) ? section : nav[0][0];
  if (status !== 'ready' || !plan) {
    const text = status === 'loading' ? 'Chargement de votre espace…' : status === 'revoked' ? 'Accès révoqué. Demandez un nouveau lien à l’organisateur.' : status === 'error' ? 'Accès impossible. Vérifiez le lien reçu.' : 'Aucun événement n’est encore ouvert dans cette interface.';
    return <Shell title="CADENCE" nav={nav} active={active} onSection={onSection}><p className="desk-state" role={status === 'error' || status === 'revoked' ? 'alert' : 'status'}>{text}</p></Shell>;
  }
  return (
    <Shell title={`${plan.title} · ${plan.date} · ${plan.venue}`} nav={nav} active={active} onSection={onSection}>
      {role === 'participant' && room && <ParticipantPane plan={plan} room={room} section={active} phase={phase} />}
      {role === 'provider' && <ProviderPane plan={plan} section={active} shape={shape} onShape={onShape} />}
      {role === 'team' && <TeamPane plan={plan} section={active} />}
    </Shell>
  );
}

function countdown(date: string) {
  const days = Math.ceil((Date.parse(date) - Date.now()) / 86400000);
  if (Number.isNaN(days)) return 'Date à confirmer';
  if (days > 1) return `Dans ${days} jours`;
  if (days === 1) return 'Demain';
  if (days === 0) return 'Aujourd’hui';
  return 'La date de démonstration est passée';
}

function EventBand({ plan }: { plan: Plan }) {
  return (
    <header className="desk-band">
      <small>{countdown(plan.date)}</small>
      <b>{plan.title}</b>
      <span>{plan.date} · {plan.venue}</span>
    </header>
  );
}

export function MinisiteSlide({ plan, room, phase = 'before' }: { plan: Plan; room: Room; phase?: 'before' | 'day' | 'after' }) {
  const view = useMemo(() => participantView(plan, room, phase), [plan, room, phase]) as SiteViewData | null;
  if (!view) return <p role="alert">Le mini-site ne peut pas être projeté.</p>;
  return (
    <div className="desk-site">
      <SiteCanvas view={{ ...view, phase }} preview />
    </div>
  );
}

function ParticipantPane({ plan, room, section, phase }: { plan: Plan; room: Room; section: string; phase: 'before' | 'day' | 'after' }) {
  const view = useMemo(() => participantView(plan, room, phase), [plan, room, phase]) as SiteViewData | null;
  const guest = room.people[0];
  const table = room.tables.find((item) => item.id === guest?.table);
  const programme = projectRoles(plan.moments).guest;
  if (!view) return <p role="alert">Le mini-site ne peut pas être projeté.</p>;
  if (section === 'evenements') return <section className="panel field-card"><h3>Mes événements</h3><p><b>{plan.title}</b></p><p>{plan.date} · {plan.venue}</p><p>{countdown(plan.date)}</p><p>Un seul événement est rattaché à ce jeton. En retrouver plusieurs attend l’identité commune.</p></section>;
  if (section === 'invitations') return <div className="desk-site"><p className="desk-event">{plan.title} · {countdown(plan.date)}</p><SiteCanvas view={{ ...view, phase }} preview /></div>;
  if (section === 'programme') return <div className="desk-sheet"><EventBand plan={plan} /><Rows moments={programme.map((moment) => ({ ...moment, place: 'Domaine des Ormes' }))} /></div>;
  if (section === 'presence') return <div className="desk-sheet"><EventBand plan={plan} /><section className="desk-card"><small>Ma présence</small><b>{guest?.status === 'confirmed' ? 'Indiqué présent dans cette démonstration' : 'Réponse en attente'}</b><p>Avec un vrai laissez-passer, la confirmation passe par le mini-site. Ici, rien n’est enregistré.</p></section></div>;
  if (section === 'table') return <div className="desk-sheet"><EventBand plan={plan} /><section className="desk-card"><small>Ma table</small><b>{view.seat ? `${view.seat.table}` : 'La place n’est pas encore ouverte.'}</b><p>Les autres tables et les autres invités ne sont pas affichés.</p></section></div>;
  if (section === 'repas') return <div className="desk-sheet"><EventBand plan={plan} /><section className="desk-card"><small>Mon repas</small><b>{guest?.meal || 'Aucune préférence enregistrée.'}</b>{table ? <p>{table.name}</p> : null}</section></div>;
  if (section === 'informations') return <div className="desk-sheet"><EventBand plan={plan} /><div className="desk-board"><article className="desk-card"><small>Adresse</small><b>{view.places?.address}</b></article><article className="desk-card"><small>Itinéraire</small><b>{view.places?.routes}</b></article><article className="desk-card"><small>Stationnement</small><b>{view.places?.parking}</b></article><article className="desk-card"><small>Dernière minute</small><b>{view.flash || 'Aucune.'}</b><p>Cagnotte : non activée.</p></article></div></div>;
  return <div className="desk-sheet"><EventBand plan={plan} /><section className="desk-card"><small>Souvenirs</small><b>{view.memories || 'Aucun souvenir autorisé.'}</b><p>Suggestion musicale : {view.music[0] ? `${view.music[0].title} — ${view.music[0].artist}` : 'non ouverte'}.</p></section></div>;
}

function ProviderPane({ plan, section, shape, onShape }: { plan: Plan; section: string; shape?: 'liste' | 'chrono' | 'journee'; onShape?: (shape: 'liste' | 'chrono' | 'journee') => void }) {
  const [localShape, setLocalShape] = useState<'liste' | 'chrono' | 'journee'>('liste');
  const agenda = shape || localShape;
  const setAgenda = onShape || setLocalShape;
  const views = projectRoles(plan.moments);
  const mine = plan.providers.find((provider) => provider.id === 'photo') || plan.providers[0];
  const ledger = vendorLedger(
    {
      currency: 'EUR',
      lines: [
        { id: 'demo-photo', name: 'Reportage — ESSAI', provider: 'photo', stage: 'Réservé', final: 800, payments: [{ amount: 200, state: 'Payé', kind: 'Acompte' }] },
        { id: 'demo-traiteur', name: 'Repas caché', provider: 'repas', stage: 'Réservé', final: 4000, payments: [{ amount: 4000, state: 'Payé', kind: 'Solde' }] },
      ],
    },
    'photo',
  );
  const missions = visibleMissions(
    [{ id: 'm-photo', name: 'Couvrir la cérémonie religieuse', assignee: 'photo', day: 0, done: false, priority: true }],
    { role: 'vendor', target: 'photo' },
  );
  if (section === 'evenements') return <section className="panel field-card"><h3>Mes événements</h3><p><b>{plan.title}</b></p><p>{mine.name} · {mine.role}</p><p>Les autres professionnels ne sont pas listés. Plusieurs événements attendront l’identité commune.</p></section>;
  if (section === 'agenda') {
    const next = views.provider[0];
    return (
      <div>
        <div className="desk-metrics">
          <article><small>Prochaine intervention</small><b>{next ? `${clock(next.start)} · ${next.name}` : '—'}</b></article>
          <article><small>Engagé</small><b>{ledger.committed} {ledger.currency}</b></article>
          <article><small>Payé</small><b>{ledger.paid} {ledger.currency}</b></article>
        </div>
        {onShape ? null : (
          <div className="desk-phases" role="group" aria-label="Représentation de l’agenda">
            {([['liste', 'Liste'], ['chrono', 'Chronologie'], ['journee', 'Journée']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={agenda === id} onClick={() => setAgenda(id)}>{label}</button>
            ))}
          </div>
        )}
        {agenda === 'journee' ? <DayStrip moments={views.provider} /> : agenda === 'chrono' ? <Chrono moments={views.provider} /> : <Rows moments={views.provider} />}
        <p className="desk-note">Trois lectures des mêmes interventions. Ce n’est pas un second moteur de réservation.</p>
      </div>
    );
  }
  if (section === 'prestations') return <div className="desk-board"><article className="desk-card"><small>Prestation</small><b>{mine.role}</b><p>Liée à {plan.title}.</p></article><article className="desk-card"><small>Lieu</small><b>{mine.location || plan.venue}</b></article><article className="desk-card"><small>Journée</small><b>{plan.date}</b></article></div>;
  if (section === 'contrats') return <article className="desk-doc"><small>Contrat</small><b>Non déposé</b><p>Aucun contrat d’un autre professionnel n’est chargé. Le vôtre n’est pas déposé sur cet essai.</p></article>;
  if (section === 'paiements') return <div><div className="desk-metrics"><article><small>Engagé</small><b>{ledger.committed} {ledger.currency}</b></article><article><small>Payé</small><b>{ledger.paid} {ledger.currency}</b></article><article><small>Exécution</small><b>Aucune</b></article></div>{ledger.lines.map((line: { id: string; name: string; final: number | null; estimate: number }) => <div className="m-ledger-row" key={line.id}><span>{line.name}</span><b>{line.final ?? line.estimate} {ledger.currency}</b></div>)}<p className="desk-note">Aucun paiement n’est exécuté.</p></div>;
  if (section === 'documents') return <article className="desk-doc"><small>Documents</small><b>Aucun document ouvert</b><p>Rien ne vous est transmis dans cet essai.</p></article>;
  if (section === 'missions') return <div className="desk-board">{missions.map((mission) => <article className="desk-card" key={mission.id}><small>Mission</small><b>{mission.name}</b></article>)}</div>;
  return <div><h3 className="desk-event">Jour J · {mine.location || plan.venue}</h3><Rows moments={views.provider.filter((moment) => moment.start === 900 || moment.coverage)} /></div>;
}

function Chrono({ moments }: { moments: { name: string; start?: number }[] }) {
  if (!moments.length) return <p>Rien n’est ouvert pour cette vue.</p>;
  return (
    <ol className="desk-chrono">
      {moments.map((moment) => (
        <li key={moment.name + String(moment.start)}>
          <small>{moment.start == null ? '—' : clock(moment.start)}</small>
          <b>{moment.name}</b>
        </li>
      ))}
    </ol>
  );
}

function DayStrip({ moments }: { moments: { name: string; start?: number; end?: number }[] }) {
  const hours = [8, 10, 12, 14, 15, 16, 18, 20];
  return (
    <section className="panel field-card">
      {hours.map((hour) => {
        const hit = moments.filter((moment) => moment.start != null && Math.floor(moment.start / 60) === hour);
        return <article className="field-row" key={hour}><span>{String(hour).padStart(2, '0')}:00</span><div>{hit.length ? hit.map((moment) => <b key={moment.name}>{moment.name}</b>) : <p> </p>}</div></article>;
      })}
    </section>
  );
}

function TeamPane({ plan, section }: { plan: Plan; section: string }) {
  const views = projectRoles(plan.moments);
  const [done, setDone] = useState(false);
  const hidden = visibleMissions(
    [...views.team.map((mission) => ({ id: mission.id, name: mission.name, assignee: mission.assignee, day: 0, done: false, priority: true })), { id: 'secret', name: 'Brief privé cuisine', assignee: 'autre', day: 0, done: false, priority: true }],
    { role: 'member', target: 'lea' },
  );
  if (section === 'evenements') return <section className="panel field-card"><h3>Mes événements</h3><p><b>{plan.title}</b></p><p>Coordination · Léa</p></section>;
  if (section === 'planning') return <div className="desk-sheet"><EventBand plan={plan} /><Rows moments={views.guest} /></div>;
  if (section === 'missions') return <section className="desk-card"><small>Mes missions</small>{hidden.map((mission) => <label className="m-ledger-row" key={mission.id}><input type="checkbox" checked={done && mission.id === 'mission-ceremonie'} onChange={() => setDone((value) => !value)} /><span>{mission.name}<small>{mission.id === 'mission-ceremonie' ? ` ${clock(900)}` : ''}</small></span></label>)}<p className="desk-note">Case locale à l’aperçu. Aucune écriture, aucun envoi.</p></section>;
  if (section === 'equipe') return <section className="desk-card"><small>Équipe sur le terrain</small><ul className="desk-people">{[['Léa Bernard','Coordination','/images/portrait3.webp'],['Camille Martin','Accueil','/images/portrait1.webp'],['Alex Moreau','Régie','/images/portrait2.webp']].map(([name, role, src]) => <li key={name}><img src={src} alt="" /><b>{name}</b><span>{role}</span></li>)}</ul><p>Même journée de démonstration. Les missions des autres ne sont pas listées.</p></section>;
  if (section === 'contacts') return <article className="desk-doc"><small>Contacts autorisés</small><b>Aucun contact partagé</b><p>Aucun contact n’est marqué comme partagé avec vous.</p></article>;
  if (section === 'documents') return <article className="desk-doc"><small>Documents</small><b>Aucun document essentiel</b><p>Aucun document essentiel ne vous est ouvert.</p></article>;
  if (section === 'jour') return <div className="desk-sheet"><EventBand plan={plan} /><Rows moments={views.team} /></div>;
  return <article className="desk-doc"><small>Hors connexion</small><b>Pack non téléchargé</b><p>Le pack chiffré du Jour J reste le moteur. Cet écran ne télécharge rien.</p></article>;
}
