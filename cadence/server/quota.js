import supabase from '../api/db-client.js';
import { PUBLIC_LIMIT, quotaBucket, quotaWindow } from './links.js';

export async function charge(req, scope, id, max = PUBLIC_LIMIT) {
  const address = req.headers['cf-connecting-ip'] || 'local';
  const { error } = await supabase.rpc('consume_quota', {
    bucket_key: quotaBucket(scope, id, address),
    window_start: quotaWindow(),
    max_hits: max,
  });
  if (!error) return;
  const code = error.code || '';
  const message = `${error.message || ''} ${error.details || ''}`;
  if (code === 'P0001' || message.includes('quota'))
    throw Object.assign(new Error('Trop de demandes. Réessayez plus tard.'), { http: 429 });
  if (code === 'PGRST202' || message.includes('consume_quota'))
    throw Object.assign(new Error('Les liens publics ne sont pas encore activés.'), { http: 503 });
  throw error;
}
