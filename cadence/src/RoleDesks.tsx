import { useMemo, useState } from 'react';
import { vendorLedger, visibleMissions } from '../server/projection.js';
import { participantView } from './demo-view';
import type { Room } from './management';
import type { Plan } from './model';
import { SiteCanvas, type SiteViewData } from './SiteView';
import './role-desk.css';

export type DeskRole = 'participant' | 'provider' | 'team';
export type DeskStatus = 'ready' | 'loading' | 'empty' | 'error' | 'revoked';

const participantNav = [
  ['evenements', 'Mes événements'],
  ['invitations', 'Mes invitations'],
  ['presence', 'Ma présence'],
  ['programme', 'Programme'],
  ['acces', 'Accès et lieux'],
  ['table', 'Ma table'],
  ['repas', 'Mon repas'],
  ['souvenirs', 'Souvenirs'],
] as const;

const providerNav = [
  ['evenements', 'Mes événements'],
  ['agenda', 'Agenda'],
  ['prestations', 'Mes prestations'],
  ['horaires', 'Mes horaires'],
  ['contrats', 'Mes contrats'],
  ['paiements', 'Mes paiements'],
  ['interlocuteurs', 'Mes interlocuteurs'],
  ['missions', 'Mes missions'],
  ['jour', 'Jour J'],
  ['historique', 'Historique'],
] as const;

const teamNav = [
  ['evenements', 'Mes événements'],
  ['planning', 'Planning partagé'],
  ['missions', 'Mes missions'],
  ['contacts', 'Contacts autorisés'],
  ['documents', 'Documents partagés'],
  ['coordination', 'Coordination'],
  ['jour', 'Jour J'],
  ['hors-ligne', 'Hors connexion'],
] as const;

export function navFor(role: DeskRole) {
  if (role === 'provider') return providerNav;
  if (role === 'team') return teamNav;
  return participantNav;
}

function Boundary() {
  return (
    <p className="desk-boundary">Accès par jeton d’événement. Ce n’est pas encore l’identité Point Zéro, qui pourra relier plusieurs rôles plus tard.</p>
  );
}

