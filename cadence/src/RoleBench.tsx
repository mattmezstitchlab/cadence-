import { useState } from 'react';
import { capabilities, fixtureEvent, supportBrief, type RoleId } from './access-matrix.js';
import './role-bench.css';

const roles: { id: RoleId; label: string }[] = [
  { id: 'organizer', label: 'Organisateur' },
  { id: 'guest', label: 'Invité' },
  { id: 'provider', label: 'Prestataire' },
  { id: 'team', label: 'Équipe' },
];

const seen = new Set(['exists', 'partial', 'reusable']);

export function RoleBench() {
  const [role, setRole] = useState<RoleId>('guest');
  const brief = supportBrief(fixtureEvent);
  const rows = capabilities.filter((item) => seen.has(item[role]) || item[role] === 'to-build');
  return (
    <main className="role-bench">
      <p className="role-banner" role="status">ESSAI — données fictives. Aucune base, aucun invité réel, aucune commande.</p>
      <header>
        <p>CADENCE · préparation des rôles</p>
        <h1>{fixtureEvent.title}</h1>
        <p>{fixtureEvent.date} · {fixtureEvent.venue}</p>
      </header>
      <div className="role-switch" role="tablist" aria-label="Choisir une interface">
        {roles.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={role === item.id} onClick={() => setRole(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <ul className="role-list">
        {rows.map((item) => (
          <li key={item.id} data-status={item[role]}>
            <strong>{item.label}</strong>
            <span>{item[role] === 'to-build' ? 'À construire' : item[role] === 'partial' || item[role] === 'reusable' ? 'Partiel, à réutiliser' : 'Déjà en place'}</span>
            <p>{item.note}</p>
          </li>
        ))}
      </ul>
      <section>
        <h2>Commande de supports</h2>
        <p>{brief.note}</p>
        <dl>
          <div><dt>Événement</dt><dd>{brief.title}</dd></div>
          <div><dt>Date</dt><dd>{brief.date}</dd></div>
          <div><dt>Lieu</dt><dd>{brief.venue}</dd></div>
          <div><dt>Transmission</dt><dd>Aucune</dd></div>
        </dl>
      </section>
    </main>
  );
}
