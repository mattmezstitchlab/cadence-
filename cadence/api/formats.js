import supabase from './db-client.js';
import { applyApiHeaders } from '../server/http.js';

export default async function handler(req, res) {
  applyApiHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('event_formats')
        .select('*')
        .order('position', { ascending: true });
      if (error) throw error;
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=3600');
      return res.status(200).json(data);
    }
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: 'Impossible de récupérer les modèles.' });
  }
}
