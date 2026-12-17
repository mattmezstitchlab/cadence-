import { createClient } from '@supabase/supabase-js';
import { Buffer } from 'node:buffer';

function serviceRole(key) {
  const parts = String(key || '').split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return payload.role === 'service_role';
  } catch {
    return true;
  }
}

export function openPublic(env) {
  const url = typeof env?.NEXT_PUBLIC_SUPABASE_URL === 'string' ? env.NEXT_PUBLIC_SUPABASE_URL.trim() : '';
  const key = typeof env?.SUPABASE_PUBLIC_KEY === 'string' ? env.SUPABASE_PUBLIC_KEY.trim() : '';
  const service = typeof env?.SUPABASE_SERVICE_ROLE_KEY === 'string' ? env.SUPABASE_SERVICE_ROLE_KEY.trim() : '';
  if (!url || !key || key === service || serviceRole(key)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) return null;
    return createClient(parsed.origin, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch {
    return null;
  }
}
