import supabase from '../api/db-client.js';

const denied = () => Object.assign(new Error('Accès à cet espace impossible.'), { http: 401 });

export function bearer(req) {
  const raw = req.headers.authorization || '';
  const match = /^Bearer\s+(\S+)$/i.exec(raw);
  return match ? match[1] : '';
}
export function looksLikeJwt(token) {
  return typeof token === 'string' && token.split('.').length === 3 && token.length > 40 && token.length < 8192;
}
export function publicAuthConfig(env = {}) {
  const url = typeof env.NEXT_PUBLIC_SUPABASE_URL === 'string' ? env.NEXT_PUBLIC_SUPABASE_URL.trim() : '';
  const anonKey = typeof env.NEXT_PUBLIC_SUPABASE_ANON_KEY === 'string' ? env.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim() : '';
  if (!url || !anonKey) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) return null;
  if (anonKey === env.SUPABASE_SERVICE_ROLE_KEY || anonKey.startsWith('sb_secret_')) return null;
  return { url: parsed.origin, anonKey };
}
export async function account(req) {
  const token = bearer(req);
  if (!looksLikeJwt(token)) throw denied();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) throw denied();
  return data.user;
}
