import supabase from './db-client.js';
import { Buffer } from 'node:buffer';
import { applyApiHeaders } from '../server/http.js';
import { apiError, hydrate, logEntry, requireThat, uid } from '../server/operations.js';
import { charge } from '../server/quota.js';
import { room, saveRoom } from '../server/room.js';
import { READ_LIMIT, WRITE_LIMIT, decideRsvp, matchPass, projectSite } from '../server/site.js';

async function eventByKey(key) {
  requireThat(uid(key), 'Lien invalide.', 404);
  const found = await supabase.from('events').select('*').filter('providers->book->site->>key', 'eq', key).limit(2);
  if (found.error) throw found.error;
  requireThat(found.data?.length === 1, 'Lien invalide.', 404);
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

function refusal() {
  return Object.assign(new Error('Lien invalide.'), { http: 404 });
}

async function answer(event, token, status) {
  const current = await room(event.id);
  const decision = decideRsvp(current.people, event.book?.site?.passes, token, status, Date.now());
  if (!decision.ok) throw refusal();
  if (decision.unchanged) return { ok: true };
  current.journal = [
    ...(current.journal || []),
    logEntry(
      decision.guestId,
      'Présence',
      `${decision.label} : ${status === 'confirmed' ? 'Accepté' : 'Refusé'}`,
      'Invité',
    ),
  ];
  await saveRoom(current, decision.people, current.tables);
  return { ok: true };
}

export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  try {
    const reading = req.method === 'GET';
    const key = reading ? req.query.key : req.body?.key;
    await charge(req, reading ? 'site-read' : 'site-write', uid(key) ? key : 'invalid', reading ? READ_LIMIT : WRITE_LIMIT);
    const event = await eventByKey(key);
    const view = await present(event);
    requireThat(view, 'Lien invalide.', 404);
    if (reading) {
      const token = typeof req.query.invite === 'string' ? req.query.invite : '';
      let greeting = '';
      let rsvp = false;
      if (view.rsvp && token) {
        const current = await room(event.id);
        const found = matchPass(event.book?.site?.passes, token, current.people, Date.now());
        if (found.ok) {
          rsvp = true;
          greeting = found.guest.first;
        }
      }
      return res.status(200).json({ ...view, rsvp, greeting });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
    requireThat(view.rsvp, 'Lien invalide.', 404);
    try {
      return res.status(200).json(await answer(event, req.body?.invite, req.body?.status));
    } catch (error) {
      if (error.http !== 409) throw error;
      return res.status(200).json(await answer(event, req.body?.invite, req.body?.status));
    }
  } catch (error) {
    return apiError(res, error);
  }
}
