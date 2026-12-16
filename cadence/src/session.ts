import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let clientPromise: Promise<SupabaseClient> | null = null;

export function browserAuth() {
  if (!clientPromise) {
    clientPromise = fetch('/api/auth-config', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { url?: string; anonKey?: string; error?: string } | null;
        if (!res.ok || !json?.url || !json.anonKey) throw new Error(json?.error || 'Authentification indisponible.');
        return createClient(json.url, json.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
        });
      })
      .catch((error: unknown) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

export async function currentToken() {
  const client = await browserAuth();
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token) return null;
  return data.session.access_token;
}

export async function claimLegacy(accessToken: string, legacy: string) {
  const res = await fetch('/api/events?claim=1', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-Cadence-Legacy': legacy,
    },
  });
  const json = (await res.json().catch(() => null)) as { error?: string; claimed?: number } | null;
  if (!res.ok) throw new Error(json?.error || 'Reprise de l’ancien espace impossible.');
  return json?.claimed ?? 0;
}
