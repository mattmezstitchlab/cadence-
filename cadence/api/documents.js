import supabase from './db-client.js';
import { randomUUID } from 'node:crypto';
import { authorize, apiError, requireThat, uid, text, essentialDocs } from '../server/operations.js';
const formats = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'image/webp': 'webp',
};
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    const b = req.body || {};
    const { event, role } = await authorize(
      req,
      req.method === 'GET' ? req.query.eventId : b.eventId,
      req.method !== 'GET',
    );
    const storage = supabase.storage.from('cadence-files');
    if (req.method === 'POST') {
      requireThat(
        text(b.name, 180) && b.name.trim() && Object.hasOwn(formats, b.type) && text(b.base64, 4000000),
        'PDF, image ou texte de 3 Mo maximum.',
      );
      const buffer = Buffer.from(b.base64, 'base64');
      requireThat(buffer.length > 0 && buffer.length <= 3000000, 'Fichier vide ou trop volumineux.');
      const id = randomUUID();
      const { error } = await storage.upload(`${event.id}/${id}`, buffer, { contentType: b.type, upsert: false });
      if (error) throw error;
      return res
        .status(201)
        .json({ id, name: b.name, type: b.type, size: buffer.length, kind: 'Autre', essential: false });
    }
    if (req.method === 'GET') {
      const id = req.query.id;
      requireThat(uid(id), 'Fichier invalide.');
      if (role.role !== 'admin')
        requireThat(
          essentialDocs(event, role).some((d) => d.id === id),
          'Accès refusé.',
          403,
        );
      const { data, error } = await storage.download(`${event.id}/${id}`);
      if (error) throw error;
      return res.status(200).json({ base64: Buffer.from(await data.arrayBuffer()).toString('base64') });
    }
    res.status(405).json({ error: 'Méthode non autorisée.' });
  } catch (e) {
    apiError(res, e);
  }
}
