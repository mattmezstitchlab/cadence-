import supabase from './db-client.js';
import { applyApiHeaders } from '../server/http.js';
import { createHash, randomUUID } from 'node:crypto';
import { account } from '../server/identity.js';
import { musicOpen, musicPatch } from '../server/links.js';
import { charge } from '../server/quota.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const uuid = (s) => typeof s === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s);
const clean = (s, length) => (typeof s === 'string' && s.trim().length <= length ? s.trim() : '');
const normalize = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const publicSong = ({ id, title, artist, url, momentId }) => ({
  id,
  title,
  artist,
  url,
  momentId,
  pending: false,
});

function validUrl(s) {
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

async function getPlaylist(column, key) {
  const { data, error } = await supabase.from('event_playlists').select('*').eq(column, key).maybeSingle();
  if (error) throw error;
  return data;
}

async function initialize(eventId, userId) {
  // Only the browser's own copy of a demo event inherits its sample songs. Never copy sharing keys.
  let songs = [];
  if (eventId.length === 64) {
    const { data, error } = await supabase.from('events').select('id').eq('workspace', 'example');
    if (error) throw error;
    const source = data.find((e) => hash(userId + ':' + e.id) === eventId);
    if (source) songs = (await getPlaylist('event_id', source.id))?.songs || [];
  }
  const { data, error } = await supabase
    .from('event_playlists')
    .upsert({ event_id: eventId, songs, revision: 1 }, { onConflict: 'event_id', ignoreDuplicates: true })
    .select('*')
    .maybeSingle();
  if (error) throw error;
  return data || getPlaylist('event_id', eventId);
}

export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { invite, dj } = req.query;
    const shared = invite !== undefined || dj !== undefined;
    const body = req.body || {};
    let eventId = req.method === 'GET' ? req.query.eventId : body.eventId;
    let playlist;
    let query = supabase.from('events').select('id,title,date,moments');
    let userId = '';
    if (shared) {
      if ((invite !== undefined && dj !== undefined) || !uuid(invite ?? dj))
        return res.status(400).json({ error: 'Lien musical invalide.' });
      if (req.method !== 'GET' && !(invite && req.method === 'POST'))
        return res.status(403).json({ error: 'Cette action est réservée aux organisateurs.' });
      await charge(req, invite ? 'invite' : 'dj', invite || dj);
      playlist = await getPlaylist(invite ? 'guest_key' : 'dj_key', invite || dj);
      if (!playlist || !musicOpen(playlist, invite ? 'guest' : 'dj'))
        return res.status(404).json({ error: 'Ce lien musical a été désactivé.' });
      eventId = playlist.event_id;
    } else {
      const user = await account(req);
      userId = user.id;
      if (typeof eventId !== 'string' || !/^[a-f0-9-]{36,64}$/i.test(eventId))
        return res.status(400).json({ error: 'Événement invalide.' });
      query = query.eq('workspace', user.id).eq('owner_id', user.id);
    }
    const { data: event, error } = await query.eq('id', eventId).maybeSingle();
    if (error) throw error;
    if (!event) return res.status(404).json({ error: 'Événement introuvable.' });
    if (!shared) playlist = (await getPlaylist('event_id', eventId)) || (await initialize(eventId, userId));
    const hasMoment = (id) => event.moments.some((m) => m.id === id);
    if (req.method === 'GET') {
      if (!shared)
        return res
          .status(200)
          .json({ songs: playlist.songs, guestKey: playlist.guest_key, djKey: playlist.dj_key });
      const songs = dj ? playlist.songs.filter((s) => !s.pending).map(publicSong) : [];
      const moments = event.moments
        .filter((m) => invite || songs.some((s) => s.momentId === m.id))
        .map(({ id, name, day, start, end }) => ({ id, name, day, start, end }));
      return res.status(200).json({ event: { title: event.title, date: event.date, moments }, songs });
    }
    // Compare-and-swap on the playlist, independent of planning edits and concurrent suggestions.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) playlist = await getPlaylist('event_id', eventId);
      if (!playlist || (invite && (playlist.guest_key !== invite || !musicOpen(playlist, 'guest'))))
        return res.status(404).json({ error: 'Ce lien musical a été désactivé.' });
      const songs = [...playlist.songs];
      const changes = { revision: playlist.revision + 1 };
      const index = songs.findIndex((s) => s.id === body.id);
      const current = songs[index];
      if (req.method === 'PUT' && body.action === 'share') {
        if (!['guest', 'dj'].includes(body.audience) || typeof body.enable !== 'boolean')
          return res.status(400).json({ error: 'Type de partage invalide.' });
        Object.assign(changes, musicPatch(playlist, body.audience, body.enable));
      } else {
        if (req.method !== 'POST' && !current)
          return res.status(404).json({ error: 'Ce titre ne figure plus dans la liste.' });
        if (req.method === 'POST' || (req.method === 'PUT' && body.action === 'edit')) {
          const input = body.song || {};
          const title = clean(input.title, 140);
          const artist = clean(input.artist, 120);
          const url = clean(input.url, 1500);
          const momentId = input.momentId;
          const author = invite ? clean(input.author, 70) : req.method === 'PUT' ? current.author : '';
          if (!title || !artist || (invite && !author) || (input.url && (!url || !validUrl(url))))
            return res.status(400).json({ error: 'Vérifiez le titre, l’artiste et le lien HTTPS facultatif.' });
          if (momentId !== '' && !hasMoment(momentId))
            return res.status(400).json({ error: 'Choisissez un moment du planning.' });
          if (
            songs.some(
              (s, i) =>
                (req.method === 'POST' || index !== i) &&
                s.momentId === momentId &&
                normalize(s.title) === normalize(title) &&
                normalize(s.artist) === normalize(artist),
            )
          )
            return res.status(409).json({ error: 'Ce morceau a déjà été proposé pour ce moment.' });
          const song = { title, artist, url, momentId, author };
          if (req.method === 'POST') {
            if (songs.length >= 1200) return res.status(400).json({ error: 'La liste est complète.' });
            songs.push({ ...song, id: randomUUID(), pending: !!invite });
          } else songs[index] = { ...current, ...song };
        } else if (req.method === 'PUT' && body.action === 'accept') {
          songs.splice(index, 1);
          songs.push({ ...current, pending: false });
        } else if (req.method === 'PUT' && body.action === 'move') {
          const group = songs.filter(
            (s) =>
              !s.pending &&
              (hasMoment(s.momentId) ? s.momentId : '') === (hasMoment(current.momentId) ? current.momentId : ''),
          );
          const pos = group.indexOf(current);
          if (pos < 0 || ![-1, 1].includes(body.direction) || !group[pos + body.direction])
            return res.status(400).json({ error: 'Déplacement impossible.' });
          const other = songs.indexOf(group[pos + body.direction]);
          [songs[index], songs[other]] = [songs[other], songs[index]];
        } else if (req.method === 'DELETE') songs.splice(index, 1);
        else return res.status(405).json({ error: 'Action non disponible.' });
        changes.songs = songs;
      }
      const saved = await supabase
        .from('event_playlists')
        .update(changes)
        .eq('event_id', eventId)
        .eq('revision', playlist.revision)
        .select('revision')
        .maybeSingle();
      if (saved.error) throw saved.error;
      if (saved.data) return res.status(req.method === 'POST' ? 201 : 200).json({ ok: true });
    }
    return res.status(409).json({ error: 'La playlist a changé. Veuillez réessayer.' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: 'La playlist est indisponible. Réessayez dans un instant.' });
  }
}
