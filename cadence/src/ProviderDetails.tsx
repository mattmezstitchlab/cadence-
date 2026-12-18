import { useState } from 'react';
import { providerCard } from './card-import';
import { ArrowRight, ChevronRight, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import type { EditorProps } from './Editors';
import type { Provider, Controls } from './model';
import { duration, minutes, newId, range, request, sortTime, updateList, dayName } from './model';
import {
  contracts,
  fmtDate,
  incidentName,
  money,
  newLine,
  operational,
  paid,
  paymentStatus,
  soon,
  ticks,
  totals,
} from './management';
import type { Audit, Contact, VendorInfo } from './management';
import { Alerts, Choices, Drawer, Field, Files, History, Pill, Tabs } from './ManagementUI';
import type { Warning } from './ManagementUI';
import { rememberPhoto } from './faces';
import { Avatar, Dialog, Empty, IconButton } from './ui';

const tabs = ['Résumé', 'Contrat & paiements', 'Jour J', 'Historique'];
export function ProviderAlerts(props: Controls) {
  const { plan, open } = props;
  const alerts: Warning[] = [];
  for (const p of plan.providers) {
    if (p.status === 'Annulé' || p.status === 'Terminé') continue;
    const add = (key: string, message: string, section: number) =>
      alerts.push({
        id: `${p.id}_${key}`,
        owner: p.owner,
        message: `${p.name} · ${message}`,
        go: () => open({ kind: 'provider', value: p, section }),
      });
    if (p.status !== 'Confirmé' || !p.signature) add('contract', 'Contrat à confirmer', 1);
    if (!p.emergency) add('emergency', 'Contact d’urgence manquant', 2);
    if (!p.arrival || !p.location || !p.onsite) add('info', 'Arrivée, lieu ou référent à préciser', 2);
    if (soon(p.expiry || '', 14)) add('expiry', `Offre à confirmer · ${fmtDate(p.expiry!)}`, 1);
    for (const l of plan.book.lines.filter((l) => l.provider === p.id)) {
      for (const pay of ticks(l))
        if (soon(pay.due) || pay.state === 'En retard')
          alerts.push({
            id: pay.id,
            message: `${p.name} · ${pay.kind} ${fmtDate(pay.due)} · ${paymentStatus(pay)}`,
            owner: l.owner || p.owner,
            go: () => open({ kind: 'expense', value: l, section: 2 }),
          });
      for (const q of l.quotes)
        if (!q.accepted && soon(q.valid, 14))
          alerts.push({
            id: q.id,
            message: `${p.name} · ${q.name} · ${fmtDate(q.valid)}`,
            owner: l.owner || p.owner,
            go: () => open({ kind: 'expense', value: l, section: 1 }),
          });
    }
  }
  return <Alerts alerts={alerts} {...props} />;
}
export function Times({ p }: { p: Provider }) {
  const period = p.arrival && p.departure ? (minutes(p.departure) - minutes(p.arrival) + 1440) % 1440 : 0;
  return (
    <span>
      {p.arrival || 'Arrivée à préciser'}
      {p.departure && ' → ' + p.departure}
      {period > 0 && ` · ${duration(period)}`}
    </span>
  );
}
export function Directory({ plan, open, commit, saving, providers }: Controls & { providers: Provider[] }) {
  const rows = providers
    .filter((p) => p.directory)
    .sort((a, b) => (a.arrival || '99').localeCompare(b.arrival || '99'));
  return (
    <div className="panel directory-list">
      {!rows.length && (
        <Empty>Dans la fiche d’un prestataire confirmé, cochez « Inclure dans l’annuaire du jour J ».</Empty>
      )}
      {rows.map((p) => (
        <section className="directory-entry" key={p.id}>
          <button onClick={() => open({ kind: 'provider', value: p, section: 2 })}>
            <Avatar person={p} size={52} />
            <span>
              <b>{p.name}</b>
              <small>{p.contact || p.role}</small>
            </span>
          </button>
          <div>
            <b>
              <Times p={p} />
            </b>
            <p>{p.location || p.address || plan.venue}</p>
            <p>{p.instructions}</p>
          </div>
          <div>
            {p.phone && <a href={'tel:' + p.phone}>{p.phone}</a>}
            {p.emergency && <a href={'tel:' + p.emergency}>Urgence : {p.emergency}</a>}
            <small>{p.onsite}</small>
          </div>
          <Choices
            disabled={saving}
            label="Statut opérationnel"
            choices={operational}
            value={incidentName(p)}
            onChange={(operation) =>
              void commit(
                { ...plan, providers: updateList(plan.providers, { ...p, operation }) },
                'Statut mis à jour',
              )
            }
          />
        </section>
      ))}
    </div>
  );
}
export function ProviderForm(props: EditorProps & { item: Provider; section?: number }) {
  const { plan, commit, saving, open, item, close, error, readOnly } = props;
  const [p, set] = useState<Provider>({ status: contracts[0], operation: operational[0], ...item });
  const [tab, select] = useState(props.section || 0);
  const [busy, setBusy] = useState(false);
  const [note, write] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [cardNotice, setCardNotice] = useState('');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const reusable = (props.reusableProviders || []).filter((entry, index, all) =>
    all.findIndex(other => JSON.stringify(other) === JSON.stringify(entry)) === index &&
    (entry.name + ' ' + entry.role).toLowerCase().includes(directoryQuery.toLowerCase().trim())
  ).slice(0, 30);
  const [kind, setKind] = useState('Note');
  const exists = plan.providers.some((o) => o.id === p.id);
  const lines = plan.book.lines.filter((l) => l.provider === item.id);
  const totalsFor = totals(lines);
  const cash = (v: number) => money(v, plan.book.currency);
  const timeline = plan.moments.filter((m) => m.provider === item.id).sort(sortTime);
  const history = plan.book.journal.filter((h) => h.entity === p.id || lines.some((l) => l.id === h.entity));
  const patch = (delta: Partial<Provider>) => set({ ...p, ...delta });
  async function photo(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 3000000) {
      setPhotoError('Choisissez une image JPEG, PNG ou WebP de 3 Mo maximum.');
      return;
    }
    setBusy(true);
    setPhotoError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error('Fichier illisible.'));
        reader.readAsDataURL(file);
      });
      const ref = await request<{ id: string; name: string; type: string; size: number }>('documents', 'POST', {
        eventId: plan.id,
        base64,
        name: file.name,
        type: file.type,
      });
      rememberPhoto(ref.id, base64);
      patch({
        avatar: ref.id,
        docs: [...(p.docs || []), { ...ref, kind: 'Autre', essential: false }],
      });
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Import de la photo impossible.');
    } finally {
      setBusy(false);
    }
  }
  const field = (key: keyof Omit<VendorInfo, 'docs' | 'directory'>, label: string, type = 'text') => (
    <Field label={label} type={type} value={p[key]} onChange={(s) => patch({ [key]: s })} />
  );
  const unsaved =
    JSON.stringify({ ...item, status: item.status || contracts[0], operation: incidentName(item) }) !==
      JSON.stringify({ ...item, ...p }) || !!note.trim();
  async function save() {
    const entry: Audit = {
      id: newId(),
      at: new Date().toISOString(),
      entity: p.id,
      kind,
      message: note.trim(),
      author: 'Organisateur',
    };
    const next = {
      ...plan,
      providers: updateList(plan.providers, { ...p, name: p.name.trim() }),
      book: { ...plan.book, journal: note.trim() ? [...plan.book.journal, entry] : plan.book.journal },
    };
    if (await commit(next, exists ? 'Prestataire modifié' : 'Prestataire ajouté')) close();
  }
  async function remove() {
    const clear = <T extends { provider: string }>(m: T) => (m.provider === p.id ? { ...m, provider: '' } : m);
    if (
      await commit(
        {
          ...plan,
          providers: plan.providers.filter((o) => o.id !== p.id),
          moments: plan.moments.map(clear),
          tasks: plan.tasks.map(clear),
          book: { ...plan.book, lines: plan.book.lines.map(clear) },
        },
        'Prestataire supprimé',
      )
    )
      close();
  }
  if (readOnly)
    return (
      <Dialog title={p.name || 'Prestataire'} close={close}>
        <div className="readonly-details">
          <p>
            <Avatar person={p} size={48} eventId={plan.id} />
            {p.name}
            {p.role ? ` · ${p.role}` : ''}
          </p>
          {p.phone && <p>{p.phone}</p>}
          {p.email && <p>{p.email}</p>}
          {timeline.map((moment) => (
            <p key={moment.id}>
              {dayName(moment.day)} · {range(moment)} · {moment.name}
            </p>
          ))}
        </div>
      </Dialog>
    );
  return (
    <Drawer
      title={exists ? item.name : 'Ajouter un prestataire'}
      close={close}
      error={error}
      saving={saving || busy}
      save={save}
      disabled={!p.name.trim()}
      remove={exists ? remove : undefined}
      primary={exists ? 'Enregistrer' : 'Ajouter'}
    >
      <Tabs names={tabs} active={tab} select={select} />
      <div className="form-body">
        {tab === 0 && (
          <>
            {!exists && !!props.reusableProviders?.length && <details>
              <summary>Retrouver un prestataire de mes événements</summary>
              <Field label="Rechercher par nom ou métier" value={directoryQuery} onChange={setDirectoryQuery} />
              {reusable.map((entry, index) => <button key={index} type="button" className="btn" onClick={() => {
                set(current => ({ ...current, ...entry }));
                setCardNotice('Coordonnées reprises. Vérifiez la fiche avant de l’ajouter.');
              }}>{entry.name}{entry.role ? ' · ' + entry.role : ''}</button>)}
              {!reusable.length && <p>Aucun résultat.</p>}
            </details>}
            {!exists && <div>
              <label className="btn file-pick">
                Importer une carte AIME publique
                <input type="file" accept=".json,application/json" onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  try {
                    if (!file.size || file.size > 8 * 1024 * 1024) throw new Error('Fichier JSON de 8 Mo maximum.');
                    const card = providerCard(JSON.parse(await file.text()));
                    set(current => ({ ...current, ...card }));
                    setCardNotice('Carte importée dans le formulaire. Vérifiez les informations avant d’ajouter le prestataire.');
                  } catch (error) {
                    setCardNotice(error instanceof Error ? error.message : 'Import impossible.');
                  }
                }} />
              </label>
              {cardNotice && <p role="status">{cardNotice}</p>}
            </div>}
            <div className="profile-heading">
              <div className="profile-photo">
                <Avatar person={p} size={68} eventId={plan.id} />
                <label className="btn slim file-pick">
                  {busy ? <LoaderCircle size={14} className="spin" /> : null}
                  {p.avatar ? 'Remplacer' : 'Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void photo(file);
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              <Field label="Nom commercial" value={p.name} required onChange={(name) => patch({ name })} />
            </div>
            {photoError && <p role="alert">{photoError}</p>}
            <div className="form-cols">
              <Field label="Catégorie / prestation" value={p.role} onChange={(role) => patch({ role })} />
              {field('contact', 'Personne de contact')}
            </div>
            <div className="form-cols">
              <Field
                label="Téléphone"
                type="tel"
                value={p.phone}
                max={50}
                onChange={(phone) => patch({ phone })}
              />
              <Field
                type="email"
                label="Adresse e-mail"
                value={p.email}
                max={180}
                onChange={(email) => patch({ email })}
              />
            </div>
            {field('address', 'Adresse')}
            <div className="form-cols">
              {field('website', 'Site web', 'url')}
              {field('social', 'Réseaux sociaux')}
            </div>
            <div className="form-cols">
              <Choices
                label="Statut"
                choices={contracts}
                value={p.status || contracts[0]}
                onChange={(status) =>
                  patch({
                    status,
                    directory: status === 'Confirmé' || status === 'Terminé' ? p.directory : false,
                  })
                }
              />
              {field('owner', 'Responsable interne')}
            </div>
            <label className="check-label smart">
              <input
                type="checkbox"
                disabled={p.status !== 'Confirmé' && p.status !== 'Terminé'}
                checked={!!p.directory}
                onChange={(e) => patch({ directory: e.target.checked })}
              />
              Inclure dans l’annuaire du jour J
            </label>
            {p.status !== 'Confirmé' && p.status !== 'Terminé' && (
              <p className="form-note">Passez le statut à « Confirmé » pour activer l’annuaire.</p>
            )}
            {field('notes', 'Notes internes · privées', 'area')}
            {exists && (
              <p className="form-note">La suppression conserve les dépenses et les moments sans prestataire.</p>
            )}
          </>
        )}
        {tab === 1 && (
          <>
            <div className="m-counters">
              <span>
                Convenu<b>{cash(totalsFor.engaged)}</b>
              </span>
              <span>
                Réglé<b>{cash(totalsFor.paid)}</b>
              </span>
              <span>
                Solde<b>{cash(totalsFor.due)}</b>
              </span>
            </div>
            {exists ? (
              <>
                <div className="m-head">
                  <b>Lignes du budget</b>
                  <button
                    type="button"
                    className="btn slim"
                    disabled={unsaved}
                    onClick={() => open({ kind: 'expense', value: newLine(plan, p.id) })}
                  >
                    <Plus size={15} />
                    Dépense
                  </button>
                </div>
                {unsaved && <p className="form-note">Enregistrez cette fiche avant de modifier le budget.</p>}
                {!lines.length && (
                  <p className="form-note">Associez une dépense depuis le budget ou ajoutez-la ici.</p>
                )}
                {lines.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="m-ledger-row"
                    disabled={unsaved}
                    onClick={() => open({ kind: 'expense', value: l, section: 2 })}
                  >
                    <span>
                      <b>
                        {l.name} · {cash(paid(l))} payé
                      </b>
                      {l.payments.map((pay) => (
                        <small key={pay.id}>
                          {pay.kind} · {cash(pay.amount)} · {paymentStatus(pay)} ·{' '}
                          {fmtDate(pay.actual || pay.due)}
                        </small>
                      ))}
                      {!l.payments.length && <small>Ajouter une échéance</small>}
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </>
            ) : (
              <p className="form-note">Enregistrez le prestataire pour lui lier des dépenses.</p>
            )}
            <div className="form-cols">
              {field('tax', `Taxes incluses (${plan.book.currency})`, 'number')}
              {field('signature', 'Signature', 'date')}
              {field('expiry', 'Expiration de l’offre', 'date')}
              {field('cancelled', 'Date d’annulation', 'date')}
            </div>
            {field('terms', 'Conditions de réservation', 'area')}
            <Files plan={plan} files={p.docs || []} setFiles={(docs) => patch({ docs })} setBusy={setBusy} day />
          </>
        )}
        {tab === 2 && (
          <>
            <div className="m-head">
              <b>Intervention</b>
              <Pill ok={p.operation === 'Arrivé' || p.operation === 'Terminé'} warn={p.operation === 'Problème'}>
                {p.operation}
              </Pill>
            </div>
            <Choices
              label="Statut opérationnel"
              choices={operational}
              value={incidentName(p)}
              onChange={(operation) => patch({ operation })}
            />
            <div className="form-cols">
              {field('arrival', 'Heure d’arrivée', 'time')}
              {field('departure', 'Heure de départ', 'time')}
            </div>
            <p className="form-note">
              <Times p={p} />
            </p>
            {field('location', 'Lieu précis')}
            {field('instructions', 'Consignes partagées · accès et stationnement', 'area')}
            <div className="form-cols">
              {field('onsite', 'Contact sur place')}
              {field('emergency', 'Numéro d’urgence', 'tel')}
              {field('gear', 'Matériel apporté')}
              {field('needs', 'Besoins électriques et logistiques')}
              {field('deliverables', 'Livrables attendus')}
              {field('deadline', 'Heure limite', 'time')}
            </div>
            <b>Moments associés</b>
            {timeline.map((m) => (
              <button
                type="button"
                key={m.id}
                disabled={unsaved}
                className="m-ledger-row"
                onClick={() => open({ kind: 'moment', value: m })}
              >
                <span>
                  {m.name}
                  <small>
                    {dayName(m.day)} · {range(m)}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
            {!timeline.length && (
              <p className="form-note">Sélectionnez ce prestataire dans la fiche d’un moment pour l’associer.</p>
            )}
          </>
        )}
        {tab === 3 && (
          <>
            <Choices
              label="Ajouter au journal"
              value={kind}
              onChange={setKind}
              choices={['Note', 'Appel', 'Décision', 'Incident']}
            />
            <Field label="Compte rendu interne" type="area" value={note} onChange={write} />
            <History entries={history} />
          </>
        )}
      </div>
    </Drawer>
  );
}
export function SiteForm({ plan, close, commit, saving, error }: EditorProps) {
  const [book, set] = useState(plan.book);
  const [busy, setBusy] = useState(false);
  const update = (c: Contact) => set({ ...book, contacts: updateList(book.contacts, c) });
  return (
    <Drawer
      title="Accès et contacts du jour J"
      error={error}
      close={close}
      saving={saving || busy}
      save={async () => {
        if (await commit({ ...plan, book }, 'Informations du jour J enregistrées')) close();
      }}
    >
      <div className="form-body">
        <Field label="Adresse du site" value={book.address} onChange={(address) => set({ ...book, address })} />
        <Field
          type="area"
          label="Itinéraires et accès"
          value={book.routes}
          onChange={(routes) => set({ ...book, routes })}
        />
        <Field
          type="area"
          label="Stationnement"
          value={book.parking}
          onChange={(parking) => set({ ...book, parking })}
        />
        <div className="m-head">
          <b>Contacts utiles</b>
          <button
            type="button"
            className="btn slim"
            onClick={() => update({ id: newId(), name: '', role: '', phone: '', shared: false })}
          >
            <Plus size={15} />
            Contact
          </button>
        </div>
        <p className="form-note">
          Mariés, proches, témoins et coordination. Seuls les contacts cochés sont transmis aux prestataires et
          aux responsables de table.
        </p>
        {book.contacts.map((c) => (
          <div className="m-card" key={c.id}>
            <div className="profile-heading">
              <Field label="Nom" required value={c.name} onChange={(name) => update({ ...c, name })} />
              <IconButton
                label="Retirer le contact"
                onClick={() => set({ ...book, contacts: book.contacts.filter((i) => i.id !== c.id) })}
              >
                <Trash2 size={16} />
              </IconButton>
            </div>
            <div className="form-cols">
              <Field label="Rôle" max={100} value={c.role} onChange={(role) => update({ ...c, role })} />
              <Field
                label="Téléphone"
                type="tel"
                max={60}
                value={c.phone}
                onChange={(phone) => update({ ...c, phone })}
              />
            </div>
            <label className="check-label">
              <input
                type="checkbox"
                checked={c.shared}
                onChange={(e) => update({ ...c, shared: e.target.checked })}
              />
              Partager avec les intervenants
            </label>
          </div>
        ))}
        <Files plan={plan} files={book.docs} setFiles={(docs) => set({ ...book, docs })} setBusy={setBusy} day />
      </div>
    </Drawer>
  );
}
