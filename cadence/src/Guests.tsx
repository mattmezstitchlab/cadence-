import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Download,
  LoaderCircle,
  LockKeyhole,
  Music2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  Upload,
  UsersRound,
} from 'lucide-react';
import { displayDate, errText, plural, request, today, updateList } from './model';
import type { Plan } from './model';
import { useMusic } from './music';
import { Empty } from './ui';
import { Choices, Drawer, Field, Tabs } from './ManagementUI';
import { csv, fmtDate, nameOf, newGuest, normalize, rsvp, seats } from './management';
import type { Guest, Room, SaveRoom } from './management';
import Seating, { TablePicker, Needs } from './Seating';
const GuestImport = lazy(() => import('./GuestImport'));

const states = Object.entries(rsvp).map(([id, name]) => ({ id, name }));
type GroupAction = 'Réponse RSVP' | 'Affecter à une table' | 'Invitation ou relance';
const statusPatch = (g: Guest, status: Guest['status']) => ({
  ...g,
  status,
  reply: status === 'pending' ? '' : status === g.status && g.reply ? g.reply : today(),
  table: status === 'declined' ? '' : g.table,
  locked: status === 'declined' ? false : g.locked,
});
export default function Guests({ plan, preview }: { plan: Plan; preview?: Room }) {
  const music = useMusic();
  const [room, setRoom] = useState<Room | undefined>(preview);
  const [mode, change] = useState(0);
  const [attempt, reload] = useState(0);
  const [draft, edit] = useState<Guest>();
  const [filter, choose] = useState('');
  const [query, search] = useState('');
  const [advanced, more] = useState(false);
  const [need, setNeed] = useState('');
  const [group, setGroup] = useState('');
  const [sort, sortBy] = useState('Nom');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loading, load] = useState(!preview);
  const [last, remember] = useState<Room>();
  const [selected, select] = useState<string[]>([]);
  const [batch, action] = useState<GroupAction>();
  const [batchValue, mark] = useState('');
  const [importing, doImport] = useState(false);
  const [message, write] = useState('');
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (preview) return;
    let active = true;
    request<Room>(`guests?eventId=${encodeURIComponent(plan.id)}`)
      .then((d) => {
        if (active) setRoom(d);
      })
      .catch((e) => {
        if (active) setError(errText(e));
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      active = false;
    };
  }, [plan.id, attempt, preview]);
  function refresh() {
    load(true);
    setError('');
    reload((n) => n + 1);
  }
  function close() {
    if (!saving) {
      edit(undefined);
      action(undefined);
      doImport(false);
      setError('');
    }
  }
  if (!room)
    return loading ? (
      <Empty icon={<LoaderCircle className="spin" />}>Chargement des invités…</Empty>
    ) : (
      <Empty>
        {error}
        <button className="btn" onClick={refresh}>
          Réessayer
        </button>
      </Empty>
    );
  const { people, tables } = room;
  const save: SaveRoom = async (next, undo = true) => {
    if (saving || loading) return false;
    setSaving(true);
    setError('');
    const diff = next.people.length - people.length + next.tables.length - tables.length;
    try {
      const data = await request<Room>('guests', diff < 0 ? 'DELETE' : diff > 0 ? 'POST' : 'PUT', {
        eventId: plan.id,
        people: next.people,
        tables: next.tables,
        revision: room.revision,
      });
      setRoom(data);
      remember(undo ? room : undefined);
      select([]);
      refresh();
      return true;
    } catch (e) {
      setError(errText(e));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const table = (id: string) => tables.find((t) => t.id === id)?.name || 'Sans table';
  const base = people.filter(
    (g) =>
      (!group || g.group === group) &&
      (need === 'allergy' ? g.allergy : need === 'meal' ? g.meal : need === 'access' ? g.access : true) &&
      normalize([nameOf(g), g.email, g.group, g.phone, g.names, table(g.table)].join(' ')).includes(
        normalize(query),
      ),
  );
  const matches = (g: Guest, s: string) =>
    s === 'none' ? !g.table && !!seats(g) : s === 'placed' ? g.table : !s || g.status === s;
  const key = (g: Guest) =>
    sort === 'Statut'
      ? rsvp[g.status]
      : sort === 'Table'
        ? table(g.table)
        : sort === 'Date de réponse'
          ? g.reply || '9999'
          : nameOf(g);
  const rows = base
    .filter((g) => matches(g, filter))
    .sort((a, b) => key(a).localeCompare(key(b), 'fr', { numeric: true }));
  const picked = people.filter((g) => selected.includes(g.id));
  const reset = () => {
    search('');
    choose('');
    setNeed('');
    setGroup('');
    select([]);
  };
  function filterBtn(id: string, name: string) {
    return (
      <button
        aria-pressed={filter === id}
        onClick={() => {
          choose(id);
          select([]);
        }}
      >
        {name} <b>{base.filter((g) => matches(g, id)).length}</b>
      </button>
    );
  }
  function exportRows(all = false) {
    csv((all ? 'Plan de table - ' : 'Invités - ') + plan.title, [
      [
        'Prénom',
        'Nom',
        'Foyer',
        'RSVP',
        'Places',
        'Accompagnants',
        'Noms des accompagnants',
        'Table',
        ...(all ? ['Capacité', 'Places occupées', 'Placement verrouillé'] : []),
        'Repas',
        'Allergies',
        'Accessibilité',
        'Invitation',
        'Réponse reçue',
        'Présence',
      ],
      ...(all ? people : picked.length ? picked : rows).map((g) => [
        g.first,
        g.last,
        g.group,
        rsvp[g.status],
        seats(g),
        g.extra,
        g.names,
        table(g.table),
        ...(all
          ? [
              tables.find((t) => t.id === g.table)?.capacity ?? '',
              g.table ? people.filter((p) => p.table === g.table).reduce((s, p) => s + seats(p), 0) : '',
              g.locked ? 'Oui' : 'Non',
            ]
          : []),
        g.meal,
        g.allergy,
        g.access,
        g.invitation,
        g.reply,
        '',
      ]),
    ]);
  }
  function add() {
    setError('');
    edit(newGuest());
  }
  function update(p: Partial<Guest>) {
    if (draft) edit({ ...draft, ...p });
  }
  async function saveGuest(remove = false) {
    if (!draft || !room) return;
    const value = { ...draft, first: draft.first.trim(), last: draft.last.trim() };
    if (
      !remove &&
      people.some(
        (g) =>
          g.id !== value.id &&
          (normalize(nameOf(g)) === normalize(nameOf(value)) ||
            (value.email && g.email.toLowerCase() === value.email.toLowerCase())),
      )
    ) {
      setError('Un invité avec ce nom ou cet e-mail existe déjà. Précisez son nom ou vérifiez sa fiche.');
      return;
    }
    if (
      await save({
        ...room,
        people: remove ? people.filter((g) => g.id !== value.id) : updateList(people, value),
      })
    ) {
      if (!remove) reset();
      close();
    }
  }
  function prepare(a: GroupAction) {
    setError('');
    mark(a === 'Réponse RSVP' ? 'confirmed' : '');
    write(
      `Bonjour,\n\nNous vous invitons à ${plan.title}, le ${displayDate(plan.date)}${plan.venue ? ' à ' + plan.venue : ''}. Pourriez-vous nous confirmer votre présence et vos éventuels besoins particuliers ?\n\nMerci !`,
    );
    setSent(false);
    action(a);
  }
  const emails = picked.filter((g) => g.email).map((g) => g.email);
  async function applyGroup() {
    if (!room) return;
    if (
      picked.some(
        (g) =>
          g.locked &&
          (batch === 'Affecter à une table' || (batch === 'Réponse RSVP' && batchValue === 'declined')),
      )
    ) {
      setError('La sélection contient des placements verrouillés. Déverrouillez-les d’abord.');
      return;
    }
    const next = people.map((g) =>
      !selected.includes(g.id)
        ? g
        : batch === 'Réponse RSVP'
          ? statusPatch(g, batchValue as Guest['status'])
          : batch === 'Affecter à une table'
            ? { ...g, table: seats(g) ? batchValue : '' }
            : g.email
              ? { ...g, invitation: g.sent ? 'Relancé' : 'Invité', sent: today() }
              : g,
    );
    if (await save({ ...room, people: next })) {
      reset();
      close();
    }
  }
  const onFile = people.find((g) => g.id === draft?.id);
  return (
    <section className="secondary guests manage">
      <div className="section-title">
        <h2>
          {mode ? 'Plan de table' : 'Invités'}
          <small>
            {people.length} inscrits · {plan.guests} prévus
          </small>
        </h2>
        <div className="m-tools">
          {music && (
            <button
              className="btn guest-music"
              title="Partager le lien de suggestions musicales"
              aria-label="Musique participative"
              onClick={() => music.open({ page: 'share' })}
            >
              <Music2 size={16} />
              <span>Musique participative</span>
            </button>
          )}
          {!mode && (
            <button
              className="btn"
              onClick={() => {
                setError('');
                doImport(true);
              }}
            >
              <Upload size={15} />
              Importer
            </button>
          )}
          <button className="btn" onClick={() => exportRows(!!mode)}>
            <Download size={16} />
            Exporter
          </button>
          <button className="btn primary" onClick={add} disabled={saving || loading}>
            <Plus size={18} />
            Ajouter un invité
          </button>
        </div>
      </div>
      <div className="m-head guest-tabs">
        <Tabs
          names={['Liste des invités', 'Plan de table']}
          active={mode}
          select={(v) => {
            reset();
            change(v);
          }}
        />
        <div className="m-tools">
          {(saving || loading) && <LoaderCircle className="spin" size={17} />}
          {last && (
            <button className="inline-action" disabled={saving || loading} onClick={() => void save(last, false)}>
              <Undo2 size={15} />
              Annuler
            </button>
          )}
        </div>
      </div>
      {error && !draft && !batch && !importing && (
        <div className="error-box m-head" role="alert">
          {error}
          <button
            className="btn"
            onClick={() => {
              remember(undefined);
              refresh();
            }}
          >
            Actualiser
          </button>
        </div>
      )}
      {mode ? (
        <Seating
          room={room}
          save={save}
          error={error}
          clear={() => setError('')}
          saving={saving || loading}
          edit={edit}
        />
      ) : (
        <>
          <div className="panel" aria-busy={loading}>
            <div className="panel-heading">
              <div className="guest-filters">
                {filterBtn('', 'Tous')}
                {filterBtn('pending', 'En attente')}
                {filterBtn('confirmed', 'Acceptés')}
                {filterBtn('declined', 'Refusés')}
                {filterBtn('none', 'Sans table')}
                {filterBtn('placed', 'Placés')}
              </div>
              <div className="m-tools">
                <div className="search-wrap">
                  <Search size={16} />
                  <input
                    type="search"
                    aria-label="Rechercher un invité"
                    placeholder="Nom, foyer ou table"
                    value={query}
                    onChange={(e) => {
                      select([]);
                      search(e.target.value);
                    }}
                  />
                </div>
                <button className="btn slim" aria-pressed={advanced} onClick={() => more(!advanced)}>
                  <SlidersHorizontal size={16} />
                  Filtres
                </button>
              </div>
            </div>
            {advanced && (
              <div className="form-body m-filters">
                <Choices
                  label="Foyer"
                  value={group}
                  empty="Tous"
                  choices={Array.from(new Set(people.map((g) => g.group).filter(Boolean)))}
                  onChange={(v) => {
                    select([]);
                    setGroup(v);
                  }}
                />
                <Choices
                  label="Contraintes"
                  value={need}
                  empty="Toutes"
                  choices={[
                    { id: 'allergy', name: 'Allergies' },
                    { id: 'meal', name: 'Repas adapté' },
                    { id: 'access', name: 'Accessibilité' },
                  ]}
                  onChange={(v) => {
                    select([]);
                    setNeed(v);
                  }}
                />
                <Choices
                  label="Trier par"
                  value={sort}
                  onChange={sortBy}
                  choices={['Nom', 'Statut', 'Table', 'Date de réponse']}
                />
                <button className="inline-action" onClick={reset}>
                  Réinitialiser
                </button>
              </div>
            )}
            {!!picked.length && (
              <div className="bulk-tools">
                <b>{plural(picked.length, 'invité')}</b>
                <button onClick={() => prepare('Réponse RSVP')}>Changer le RSVP</button>
                <button onClick={() => prepare('Affecter à une table')}>Affecter</button>
                <button onClick={() => prepare('Invitation ou relance')}>Invitation / relance</button>
                <button onClick={() => exportRows()}>Exporter la sélection</button>
                <button onClick={() => select([])}>Désélectionner</button>
              </div>
            )}
            {!rows.length ? (
              <Empty icon={<UsersRound />}>
                {people.length
                  ? 'Aucun invité ne correspond à ces critères.'
                  : 'Ajoutez ou importez vos invités.'}
              </Empty>
            ) : (
              <>
                <div className="guest-line top">
                  <input
                    type="checkbox"
                    aria-label="Tout sélectionner"
                    checked={picked.length === rows.length}
                    onChange={(e) => select(e.target.checked ? rows.map((g) => g.id) : [])}
                  />
                  <div>
                    <span>Invité</span>
                    <span>Foyer</span>
                    <span>Réponse</span>
                    <span>Places</span>
                    <span>Repas et besoins</span>
                    <span>Table</span>
                  </div>
                </div>
                {rows.map((g) => (
                  <div className="guest-line" key={g.id}>
                    <input
                      aria-label={'Sélectionner ' + nameOf(g)}
                      type="checkbox"
                      checked={selected.includes(g.id)}
                      onChange={(e) =>
                        select(e.target.checked ? [...selected, g.id] : selected.filter((id) => g.id !== id))
                      }
                    />
                    <button
                      onClick={() => {
                        setError('');
                        edit(g);
                      }}
                      aria-label={`Modifier ${nameOf(g)} · ${rsvp[g.status]}`}
                    >
                      <span>
                        <b>{nameOf(g)}</b>
                        <small>{g.email || g.phone || g.invitation}</small>
                      </span>
                      <span>{g.group || '—'}</span>
                      <span className={'rsvp ' + g.status}>{rsvp[g.status]}</span>
                      <span>{seats(g)}</span>
                      <Needs guest={g} />
                      <span>
                        {g.locked && <LockKeyhole size={13} />}
                        {g.status === 'declined' ? '—' : table(g.table)}
                      </span>
                      <Pencil size={15} />
                    </button>
                  </div>
                ))}
              </>
            )}
            <div className="guest-tally">
              {people.filter((g) => g.status === 'pending').length} sans réponse ·{' '}
              {people.filter((g) => !g.table && seats(g)).length} sans table ·{' '}
              {people.filter((g) => g.meal || g.access || g.allergy).length} avec besoins particuliers ·{' '}
              {people.reduce((n, g) => n + (g.status === 'confirmed' ? seats(g) : 0), 0)} places confirmées
            </div>
          </div>
          {plan.book.waiting.length > 0 && (
            <div className="panel waiting-list">
              <h3>Arrivées en attente</h3>
              {plan.book.waiting.map((p) => (
                <p key={p.id}>
                  {p.name} · {fmtDate(p.at)}
                </p>
              ))}
            </div>
          )}
        </>
      )}
      {draft && (
        <Drawer
          title={onFile ? 'Modifier l’invité' : 'Ajouter un invité'}
          close={close}
          error={error}
          saving={saving}
          save={() => void saveGuest()}
          remove={onFile && !onFile.locked ? () => void saveGuest(true) : undefined}
          primary={onFile ? 'Enregistrer' : 'Ajouter'}
          disabled={!draft.first.trim() && !draft.last.trim()}
        >
          <div className="form-body">
            <div className="form-cols">
              <Field label="Prénom" max={120} value={draft.first} onChange={(first) => update({ first })} />
              <Field label="Nom" max={120} value={draft.last} onChange={(last) => update({ last })} />
            </div>
            <div className="form-cols">
              <Field label="Foyer / groupe" value={draft.group} onChange={(group) => update({ group })} />
              <Field label="Téléphone" value={draft.phone} type="tel" onChange={(phone) => update({ phone })} />
            </div>
            <Field
              label="Adresse e-mail"
              type="email"
              value={draft.email}
              max={180}
              onChange={(email) => update({ email })}
            />
            <div className="form-cols">
              <Choices
                label="Invitation"
                choices={['À inviter', 'Invité', 'Relancé']}
                value={draft.invitation}
                onChange={(invitation) =>
                  update({ invitation, sent: invitation === 'À inviter' ? '' : draft.sent || today() })
                }
              />
              <Field label="Date d’envoi" type="date" value={draft.sent} onChange={(sent) => update({ sent })} />
            </div>
            <div className="form-cols">
              <Choices
                label="Réponse RSVP"
                value={draft.status}
                choices={states}
                onChange={(v) => {
                  if (onFile?.locked && v === 'declined') {
                    setError('Déverrouillez le placement avant un refus.');
                    return;
                  }
                  edit(statusPatch(draft, v as Guest['status']));
                }}
              />
              <Field
                label="Réponse reçue le"
                type="date"
                value={draft.reply}
                onChange={(reply) => update({ reply })}
              />
            </div>
            <div className="form-cols">
              <label>
                Accompagnants
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.extra}
                  onChange={(e) => update({ extra: +e.target.value })}
                />
              </label>
              <Field label="Noms des accompagnants" value={draft.names} onChange={(names) => update({ names })} />
            </div>
            <TablePicker
              room={room}
              guest={draft}
              disabled={!!onFile?.locked || draft.status === 'declined'}
              onChange={(table) => update({ table, locked: false })}
            />
            {!!draft.table && (
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={draft.locked}
                  onChange={(e) => update({ locked: e.target.checked })}
                />
                Verrouiller le placement
              </label>
            )}
            {onFile?.locked && (
              <p className="form-note">Décochez puis enregistrez pour autoriser un déplacement.</p>
            )}
            <div className="form-cols">
              <Field label="Repas / préférence" value={draft.meal} onChange={(meal) => update({ meal })} />
              <Field label="Allergies" value={draft.allergy} onChange={(allergy) => update({ allergy })} />
            </div>
            <Field
              label="Besoins d’accessibilité"
              value={draft.access}
              onChange={(access) => update({ access })}
            />
            <Field
              type="area"
              label="Notes privées"
              value={draft.notes}
              onChange={(notes) => update({ notes })}
            />
          </div>
        </Drawer>
      )}
      {batch && (
        <Drawer
          title={batch}
          close={close}
          saving={saving}
          error={error}
          save={applyGroup}
          disabled={batch === 'Invitation ou relance' && (!emails.length || !sent)}
          primary={batch === 'Invitation ou relance' ? 'Enregistrer l’envoi' : 'Appliquer'}
        >
          <div className="form-body">
            <b>{plural(picked.length, 'invité')} dans la sélection</b>
            {batch === 'Réponse RSVP' ? (
              <Choices label="Réponse" value={batchValue} onChange={mark} choices={states} />
            ) : batch === 'Affecter à une table' ? (
              <>
                <Choices
                  label="Table"
                  choices={tables.map((t) => ({
                    id: t.id,
                    name: `${t.name} · ${t.capacity - people.filter((g) => g.table === t.id).reduce((a, b) => a + seats(b), 0)} libres`,
                  }))}
                  value={batchValue}
                  onChange={mark}
                  empty="Sans table"
                />
                <p className="form-note">Les invités ayant refusé ne seront pas placés.</p>
                {tables.some(
                  (t) =>
                    t.id === batchValue &&
                    people
                      .filter((g) => g.table === t.id || selected.includes(g.id))
                      .reduce((a, g) => a + seats(g), 0) > t.capacity,
                ) && <p className="form-warning">Capacité de la table dépassée.</p>}
              </>
            ) : (
              <>
                <p>{emails.length} adresses disponibles. Les destinataires seront en copie cachée.</p>
                <Field label="Aperçu du message" type="area" value={message} onChange={write} />
                <p className="form-note">
                  Aucun envoi automatique. Vérifiez le brouillon et envoyez-le depuis votre messagerie, puis
                  confirmez ici.
                </p>
                {emails.length > 0 && (
                  <>
                    <a
                      className="btn"
                      href={`mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent('Invitation · ' + plan.title)}&body=${encodeURIComponent(message)}`}
                    >
                      Ouvrir le brouillon
                    </a>
                    <label className="check-label">
                      <input type="checkbox" checked={sent} onChange={(e) => setSent(e.target.checked)} />
                      J’ai envoyé ce message.
                    </label>
                  </>
                )}
              </>
            )}
          </div>
        </Drawer>
      )}
      {importing && (
        <Suspense fallback={<span className="toast" role="status">Ouverture de l’import…</span>}>
          <GuestImport room={room} save={save} close={close} saving={saving} error={error} />
        </Suspense>
      )}
    </section>
  );
}
