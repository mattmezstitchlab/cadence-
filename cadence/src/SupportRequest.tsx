import { useState } from 'react';
import { supportDraft, supportKinds } from '../server/projection.js';
import type { Plan } from './model';

export function SupportRequest({ plan }: { plan: Plan }) {
  const [kinds, setKinds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [ready, setReady] = useState(false);
  const draft = supportDraft(plan, kinds);
  return (
    <section className="secondary">
      <div className="section-title"><h2>Communication</h2></div>
      <div className="panel" style={{ display: 'grid', gap: 16, padding: 20 }}>
        <p>Préparer une demande de création pour AIME ONE. Rien n’est envoyé : la réception sécurisée n’est pas ouverte.</p>
        <fieldset>
          <legend>Supports</legend>
          {supportKinds.map((kind) => (
            <label key={kind} style={{ display: 'flex', gap: 8, minHeight: 36, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={kinds.includes(kind)}
                onChange={() => {
                  setReady(false);
                  setKinds(kinds.includes(kind) ? kinds.filter((item) => item !== kind) : [...kinds, kind]);
                }}
              />
              {kind}
            </label>
          ))}
        </fieldset>
        <h3>Aperçu des informations qui pourraient être partagées</h3>
        <dl>
          <div><dt>Événement</dt><dd>{draft.title || '—'}</dd></div>
          <div><dt>Date</dt><dd>{draft.date || '—'}</dd></div>
          <div><dt>Lieu</dt><dd>{draft.venue || '—'}</dd></div>
          <div><dt>Supports</dt><dd>{draft.kinds.join(', ') || 'Aucun'}</dd></div>
          <div><dt>Liste des invités</dt><dd>Non incluse</dd></div>
        </dl>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={agreed} onChange={(event) => { setAgreed(event.target.checked); setReady(false); }} />
          J’autorise le partage de ces trois informations, et de rien d’autre.
        </label>
        <button
          className="btn primary"
          type="button"
          disabled={!agreed || draft.kinds.length === 0}
          onClick={() => setReady(true)}
        >
          Préparer la demande
        </button>
        {ready && <p role="status">Demande préparée sur cet appareil. Aucune transmission n’a eu lieu.</p>}
      </div>
    </section>
  );
}