function State({ status }: { status: DeskStatus }) {
  if (status === 'loading') return <p className="desk-state" role="status">Chargement de votre espace…</p>;
  if (status === 'revoked') return <p className="desk-state" role="alert">Accès révoqué. Demandez un nouveau lien à l’organisateur.</p>;
  if (status === 'error') return <p className="desk-state" role="alert">Accès impossible. Vérifiez le lien reçu.</p>;
  if (status === 'empty') return <p className="desk-state">Aucun événement n’est encore ouvert dans cette interface.</p>;
  return null;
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
  return (
    <section className={'role-desk role-desk-' + role} aria-label={role === 'participant' ? 'Espace participant' : role === 'provider' ? 'Bureau prestataire' : 'Bureau d’équipe'}>
      <Boundary />
      <header className="desk-bar">
        <p>{plan?.title || 'CADENCE'}</p>
        <nav aria-label="Navigation métier">
          {nav.map(([id, label]) => (
            <button key={id} type="button" aria-current={id === active ? 'page' : undefined} onClick={() => onSection?.(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <State status={status} />
      {status === 'ready' && plan && room && role === 'participant' && <ParticipantPane plan={plan} room={room} section={active} />}
      {status === 'ready' && plan && role === 'provider' && <ProviderPane plan={plan} section={active} />}
      {status === 'ready' && plan && role === 'team' && <TeamPane plan={plan} section={active} />}
    </section>
  );
}

function ParticipantPane({ plan, room, section }: { plan: Plan; room: Room; section: string }) {
  const [phase, setPhase] = useState<'before' | 'day' | 'after'>('before');
  const view = useMemo(() => participantView(plan, room, phase), [plan, room, phase]) as SiteViewData | null;
  const guest = room.people[0];
  const table = room.tables.find((item) => item.id === guest?.table);
  if (!view) return <p className="desk-state" role="alert">Le mini-site ne peut pas être projeté.</p>;
  return (
    <div className="desk-body">
      {section === 'evenements' && (
        <article className="desk-card">
          <h2>Mes événements</h2>
          <p><strong>{plan.title}</strong></p>
          <p>{plan.date} · {plan.venue}</p>
          <p>Un seul événement de démonstration. Plusieurs événements demanderont l’identité commune, qui n’existe pas encore.</p>
        </article>
      )}
      {section === 'invitations' && (
        <div className="desk-site">
          <div className="desk-phases" role="group" aria-label="Phase du mini-site">
            {(['before', 'day', 'after'] as const).map((item) => (
              <button key={item} type="button" aria-pressed={phase === item} onClick={() => setPhase(item)}>
                {item === 'before' ? 'Avant' : item === 'day' ? 'Jour J' : 'Après'}
              </button>
            ))}
          </div>
          <SiteCanvas view={{ ...view, phase }} preview />
        </div>
      )}
      {section === 'presence' && <article className="desk-card"><h2>Ma présence</h2><p>Dans l’aperçu, la réponse n’est pas enregistrée. Avec un vrai laissez-passer, la confirmation passe par le mini-site.</p><p>Statut de démonstration : {guest?.status === 'confirmed' ? 'Présent' : 'En attente'}.</p></article>}
      {section === 'programme' && <article className="desk-card"><h2>Programme autorisé</h2><ul>{view.program.map((moment) => <li key={moment.name + moment.start}>{moment.start} — {moment.name}</li>)}</ul></article>}
      {section === 'acces' && <article className="desk-card"><h2>Accès et lieux</h2><p>{view.places?.venue}</p><p>{view.places?.address}</p><p>{view.places?.routes}</p><p>{view.places?.parking}</p></article>}
      {section === 'table' && <article className="desk-card"><h2>Ma table</h2><p>{view.seat ? `${view.seat.table}, ${view.seat.places} place` : 'La place n’est pas encore ouverte.'}</p><p>Les autres tables ne sont pas affichées.</p></article>}
      {section === 'repas' && <article className="desk-card"><h2>Mon repas</h2><p>{guest?.meal || 'Aucune préférence enregistrée.'}</p>{table ? <p>Table : {table.name}</p> : null}</article>}
      {section === 'souvenirs' && <article className="desk-card"><h2>Souvenirs</h2><p>{view.memories || 'Aucun souvenir autorisé pour le moment.'}</p><p>Dernière minute : {view.flash || 'Aucune.'}</p><p>Cagnotte : non activée dans cette démonstration.</p><p>Suggestion musicale autorisée : {view.music[0] ? `${view.music[0].title} — ${view.music[0].artist}` : 'non ouverte'}.</p></article>}
    </div>
  );
}

function ProviderPane({ plan, section }: { plan: Plan; section: string }) {
  const vendorId = 'photo';
  const ledger = vendorLedger(
    {
      currency: 'EUR',
      lines: [
        { id: 'demo-photo', name: 'Reportage — ESSAI', provider: 'photo', stage: 'Réservé', final: 800, payments: [{ amount: 200, state: 'Payé', kind: 'Acompte' }] },
        { id: 'demo-traiteur', name: 'Repas — ne doit pas apparaître', provider: 'repas', stage: 'Réservé', final: 4000, payments: [{ amount: 4000, state: 'Payé', kind: 'Solde' }] },
      ],
    },
    vendorId,
  );
  const mine = plan.providers.find((provider) => provider.id === vendorId) || plan.providers[0];
  const moments = plan.moments.filter((moment) => moment.provider === mine.id);
  const missions = visibleMissions(
    [{ id: 'm-photo', name: 'Repérer la cérémonie', assignee: vendorId, day: 0, done: false, priority: true }],
    { role: 'vendor', target: vendorId },
  );
  return (
    <div className="desk-body">
      <article className="desk-card">
        <p className="desk-kicker">ESSAI · {mine.name}</p>
        {section === 'evenements' && <><h2>Mes événements</h2><p>{plan.title}</p><p>Les autres professionnels de la journée ne sont pas listés ici.</p></>}
        {section === 'agenda' && <><h2>Agenda</h2><ul>{moments.map((moment) => <li key={moment.id}>{moment.name}</li>)}</ul></>}
        {section === 'prestations' && <><h2>Ma prestation</h2><p>{mine.role}</p></>}
        {section === 'horaires' && <><h2>Mes horaires</h2><p>Arrivée prévue : {mine.arrival || 'à confirmer'}</p></>}
        {section === 'contrats' && <><h2>Mes contrats</h2><p>Aucun contrat d’un autre professionnel n’est chargé. Le vôtre n’est pas encore déposé sur cet événement d’essai.</p></>}
        {section === 'paiements' && <><h2>Mes paiements</h2><p>Isolés sur votre fiche. Engagé {ledger.committed} {ledger.currency}, payé {ledger.paid} {ledger.currency}.</p><ul>{ledger.lines.map((line) => <li key={line.id}>{line.name}</li>)}</ul></>}
        {section === 'interlocuteurs' && <><h2>Mes interlocuteurs</h2><p>Seul un contact marqué comme partagé avec vous apparaîtrait ici. Aucun n’est ouvert dans l’essai.</p></>}
        {section === 'missions' && <><h2>Mes missions</h2><ul>{missions.map((mission) => <li key={mission.id}>{mission.name}</li>)}</ul></>}
        {section === 'jour' && <><h2>Jour J</h2><p>{moments[0]?.name || 'Aucun moment ne vous est attribué.'}</p><p>Lieu : {mine.location || plan.venue}</p></>}
        {section === 'historique' && <><h2>Historique</h2><p>Cette démonstration ne contient qu’un événement. L’historique multi-événements attend l’identité Point Zéro.</p></>}
      </article>
    </div>
  );
}

function TeamPane({ plan, section }: { plan: Plan; section: string }) {
  const person = 'lea';
  const missions = visibleMissions(
    [
      { id: 't-lea', name: 'Accueillir les témoins', assignee: person, day: 0, done: false, priority: true },
      { id: 't-private', name: 'Mission d’une autre personne', assignee: 'autre', day: 0, done: false, priority: true },
    ],
    { role: 'member', target: person },
  );
  const shared = plan.moments.filter((moment) => moment.day === 0).slice(0, 4);
  return (
    <div className="desk-body">
      <article className="desk-card">
        <p className="desk-kicker">ESSAI · mission attribuée à Léa</p>
        {section === 'evenements' && <><h2>Mes événements</h2><p>{plan.title}</p></>}
        {section === 'planning' && <><h2>Planning partagé</h2><ul>{shared.map((moment) => <li key={moment.id}>{moment.name}</li>)}</ul></>}
        {section === 'missions' && <><h2>Mes missions</h2><ul>{missions.map((mission) => <li key={mission.id}>{mission.name}</li>)}</ul><p>La mission d’une autre personne n’est pas dans cette liste.</p></>}
        {section === 'contacts' && <><h2>Contacts autorisés</h2><p>Aucun contact n’est marqué comme partagé avec l’équipe dans cet essai.</p></>}
        {section === 'documents' && <><h2>Documents partagés</h2><p>Aucun document essentiel ne vous a été ouvert.</p></>}
        {section === 'coordination' && <><h2>Coordination</h2><p>Les consignes de dernière minute apparaissent ici lorsqu’elles vous sont adressées.</p></>}
        {section === 'jour' && <><h2>Jour J</h2><p>{plan.venue} · {plan.date}</p></>}
        {section === 'hors-ligne' && <><h2>Hors connexion</h2><p>Le pack chiffré du Jour J reste le moteur. Cet écran ne télécharge rien.</p></>}
      </article>
    </div>
  );
}
