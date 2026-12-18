import supabase from './db-client.js';
import { applyApiHeaders } from '../server/http.js';
import {
  authorize,
  apiError,
  requireThat,
  uid,
  text,
  operations,
  essentialDocs,
  packProviders,
  stamp,
  committed,
  paid,
} from '../server/operations.js';
import { vendorLedger, visibleMissions } from '../server/projection.js';
import { room } from '../server/room.js';

function directory(event, role) {
  return event.providers
    .filter((p) =>
      role.role === 'vendor'
        ? p.id === role.target
        : role.role !== 'table' && (p.directory || event.moments.some((m) => m.day === 0 && m.provider === p.id)),
    )
    .map((p) => {
      const {
        id,
        name,
        role,
        contact,
        phone,
        email,
        address,
        arrival,
        departure,
        location,
        instructions,
        onsite,
        emergency,
        gear,
        needs,
        deliverables,
        deadline,
        operation,
        avatar,
      } = p;
      return {
        id,
        name,
        role,
        contact,
        phone,
        email,
        address,
        arrival,
        departure,
        location,
        instructions,
        onsite,
        emergency,
        gear,
        needs,
        deliverables,
        deadline,
        operation: operation || 'Non confirmé',
        avatar: typeof avatar === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(avatar) ? avatar : '',
      };
    });
}
const team = (r) => r.role === 'admin' || r.role === 'coordinator';
async function snapshot(event, r) {
  const book = event.book,
    group = team(r),
    vendor = r.role === 'vendor',
    table = r.role === 'table';
  const seating = vendor ? null : await room(event.id);
  const tables = seating?.tables.filter((t) => !table || t.id === r.target) || [];
  const providers = directory(event, r);
  requireThat(
    (!vendor || providers.length) && (!table || tables.length),
    'Cet accès ne correspond plus à une fiche active.',
    403,
  );
  const guests =
    seating?.people
      .filter((g) => !table || g.table === r.target)
      .map((g) => ({
        id: g.id,
        name: `${g.first} ${g.last}`.trim(),
        status: g.status,
        group: g.group,
        table: g.table,
        locked: g.locked,
        extra: g.extra,
        names: g.names,
        ...(r.needs ? { meal: g.meal, allergy: g.allergy, access: g.access } : {}),
      })) || [];
  const moments = event.moments
    .filter((m) => !table && m.day === 0 && (!vendor || m.provider === r.target))
    .sort((a, b) => a.start - b.start)
    .map(({ id, name, place, provider, start, end, instructions }) => ({
      id,
      name,
      place,
      provider,
      start,
      end,
      instructions: instructions || '',
      responsible: event.providers.find((p) => p.id === provider)?.name || '',
    }));
  const finance = r.role === 'vendor'
    ? (r.finance ? vendorLedger(book, r.target) : null)
    : r.finance
      ? {
          currency: book.currency,
          budget: event.budget,
          committed: book.lines.reduce((a, l) => a + committed(l), 0),
          paid: book.lines.reduce((a, l) => a + paid(l), 0),
        }
      : null;
  return {
    id: event.id,
    title: event.title,
    date: event.date,
    venue: event.venue,
    role: r.role,
    author: r.name,
    place: r.place,
    needs: r.needs,
    finance,
    providers,
    moments,
    guests,
    tables,
    docs: essentialDocs(event, r),
    contacts: group ? book.contacts : book.contacts.filter((c) => c.shared),
    address: book.address,
    parking: book.parking,
    routes: book.routes,
    tasks: visibleMissions(event.tasks, r).map(({ id, name, day, done, priority, assignee }) => ({
      id,
      name,
      day,
      done,
      priority: !!priority,
      assignee: assignee || '',
    })),
    journal: group
      ? book.journal.filter((n) => n.received && ['Incident', 'Note terrain', 'Attente'].includes(n.kind))
      : [],
    waiting: group ? book.waiting : [],
    version: `${event.revision}:${seating?.revision || 0}`,
  };
}
const conflict = (res, remote, reason = 'Valeur modifiée sur un autre appareil.', locked = false) =>
  res.status(200).json({ conflict: true, remote, reason, locked });
