import { useEffect, useState } from 'react';
import { Copy, ExternalLink, LoaderCircle, Plus } from 'lucide-react';
import type { Plan } from './model';
import { errText, request } from './model';
import type { Access, Table } from './management';
import { Choices, Field } from './ManagementUI';
import { ConfirmDelete, Dialog } from './ui';
const roles = { coordinator: 'Coordinateur', table: 'Responsable de table', vendor: 'Prestataire invité' };
export function AccessForm({ plan, close }: { plan: Plan; close: () => void }) {
  const [data, set] = useState<{ access: Access[]; tables: Table[] }>();
  const [name, type] = useState('');
  const [role, choose] = useState<Access['role']>('coordinator');
  const [target, pick] = useState('');
  const [finance, grant] = useState(false);
  const [place, move] = useState(true);
  const [needs, allow] = useState(false);
  const [error, alert] = useState('');
  const [busy, wait] = useState(false);
  const [msg, notify] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let ok = true;
    request<{ access: Access[]; tables: Table[] }>(`access?eventId=${plan.id}`)
      .then((d) => {
        if (ok) set(d);
      })
      .catch((e) => {
        if (ok) alert(errText(e));
      });
    return () => {
      ok = false;
    };
  }, [plan.id, attempt]);
  async function change(id = '') {
    if (busy) return;
    alert('');
    wait(true);
    notify('');
    try {
      await request('access', id ? 'DELETE' : 'POST', {
        eventId: plan.id,
        id,
        role,
        name,
        target,
        place,
        needs,
        finance,
      });
      type('');
      retry((n) => n + 1);
    } catch (e) {
      alert(errText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      wide
      title="Accès de l’équipe"
      close={close}
      error={error}
      description="Vous êtes administrateur. Chaque lien privé donne accès à une vue limitée du jour J. Transmettez-le uniquement à son destinataire."
    >
      {!data ? (
        error ? (
          <button
            className="btn m-6"
            onClick={() => {
              alert('');
              retry((n) => n + 1);
            }}
          >
            Réessayer
          </button>
        ) : (
          <LoaderCircle className="spin m-6" />
        )
      ) : (
        <div className="form-body">
          <div className="form-cols">
            <Field label="Nom du destinataire" value={name} onChange={type} max={110} />
            <Choices
              label="Rôle"
              value={role}
              choices={Object.entries(roles).map(([id, name]) => ({ id, name }))}
              onChange={(r) => {
                choose(r as Access['role']);
                pick('');
                grant(false);
                allow(false);
              }}
            />
          </div>
          {role === 'coordinator' ? (
            <>
              <p className="form-note">
                Planning, annuaire, invités, tâches et journal opérationnel. Statuts et notes modifiables.
              </p>
              <label className="check-label">
                <input type="checkbox" checked={place} onChange={(e) => move(e.target.checked)} />
                Modifier les affectations de table
              </label>
              <label className="check-label">
                <input type="checkbox" checked={finance} onChange={(e) => grant(e.target.checked)} />
                Consulter les totaux financiers
              </label>
            </>
          ) : (
            <>
              <Choices
                label={role === 'vendor' ? 'Prestataire' : 'Table'}
                empty="Choisir…"
                value={target}
                onChange={pick}
                choices={role === 'vendor' ? plan.providers : data.tables}
              />
              <p className="form-note">
                {role === 'vendor'
                  ? 'Ses propres interventions et consignes uniquement.'
                  : 'Invités de cette table uniquement, en consultation.'}
              </p>
            </>
          )}
          {role !== 'vendor' && (
            <label className="check-label">
              <input type="checkbox" checked={needs} onChange={(e) => allow(e.target.checked)} />
              Afficher repas, allergies et besoins d’accessibilité
            </label>
          )}
          <button
            className="btn primary"
            disabled={!name.trim() || busy || (role !== 'coordinator' && !target)}
            onClick={() => void change()}
          >
            <Plus size={16} />
            Créer un accès privé
          </button>
          {!!data.access.length && (
            <>
              <b>Liens actifs · {data.access.length}</b>
              <p className="form-note">
                Les droits sont vérifiés à chaque synchronisation. La révocation ne peut pas effacer une copie sur
                un appareil encore déconnecté.
              </p>
            </>
          )}
          {data.access.map((a) => {
            const url = new URL(window.location.pathname, window.location.origin);
            url.searchParams.set('equipe', a.id);
            return (
              <div className="m-card" key={a.id}>
                <div className="m-head">
                  <b>
                    {a.name} · {roles[a.role]}
                  </b>
                  <ConfirmDelete label={'Révoquer ' + a.name} disabled={busy} remove={() => void change(a.id)} />
                </div>
                <p className="form-note">
                  {a.target
                    ? (a.role === 'vendor' ? plan.providers : data.tables).find((t) => t.id === a.target)?.name ||
                      'Cible supprimée'
                    : 'Coordination'}
                  {a.needs ? ' · besoins' : ''}
                  {a.finance ? ' · totaux financiers' : ''}
                  {a.place ? ' · placement' : ''}
                </p>
                <div className="share-field">
                  <input
                    readOnly
                    aria-label={'Lien de ' + a.name}
                    value={url.href}
                    onClick={(e) => e.currentTarget.select()}
                  />
                  <button
                    className="btn slim"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url.href);
                        notify('Lien copié');
                      } catch {
                        notify('Sélectionnez et copiez le lien manuellement.');
                      }
                    }}
                  >
                    <Copy size={15} />
                    Copier
                  </button>
                  <a href={url.href} target="_blank" rel="noreferrer" className="icon-btn" title="Aperçu">
                    <ExternalLink size={16} />
                  </a>
                </div>
              </div>
            );
          })}
          {msg && <p role="status">{msg}</p>}
        </div>
      )}
    </Dialog>
  );
}
