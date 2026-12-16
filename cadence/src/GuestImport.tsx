import { useState } from 'react';
import Papa from 'papaparse';
import type { Guest, Room, SaveRoom } from './management';
import { newGuest, newTable, normalize, nameOf, rsvp } from './management';
import { Drawer } from './ManagementUI';
const headings = {
  first: 'Prénom',
  last: 'Nom',
  full: 'Nom complet',
  group: 'Foyer',
  email: 'E-mail',
  phone: 'Téléphone',
  status: 'RSVP',
  extra: 'Accompagnants',
  names: 'Noms des accompagnants',
  table: 'Table',
  meal: 'Repas',
  allergy: 'Allergies',
  access: 'Accessibilité',
  notes: 'Notes privées',
};
type Key = keyof typeof headings;
const aliases: Record<string, Key> = {
  email: 'email',
  mail: 'email',
  courriel: 'email',
  adresseemail: 'email',
  telephone: 'phone',
  groupe: 'group',
  famille: 'group',
  statut: 'status',
  reponse: 'status',
  nomdefamille: 'last',
  name: 'full',
  firstname: 'first',
  lastname: 'last',
  allergie: 'allergy',
  regime: 'meal',
  besoins: 'access',
  places: 'extra',
};
const keys = Object.keys(headings) as Key[];
const fold = (t: string) => normalize(t).replace(/[^a-z]/g, '');
export default function GuestImport({
  room,
  save,
  close,
  error,
  saving,
}: {
  room: Room;
  save: SaveRoom;
  close: () => void;
  error: string;
  saving: boolean;
}) {
  const [columns, setColumns] = useState<string[]>([]);
  const [data, setData] = useState<string[][]>([]);
  const [map, setMap] = useState<Partial<Record<Key, number>>>({});
  const [warning, setWarning] = useState('');
  async function load(file: File) {
    setWarning('');
    setColumns([]);
    setData([]);
    if (file.size > 2000000) {
      setWarning('Limite : 2 Mo par import.');
      return;
    }
    try {
      const parsed = Papa.parse<string[]>(await file.text(), {
        skipEmptyLines: 'greedy',
        delimitersToGuess: [';', ',', '\t'],
      });
      const [header, ...rows] = parsed.data;
      if (!header || !rows.length || parsed.errors.some((e) => e.code === 'MissingQuotes')) throw Error();
      const mapping: Partial<Record<Key, number>> = {};
      header.forEach((h, i) => {
        const k = keys.find((k) => fold(headings[k]) === fold(h)) || aliases[fold(h)];
        if (k) mapping[k] = i;
      });
      setColumns(header);
      setMap(mapping);
      setData(rows);
    } catch {
      setWarning('Fichier CSV illisible ou vide. La première ligne doit contenir les intitulés des colonnes.');
    }
  }
  const tables = [...room.tables];
  const people: Guest[] = [];
  const known = new Set(
    room.people.flatMap((g) => [normalize(nameOf(g)), g.email.toLowerCase()].filter(Boolean)),
  );
  let dup = 0,
    invalid = 0;
  const preview = data.map((row) => {
    const field = (k: Key) => row[map[k] ?? -1]?.trim() || '';
    const full = field('full').split(' ');
    const g = newGuest();
    g.first = field('first') || full.shift() || '';
    g.last = field('last') || full.join(' ');
    g.email = field('email');
    g.group = field('group');
    g.phone = field('phone');
    g.meal = field('meal');
    g.allergy = field('allergy');
    g.access = field('access');
    g.names = field('names');
    g.notes = field('notes');
    const status = normalize(field('status'));
    g.status = /^(oui|confirm|accept|present|yes)/.test(status)
      ? 'confirmed'
      : /^(absent|declin|refus|non|no)/.test(status)
        ? 'declined'
        : 'pending';
    if (status) g.invitation = 'Invité';
    g.extra = Number(field('extra') || 0);
    if (fold(columns[map.extra ?? -1] || '') === 'places') g.extra = Math.max(0, g.extra - 1);
    let reason = '';
    const n = normalize(nameOf(g));
    if (
      !n ||
      (g.email && !/^[^\s@]+@[^\s@]+$/.test(g.email)) ||
      !Number.isInteger(g.extra) ||
      g.extra < 0 ||
      g.extra > 100
    ) {
      invalid++;
      reason = 'Invalide';
    } else if (known.has(n) || (g.email && known.has(g.email.toLowerCase()))) {
      dup++;
      reason = 'Doublon';
    } else {
      known.add(n);
      if (g.email) known.add(g.email.toLowerCase());
      const label = field('table');
      if (label && g.status !== 'declined' && normalize(label) !== 'sans table') {
        let t = tables.find((t) => normalize(t.name) === normalize(label));
        if (!t) {
          t = newTable(tables, label);
          tables.push(t);
        }
        g.table = t.id;
      }
      people.push(g);
    }
    return { g, reason };
  });
  return (
    <Drawer
      title="Importer des invités"
      error={error || warning}
      close={close}
      saving={saving}
      primary={`Importer (${people.length})`}
      disabled={!people.length}
      save={async () => {
        if (await save({ ...room, people: [...room.people, ...people], tables })) close();
      }}
    >
      <div className="form-body">
        <label>
          Fichier CSV
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
            }}
          />
        </label>
        <p className="form-note">
          Une ligne par personne ou foyer. Séparateurs acceptés : virgule, point-virgule et tabulation.
        </p>
        {columns.length > 0 && (
          <>
            <details open>
              <summary>Correspondance des colonnes</summary>
              <div className="form-cols mt-3">
                {keys.map((k) => (
                  <label key={k}>
                    {headings[k]}
                    <select value={map[k] ?? -1} onChange={(e) => setMap({ ...map, [k]: +e.target.value })}>
                      <option value={-1}>Ne pas importer</option>
                      {columns.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
            <b>Aperçu · {data.length} lignes</b>
            <p className="form-note">
              {dup} doublon(s) et {invalid} ligne(s) invalide(s) ignorés. Les doublons sont détectés par nom
              complet ou e-mail.
            </p>
            <div className="import-preview">
              {preview.slice(0, 60).map(({ g, reason }, i) => (
                <div key={i} className="m-head">
                  <span>
                    {nameOf(g) || 'Nom manquant'}
                    <small>{g.email}</small>
                  </span>
                  <b className={reason ? 'red' : ''}>{reason || rsvp[g.status]}</b>
                </div>
              ))}
              {data.length > 60 && <p>Aperçu limité aux 60 premières lignes.</p>}
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