export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const eventId = req.method === 'GET' ? req.query.eventId : req.body?.eventId;
    for (let i = 0; i < 4; i++) {
      const { event, role } = await authorize(req, eventId);
      if (req.method === 'GET') return res.status(200).json(await snapshot(event, role));
      if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
      const op = req.body?.op;
      requireThat(team(role), 'Consultation uniquement.', 403);
      requireThat(
        op && uid(op.id) && text(op.at, 40) && Number.isFinite(Date.parse(op.at)) && text(op.target, 100),
        'Modification incorrecte.',
      );
      const entry = {
        id: op.id,
        at: op.at,
        received: stamp(),
        author: role.name,
        entity: op.target || 'day',
        kind: '',
        message: '',
      };
      let saved;
      if (op.type === 'seat') {
        requireThat(role.place, 'Vous n’avez pas le droit de modifier le placement.', 403);
        const s = await room(event.id);
        if (s.journal.some((l) => l.id === op.id)) return res.status(200).json({ ok: true });
        const guest = s.people.find((g) => g.id === op.target);
        if (!guest) return conflict(res, null, 'Invité retiré de la liste.', true);
        const label = (id) => s.tables.find((t) => t.id === id)?.name || 'Sans table';
        if (
          guest.locked ||
          guest.status === 'declined' ||
          (op.value !== '' && !s.tables.some((t) => t.id === op.value))
        )
          return conflict(res, guest.table, 'Placement verrouillé, invité absent ou table supprimée.', true);
        if (guest.table !== op.from && guest.table !== op.value) return conflict(res, guest.table);
        entry.kind = 'Placement';
        entry.message = `${guest.first} ${guest.last} : ${label(guest.table)} → ${label(op.value)}`;
        guest.table = op.value;
        saved = await supabase
          .from('event_seating')
          .update({ people: s.people, journal: [...s.journal, entry], revision: s.revision + 1 })
          .eq('event_id', event.id)
          .eq('revision', s.revision)
          .select('revision')
          .maybeSingle();
      } else {
        const book = event.book;
        if (book.journal.some((l) => l.id === op.id)) return res.status(200).json({ ok: true });
        if (op.type === 'status') {
          const p = event.providers.find((p) => p.id === op.target);
          if (!p) return conflict(res, null, 'Prestataire supprimé.', true);
          requireThat(operations.includes(op.value), 'Statut invalide.');
          const current = p.operation || 'Non confirmé';
          if (current !== op.from && current !== op.value) return conflict(res, current);
          entry.kind = 'Jour J';
          entry.message = `${p.name} : ${current} → ${op.value}`;
          p.operation = op.value;
        } else if (op.type === 'task') {
          const t = event.tasks.find((t) => t.id === op.target);
          if (!t) return conflict(res, null, 'Tâche retirée.', true);
          requireThat(typeof op.value === 'boolean', 'État incorrect.');
          if (t.done !== op.from && t.done !== op.value) return conflict(res, t.done);
          t.done = op.value;
          entry.kind = 'Tâche';
          entry.message = `${t.name} : ${op.value ? 'terminée' : 'à faire'}`;
        } else {
          requireThat(
            ['note', 'incident', 'wait'].includes(op.type) &&
              text(op.value, op.type === 'wait' ? 140 : 2000) &&
              op.value.trim(),
            'Saisissez un texte valide.',
          );
          entry.kind = op.type === 'note' ? 'Note terrain' : op.type === 'wait' ? 'Attente' : 'Incident';
          entry.message = op.value.trim();
          if (op.type === 'wait') book.waiting.push({ id: op.id, name: entry.message, at: op.at });
        }
        book.journal.push(entry);
        saved = await supabase
          .from('events')
          .update({ providers: packProviders(event), tasks: event.tasks, revision: event.revision + 1 })
          .eq('id', event.id)
          .eq('revision', event.revision)
          .select('revision')
          .maybeSingle();
      }
      if (saved.error) throw saved.error;
      if (saved.data) return res.status(200).json({ ok: true });
    }
    return res.status(409).json({ error: 'Modifications simultanées. Relancez la synchronisation.' });
  } catch (e) {
    apiError(res, e);
  }
}
