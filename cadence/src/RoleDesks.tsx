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
}: {
  role: DeskRole;
  section: string;
  status?: DeskStatus;
  plan?: Plan;
  room?: Room;
  onSection?: (id: string) => void;
}) {
  const nav = navFor(role);
  const active = nav.some((item) => item[0] === section) ? section : nav[0][0];
  if (status !== 'ready' || !plan) {
    const text = status === 'loading' ? 'Chargement de votre espace…' : status === 'revoked' ? 'Accès révoqué. Demandez un nouveau lien à l’organisateur.' : status === 'error' ? 'Accès impossible. Vérifiez le lien reçu.' : 'Aucun événement n’est encore ouvert dans cette interface.';
    return <Shell title="CADENCE" nav={nav} active={active} onSection={onSection}><p className="desk-state" role={status === 'error' || status === 'revoked' ? 'alert' : 'status'}>{text}</p></Shell>;
  }
  return (
    <Shell title={`${plan.title} · ${plan.date} · ${plan.venue}`} nav={nav} active={active} onSection={onSection}>
      {role === 'participant' && room && <ParticipantPane plan={plan} room={room} section={active} />}
      {role === 'provider' && <ProviderPane plan={plan} section={active} />}
      {role === 'team' && <TeamPane plan={plan} section={active} />}
    </Shell>
  );
}

function ParticipantPane({ plan, room, section }: { plan: Plan; room: Room; section: string }) {
  const [phase, setPhase] = useState<'before' | 'day' | 'after'>('before');
  const view = useMemo(() => participantView(plan, room, phase), [plan, room, phase]) as SiteViewData | null;
  const guest = room.people[0];
  const table = room.tables.find((item) => item.id === guest?.table);
  const programme = projectRoles(plan.moments).guest;
  if (!view) return <p role="alert">Le mini-site ne peut pas être projeté.</p>;
  if (section === 'evenements') return <section className="panel field-card"><h3>Mes événements</h3><p><b>{plan.title}</b></p><p>{plan.date} · {plan.venue}</p><p>Un seul événement est rattaché à ce jeton. En retrouver plusieurs attend l’identité commune.</p></section>;
  if (section === 'invitations') return <div className="desk-site"><div className="desk-phases" role="group" aria-label="Phase du mini-site">{(['before', 'day', 'after'] as const).map((item) => <button key={item} type="button" aria-pressed={phase === item} onClick={() => setPhase(item)}>{item === 'before' ? 'Avant' : item === 'day' ? 'Jour J' : 'Après'}</button>)}</div><SiteCanvas view={{ ...view, phase }} preview /></div>;
  if (section === 'programme') return <Rows moments={programme.map((moment) => ({ ...moment, place: 'Domaine des Ormes' }))} />;
  if (section === 'presence') return <section className="panel field-card"><h3>Ma présence</h3><p>{guest?.status === 'confirmed' ? 'Vous êtes indiqué présent dans cette démonstration.' : 'Votre réponse est en attente.'}</p><p>Avec un vrai laissez-passer, la confirmation passe par le mini-site. Ici, rien n’est enregistré.</p></section>;
  if (section === 'table') return <section className="panel field-card"><h3>Ma table</h3><p>{view.seat ? `${view.seat.table}` : 'La place n’est pas encore ouverte.'}</p><p>Les autres tables et les autres invités ne sont pas affichés.</p></section>;
  if (section === 'repas') return <section className="panel field-card"><h3>Mon repas</h3><p>{guest?.meal || 'Aucune préférence enregistrée.'}</p>{table ? <p>{table.name}</p> : null}</section>;
  if (section === 'informations') return <section className="panel field-card"><h3>Informations</h3><p>{view.places?.address}</p><p>{view.places?.routes}</p><p>{view.places?.parking}</p><p>Dernière minute : {view.flash || 'Aucune.'}</p><p>Cagnotte : non activée.</p></section>;
  return <section className="panel field-card"><h3>Souvenirs</h3><p>{view.memories || 'Aucun souvenir autorisé.'}</p><p>Suggestion musicale : {view.music[0] ? `${view.music[0].title} — ${view.music[0].artist}` : 'non ouverte'}.</p></section>;
}

function ProviderPane({ plan, section }: { plan: Plan; section: string }) {
  const [shape, setShape] = useState<'liste' | 'chrono' | 'journee'>('liste');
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
    return (
      <div>
        <div className="desk-phases" role="group" aria-label="Représentation de l’agenda">
          {([['liste', 'Liste'], ['chrono', 'Chronologie'], ['journee', 'Journée']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={shape === id} onClick={() => setShape(id)}>{label}</button>
          ))}
        </div>
        {shape === 'journee' ? <DayStrip moments={views.provider} /> : <Rows moments={views.provider} />}
        <p className="desk-note">Trois lectures des mêmes interventions. Ce n’est pas un second moteur de réservation.</p>
      </div>
    );
  }
  if (section === 'prestations') return <section className="panel field-card"><h3>Prestation</h3><p>{mine.role}</p><p>Liée à {plan.title}.</p></section>;
  if (section === 'contrats') return <section className="panel field-card"><h3>Contrats</h3><p>Aucun contrat d’un autre professionnel n’est chargé. Le vôtre n’est pas déposé sur cet essai.</p></section>;
  if (section === 'paiements') return <section className="panel field-card"><h3>Paiements</h3><p>Uniquement vos lignes. Engagé {ledger.committed} {ledger.currency}, payé {ledger.paid} {ledger.currency}.</p>{ledger.lines.map((line: { id: string; name: string; final: number | null; estimate: number }) => <div className="m-ledger-row" key={line.id}><span>{line.name}</span><b>{line.final ?? line.estimate} {ledger.currency}</b></div>)}<p className="desk-note">Aucun paiement n’est exécuté.</p></section>;
  if (section === 'documents') return <section className="panel field-card"><h3>Documents</h3><p>Aucun document ne vous est ouvert.</p></section>;
  if (section === 'missions') return <section className="panel field-card"><h3>Missions</h3>{missions.map((mission) => <p key={mission.id}>{mission.name}</p>)}</section>;
  return <div><h3 className="desk-event">Jour J · {mine.location || plan.venue}</h3><Rows moments={views.provider.filter((moment) => moment.start === 900 || moment.coverage)} /></div>;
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
  if (section === 'planning') return <Rows moments={views.guest} />;
  if (section === 'missions') return <section className="panel field-card"><h3>Mes missions</h3>{hidden.map((mission) => <label className="m-ledger-row" key={mission.id}><input type="checkbox" checked={done && mission.id === 'mission-ceremonie'} onChange={() => setDone((value) => !value)} /><span>{mission.name}<small>{mission.id === 'mission-ceremonie' ? ` ${clock(900)}` : ''}</small></span></label>)}<p className="desk-note">Case locale à l’aperçu. Aucune écriture, aucun envoi.</p></section>;
  if (section === 'equipe') return <section className="panel field-card"><h3>Équipe</h3><p>Vous voyez votre mission. Les missions des autres ne sont pas listées.</p></section>;
  if (section === 'contacts') return <section className="panel field-card"><h3>Contacts</h3><p>Aucun contact n’est marqué comme partagé avec vous.</p></section>;
  if (section === 'documents') return <section className="panel field-card"><h3>Documents</h3><p>Aucun document essentiel ne vous est ouvert.</p></section>;
  if (section === 'jour') return <Rows moments={views.team} />;
  return <section className="panel field-card"><h3>Hors connexion</h3><p>Le pack chiffré du Jour J reste le moteur. Cet écran ne télécharge rien.</p></section>;
}
