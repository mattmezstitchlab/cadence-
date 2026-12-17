import supabase from './db-client.js';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { applyApiHeaders } from '../server/http.js';
import { apiError, hydrate, logEntry, requireThat, uid } from '../server/operations.js';
import { charge } from '../server/quota.js';
import { room, saveRoom } from '../server/room.js';
import { projectSite } from '../server/site.js';
import { replyToGuest } from '../server/site.js';

async function eventByKey(key) {
  requireThat(uid(key), 'Lien invalide.', 404);
  const found = await supabase.from('events').select('*').filter('providers->book->site->>key', 'eq', key).limit(2);
  if (found.error) throw found.error;
  requireThat(found.data?.length === 1, 'Lien introuvable.', 404);
  return hydrate(found.data[0]);
}

async function picture(event, id) {
  const docs = [...(event.book?.docs || []), ...(event.providers || []).flatMap((provider) => provider.docs || [])];
  const doc = docs.find((item) => item.id === id);
  if (!doc || !String(doc.type || '').startsWith('image/')) return '';
  const file = await supabase.storage.from('cadence-files').download(`${event.id}/${id}`);
  if (file.error || !file.data) return '';
  const bytes = Buffer.from(await file.data.arrayBuffer());
  if (!bytes.length || bytes.length > 1500000) return '';
  const base64 = bytes.toString('base64');
  const mime = base64.startsWith('iVBOR') ? 'image/png' : base64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${base64}`;
}

async function present(event) {
  const site = event.book?.site;
  const open = new Set((site?.sections || []).filter((section) => section.visible).map((section) => section.id));
  const wanted = [];
  if (open.has('cover') && site?.cover) wanted.push(site.cover);
  if (open.has('gallery')) wanted.push(...(site.gallery || []));
  const images = {};
  for (const id of wanted) images[id] = await picture(event, id);
  const format = await supabase.from('event_formats').select('name,cover').eq('id', event.format_id).maybeSingle();
  if (format.error) throw format.error;
  const playlist = await supabase.from('event_playlists').select('songs').eq('event_id', event.id).maybeSingle();
  if (playlist.error) throw playlist.error;
  return projectSite(
    event,
    {
      formatName: format.data?.name || '',
      cover: typeof format.data?.cover === 'string' && format.data.cover.startsWith('/images/') ? format.data.cover : '',
      songs: playlist.data?.songs || [],
      images,
    },
    false,
  );
}

export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const key = req.method === 'GET' ? req.query.key : req.body?.key;
    await charge(req, 'site', uid(key) ? key : 'invalid');
    const event = await eventByKey(key);
    const view = await present(event);
    requireThat(view, 'Ce mini-site n’est pas publié.', 404);
    if (req.method === 'GET') return res.status(200).json(view);
    if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
    requireThat(view.rsvp, 'Les réponses ne sont pas ouvertes.', 403);
    const current = await room(event.id);
    const answer = replyToGuest(current.people, req.body?.name, req.body?.status, randomUUID());
    requireThat(!answer.error, answer.error || 'Réponse impossible.');
    current.journal = [
      ...(current.journal || []),
      logEntry(
        answer.guestId,
        'Présence',
        `${answer.label} : ${req.body.status === 'confirmed' ? 'Accepté' : 'Refusé'}`,
        'Invité',
      ),
    ];
    await saveRoom(current, answer.people, current.tables);
    return res.status(200).json({ ok: true });
  } catch (error) {
    return apiError(res, error);
  }
}
