import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { AlertTriangle, ChevronRight, LockKeyhole, Plus, Search } from 'lucide-react';
import type { Guest, Room, SaveRoom, Table } from './management';
import { nameOf, newTable, normalize, seats } from './management';
import { clamp, plural, updateList } from './model';
import { Choices, Drawer, Field, History, Pill, Tabs } from './ManagementUI';
import { Empty } from './ui';
const shapes = [
  { id: 'round', name: 'Ronde' },
  { id: 'square', name: 'Carrée' },
  { id: 'rectangle', name: 'Rectangulaire' },
];
const count = (guests: Pick<Guest, 'status' | 'extra'>[]) => guests.reduce((s, g) => s + seats(g), 0);
export function Needs({ guest }: { guest: Pick<Guest, 'meal' | 'allergy' | 'access'> }) {
  return (
    <span className="guest-needs">
      {guest.allergy && <span className="allergy">Allergie : {guest.allergy}</span>}
      {guest.meal && <span>{guest.meal}</span>}
      {guest.access && <span className="accessibility">{guest.access}</span>}
      {!guest.allergy && !guest.meal && !guest.access && '—'}
    </span>
  );
}
export function TablePicker({
  room,
  guest,
  onChange,
  disabled,
}: {
  room: Room;
  guest: Guest;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  const remaining = (t: Table) =>
    t.capacity - count(room.people.filter((g) => g.table === t.id && g.id !== guest.id));
  return (
    <>
      <Choices
        label="Table assignée"
        disabled={disabled}
        choices={room.tables.map((t) => ({ id: t.id, name: `${t.name} · ${remaining(t)} places disponibles` }))}
        value={guest.table}
        empty="Sans table"
        onChange={onChange}
      />
      {room.tables.some((t) => t.id === guest.table && remaining(t) < seats(guest)) && (
        <p className="form-warning">
          <AlertTriangle size={16} />
          Cette affectation dépasse la capacité de la table.
        </p>
      )}
    </>
  );
}
type Props = {
  room: Room;
  save: SaveRoom;
  saving: boolean;
  error: string;
  clear: () => void;
  edit: (g: Guest) => void;
};
export default function Seating({ room, save, saving, error, clear, edit }: Props) {
  const [view, select] = useState(() => (window.innerWidth <= 735 ? 1 : 0));
  const [query, search] = useState('');
  const [table, show] = useState<Table>();
  const [guest, setGuest] = useState<Guest>();
  const [draft, setDraft] = useState<Table>();
  const [invalid, warn] = useState('');
  const drag = useRef<{ x: number; y: number; table: Table; preview?: Table } | null>(null);
  const { people, tables } = room;
  const available = people.filter((g) => !!seats(g));
  const free = available.filter((g) => !g.table);
  const members = (t: Table) => available.filter((g) => g.table === t.id);
  const left = (t: Table) => t.capacity - count(members(t));
  const over = tables.filter((t) => left(t) < 0);
  const needs = available.filter((g) => g.meal || g.allergy || g.access);
  const exists = tables.some((t) => t.id === table?.id);
  function close() {
    clear();
    show(undefined);
    setGuest(undefined);
    warn('');
  }
  function start(e: PointerEvent<HTMLButtonElement>, t: Table) {
    if (saving || e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, table: t };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    d.preview = {
      ...d.table,
      x: clamp(d.table.x + ((e.clientX - d.x) * 100) / r.width, 11, 89),
      y: clamp(d.table.y + ((e.clientY - d.y) * 100) / r.height, 13, 87),
    };
    setDraft(d.preview);
  }
  function end() {
    const d = drag.current;
    drag.current = null;
    setDraft(undefined);
    if (d?.preview) void save({ ...room, tables: updateList(tables, d.preview) });
    else if (d) show(d.table);
  }
  function assignment(g: Guest) {
    clear();
    setGuest(g);
  }
  function guests(rows: Guest[]) {
    return rows.map((g) => (
      <div className="place-row" key={g.id}>
        <button onClick={() => edit(g)}>
          <b>{nameOf(g)}</b>
          <small>
            {plural(seats(g), 'place')}
            {g.group ? ' · ' + g.group : ''}
          </small>
          {(g.allergy || g.meal || g.access) && <Needs guest={g} />}
        </button>
        {g.locked ? (
          <button className="inline-action" title="Placement verrouillé" onClick={() => edit(g)}>
            <LockKeyhole size={15} />
          </button>
        ) : (
          <button className="tag-btn" disabled={saving} onClick={() => assignment(g)}>
            {g.table ? 'Déplacer' : 'Affecter'}
          </button>
        )}
      </div>
    ));
  }
  function tableCard(t: Table) {
    return (
      <details key={t.id} className="panel table-summary">
        <summary>
          <span>
            {t.name}
            <small>{shapes.find((s) => s.id === t.shape)?.name}</small>
          </span>
          <Pill warn={left(t) < 0}>
            {count(members(t))}/{t.capacity} places
          </Pill>
          <ChevronRight size={17} />
        </summary>
        <div>
          {guests(members(t))}
          <button className="btn slim" onClick={() => show(t)}>
            Gérer la table
          </button>
        </div>
      </details>
    );
  }
  async function changeTable(remove = false) {
    if (!table) return;
    const value = { ...table, name: table.name.trim() };
    if (!remove && tables.some((t) => t.id !== value.id && normalize(t.name) === normalize(value.name))) {
      warn('Ce nom est déjà utilisé.');
      return;
    }
    if (
      await save({
        ...room,
        tables: remove ? tables.filter((t) => t.id !== value.id) : updateList(tables, value),
        people: remove ? people.map((g) => (g.table === value.id ? { ...g, table: '' } : g)) : people,
      })
    )
      close();
  }
  return (
    <>
      <div className="m-head room-bar">
        <Tabs names={['Plan', 'Liste', 'Vérifier', 'Historique']} active={view} select={select} />
        <button
          className="btn primary"
          onClick={() => {
            clear();
            show(newTable(tables));
          }}
        >
          <Plus size={16} />
          Ajouter une table
        </button>
      </div>
      <div className="room-stats">
        <b>{plural(tables.length, 'table')}</b>
        <span>
          {count(available) - count(free)} / {tables.reduce((a, b) => a + b.capacity, 0)} places occupées
        </span>
        <span>{free.length} sans table</span>
        <span className={over.length ? 'red' : ''}>{over.length} en surcapacité</span>
        <span>{needs.length} besoins particuliers</span>
      </div>
      {view === 3 ? (
        <div className="panel p-5">
          <History entries={room.journal} />
        </div>
      ) : view === 2 ? (
        <div className="panel checks">
          <h3>Capacités et places disponibles</h3>
          {tables.map((t) => (
            <button className="m-ledger-row" key={t.id} onClick={() => show(t)}>
              {t.name}
              <Pill warn={left(t) < 0}>
                {left(t) < 0 ? `${-left(t)} en trop` : left(t) ? `${left(t)} libres` : 'Complète'}
              </Pill>
            </button>
          ))}
          <h3>Invités sans table · {free.length}</h3>
          {guests(free)}
          <h3>Contraintes à vérifier · {needs.length}</h3>
          {guests(needs)}
        </div>
      ) : (
        <div className="room-layout">
          <aside className="panel unplaced">
            <h3>
              {query ? 'Recherche' : 'Sans table'} ·{' '}
              {query
                ? available.filter((g) => normalize(nameOf(g)).includes(normalize(query))).length
                : free.length}
            </h3>
            <div className="search-wrap">
              <Search size={15} />
              <input
                type="search"
                placeholder="Rechercher un invité"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            {guests(query ? available.filter((g) => normalize(nameOf(g)).includes(normalize(query))) : free)}
            {!free.length && !query && <p className="form-note">Aucun invité à placer.</p>}
          </aside>
          <div className="table-cards">
            {!tables.length ? (
              <Empty>Créez une première table pour placer vos invités.</Empty>
            ) : view === 1 ? (
              tables.map(tableCard)
            ) : (
              <>
                <div
                  className="floor"
                  aria-label="Plan de la salle"
                  style={{ height: Math.max(488, Math.ceil(tables.length / 3) * 185) }}
                >
                  {tables.map((t) => {
                    const curr = draft?.id === t.id ? draft : t;
                    const special = members(t).some((g) => g.allergy || g.meal || g.access);
                    return (
                      <button
                        key={t.id}
                        className={
                          'floor-table ' +
                          t.shape +
                          (left(t) < 0 ? ' over' : '') +
                          (t.id === draft?.id ? ' moving' : '')
                        }
                        style={{ left: curr.x + '%', top: curr.y + '%' }}
                        onPointerDown={(e) => start(e, t)}
                        onPointerMove={move}
                        onPointerUp={end}
                        onPointerCancel={() => {
                          drag.current = null;
                          setDraft(undefined);
                        }}
                        onClick={(e) => {
                          if (e.detail === 0) show(t);
                        }}
                      >
                        <b>{t.name}</b>
                        <small>
                          {count(members(t))}/{t.capacity}
                        </small>
                        {(special || left(t) < 0) && (
                          <span title={left(t) < 0 ? 'Surcapacité' : 'Besoins particuliers'}>
                            <AlertTriangle size={14} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="form-note">
                  Faites glisser les tables pour les déplacer. Sélectionnez une table pour gérer ses places.
                </p>
              </>
            )}
          </div>
        </div>
      )}
      {table && (
        <Drawer
          title={exists ? 'Gérer la table' : 'Ajouter une table'}
          close={close}
          saving={saving}
          error={invalid || error}
          disabled={!table.name.trim()}
          save={() => void changeTable()}
          remove={exists && !members(table).some((g) => g.locked) ? () => void changeTable(true) : undefined}
          primary={exists ? 'Enregistrer' : 'Ajouter'}
        >
          <div className="form-body">
            <Field
              label="Nom ou numéro"
              max={60}
              value={table.name}
              onChange={(name) => show({ ...table, name })}
              required
            />
            <div className="form-cols">
              <label>
                Capacité
                <input
                  required
                  type="number"
                  min={1}
                  max={500}
                  value={table.capacity || ''}
                  onChange={(e) => show({ ...table, capacity: +e.target.value })}
                />
              </label>
              <Choices
                label="Forme"
                choices={shapes}
                value={table.shape}
                onChange={(shape) => show({ ...table, shape: shape as Table['shape'] })}
              />
            </div>
            <div className="form-cols">
              <label>
                Position X (%)
                <input
                  type="range"
                  min={11}
                  max={89}
                  value={table.x}
                  onChange={(e) => show({ ...table, x: +e.target.value })}
                />
              </label>
              <label>
                Position Y (%)
                <input
                  type="range"
                  min={13}
                  max={87}
                  value={table.y}
                  onChange={(e) => show({ ...table, y: +e.target.value })}
                />
              </label>
            </div>
            {exists && (
              <>
                <b>
                  {count(members(table))} / {table.capacity} places
                </b>
                {left(table) < 0 && (
                  <p className="form-warning">Surcapacité : {-left(table)} place(s) manquante(s).</p>
                )}
                <p className="form-note">
                  {members(table).some((g) => g.locked)
                    ? 'Déverrouillez les placements avant de supprimer la table.'
                    : 'La suppression de la table ne supprime pas ses invités.'}
                </p>
                {members(table).map((g) => (
                  <div key={g.id} className="m-head">
                    <span>
                      {nameOf(g)} · {seats(g)}
                    </span>
                    <button
                      type="button"
                      disabled={g.locked}
                      className="tag-btn"
                      onClick={() => {
                        close();
                        assignment(g);
                      }}
                    >
                      {g.locked ? 'Verrouillé' : 'Déplacer'}
                    </button>
                  </div>
                ))}
                <select
                  value=""
                  aria-label="Ajouter un invité à cette table"
                  onChange={(e) => {
                    const g = people.find((g) => g.id === e.target.value);
                    if (g) {
                      close();
                      assignment({ ...g, table: table.id });
                    }
                  }}
                >
                  <option value="">Affecter un invité…</option>
                  {available
                    .filter((g) => g.table !== table.id && !g.locked)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {nameOf(g)} · {seats(g)} place(s)
                      </option>
                    ))}
                </select>
              </>
            )}
          </div>
        </Drawer>
      )}
      {guest && (
        <Drawer
          title="Affecter une table"
          close={close}
          saving={saving}
          error={error}
          save={async () => {
            if (await save({ ...room, people: updateList(people, guest) })) close();
          }}
        >
          <div className="form-body">
            <b>
              {nameOf(guest)} · {plural(seats(guest), 'place')}
            </b>
            <TablePicker
              room={room}
              guest={guest}
              onChange={(table) => setGuest({ ...guest, table, locked: false })}
            />
            {guest.table && (
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={guest.locked}
                  onChange={(e) => setGuest({ ...guest, locked: e.target.checked })}
                />
                Verrouiller le placement
              </label>
            )}
          </div>
        </Drawer>
      )}
    </>
  );
}
