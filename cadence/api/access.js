import supabase from './db-client.js';
import { randomUUID } from 'node:crypto';
import { authorize, requireThat, apiError, text, uid } from '../server/operations.js';
import { room } from '../server/room.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const b = req.body || {};
    const { event } = await authorize(req, req.method === 'GET' ? req.query.eventId : b.eventId, true);
    if (req.method === 'GET') {
      const result = await supabase.from('event_access').select('*').eq('event_id', event.id).order('created_at');
      if (result.error) throw result.error;
      const seating = await room(event.id);
      return res.status(200).json({ access: result.data, tables: seating.tables });
    }
    if (req.method === 'DELETE') {
      requireThat(uid(b.id), 'Lien incorrect.');
      const { error } = await supabase.from('event_access').delete().eq('id', b.id).eq('event_id', event.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'POST') {
      requireThat(
        text(b.name, 110) && b.name.trim() && ['coordinator', 'table', 'vendor'].includes(b.role),
        'Nom et rôle obligatoires.',
      );
      if (b.role === 'vendor')
        requireThat(
          event.providers.some((p) => p.id === b.target),
          'Choisissez un prestataire.',
        );
      if (b.role === 'table')
        requireThat(
          (await room(event.id)).tables.some((t) => t.id === b.target),
          'Choisissez une table.',
        );
      const coordinator = b.role === 'coordinator';
      const { data, error } = await supabase
        .from('event_access')
        .insert({
          event_id: event.id,
          id: randomUUID(),
          name: b.name.trim(),
          role: b.role,
          target: coordinator ? '' : b.target,
          finance: coordinator && b.finance === true,
          place: coordinator && b.place === true,
          needs: b.role !== 'vendor' && b.needs === true,
        })
        .select('*')
        .single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    res.status(405).json({ error: 'Méthode non autorisée.' });
  } catch (e) {
    apiError(res, e);
  }
}
