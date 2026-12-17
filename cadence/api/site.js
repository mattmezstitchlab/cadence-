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

function missingCoverTable(error) {
  const message = `${error?.message || ''} ${error?.details || ''}`;
  return error?.code === '42P01' || error?.code === 'PGRST205' || message.includes('event_public_covers');
}

function coverUrl(mime, raw) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return '';
  let bytes = null;
  if (typeof raw === 'string' && raw.startsWith('\\x')) bytes = Buffer.from(raw.slice(2), 'hex');
  else if (typeof raw === 'string' && raw.length) bytes = Buffer.from(raw, 'base64');
  else if (raw instanceof Uint8Array) bytes = Buffer.from(raw);
  if (!bytes?.length || bytes.length > 1500000) return '';
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function presentWith(event, guest) {
  const site = event.book?.site;
  const images = {};
  if (site?.coverPublished === true && site?.cover) {
    const row = await supabase.from('event_public_covers').select('mime,bytes').eq('event_id', event.id).maybeSingle();
    if (row.error) {
      if (!missingCoverTable(row.error)) throw row.error;
    } else if (row.data) {
      const url = coverUrl(row.data.mime, row.data.bytes);
      if (url) images[site.cover] = url;
    }
  }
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
      guest,
      now: Date.now(),
    },
    false,
  );
}

async function present(event) {
  return presentWith(event, null);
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
    if (reading) {
      const token = typeof req.query.invite === 'string' ? req.query.invite : '';
      let guest = null;
      let greeting = '';
      let matched = false;
      if (token) {
        const current = await room(event.id);
        const found = matchPass(event.book?.site?.passes, token, current.people, Date.now());
        if (found.ok) {
          matched = true;
          greeting = found.guest.first || '';
          const table = (current.tables || []).find((item) => item.id === found.guest.table);
          const extra = Number.isInteger(found.guest.extra) && found.guest.extra > 0 ? found.guest.extra : 0;
          guest = { table: table?.name || '', places: found.guest.status === 'declined' ? 0 : 1 + extra };
        }
      }
      const view = await presentWith(event, guest);
      requireThat(view, 'Lien invalide.', 404);
      return res.status(200).json({
        ...view,
        rsvp: Boolean(view.rsvp && matched),
        greeting: view.rsvp && matched ? greeting : '',
      });
    }
    const view = await present(event);
    requireThat(view, 'Lien invalide.', 404);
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
