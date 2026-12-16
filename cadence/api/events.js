import supabase from './db-client.js';
import { applyApiHeaders } from '../server/http.js';
import { createHash, randomUUID } from 'node:crypto';
import { apiError, hydrate, prepareUpdate, unpack } from '../server/operations.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const identifier = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const text = (s, max = 140) => typeof s === 'string' && s.length <= max;
function validPaymentUrl(value) {
  if (value === undefined || value === '') return true;
  if (!text(value, 2048) || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}
const money = (n) => typeof n === 'number' && n >= 0 && n <= 1e9;
const day = (n) => Number.isInteger(n) && Math.abs(n) < 36500;
const okList = (arr, limit) =>
  Array.isArray(arr) &&
  arr.length <= limit &&
  arr.every((item) => item && identifier(item.id) && text(item.name) && item.name.trim()) &&
  new Set(arr.map((item) => item.id)).size === arr.length;
function parse(input) {
  if (
    !input ||
    !identifier(input.format_id) ||
    !text(input.title, 100) ||
    !input.title.trim() ||
    !text(input.venue, 180)
  )
    return null;
  if (!text(input.date, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || isNaN(Date.parse(input.date)))
    return null;
  if (!money(input.budget) || !Number.isInteger(input.guests) || input.guests < 0 || input.guests > 1000000)
    return null;
  const { tracks, moments, providers, tasks } = input;
  if (
    !okList(tracks, 80) ||
    !tracks.length ||
    !okList(moments, 1200) ||
    !okList(providers, 300) ||
    !okList(tasks, 1200)
  )
    return null;
  if (!tracks.every((t) => identifier(t.icon) && identifier(t.color))) return null;
  if (
    !providers.every(
      (p) =>
        text(p.role) &&
        text(p.phone, 50) &&
        text(p.email, 180) &&
        (!p.avatar || identifier(p.avatar)) &&
        validPaymentUrl(p.paymentUrl),
    )
  )
    return null;
  if (
    !moments.every(
      (m) =>
        day(m.day) &&
        Number.isInteger(m.start) &&
        m.start >= 0 &&
        m.start < 1440 &&
        Number.isInteger(m.end) &&
        m.end > m.start &&
        m.end - m.start <= 1440 &&
        tracks.some((t) => t.id === m.track) &&
        (!m.provider || providers.some((p) => p.id === m.provider)) &&
        money(m.cost) &&
        typeof m.paid === 'boolean' &&
        text(m.place, 180) &&
        text(m.notes, 3000),
    )
  )
    return null;
  if (
    !tasks.every(
      (t) =>
        day(t.day) && typeof t.done === 'boolean' && (!t.provider || providers.some((p) => p.id === t.provider)),
    )
  )
    return null;
  return {
    format_id: input.format_id,
    title: input.title.trim(),
    venue: input.venue.trim(),
    date: input.date,
    budget: input.budget,
    guests: input.guests,
    tracks,
    moments,
    providers,
    tasks,
  };
}
function visible(row) {
  const { workspace, ...event } = row;
  return event;
}
function publicPlan(row) {
  const { id, title, venue, date, guests, format_id } = row;
  return {
    id,
    title,
    venue,
    date,
    guests,
    format_id,
    budget: 0,
    share_key: null,
    revision: 0,
    tasks: [],
    tracks: row.tracks.map(({ id, name, icon, color }) => ({ id, name, icon, color })),
    providers: row.providers.map(({ id, name, avatar, role }) => ({
      id,
      name,
      avatar,
      role,
      phone: '',
      email: '',
    })),
    moments: row.moments.map(({ id, name, place, provider, day, start, end, track }) => ({
      id,
      name,
      place,
      provider,
      day,
      start,
      end,
      track,
      notes: '',
      cost: 0,
      paid: false,
    })),
  };
}

async function wipeEventFiles(eventId) {
  const bucket = supabase.storage.from('cadence-files');
  for (let round = 0; round < 20; round++) {
    const listed = await bucket.list(eventId, { limit: 1000 });
    if (listed.error) throw listed.error;
    const names = (listed.data || []).map((file) => file.name).filter(Boolean);
    if (!names.length) return;
    const removed = await bucket.remove(names.map((name) => `${eventId}/${name}`));
    if (removed.error) throw removed.error;
    if (names.length < 1000) return;
  }
  throw Object.assign(new Error('Suppression des fichiers incomplète.'), { http: 500 });
}
async function removeEventRows(eventId) {
  for (const table of ['event_access', 'event_playlists', 'event_seating', 'event_guests']) {
    const deleted = await supabase.from(table).delete().eq('event_id', eventId);
    if (deleted.error && deleted.error.code !== '42P01') throw deleted.error;
  }
}
const changed = 'Le planning a été modifié dans une autre fenêtre. Il a été actualisé, veuillez réessayer.';
export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.partage) {
      const link = req.query.partage;
      if (typeof link !== 'string' || !uuid.test(link))
        return res.status(400).json({ error: 'Lien non valide.' });
      const { data, error } = await supabase.from('events').select('*').eq('share_key', link).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Ce lien de partage a expiré ou a été désactivé.' });
      return res.status(200).json([publicPlan(unpack(data))]);
    }
    // Anonymous workspaces are protected by a random per-browser capability, never stored in clear text.
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token || !uuid.test(token)) return res.status(401).json({ error: 'Accès à cet espace impossible.' });
    const workspace = hash(token);
    if (req.method === 'GET') {
      const initial = req.query.init === '1';
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .in('workspace', initial ? [workspace, 'example'] : [workspace])
        .order('created_at', { ascending: true });
      if (error) throw error;
      let own = data.filter((e) => e.workspace === workspace);
      if (initial && !own.length) {
        const examples = data
          .filter((e) => e.workspace === 'example')
          .map((e) => ({ ...parse(e), workspace, id: hash(token + ':' + e.id), revision: 1 }));
        if (examples.length) {
          const seeded = await supabase
            .from('events')
            .upsert(examples, { onConflict: 'id', ignoreDuplicates: true })
            .select('*');
          if (seeded.error) throw seeded.error;
          own = seeded.data;
          // Only new copies of a sample event inherit its sample guest list.
          if (own.length) {
            const sources = data.filter(
              (e) => e.workspace === 'example' && own.some((copy) => copy.id === hash(token + ':' + e.id)),
            );
            const guests = await supabase
              .from('event_seating')
              .select('event_id,people,tables')
              .in(
                'event_id',
                sources.map((e) => e.id),
              );
            if (guests.error) throw guests.error;
            if (guests.data.length) {
              const copies = guests.data.map((g) => ({
                event_id: hash(token + ':' + g.event_id),
                people: g.people.map((p) => ({ ...p, id: randomUUID() })),
                tables: g.tables,
                journal: [],
                revision: 1,
              }));
              const saved = await supabase.from('event_seating').insert(copies).select('event_id');
              if (saved.error) throw saved.error;
            }
          }
          if (!own.length) {
            const repeat = await supabase.from('events').select('*').eq('workspace', workspace);
            if (repeat.error) throw repeat.error;
            own = repeat.data;
          }
        }
      }
      return res.status(200).json((await Promise.all(own.map(hydrate))).map(visible));
    }
    const body = req.body || {};
    if (req.method === 'POST') {
      const plan = parse(body.event);
      if (!plan) return res.status(400).json({ error: 'Vérifiez les informations de votre événement.' });
      const { data, error } = await supabase
        .from('events')
        .insert({ ...plan, id: randomUUID(), workspace, revision: 1 })
        .select('*')
        .single();
      if (error) throw error;
      return res.status(201).json(visible(await hydrate(data)));
    }
    if (!identifier(body.id) || !Number.isInteger(body.revision))
      return res.status(400).json({ error: 'Événement invalide.' });
    if (req.method === 'PUT') {
      const plan = parse(body.event);
      if (!plan)
        return res.status(400).json({ error: 'Vérifiez les champs, les horaires et les montants saisis.' });
      if (typeof body.share === 'boolean') plan.share_key = body.share ? randomUUID() : null;
      const previous = await supabase
        .from('events')
        .select('*')
        .eq('workspace', workspace)
        .eq('id', body.id)
        .eq('revision', body.revision)
        .maybeSingle();
      if (previous.error) throw previous.error;
      if (!previous.data) return res.status(409).json({ error: changed });
      const updated = await prepareUpdate(previous.data, plan, body.event.book);
      // The revision check makes multi-moment changes atomic and prevents lost updates.
      const { data, error } = await supabase
        .from('events')
        .update({ ...updated, revision: body.revision + 1 })
        .eq('id', body.id)
        .eq('workspace', workspace)
        .eq('revision', body.revision)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(409).json({ error: changed });
      return res.status(200).json(visible(unpack(data)));
    }
    if (req.method === 'DELETE') {
      const { data, error } = await supabase
        .from('events')
        .delete()
        .eq('id', body.id)
        .eq('workspace', workspace)
        .eq('revision', body.revision)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(409).json({ error: changed });
      await removeEventRows(body.id);
      await wipeEventFiles(body.id);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  } catch (err) {
    return apiError(res, err);
  }
}
