import supabase from '../api/db-client.js';
import { randomUUID } from 'node:crypto';
import { list, text, requireThat, logEntry } from './operations.js';
export async function room(eventId) {
  const { data, error } = await supabase.from('event_seating').select('*').eq('event_id', eventId).maybeSingle();
  if (error) throw error;
  if (data) return data;
  // Migrate the existing list once. A revision covers the whole room so a bulk move is atomic.
  const people = [],
    tables = [];
  for (let start = 0; ; start += 1000) {
    const old = await supabase
      .from('event_guests')
      .select('id,name,email,table_name,status')
      .eq('event_id', eventId)
      .order('name')
      .order('id')
      .range(start, start + 999);
    if (old.error) throw old.error;
    for (const p of old.data) {
      let table = tables.find((t) => t.name === p.table_name);
      if (!table && p.table_name) {
        const i = tables.length;
        table = {
          id: randomUUID(),
          name: p.table_name,
          capacity: 10,
          shape: 'round',
          x: 18 + 32 * (i % 3),
          y: 21 + 29 * (Math.floor(i / 3) % 3),
        };
        tables.push(table);
      }
      const words = p.name.split(' ');
      people.push({
        id: p.id,
        first: words.shift(),
        last: words.join(' '),
        email: p.email,
        phone: '',
        group: '',
        table: table?.id || '',
        locked: false,
        invitation: 'Invité',
        status: p.status,
        extra: 0,
        names: '',
        meal: '',
        allergy: '',
        access: '',
        notes: '',
        sent: '',
        reply: '',
      });
    }
    if (old.data.length < 1000) break;
  }
  const saved = await supabase
    .from('event_seating')
    .upsert(
      { event_id: eventId, revision: 1, people, tables, journal: [] },
      { onConflict: 'event_id', ignoreDuplicates: true },
    )
    .select('*')
    .maybeSingle();
  if (saved.error) throw saved.error;
  return saved.data || room(eventId);
}
const label = (tables, id) => tables.find((t) => t.id === id)?.name || 'Sans table';
export async function saveRoom(previous, people, tables) {
  requireThat(list(people, 5000) && list(tables, 600), 'Vérifiez les noms et la taille de la liste.');
  requireThat(
    tables.every(
      (t) =>
        text(t.name, 60) &&
        t.name.trim() &&
        Number.isInteger(t.capacity) &&
        t.capacity >= 1 &&
        t.capacity <= 500 &&
        ['round', 'square', 'rectangle'].includes(t.shape) &&
        [t.x, t.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
    ),
    'Vérifiez la forme et la capacité de chaque table.',
  );
  requireThat(
    new Set(tables.map((t) => t.name.toLowerCase().trim())).size === tables.length,
    'Deux tables portent le même nom.',
  );
  const log = [...previous.journal];
  const before = new Map(previous.people.map((p) => [p.id, p]));
  for (const p of people) {
    requireThat(
      text(p.first, 120) &&
        text(p.last, 120) &&
        (p.first.trim() || p.last.trim()) &&
        text(p.email, 180) &&
        (!p.email || /^[^\s@]+@[^\s@]+$/.test(p.email)) &&
        ['confirmed', 'declined', 'pending'].includes(p.status) &&
        (!p.table || tables.some((t) => t.id === p.table)) &&
        Number.isInteger(p.extra) &&
        p.extra >= 0 &&
        p.extra <= 100 &&
        typeof p.locked === 'boolean' &&
        [p.names, p.group, p.phone, p.invitation, p.sent, p.reply, p.meal, p.access, p.allergy, p.notes].every(
          (v) => text(v, 1800),
        ),
      'Vérifiez les informations et la table des invités.',
    );
    const old = before.get(p.id);
    before.delete(p.id);
    requireThat(!old?.locked || old.table === p.table, 'Déverrouillez le placement avant de le modifier.');
    if ((old?.table || '') !== p.table || !!old?.locked !== p.locked)
      log.push(
        logEntry(
          p.id,
          'Placement',
          `${p.first} ${p.last} : ${label(previous.tables, old?.table)} → ${label(tables, p.table)}${p.locked ? ' · verrouillé' : old?.locked ? ' · déverrouillé' : ''}`,
        ),
      );
  }
  for (const p of before.values()) {
    requireThat(!p.locked, 'Déverrouillez le placement avant de supprimer cet invité.');
    log.push(logEntry(p.id, 'Retrait', `${p.first} ${p.last} · ${label(previous.tables, p.table)}`));
  }
  for (const t of tables) {
    const old = previous.tables.find((v) => v.id === t.id);
    if (!old || ['x', 'y', 'capacity', 'name', 'shape'].some((k) => old[k] !== t[k]))
      log.push(logEntry(t.id, old ? 'Modification' : 'Création', `Table ${t.name} · ${t.capacity} places`));
  }
  for (const t of previous.tables)
    if (!tables.some((v) => v.id === t.id)) log.push(logEntry(t.id, 'Suppression', `Table ${t.name}`));
  const { data, error } = await supabase
    .from('event_seating')
    .update({ people, tables, journal: log, revision: previous.revision + 1 })
    .eq('event_id', previous.event_id)
    .eq('revision', previous.revision)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  requireThat(data, 'La salle a changé sur un autre appareil. Actualisez avant de réessayer.', 409);
  return data;
}
