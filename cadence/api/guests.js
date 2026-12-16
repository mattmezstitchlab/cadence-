import supabase from './db-client.js';
import { sha, uid, idOK, apiError } from '../server/operations.js';
import { room, saveRoom } from '../server/room.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!uid(token)) return res.status(401).json({ error: 'Accès non autorisé.' });
    const eventId = req.method === 'GET' ? req.query.eventId : req.body?.eventId;
    if (!idOK(eventId)) return res.status(400).json({ error: 'Événement invalide.' });
    const owner = await supabase
      .from('events')
      .select('id')
      .eq('id', eventId)
      .eq('workspace', sha(token))
      .maybeSingle();
    if (owner.error) throw owner.error;
    if (!owner.data) return res.status(404).json({ error: 'Événement introuvable.' });
    const current = await room(eventId);
    if (req.method === 'GET') return res.status(200).json(current);
    if (!['POST', 'PUT', 'DELETE'].includes(req.method))
      return res.status(405).json({ error: 'Méthode non autorisée.' });
    if (req.body.revision !== current.revision)
      return res
        .status(409)
        .json({
          error: 'La liste a changé sur un autre appareil. Fermez la fiche et actualisez avant de réessayer.',
        });
    return res
      .status(req.method === 'POST' ? 201 : 200)
      .json(await saveRoom(current, req.body.people, req.body.tables));
  } catch (err) {
    return apiError(res, err);
  }
}
