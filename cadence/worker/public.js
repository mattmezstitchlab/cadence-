import { openPublic } from '../server/public-db.js';
import { uid as siteUid } from '../server/site.js';

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'cdn-cache-control': 'no-store',
  'surrogate-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

function json(status, error) {
  return new Response(JSON.stringify({ error }), { status, headers: jsonHeaders });
}

export function isRsvpConflict(error) {
  return error?.code === '40001' || /conflict/i.test(String(error?.message || ''));
}

function allowedAsset(pathname) {
  return pathname === '/' || pathname === '/site.html' || pathname.startsWith('/assets/') || pathname.startsWith('/images/');
}

export function allowed(method, pathname) {
  if (pathname === '/api/site') return method === 'GET' || method === 'POST' || method === 'OPTIONS';
  if (pathname.startsWith('/api/') || pathname === '/cadence-worker.js') return false;
  if (method !== 'GET' && method !== 'HEAD') return false;
  return allowedAsset(pathname);
}

async function quota(client, request, scope, key) {
  const address = (request.headers.get('cf-connecting-ip') || '127.0.0.1').trim().slice(0, 64);
  try {
    await client.query(
      'select public.cadence_public_consume_quota($1::text, $2::text, $3::inet)',
      [scope, key, address],
    );
    return null;
  } catch (error) {
    if (error?.code === 'P0001') return json(429, 'Trop de demandes. Réessayez plus tard.');
    return json(503, 'Publication non configurée.');
  }
}

export async function handleSite(request, env, open = openPublic) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  let body = null;
  if (method === 'POST') {
    const raw = await request.text().catch(() => '');
    if (raw.length > 4096) return json(413, 'Réponse trop volumineuse.');
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, 'Réponse invalide.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, 'Réponse invalide.');
    if (body.status !== 'confirmed' && body.status !== 'declined') return json(400, 'Réponse invalide.');
  }

  let client;
  try {
    client = await open(env);
  } catch {
    return json(503, 'Publication non configurée.');
  }
  if (!client) return json(503, 'Publication non configurée.');

  try {
    const key = method === 'GET' ? url.searchParams.get('key') : body.key;
    const invite = method === 'GET' ? url.searchParams.get('invite') : body.invite;
    const scope = method === 'GET' ? 'site-read' : 'site-write';
    const quotaKey = siteUid(key) ? key.toLowerCase() : 'invalid';
    const limited = await quota(client, request, scope, quotaKey);
    if (limited) return limited;
    if (!siteUid(key)) return json(404, 'Lien invalide.');

    if (method === 'GET') {
      try {
        const { rows } = await client.query(
          'select public.cadence_public_site($1::text, $2::text) as view',
          [key, typeof invite === 'string' ? invite : null],
        );
        const view = rows[0]?.view;
        if (!view) return json(404, 'Lien invalide.');
        return new Response(JSON.stringify(view), { status: 200, headers: jsonHeaders });
      } catch {
        return json(503, 'Publication non configurée.');
      }
    }

    try {
      const { rows } = await client.query(
        'select public.cadence_public_rsvp($1::text, $2::text, $3::text) as result',
        [key, typeof invite === 'string' ? invite : '', body.status],
      );
      if (!rows[0]?.result?.ok) return json(404, 'Lien invalide.');
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: jsonHeaders });
    } catch (error) {
      if (isRsvpConflict(error)) return json(409, 'Réponse en conflit. Réessayez.');
      if (error?.code === 'P0001') return json(429, 'Trop de demandes. Réessayez plus tard.');
      return json(503, 'Publication non configurée.');
    }
  } finally {
    await client.end().catch(() => {});
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    if (!allowed(method, url.pathname)) {
      const notFound = method === 'GET' || method === 'HEAD' || url.pathname.startsWith('/api/');
      return json(notFound ? 404 : 405, notFound ? 'Introuvable.' : 'Méthode non autorisée.');
    }
    if (url.pathname === '/api/site') {
      if (method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonHeaders });
      return handleSite(request, env);
    }
    const assetUrl = new URL(request.url);
    if (assetUrl.pathname === '/') assetUrl.pathname = '/site.html';
    const asset = await env.ASSETS.fetch(new Request(assetUrl, request));
    const headers = new Headers(asset.headers);
    headers.set('x-content-type-options', 'nosniff');
    headers.set('referrer-policy', 'no-referrer');
    headers.set('x-frame-options', 'DENY');
    if (assetUrl.pathname === '/site.html') headers.set('cache-control', 'no-store');
    return new Response(asset.body, { status: asset.status, headers });
  },
};
